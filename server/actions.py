"""Everything that changes the account goes through here.

The rule: a proposal is only a question. Nothing happens until the customer taps
to confirm, which arrives on its own endpoint. The model has no tool that can
confirm, so no wording in the chat can spend money or change the line.
Prices are worked out here from the catalogue, never taken from the browser or
the model.
"""
from __future__ import annotations

import datetime as dt
import secrets
import time

from . import data
from .data import L, vat

TTL_SECONDS = 15 * 60


class ActionError(Exception):
    """Carries a message that is safe to show the customer."""

    def __init__(self, en, ar):
        super().__init__(en)
        self.text = L(en, ar)


def egp(n, ar=False):
    return ("%s ج.م" if ar else "EGP %s") % "{:,.2f}".format(n / 100)


def _find(items, wanted):
    return next((x for x in items if x["id"] == wanted), None)


def _addons(ids):
    ids = list(dict.fromkeys(ids))
    items = [a for a in data.ADDONS if a["id"] in ids]
    if not items or len(items) != len(ids):
        raise ActionError("That add-on isn't available.", "الإضافة دي مش متاحة.")
    return items


def build(account, kind, args):
    """Validate against the account as it is now and price the action."""
    due_next = L("Added to your next bill", "هتتضاف على فاتورتك الجاية")
    if kind == "pay_bill":
        b = account.bill_view()
        if b["paid"]:
            raise ActionError("This bill is already paid.", "الفاتورة دي مدفوعة خلاص.")
        return {"title": L("Pay your bill", "ادفع فاتورتك"), "rows": [], "headline": L(egp(b["total"]), egp(b["total"], True)), "subtotal": b["subtotal"], "vat": b["vat"],
                "total": b["total"], "methods": data.PAY_METHODS,
                "cta": L("Slide to pay", "اسحب للدفع"), "done": L("Bill paid", "الفاتورة اتدفعت")}
    if kind == "buy_addons":
        items = _addons(args.get("item_ids") or [])
        sub = sum(i["price"] for i in items)
        return {"title": L("Confirm your add-on", "أكّد الإضافة"),
                "rows": [{"name": i["name"], "amount": i["price"]} for i in items],
                "subtotal": sub, "vat": vat(sub), "total": sub + vat(sub), "note": due_next,
                "cta": L("Slide to confirm", "اسحب للتأكيد"), "done": L("Added to your line", "اتضافت على خطك")}
    if kind == "change_plan":
        pid = args.get("plan_id")
        plan = next((p for p in data.PLANS if p["id"] == pid), None)
        if not plan:
            raise ActionError("That plan isn't available.", "الباقة دي مش متاحة.")
        if pid == account.plan_id:
            raise ActionError("You're already on this plan.", "إنت على الباقة دي خلاص.")
        if pid == account.next_plan_id:
            raise ActionError("This change is already booked.", "التغيير ده متسجل خلاص.")
        return {"title": L("Move to " + plan["name"], "انقل على " + plan["name"]),
                "rows": [{"name": L("Monthly price", "السعر الشهري"), "amount": plan["price"]}],
                "subtotal": plan["price"], "vat": vat(plan["price"]), "total": plan["price"] + vat(plan["price"]),
                "starts": account.renews.isoformat(), "headline": L(plan["name"], plan["name"]),
                "note": L("You keep your current plan until then", "هتفضل على باقتك الحالية لحد المعاد ده"),
                "cta": L("Slide to confirm", "اسحب للتأكيد"), "done": L("Plan change booked", "تغيير الباقة اتسجل")}
    if kind == "buy_roaming":
        c = next((c for c in data.COUNTRIES if c["id"] == args.get("country_id")), None)
        b = next((b for b in data.roaming_bundles(c["zone"]) if b["id"] == args.get("bundle_id")), None) if c else None
        if not b:
            raise ActionError("That roaming bundle isn't available for this country.", "باقة التجوال دي مش متاحة للبلد دي.")
        if account.roaming:
            raise ActionError("You already have a roaming bundle ready to use.", "عندك باقة تجوال جاهزة خلاص.")
        name = L("%s, %d days" % (c["name"]["en"], b["days"]), "%s، %d يوم" % (c["name"]["ar"], b["days"]))
        return {"title": L("Confirm your roaming bundle", "أكّد باقة التجوال"),
                "rows": [{"name": name, "amount": b["price"]}], "headline": name,
                "subtotal": b["price"], "vat": vat(b["price"]), "total": b["price"] + vat(b["price"]),
                "note": L("Starts when you first connect abroad. Added to your next bill",
                          "بتبدأ أول ما تتصل بالشبكة برّه. هتتضاف على فاتورتك الجاية"),
                "cta": L("Slide to confirm", "اسحب للتأكيد"), "done": L("Roaming is ready", "التجوال جاهز")}
    if kind == "outage_alert":
        area = next((a for a in data.AREAS if a["id"] == args.get("area_id")), None)
        if not area or area["status"] == "ok":
            raise ActionError("There's no open network issue in that area.", "مفيش مشكلة مفتوحة في المنطقة دي.")
        if area["id"] in account.outage_alerts:
            raise ActionError("You're already set to get this update.", "إنت مسجّل للتحديث ده خلاص.")
        return {"title": L("Text me when it's fixed", "ابعتولي رسالة لما تتصلّح"), "headline": area["name"],
                "rows": [{"name": L("Area", "المنطقة"), "text": area["name"], "preview": True},
                         {"name": L("Send to", "على رقم"), "number": account.number}],
                "cta": L("Confirm", "تأكيد"), "done": L("We'll text you", "هنبعتلك رسالة")}
    if kind == "handover":
        if account.handover:
            raise ActionError("You're already in the queue.", "إنت في الانتظار خلاص.")
        return {"title": L("Talk to a person", "كلّم موظف"),
                "rows": [{"name": L("We'll share", "هنشارك معاه"), "text": L("This chat and your number", "المحادثة دي ورقمك")}],
                "cta": L("Connect me", "وصّلني"), "done": L("You're in the queue", "إنت في الانتظار")}
    if kind == "autopay":
        if account.autopay:
            raise ActionError("Autopay is already on.", "الدفع التلقائي شغال خلاص.")
        return {"title": L("Set up Autopay", "شغّل الدفع التلقائي"),
                "rows": [{"name": L("What we pay", "هندفع إيه"), "text": L("Your full bill", "الفاتورة كاملة")},
                         {"name": L("When", "إمتى"), "text": L("On the due date, every month", "في آخر معاد، كل شهر")}],
                "methods": data.PAY_METHODS,
                "note": L("Starts with your next bill. You can turn it off any time",
                          "بيبدأ من الفاتورة الجاية. تقدر توقفه في أي وقت"),
                "slide": True, "cta": L("Slide to turn on", "اسحب للتشغيل"), "done": L("Autopay is on", "الدفع التلقائي اشتغل")}
    if kind == "autopay_off":
        if not account.autopay:
            raise ActionError("Autopay isn't on.", "الدفع التلقائي مش شغال.")
        return {"title": L("Turn off Autopay", "وقّف الدفع التلقائي"), "rows": [],
                "note": L("You'll need to pay each bill yourself", "هتحتاج تدفع كل فاتورة بنفسك"),
                "cta": L("Turn off Autopay", "وقّف الدفع التلقائي"), "done": L("Autopay is off", "الدفع التلقائي اتوقف")}
    if kind == "stop_service":
        s = _find(account.services()["items"], args.get("service_id"))
        if not s or not s["price"]:
            raise ActionError("That service can't be stopped here.", "الخدمة دي مينفعش تتوقف من هنا.")
        if s["stopped"]:
            raise ActionError("This service is already stopped.", "الخدمة دي متوقفة خلاص.")
        return {"title": L("Stop " + s["name"]["en"], "وقّف " + s["name"]["ar"]), "headline": s["name"],
                "rows": [{"name": L("You'll save each month", "هتوفّر كل شهر"), "amount": s["price"]}],
                "note": L("It won't be on your next bill", "مش هتتحسب على فاتورتك الجاية"),
                "cta": L("Stop service", "وقّف الخدمة"), "done": L("Service stopped", "الخدمة اتوقفت")}
    if kind == "send_data":
        c, gb = _find(data.CONTACTS, args.get("contact_id")), args.get("gb")
        if not c or isinstance(gb, bool) or gb not in data.SEND_SIZES:
            raise ActionError("Choose a saved contact and an amount.", "اختار رقم متسجل والكمية.")
        left = account.usage()["data"]["left"]
        if gb > left:
            raise ActionError("You don't have enough data left to send that.", "الإنترنت الفاضل مش كفاية.")
        after = round(left - gb, 1)
        return {"title": L("Send %d GB to %s" % (gb, c["name"]["en"]), "ابعت %d جيجا لـ%s" % (gb, c["name"]["ar"])),
                "rows": [{"name": L("To", "إلى"), "number": c["number"]},
                         {"name": L("You'll have left", "هيفضلك"), "text": L("%g GB" % after, "%g جيجا" % after), "preview": True}],
                "note": L("Free to send. It can't be taken back", "الإرسال مجاني، ومينفعش يرجع"), "slide": True,
                "cta": L("Slide to send", "اسحب للإرسال"),
                "done": L("%d GB sent to %s" % (gb, c["name"]["en"]), "%d جيجا وصلوا لـ%s" % (gb, c["name"]["ar"]))}
    if kind == "redeem_reward":
        r = _find(data.REWARDS, args.get("reward_id"))
        if not r:
            raise ActionError("That reward isn't available.", "المكافأة دي مش متاحة.")
        if r["points"] > account.points:
            raise ActionError("You don't have enough points for this yet.", "نقطك لسه مش كفاية للمكافأة دي.")
        rest = account.points - r["points"]
        return {"title": L("Redeem " + r["name"]["en"], "استبدل " + r["name"]["ar"]),
                "rows": [{"name": L("Points used", "النقط المستخدمة"), "text": L("{:,}".format(r["points"]), "{:,}".format(r["points"]))},
                         {"name": L("Points left", "النقط الفاضلة"), "text": L("{:,}".format(rest), "{:,}".format(rest))}],
                "note": L("Valid until your plan renews", "صالحة لحد تجديد باقتك"),
                "cta": L("Slide to redeem", "اسحب للاستبدال"), "slide": True,
                "done": L("Reward added", "المكافأة اتضافت")}
    if kind in ("suspend_line", "restore_line"):
        off = account.sim["status"] == "blocked"
        if kind == "suspend_line":
            if off:
                raise ActionError("Your line is already blocked.", "خطك موقوف خلاص.")
            return {"title": L("Block your line", "وقّف خطك"), "slide": True,
                    "rows": [{"name": L("Number", "الرقم"), "number": account.number},
                             {"name": L("Stops", "هيقف"), "text": L("Calls, texts and data", "المكالمات والرسايل والإنترنت")}],
                    "note": L("You keep your number and can unblock it any time", "رقمك محفوظ وتقدر ترجّعه في أي وقت"),
                    "headline": L("No one can use your line", "محدش يقدر يستخدم خطك"),
                    "cta": L("Slide to block", "اسحب للإيقاف"), "done": L("Your line is blocked", "خطك اتوقف")}
        if not off:
            raise ActionError("Your line is already working.", "خطك شغال خلاص.")
        return {"title": L("Unblock your line", "رجّع خطك"),
                "rows": [{"name": L("Number", "الرقم"), "number": account.number}],
                "headline": L("Calls, texts and data work again", "المكالمات والرسايل والإنترنت رجعوا"),
                "cta": L("Unblock my line", "رجّع خطي"), "done": L("Your line is back on", "خطك رجع يشتغل")}
    raise ActionError("I can't do that here.", "مش هقدر أعمل ده هنا.")


def propose(session, kind, args):
    view = build(session.account, kind, args)
    aid = secrets.token_urlsafe(12)
    session.actions[aid] = {"kind": kind, "args": args, "total": view.get("total"), "at": time.time(), "status": "pending"}
    return dict(view, action_id=aid, kind=kind, charge="total" in view or bool(view.get("slide")))


def cancel(session, aid):
    a = session.actions.get(aid)
    if a and a["status"] == "pending":
        a["status"] = "cancelled"
        session.note("The customer cancelled the proposed action %s." % a["kind"])


def confirm(session, aid, method=None):
    a = session.actions.get(aid)
    if not a or a["status"] != "pending":
        raise ActionError("This request is no longer open.", "الطلب ده مبقاش مفتوح.")
    if time.time() - a["at"] > TTL_SECONDS:
        a["status"] = "expired"
        raise ActionError("This request timed out. Please ask again.", "الطلب ده وقته انتهى. اطلبه تاني.")
    acc, kind, args = session.account, a["kind"], a["args"]
    view = build(acc, kind, args)          # check again: the account may have changed
    if view.get("total") != a["total"]:
        a["status"] = "expired"
        raise ActionError("The price changed. Please ask again.", "السعر اتغيّر. اطلبه تاني.")
    pay, before = None, acc.usage()
    if "methods" in view:
        pay = _find(data.PAY_METHODS, method)
        if not pay:
            raise ActionError("Choose how you'd like to pay.", "اختار طريقة الدفع.")
    if kind == "pay_bill":
        acc.bill["paid"] = True
    elif kind == "autopay":
        acc.autopay = pay["id"]
    elif kind == "autopay_off":
        acc.autopay = None
    elif kind == "stop_service":
        acc.stopped.add(args["service_id"])
    elif kind == "send_data":
        acc.used["data"] = round(acc.used["data"] + args["gb"], 1)
    elif kind == "redeem_reward":
        r = _find(data.REWARDS, args["reward_id"])
        acc.points -= r["points"]
        acc.extra[r["kind"]] += r["amount"]
    elif kind in ("suspend_line", "restore_line"):
        acc.sim["status"] = "blocked" if kind == "suspend_line" else "active"
    elif kind == "buy_addons":
        for i in _addons(args["item_ids"]):
            acc.extra[i["kind"]] += i["amount"]
            acc.next_bill.append(i["id"])
    elif kind == "change_plan":
        acc.next_plan_id = args["plan_id"]
    elif kind == "buy_roaming":
        acc.roaming = {"country_id": args["country_id"], "bundle_id": args["bundle_id"]}
        acc.next_bill.append(args["bundle_id"])
    elif kind == "outage_alert":
        acc.outage_alerts.add(args["area_id"])
    elif kind == "handover":
        acc.handover = True
    a["status"] = "done"
    ref = "VF-" + secrets.token_hex(3).upper()
    session.note("The customer confirmed %s and it completed. Reference %s." % (kind, ref))
    out = {"kind": kind, "title": view["done"], "rows": [r for r in view["rows"] if not r.get("preview")], "ref": ref,
           "at": dt.datetime.now().replace(microsecond=0).isoformat()}
    for k in ("subtotal", "vat", "total", "starts", "note", "headline"):
        if k in view:
            out[k] = view[k]
    if pay:
        out["method"] = pay
    after = acc.usage()
    for m in ("data", "minutes"):       # what the customer has now, for the success card
        if after[m]["left"] != before[m]["left"] and "meter" not in out:
            out["meter"] = {"kind": m, "before": before[m]["left"], "left": after[m]["left"], "total": after[m]["total"]}
    if kind == "handover":
        out["wait_minutes"] = 4
    return out
