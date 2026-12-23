"""The fixed catalogue of cards AVA may show.

The model (or the scripted agent) names a card and, where useful, an id. The
figures inside always come from the account, so a wrong number in the model's
head can't reach a card.
"""
from . import data

CARDS = ("usage", "usage_history", "bill", "plans", "addons", "roaming", "network",
         "bill_history", "services", "send_data", "rewards", "sim")
STATUS = {"usage": "usage", "usage_history": "usage", "bill": "bill", "plans": "plans", "addons": "addons",
          "roaming": "roaming", "network": "network", "handover": "handover",
          "bill_history": "bill", "services": "services", "send_data": "usage", "rewards": "rewards", "sim": "sim"}


def props(account, card, focus=None):
    if card == "usage":
        return account.usage()
    if card == "usage_history":
        return account.usage_history()
    if card == "bill":
        return account.bill_view()
    if card == "plans":
        out = account.plans_view()
        ids = [p["id"] for p in data.PLANS if p["id"] != account.plan_id]
        out["focus"] = focus if focus in ids else ids[0]
        return out
    if card == "addons":
        u = account.usage()
        rec = None
        if u["short_by_gb"]:
            opts = [a for a in data.ADDONS if a["kind"] == "data"]
            rec = next((a["id"] for a in opts if a["amount"] >= u["short_by_gb"]), opts[-1]["id"])
        ids = [a["id"] for a in data.ADDONS]
        return {"items": data.ADDONS, "focus": focus if focus in ids else rec, "short_by_gb": u["short_by_gb"],
                "renews": u["renews"], "vat_percent": data.VAT_PERCENT}
    if card == "roaming":
        ids = [c["id"] for c in data.COUNTRIES]
        return {"countries": [dict(c, bundles=data.roaming_bundles(c["zone"])) for c in data.COUNTRIES],
                "focus": focus if focus in ids else ids[0], "active": account.roaming}
    if card == "network":
        ids = [a["id"] for a in data.AREAS]
        return {"areas": data.AREAS, "focus": focus if focus in ids else ids[0],
                "alerts": sorted(account.outage_alerts)}
    if card == "bill_history":
        return account.bill_history()
    if card == "services":
        return account.services()
    if card == "send_data":
        left = account.usage()["data"]["left"]
        ids = [c["id"] for c in data.CONTACTS]
        return {"contacts": data.CONTACTS, "sizes": [n for n in data.SEND_SIZES if n <= left], "left_gb": left,
                "focus": focus if focus in ids else ids[0]}
    if card == "rewards":
        items = [dict(r, missing=max(0, r["points"] - account.points)) for r in data.REWARDS]
        ids = [r["id"] for r in items if not r["missing"]]
        return {"points": account.points, "items": items, "focus": focus if focus in ids else (ids[-1] if ids else None)}
    if card == "sim":
        return dict(account.sim, number=account.number)
    raise KeyError(card)
