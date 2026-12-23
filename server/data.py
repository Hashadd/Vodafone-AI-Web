"""Sample Vodafone Egypt account data.

Everything here is invented for the prototype: plan names, prices, usage and
bills are NOT live Vodafone figures. To go live, replace the functions on
`Account` with calls to the real billing / usage / network systems and keep the
return shapes, so nothing above this file has to change.

Money is held in piastres (1 EGP = 100) so totals never pick up rounding errors.
"""
from __future__ import annotations

import copy
import datetime as dt

VAT_PERCENT = 14


def L(en, ar):
    """A string in both languages. The browser picks one per reply."""
    return {"en": en, "ar": ar}


def vat(amount):
    return (amount * VAT_PERCENT + 50) // 100


PLANS = [
    {"id": "red_essential", "name": "RED Essential", "price": 42000, "data_gb": 40, "minutes": 1500, "sms": 500,
     "perk": L("Rollover for unused data", "ترحيل الباقي من الإنترنت")},
    {"id": "red_plus", "name": "RED Plus", "price": 56000, "data_gb": 70, "minutes": 3000, "sms": 1000,
     "perk": L("Rollover, plus 5 GB for social apps", "ترحيل الباقي و5 جيجا للسوشيال")},
    {"id": "red_advance", "name": "RED Advance", "price": 80000, "data_gb": 120, "minutes": 6000, "sms": 2000,
     "perk": L("Rollover, plus 2 GB roaming each month", "ترحيل الباقي و2 جيجا تجوال كل شهر")},
]

ADDONS = [
    {"id": "data_5", "kind": "data", "amount": 5, "price": 4500, "name": L("5 GB extra", "5 جيجا إضافية"),
     "desc": L("Works on every app", "على كل التطبيقات")},
    {"id": "data_10", "kind": "data", "amount": 10, "price": 7500, "name": L("10 GB extra", "10 جيجا إضافية"),
     "desc": L("Works on every app", "على كل التطبيقات")},
    {"id": "data_20", "kind": "data", "amount": 20, "price": 13000, "name": L("20 GB extra", "20 جيجا إضافية"),
     "desc": L("Works on every app", "على كل التطبيقات"), "badge": L("Best value", "الأوفر")},
    {"id": "min_500", "kind": "minutes", "amount": 500, "price": 5000, "name": L("500 minutes extra", "500 دقيقة إضافية"),
     "desc": L("To any network in Egypt", "لكل الشبكات في مصر")},
]

_ZONES = {
    "gulf": [("7d", 7, 5, 60, 35000), ("14d", 14, 10, 120, 60000), ("30d", 30, 20, 200, 95000)],
    "europe": [("7d", 7, 4, 60, 40000), ("14d", 14, 8, 120, 70000), ("30d", 30, 15, 200, 110000)],
}
COUNTRIES = [
    {"id": "sa", "zone": "gulf", "name": L("Saudi Arabia", "السعودية")},
    {"id": "ae", "zone": "gulf", "name": L("UAE", "الإمارات")},
    {"id": "tr", "zone": "europe", "name": L("Türkiye", "تركيا")},
    {"id": "it", "zone": "europe", "name": L("Italy", "إيطاليا")},
    {"id": "de", "zone": "europe", "name": L("Germany", "ألمانيا")},
]


def roaming_bundles(zone):
    return [{"id": "%s_%s" % (zone, k), "days": d, "data_gb": gb, "minutes": m, "price": p}
            for k, d, gb, m, p in _ZONES[zone]]


AREAS = [
    {"id": "nasr_city", "name": L("Nasr City, Cairo", "مدينة نصر، القاهرة"), "status": "degraded",
     "services": {"data": "degraded", "calls": "ok", "home": "ok"},
     "note": L("Maintenance on a nearby tower is slowing 4G and 5G.", "صيانة في برج قريب بتبطّأ الـ4G والـ5G."),
     "fix_hours": 3},
    {"id": "new_cairo", "name": L("New Cairo", "القاهرة الجديدة"), "status": "ok",
     "services": {"data": "ok", "calls": "ok", "home": "ok"}},
    {"id": "maadi", "name": L("Maadi, Cairo", "المعادي، القاهرة"), "status": "ok",
     "services": {"data": "ok", "calls": "ok", "home": "ok"}},
    {"id": "smouha", "name": L("Smouha, Alexandria", "سموحة، الإسكندرية"), "status": "ok",
     "services": {"data": "ok", "calls": "ok", "home": "ok"}},
]

PAY_METHODS = [
    {"id": "vf_cash", "name": L("Vodafone Cash", "فودافون كاش"), "detail": L("Wallet ending 4821", "محفظة آخرها 4821")},
    {"id": "card", "name": L("Meeza card", "كارت ميزة"), "detail": L("Card ending 7730", "كارت آخره 7730")},
]


REWARDS = [
    {"id": "r_min", "kind": "minutes", "amount": 200, "points": 250, "name": L("200 minutes", "200 دقيقة"),
     "desc": L("To any network in Egypt", "لكل الشبكات في مصر")},
    {"id": "r_2gb", "kind": "data", "amount": 2, "points": 400, "name": L("2 GB", "2 جيجا"),
     "desc": L("Works on every app", "على كل التطبيقات")},
    {"id": "r_5gb", "kind": "data", "amount": 5, "points": 900, "name": L("5 GB", "5 جيجا"),
     "desc": L("Works on every app", "على كل التطبيقات")},
    {"id": "r_10gb", "kind": "data", "amount": 10, "points": 1500, "name": L("10 GB", "10 جيجا"),
     "desc": L("Works on every app", "على كل التطبيقات")},
]

# Data can only go to numbers the customer has saved.
CONTACTS = [
    {"id": "mama", "name": L("Mama", "ماما"), "number": "010 0555 0177"},
    {"id": "omar", "name": L("Omar", "عمر"), "number": "010 0555 0163"},
    {"id": "salma", "name": L("Salma", "سلمى"), "number": "010 0555 0128"},
]
SEND_SIZES = [1, 2, 5]

SERVICES = [
    {"id": "call_tone", "name": L("Call tone", "كول تون"), "price": 1000, "days": 5,
     "desc": L("A song callers hear while they wait", "أغنية بيسمعها اللي بيتصل بيك")},
    {"id": "goal_alerts", "name": L("Football alerts", "رسايل الكورة"), "price": 1500, "days": 3,
     "desc": L("Goals and results by text", "الأهداف والنتايج برسايل")},
    {"id": "missed_calls", "name": L("Missed call alerts", "تنبيه المكالمات الفايتة"), "price": 0,
     "desc": L("Part of your plan", "ضمن باقتك")},
]


class Account:
    """One demo customer. Each browser session gets its own copy."""

    def __init__(self, today=None):
        self.today = today or dt.date.today()
        self.name = L("Hashad", "حشاد")
        self.number = "010 0555 0142"
        self.plan_id = "red_essential"
        self.next_plan_id = None
        self.renews = self.today + dt.timedelta(days=9)
        self.extra = {"data": 0, "minutes": 0}
        self.used = {"data": 33.6, "minutes": 910, "sms": 38}
        # GB per day, oldest first: video, social, everything else.
        self.daily = [(0.5, 0.4, 0.3), (0.6, 0.4, 0.2), (0.5, 0.5, 0.4), (0.7, 0.4, 0.3),
                      (2.1, 0.5, 0.4), (2.6, 0.6, 0.4), (1.5, 0.4, 0.3)]
        self.bill = {
            "paid": False, "due": self.today + dt.timedelta(days=6),
            "lines": [
                {"id": "plan", "name": L("RED Essential plan", "باقة RED Essential"), "amount": 42000},
                {"id": "roaming", "name": L("Calls while roaming", "مكالمات التجوال"), "amount": 9650, "new": True,
                 "detail": L("2 calls from Türkiye, 11 minutes, no roaming bundle active",
                             "مكالمتين من تركيا، 11 دقيقة، من غير باقة تجوال")},
                {"id": "extra", "name": L("5 GB extra", "5 جيجا إضافية"), "amount": 4500, "new": True,
                 "detail": L("Added when your data ran out", "اتضافت لما الإنترنت خلص")},
            ],
            "previous_subtotal": 42000,
        }
        self.next_bill = []      # charges confirmed in this session
        self.roaming = None
        self.outage_alerts = set()
        self.handover = False
        self.autopay = None      # id of the payment method, when on
        self.points = 1240
        self.stopped = set()
        self.sim = {"status": "active", "type": "eSIM", "puk": "55501420"}

    # ---- reads -----------------------------------------------------------
    def plan(self, pid=None):
        return next(p for p in PLANS if p["id"] == (pid or self.plan_id))

    def usage(self):
        p = self.plan()

        def m(total, used):
            return {"total": total, "used": used, "left": round(total - used, 1)}
        data = m(p["data_gb"] + self.extra["data"], self.used["data"])
        pace = round(sum(sum(d) for d in self.daily) / len(self.daily), 1)
        days_to_renewal = (self.renews - self.today).days
        lasts = int(data["left"] / pace)
        return {"plan": p["name"], "number": self.number, "renews": self.renews.isoformat(),
                "days_to_renewal": days_to_renewal, "data": data,
                "minutes": m(p["minutes"] + self.extra["minutes"], self.used["minutes"]),
                "sms": m(p["sms"], self.used["sms"]),
                "pace_gb_per_day": pace, "days_data_will_last": lasts,
                "runs_out_early": lasts < days_to_renewal,
                "short_by_gb": max(0, round(pace * days_to_renewal - data["left"], 1))}

    def usage_history(self):
        days = [{"date": (self.today - dt.timedelta(days=len(self.daily) - i)).isoformat(),
                 "video": v, "social": s, "other": o, "total": round(v + s + o, 1)}
                for i, (v, s, o) in enumerate(self.daily)]
        total = round(sum(d["total"] for d in days), 1)
        video = round(sum(d["video"] for d in days), 1)
        return {"days": days, "total": total, "average": round(total / len(days), 1),
                "video_total": video, "video_percent": round(100 * video / total),
                "peak": max(days, key=lambda d: d["total"])}

    def bill_view(self):
        b = copy.deepcopy(self.bill)
        sub = sum(x["amount"] for x in b["lines"])
        prev = b.pop("previous_subtotal")
        b.update(subtotal=sub, vat=vat(sub), total=sub + vat(sub), previous_total=prev + vat(prev), due=b["due"].isoformat())
        b["change"] = b["total"] - b["previous_total"]
        b["autopay"] = self.autopay
        return b

    def bill_history(self):
        """Six months, oldest first. The last two agree with the current bill."""
        now = self.bill_view()
        past = [(42000, None), (42000, None), (46500, L("5 GB extra", "5 جيجا إضافية")), (42000, None),
                (self.bill["previous_subtotal"], None)]
        rows = [(s + vat(s), note) for s, note in past]
        rows.append((now["total"], L("Calls while roaming, and 5 GB extra", "مكالمات تجوال و5 جيجا إضافية")))
        first = self.today.replace(day=1)
        out = []
        for back, (total, note) in zip(range(5, -1, -1), rows):
            m = first.year * 12 + first.month - 1 - back
            out.append({"month": "%d-%02d-01" % (m // 12, m % 12 + 1), "total": total, "note": note})
        return {"months": out, "usual": rows[0][0], "highest": max(out, key=lambda x: x["total"])["month"]}

    def services(self):
        items = [dict(s, stopped=s["id"] in self.stopped) for s in SERVICES]
        for s in items:
            days = s.pop("days", None)
            s["since"] = (self.today - dt.timedelta(days=days)).isoformat() if days else None
        return {"items": items, "price": sum(s["price"] for s in items if not s["stopped"])}

    def home(self):
        """What the home screen shows before anyone types."""
        u, b = self.usage(), self.bill_view()
        return {"left": u["data"]["left"], "total": u["data"]["total"], "early": u["runs_out_early"],
                "lasts": u["days_data_will_last"], "renews": u["renews"],
                "bill": {"total": b["total"], "due": b["due"], "paid": b["paid"]}, "points": self.points}

    def plans_view(self):
        cur = self.plan()
        return {"current": self.plan_id, "next": self.next_plan_id, "renews": self.renews.isoformat(),
                "plans": [dict(p, price_change=p["price"] - cur["price"], data_change=p["data_gb"] - cur["data_gb"])
                          for p in PLANS]}
