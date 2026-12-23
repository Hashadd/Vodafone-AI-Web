"""Run: .venv/bin/python -m unittest discover -s tests -t ."""
import http.client
import json
import pathlib
import re
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer, ThreadingHTTPServer

import anthropic

from server import actions, app, cards
from server.agent_claude import ClaudeAgent, for_model
from server.agent_mock import MockAgent
from server.session import Session


class Actions(unittest.TestCase):
    def setUp(self):
        self.s = Session()

    def go(self, kind, args=None, **kw):
        return actions.confirm(self.s, actions.propose(self.s, kind, args or {})["action_id"], **kw)

    def test_proposal_changes_nothing(self):
        before = self.s.account.usage()
        actions.propose(self.s, "buy_addons", {"item_ids": ["data_20"]})
        self.assertEqual(before, self.s.account.usage())

    def test_confirm_works_once(self):
        a = actions.propose(self.s, "buy_addons", {"item_ids": ["data_20"]})
        self.assertEqual((a["subtotal"], a["vat"], a["total"]), (13000, 1820, 14820))
        actions.confirm(self.s, a["action_id"])
        self.assertEqual(self.s.account.usage()["data"]["left"], 26.4)
        with self.assertRaises(actions.ActionError):
            actions.confirm(self.s, a["action_id"])

    def test_second_open_payment_cannot_pay_twice(self):
        a, b = (actions.propose(self.s, "pay_bill", {}) for _ in range(2))
        actions.confirm(self.s, a["action_id"], "vf_cash")
        with self.assertRaises(actions.ActionError):
            actions.confirm(self.s, b["action_id"], "vf_cash")

    def test_payment_needs_a_known_method(self):
        with self.assertRaises(actions.ActionError):
            self.go("pay_bill", method="someone_elses_card")
        self.assertFalse(self.s.account.bill["paid"])

    def test_other_session_cancelled_and_expired_are_refused(self):
        a = actions.propose(self.s, "handover", {})["action_id"]
        with self.assertRaises(actions.ActionError):
            actions.confirm(Session(), a)
        actions.cancel(self.s, a)
        with self.assertRaises(actions.ActionError):
            actions.confirm(self.s, a)
        b = actions.propose(self.s, "handover", {})["action_id"]
        self.s.actions[b]["at"] -= actions.TTL_SECONDS + 1
        with self.assertRaises(actions.ActionError):
            actions.confirm(self.s, b)

    def test_send_data_moves_only_what_is_there(self):
        r = self.go("send_data", {"contact_id": "omar", "gb": 5})
        self.assertEqual((r["meter"]["before"], r["meter"]["left"]), (6.4, 1.4))
        for bad in ({"contact_id": "omar", "gb": 2}, {"contact_id": "stranger", "gb": 1},
                    {"contact_id": "omar", "gb": -5}, {"contact_id": "omar", "gb": True}):
            with self.assertRaises(actions.ActionError):
                actions.propose(self.s, "send_data", bad)

    def test_points_cannot_be_overspent(self):
        a, b = (actions.propose(self.s, "redeem_reward", {"reward_id": "r_5gb"}) for _ in range(2))
        actions.confirm(self.s, a["action_id"])
        self.assertEqual((self.s.account.points, self.s.account.usage()["data"]["left"]), (340, 11.4))
        with self.assertRaises(actions.ActionError):
            actions.confirm(self.s, b["action_id"])

    def test_services_autopay_and_line(self):
        self.go("stop_service", {"service_id": "call_tone"})
        self.assertEqual(self.s.account.services()["price"], 1500)
        with self.assertRaises(actions.ActionError):
            self.go("autopay", method="nope")
        self.go("autopay", method="card")
        self.assertEqual(self.s.account.bill_view()["autopay"], "card")
        self.go("suspend_line")
        self.assertEqual(self.s.account.sim["status"], "blocked")
        self.go("restore_line")
        self.assertEqual(self.s.account.sim["status"], "active")

    def test_puk_never_reaches_the_model(self):
        self.assertIn("puk", cards.props(self.s.account, "sim"))
        self.assertNotIn("puk", for_model(cards.props(self.s.account, "sim")))

    def test_bill_history_agrees_with_the_bill(self):
        h, b = self.s.account.bill_history()["months"], self.s.account.bill_view()
        self.assertEqual((h[-1]["total"], h[-2]["total"]), (b["total"], b["previous_total"]))

    def test_bundle_must_match_country(self):
        with self.assertRaises(actions.ActionError):
            actions.propose(self.s, "buy_roaming", {"country_id": "it", "bundle_id": "gulf_7d"})

    def test_model_sees_money_as_egp_and_gb_as_gb(self):
        u = for_model(cards.props(self.s.account, "usage"))
        self.assertEqual(u["data"]["total"], 40)
        a = for_model(cards.props(self.s.account, "addons"))["items"][0]
        self.assertEqual((a["amount"], a["price"]), (5, "45.00 EGP"))
        self.assertEqual(for_model(cards.props(self.s.account, "bill"))["total"], "640.11 EGP")
        h = for_model(cards.props(self.s.account, "bill_history"))
        self.assertEqual((h["usual"], h["months"][-1]["total"]), ("478.80 EGP", "640.11 EGP"))
        self.assertEqual(for_model(cards.props(self.s.account, "services"))["price"], "25.00 EGP")
        self.assertEqual(for_model(cards.props(self.s.account, "rewards"))["points"], 1240)
        self.assertEqual(for_model(cards.props(self.s.account, "send_data"))["left_gb"], 6.4)

    def test_examples_in_the_empty_box_are_all_answered(self):
        text = (pathlib.Path(__file__).resolve().parents[1] / "web/js/i18n.js").read_text()
        shown = [json.loads(m) for m in re.findall(r"examples: (\[.*?\])", text)]
        self.assertEqual(len(shown), 2)
        for lang, qs in zip(("en", "ar"), shown):
            self.assertEqual(len(qs), 7)
            for q, card in zip(qs, ["usage", "usage_history", "bill", "rewards", "send_data", "roaming", "confirm"]):
                with self.subTest(q):
                    evs = list(MockAgent(0).run(Session(), q, lang))
                    self.assertEqual([e["card"] for e in evs if e["type"] == "card"], [card])


class Scripted(unittest.TestCase):
    def test_questions_open_the_right_card_in_both_languages(self):
        for q, lang, card in [("How much data is left?", "en", "usage"), ("فاضلي كام جيجا؟", "ar", "usage"),
                              ("What's using my data?", "en", "usage_history"), ("الإنترنت بيخلص بسرعة ليه؟", "ar", "usage_history"),
                              ("Explain my bill", "en", "bill"), ("اشرحلي الفاتورة", "ar", "bill"),
                              ("Add more data", "en", "addons"), ("عايز أزود جيجا", "ar", "addons"),
                              ("Compare plans", "en", "plans"), ("قارن الباقات", "ar", "plans"),
                              ("I'm travelling soon", "en", "roaming"), ("أنا مسافر قريب", "ar", "roaming"),
                              ("Is the network slow?", "en", "network"), ("الشبكة بطيئة؟", "ar", "network"),
                              ("Show my last bills", "en", "bill_history"), ("وريني الفواتير اللي فاتت", "ar", "bill_history"),
                              ("What am I subscribed to?", "en", "services"), ("إيه الخدمات اللي عليا؟", "ar", "services"),
                              ("How many points do I have?", "en", "rewards"), ("عندي كام نقطة؟", "ar", "rewards"),
                              ("Send data to family", "en", "send_data"), ("عايز أبعت جيجا لحد", "ar", "send_data"),
                              ("What's my PUK code?", "en", "sim"), ("كود PUK للشريحة", "ar", "sim"),
                              ("I lost my phone", "en", "confirm"), ("موبايلي ضاع", "ar", "confirm"),
                              ("Set up autopay", "en", "confirm"), ("شغّل الدفع التلقائي", "ar", "confirm"),
                              ("Pay my bill", "en", "confirm"), ("Talk to a person", "en", "confirm"), ("عايز أكلم موظف", "ar", "confirm")]:
            with self.subTest(q):
                evs = list(MockAgent(0).run(Session(), q, lang))
                self.assertEqual([e["card"] for e in evs if e["type"] == "card"], [card])


def sse(blocks, stop):
    out = [{"type": "message_start", "message": {"id": "msg_1", "type": "message", "role": "assistant", "model": "claude-opus-5-6",
            "content": [], "stop_reason": None, "stop_sequence": None, "usage": {"input_tokens": 1, "output_tokens": 1}}}]
    for i, b in enumerate(blocks):
        if b["type"] == "text":
            start, delta = {"type": "text", "text": ""}, {"type": "text_delta", "text": b["text"]}
        else:
            start, delta = dict(b, input={}), {"type": "input_json_delta", "partial_json": json.dumps(b["input"])}
        out += [{"type": "content_block_start", "index": i, "content_block": start},
                {"type": "content_block_delta", "index": i, "delta": delta}, {"type": "content_block_stop", "index": i}]
    out += [{"type": "message_delta", "delta": {"stop_reason": stop, "stop_sequence": None}, "usage": {"output_tokens": 5}}, {"type": "message_stop"}]
    return "".join("event: %s\ndata: %s\n\n" % (e["type"], json.dumps(e)) for e in out).encode()


def tool(name, **inp):
    return {"type": "tool_use", "id": "toolu_" + name, "name": name, "input": inp}


class LiveLoop(unittest.TestCase):
    """The real SDK against a stand-in API. Proves the loop, not Claude's answers."""

    def run_turns(self, replies, session, text="hi"):
        seen = []

        class Fake(BaseHTTPRequestHandler):
            def log_message(self, *a): pass

            def do_POST(self):
                seen.append((dict(self.headers), json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
                r = replies.pop(0)
                code, body = r if isinstance(r, tuple) else (200, r)
                self.send_response(code)
                self.send_header("Content-Type", "text/event-stream" if code == 200 else "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        srv = HTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        agent = ClaudeAgent()
        agent.client = anthropic.Anthropic(api_key="test", base_url="http://127.0.0.1:%d" % srv.server_port, max_retries=0)
        try:
            return list(agent.run(session, text, "en")), seen
        finally:
            srv.shutdown()
            srv.server_close()

    def test_card_then_answer(self):
        s = Session()
        s.note("The customer confirmed buy_addons and it completed.")
        evs, seen = self.run_turns([sse([tool("show_card", card="usage")], "tool_use"),
                                    sse([{"type": "text", "text": "6.4 GB left."}, tool("suggest_replies", replies=["Add data"])], "tool_use")], s)
        self.assertEqual(len(seen), 2)
        self.assertEqual([e["type"] for e in evs], ["status", "text", "card", "suggest"])
        body = seen[0][1]
        self.assertEqual((body["model"], body["fallbacks"], body["output_config"]), ("claude-opus-5-6", "default", {"effort": "low"}))
        self.assertIn("<app_events>", body["messages"][0]["content"][0]["text"])
        self.assertEqual(seen[1][1]["messages"][:1], body["messages"])     # history only grows
        self.assertEqual(seen[1][1]["messages"][-1]["content"][0]["type"], "tool_result")

    def test_model_can_propose_but_not_complete(self):
        s = Session()
        evs, _ = self.run_turns([sse([tool("propose_action", kind="pay_bill")], "tool_use"),
                                 sse([{"type": "text", "text": "Please confirm."}], "end_turn")], s)
        self.assertIn("confirm", [e.get("card") for e in evs])
        self.assertFalse(s.account.bill["paid"])

    def test_bad_tool_input_is_not_run(self):
        evs, seen = self.run_turns([sse([tool("show_card", card="passwords")], "tool_use"),
                                    sse([{"type": "text", "text": "Sorry."}], "end_turn")], Session())
        self.assertNotIn("card", [e["type"] for e in evs])
        self.assertTrue(seen[1][1]["messages"][-1]["content"][0]["is_error"])

    def test_no_sign_in_says_so(self):
        agent = ClaudeAgent()
        agent.client.api_key = agent.client.auth_token = agent.client.credentials = None
        self.assertEqual(list(agent.run(Session(), "hi", "en")), [{"type": "error", "code": "auth"}])

    def test_failures_leave_history_clean(self):
        err = json.dumps({"type": "error", "error": {"type": "authentication_error", "message": "x"}}).encode()
        for reply, code in (((401, err), "auth"), (sse([{"type": "text", "text": "I"}], "refusal"), "server")):
            s = Session()
            evs, _ = self.run_turns([reply], s)
            self.assertEqual(evs[-1], {"type": "error", "code": code})
            self.assertEqual(s.messages, [])


class Http(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        app.AGENT = MockAgent(0)
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), app.Handler)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def req(self, method, path, body=None, **headers):
        c = http.client.HTTPConnection("127.0.0.1", self.srv.server_port)
        h = {"Content-Type": "application/json"}
        h.update({k.replace("_", "-"): v for k, v in headers.items()})
        c.request(method, path, json.dumps(body or {}) if method == "POST" else None, h)
        r = c.getresponse()
        out = r.status, r.read(), r.headers
        c.close()
        return out

    def test_refusals(self):
        self.assertEqual(self.req("GET", "/../server/app.py")[0], 404)
        self.assertEqual(self.req("GET", "/fonts/Arial.ttf")[0], 404)
        self.assertEqual(self.req("GET", "/", Host="evil.example")[0], 403)
        self.assertEqual(self.req("POST", "/api/session", Content_Type="text/plain")[0], 403)
        self.assertEqual(self.req("POST", "/api/chat", {"text": "hi"})[0], 401)

    def test_browser_cannot_set_the_price(self):
        cookie = self.req("POST", "/api/session")[2]["Set-Cookie"].split(";")[0]
        r = self.req("POST", "/api/propose", {"kind": "buy_addons", "args": {"item_ids": ["data_5"], "total": 1}}, Cookie=cookie)
        self.assertEqual(json.loads(r[1])["total"], 5130)
        self.assertEqual(self.req("POST", "/api/propose", {"kind": "buy_addons", "args": {"item_ids": [{}]}}, Cookie=cookie)[0], 400)
        self.assertEqual(self.req("POST", "/api/confirm", {"action_id": ["x"]}, Cookie=cookie)[0], 400)


if __name__ == "__main__":
    unittest.main()
