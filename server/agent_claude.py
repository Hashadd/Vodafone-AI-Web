"""The live agent: Claude decides what to say and which card to show."""
from __future__ import annotations

import json
import logging
import os

import anthropic

from . import actions, cards, data

log = logging.getLogger("ava")

MODEL = os.environ.get("AVA_MODEL", "claude-opus-5-6")
EFFORT = os.environ.get("AVA_EFFORT", "low")   # chat has to feel quick
MAX_STEPS = 6
KINDS = ["pay_bill", "buy_addons", "change_plan", "buy_roaming", "outage_alert", "handover",
         "autopay", "autopay_off", "stop_service", "send_data", "redeem_reward", "suspend_line", "restore_line"]

SYSTEM = """You are Vodafone AI, Vodafone Egypt's assistant, talking to a signed-in customer about their own mobile line.

How you answer
- Reply in the language of the customer's latest message. For Arabic, write simple, friendly Egyptian Arabic. Keep plan names such as RED Plus in Latin letters and use digits 0-9.
- Get the figures first: call show_card or look_up before writing anything. Then answer in one to three short sentences. The card appears under your answer. The card carries the detail, so don't repeat its contents as a list.
- Plain words, no emoji, no headings. Bold only a key figure.
- Say what you'd suggest and why when the figures point somewhere, for example data that will run out before renewal. Don't push a purchase the figures don't support; if the customer needs less, say so.

Figures
- Every figure about the line, a price, or the network must come from a tool result in this conversation. If you haven't looked it up, look it up. If the tools don't have it, say you can't see it and offer to connect a person.
- Prices are before VAT unless a result says total. VAT is 14%.

Cards
- show_card puts an interactive card in the chat and returns the same figures to you. Show the one card that fits, rarely two. Use look_up when you need figures but a card would be clutter.
- Customers can pick options inside cards and start a request from there.

Actions
- You can't change the line or spend money. propose_action shows a confirmation card, and only the customer's own tap completes it. Use it when they have clearly said what they want; otherwise show the card with the choices.
- After proposing, tell them to check the details and confirm. Never say something is done, paid or added unless an app event says it completed.
- Messages may start with an <app_events> note listing what happened in the app since your last reply.

Limits
- You only see this customer's line. Don't discuss other people's numbers.
- For a lost or stolen phone, propose suspend_line straight away; a person can then help move the number to a new SIM.
- The PUK code appears only on the sim card, never in what you receive. Point the customer to the card and remind them not to share it.
- For complaints you can't settle, a new SIM or ownership changes, cancellations, legal matters, or when they ask for a person, propose the handover action.
- For topics unrelated to Vodafone, say briefly that you're here for their line.
- When there's a natural next step, call suggest_replies in the same response as your answer, after the text: up to three short replies, in the customer's words and language."""

TOOLS = [
    {"name": "show_card", "eager_input_streaming": True,
     "description": "Show an interactive card in the chat and get its figures. usage: data, minutes and SMS left, "
                    "renewal and pace. usage_history: last 7 days by type. bill: current bill, VAT and what changed. "
                    "plans: plan comparison. addons: extra data and minutes. roaming: bundles by country. "
                    "network: service status by area. bill_history: last six bills. services: paid extras and subscriptions. "
                    "send_data: share data with a saved contact. rewards: points and what they buy. "
                    "sim: SIM status, PUK and blocking the line.",
     "input_schema": {"type": "object", "additionalProperties": False, "required": ["card"], "properties": {
         "card": {"type": "string", "enum": list(cards.CARDS)},
         "focus": {"type": "string", "description": "Optional id to preselect. " + "; ".join([
             "plans: " + ", ".join(p["id"] for p in data.PLANS),
             "addons: " + ", ".join(a["id"] for a in data.ADDONS),
             "roaming: " + ", ".join("%s (%s)" % (c["id"], c["name"]["en"]) for c in data.COUNTRIES),
             "network: " + ", ".join(a["id"] for a in data.AREAS),
             "send_data: " + ", ".join("%s (%s)" % (c["id"], c["name"]["en"]) for c in data.CONTACTS),
             "rewards: " + ", ".join(r["id"] for r in data.REWARDS)])}}}},
    {"name": "look_up", "eager_input_streaming": True,
     "description": "Read the same figures as a card without showing it.",
     "input_schema": {"type": "object", "additionalProperties": False, "required": ["topic"], "properties": {
         "topic": {"type": "string", "enum": list(cards.CARDS)}}}},
    {"name": "propose_action", "eager_input_streaming": True,
     "description": "Show a confirmation card for one action. Nothing happens until the customer confirms it. "
                    "pay_bill takes nothing else; buy_addons needs item_ids; change_plan needs plan_id; buy_roaming "
                    "needs country_id and bundle_id; outage_alert needs area_id; stop_service needs service_id; send_data needs "
                    "contact_id and gb (1, 2 or 5); redeem_reward needs reward_id. The others take nothing else.",
     "input_schema": {"type": "object", "additionalProperties": False, "required": ["kind"], "properties": {
         "kind": {"type": "string", "enum": KINDS},
         "item_ids": {"type": "array", "items": {"type": "string"}},
         "plan_id": {"type": "string"}, "country_id": {"type": "string"},
         "bundle_id": {"type": "string"}, "area_id": {"type": "string"},
         "service_id": {"type": "string"}, "contact_id": {"type": "string"}, "reward_id": {"type": "string"},
         "gb": {"type": "integer"}}}},
    {"name": "suggest_replies", "eager_input_streaming": True,
     "description": "Offer up to three short follow-up messages the customer can tap.",
     "input_schema": {"type": "object", "additionalProperties": False, "required": ["replies"], "properties": {
         "replies": {"type": "array", "items": {"type": "string"}}}}},
]

MONEY = {"price", "amount", "subtotal", "vat", "total", "previous_total", "change", "price_change", "usual"}


def for_model(value, key=None):
    """Turn piastres into readable EGP so the model never has to convert."""
    if isinstance(value, dict):
        if "left" in value and "used" in value:   # a GB / minutes meter, not money
            return value
        # add-on amounts are GB or minutes; bill-line amounts are money
        is_addon = value.get("kind") in ("data", "minutes")
        return {k: (v if is_addon and k == "amount" else for_model(v, k)) for k, v in value.items() if k != "puk"}
    if isinstance(value, (list, tuple)):
        return [for_model(v, key) for v in value]
    if key in MONEY and isinstance(value, int) and not isinstance(value, bool):
        return "%.2f EGP" % (value / 100)
    return value


def valid(spec, value):
    """Check tool input against its schema; streamed input isn't checked for us."""
    if not isinstance(value, dict):
        return False
    schema = spec["input_schema"]
    if any(k not in value for k in schema["required"]) or any(k not in schema["properties"] for k in value):
        return False
    for k, v in value.items():
        p = schema["properties"][k]
        if p["type"] == "string" and (not isinstance(v, str) or v not in p.get("enum", [v])):
            return False
        if p["type"] == "integer" and (not isinstance(v, int) or isinstance(v, bool)):
            return False
        if p["type"] == "array" and not (isinstance(v, list) and all(isinstance(x, str) for x in v)):
            return False
    return True


def run_tool(session, name, args):
    """Returns (events for the browser, result for the model, is_error)."""
    acc = session.account
    if name == "show_card":
        p = cards.props(acc, args["card"], args.get("focus"))
        return [{"type": "card", "card": args["card"], "props": p}], for_model(p), False
    if name == "look_up":
        return [], for_model(cards.props(acc, args["topic"])), False
    if name == "propose_action":
        try:
            view = actions.propose(session, args["kind"], {k: v for k, v in args.items() if k != "kind"})
        except actions.ActionError as e:
            return [], {"not_possible": e.text["en"]}, True
        shown = {k: view[k] for k in ("title", "rows", "subtotal", "vat", "total", "starts", "note") if k in view}
        return ([{"type": "card", "card": "confirm", "props": view}],
                {"status": "waiting for the customer to confirm", "shown": for_model(shown)}, False)
    replies = [r.strip()[:60] for r in args["replies"] if r.strip()][:3]
    return [{"type": "suggest", "items": replies}], {"ok": True}, False


class ClaudeAgent:
    name = "claude"

    def __init__(self):
        # Reads ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an `ant auth login` profile.
        self.client = anthropic.Anthropic(timeout=60.0)
        self.specs = {t["name"]: t for t in TOOLS}

    def _stream(self, messages):
        return self.client.beta.messages.stream(
            model=MODEL, max_tokens=8000,
            system=[{"type": "text", "text": SYSTEM, "cache_control": {"type": "ephemeral"}}],
            cache_control={"type": "ephemeral"},
            tools=TOOLS, messages=messages,
            thinking={"type": "adaptive"}, output_config={"effort": EFFORT},
            betas=["server-side-fallback-2026-07-01"], fallbacks="default")

    def signed_in(self):
        c = self.client
        return bool(c.api_key or c.auth_token or c.credentials)

    def run(self, session, text, lang):
        if not self.signed_in():     # the SDK raises a bare TypeError for this
            yield {"type": "error", "code": "auth"}
            return
        start = len(session.messages)
        events = session.take_events()
        content = []
        if events:
            content.append({"type": "text", "text": "<app_events>\n%s\n</app_events>" % "\n".join(events)})
        content.append({"type": "text", "text": text.replace("app_events", "app events")})
        session.messages.append({"role": "user", "content": content})
        finished = False
        try:
            yield from self._loop(session)
            finished = True
        except anthropic.AuthenticationError:
            yield {"type": "error", "code": "auth"}
        except anthropic.RateLimitError:
            yield {"type": "error", "code": "busy"}
        except anthropic.APIConnectionError:
            yield {"type": "error", "code": "offline"}
        except anthropic.APIStatusError as e:
            log.error("Claude API error %s: %s", e.status_code, e.message)
            yield {"type": "error", "code": "server"}
        except (anthropic.AnthropicError, RuntimeError, ValueError) as e:
            log.error("Turn failed: %s", e)
            yield {"type": "error", "code": "server"}
        finally:
            if not finished:     # failed or stopped: drop the half turn, keep the events
                del session.messages[start:]
                session.events = events + session.events

    def _loop(self, session):
        bad_json = 0
        step = 0
        held = []       # cards wait for the sentence that introduces them
        while step < MAX_STEPS:
            spoke = False
            try:
                with self._stream(session.messages) as stream:
                    for ev in stream:
                        if ev.type == "text":
                            spoke = True
                            yield {"type": "text", "delta": ev.text}
                    reply = stream.get_final_message()
                if spoke:
                    yield from held
                    held = []
            except ValueError:
                bad_json += 1
                if bad_json > 2 or spoke:
                    raise
                continue
            step += 1
            if reply.stop_reason == "refusal":
                raise RuntimeError("refused")
            if reply.stop_reason == "tool_use":
                results = []
                for block in reply.content:
                    if block.type != "tool_use":
                        continue
                    spec = self.specs.get(block.name)
                    if not spec or not valid(spec, block.input):
                        results.append({"type": "tool_result", "tool_use_id": block.id, "is_error": True,
                                        "content": json.dumps({"INVALID_JSON": json.dumps(block.input)})})
                        continue
                    topic = block.input.get("card") or block.input.get("topic")
                    if topic:
                        yield {"type": "status", "key": cards.STATUS[topic]}
                    out, result, is_error = run_tool(session, block.name, block.input)
                    for ev in out:
                        if ev["type"] == "card":
                            held.append(ev)
                        else:
                            yield ev
                    results.append({"type": "tool_result", "tool_use_id": block.id, "is_error": is_error,
                                    "content": json.dumps(result, ensure_ascii=False)})
                session.messages.append({"role": "assistant", "content": reply.content})
                session.messages.append({"role": "user", "content": results})
                if spoke and all(b.name == "suggest_replies" for b in reply.content if b.type == "tool_use"):
                    return      # the answer is complete; no need for another call
                if spoke:
                    yield {"type": "break"}
                continue
            if reply.stop_reason != "end_turn":
                raise RuntimeError("stopped early: %s" % reply.stop_reason)
            if reply.content:
                session.messages.append({"role": "assistant", "content": reply.content})
            yield from held
            return
        raise RuntimeError("too many steps")
