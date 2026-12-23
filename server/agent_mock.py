"""Scripted agent: same events as the live one, no LLM and no network.

It matches keywords in English and Arabic, so the journeys can be demoed
without a Claude sign-in. It does not understand free-form questions.
"""
from __future__ import annotations

import re
import time

from . import actions, cards, data

INTENTS = [   # first match wins, so the specific ones come first
    ("handover", r"\b(human|person|someone|representative|customer (?:service|care)|complain\w*|talk to|speak to|cancel my line)\b|موظف|خدمة العملاء|شكو|حد يكلمني|اكلم حد"),
    ("restore", r"\b(unblock|restore|reactivate)\b|found my (phone|mobile)|(رجع|رجّع|شغل|شغّل) (ال)?خط|لقيت (ال)?(موبايل|تليفون)"),
    ("lost", r"\b(lost|stolen|stole)\b.*\b(phone|mobile|sim|line)\b|\b(block|suspend)\b.*\bline\b|(ضاع|اتسرق|سرقوا|ضيعت).*|(وقف|وقّف|أوقف|اوقف) (ال)?خط"),
    ("sim", r"\b(puk|sim|e-?sim)\b|شريحة|الشريحه|شريحتي"),
    ("autopay_off", r"\b(stop|cancel|turn off|disable)\b.*auto.?pay|(وقف|وقّف|الغي|إلغاء).*(الدفع التلقائي|دفع تلقائي)"),
    ("autopay", r"auto.?pay|automatic\w* pay|pay\w*.*automatic|الدفع التلقائي|دفع تلقائي"),
    ("services", r"\b(subscriptions?|subscribed|services?|unsubscribe|call tone|football alerts)\b|خدمات|الخدمات|اشتراك|كول تون"),
    ("rewards", r"\b(rewards?|points|redeem|offers?)\b|نقط|نقاط|مكاف|هدية|هدايا|عروض"),
    ("send", r"\b(send|share|transfer|gift)\b.*\b(data|gb|internet|family|mama|mum|mom|omar|salma)\b|(ابعت|أبعت|احول|أحول|احوّل|أحوّل).*(جيجا|نت|إنترنت|انترنت)"),
    ("history", r"\b(last|past|previous|old|all)\b.*\bbills\b|bill history|\bbills\b.*\bmonths\b|فواتير"),
    ("pay", r"\b(pay|settle)\b|ادفع|أدفع|سدد|اسدد"),
    ("why_usage", r"(why|what).*(data|usage|gb|internet).*(fast|quick|gone|using|used|run|finish|so much)|what.?s using|where.*data go|last 7 days|بيخلص|خلص بسرعة|بيستهلك|استهلاك.*(ليه|يوم)|ليه.*(النت|الإنترنت|الانترنت)"),
    ("roaming", r"\b(roam\w*|travel\w*|abroad|trip|flying|visit\w*|saudi|uae|dubai|turkey|türkiye|istanbul|italy|germany|umrah)\b|تجوال|مسافر|سفر|السعودية|الإمارات|الامارات|دبي|تركيا|إيطاليا|ايطاليا|ألمانيا|المانيا|عمرة"),
    ("network", r"\b(network|signal|coverage|outage|slow|down|5g|4g|tower)\b|شبكة|الشبكه|إشارة|اشارة|بطيء|بطئ|تغطية|واقعة"),
    ("usage", r"\bhow (much|many)\b.*\b(left|remain\w*|have)\b|فاضل|باقيلي|متبقي"),
    ("addons", r"\b(add|extra|more|top.?up|buy|bundle|addon|add-on|recharge)\b.*(data|gb|minutes|internet)?|زود|أضيف|اضيف|إضافي|اضافي|إضافة|اضافة|عايز (جيجا|نت|دقايق)|جيجا"),
    ("plans", r"\b(plan|plans|upgrade|downgrade|red plus|red advance|cheaper|package)\b|باقة|باقات|باقتي|أغير|اغير"),
    ("bill", r"\b(bill|invoice|charged?|owe|cost|due)\b|فاتورة|فاتورتي|الفاتوره|حساب"),
    ("usage", r"\b(usage|left|remaining|balance|data|minutes|sms|gb|internet)\b|فاضل|باقي|متبقي|استهلاك|رصيد|دقايق|النت|الإنترنت|الانترنت"),
    ("number", r"\bmy number\b|رقمي"),
    ("thanks", r"\b(thanks|thank you|cheers|great|ok|okay)\b|شكرا|شكراً|تسلم|تمام"),
    ("hello", r"\b(hi|hello|hey|good (morning|evening))\b|أهلا|اهلا|مرحبا|السلام عليكم|صباح|مساء|ازيك"),
]
COUNTRY_WORDS = {"sa": r"saudi|umrah|السعودية|عمرة", "ae": r"uae|dubai|الإمارات|الامارات|دبي", "tr": r"turkey|türkiye|istanbul|تركيا",
                 "it": r"italy|إيطاليا|ايطاليا", "de": r"germany|ألمانيا|المانيا"}
AREA_WORDS = {"new_cairo": r"new cairo|التجمع|القاهرة الجديدة", "maadi": r"maadi|المعادي",
              "smouha": r"smouha|alex|سموحة|اسكندرية|إسكندرية"}
CONTACT_WORDS = {"mama": r"mama|mum|mom|ماما|أمي|امي", "omar": r"omar|عمر", "salma": r"salma|سلمى|سلمي"}
SUGGEST = {
    "services": (["Explain my bill", "Set up autopay"], ["اشرحلي الفاتورة", "شغّل الدفع التلقائي"]),
    "rewards": (["How much data is left?", "Send data to family"], ["فاضلي كام جيجا؟", "عايز أبعت جيجا لحد"]),
    "history": (["Explain my bill", "Stop extra services"], ["اشرحلي الفاتورة", "إيه الخدمات اللي عليا؟"]),
    "sim": (["I lost my phone", "Talk to a person"], ["موبايلي ضاع", "عايز أكلم موظف"]),
    "usage": (["Compare plans", "Explain my bill"], ["قارن الباقات", "اشرحلي الفاتورة"]),
    "why_usage": (["Add more data", "Compare plans"], ["عايز أزود جيجا", "قارن الباقات"]),
    "bill": (["I'm travelling soon", "How much data is left?"], ["أنا مسافر قريب", "فاضلي كام جيجا؟"]),
    "plans": (["How much data is left?", "Add more data"], ["فاضلي كام جيجا؟", "عايز أزود جيجا"]),
    "network": (["How much data is left?"], ["فاضلي كام جيجا؟"]),
    "other": (["How much data is left?", "Explain my bill", "Talk to a person"], ["فاضلي كام جيجا؟", "اشرحلي الفاتورة", "عايز أكلم موظف"]),
}


def egp(n, ar):
    return ("%s ج.م" if ar else "EGP %s") % "{:,.2f}".format(n / 100)


def pick(words, text):
    return next((k for k, rx in words.items() if re.search(rx, text, re.I)), None)


class MockAgent:
    name = "scripted"

    def __init__(self, pace=0.022):
        self.pace = pace

    def say(self, text):
        for part in re.findall(r"\S+\s*", text):
            time.sleep(self.pace)
            yield {"type": "text", "delta": part}

    def work(self, card):
        yield {"type": "status", "key": cards.STATUS[card]}
        time.sleep(self.pace * 30)

    def run(self, session, text, lang):
        session.take_events()
        ar = lang == "ar"
        acc = session.account
        intent = next((k for k, rx in INTENTS if re.search(rx, text, re.I)), "other")

        def t(en, arabic):
            return self.say(arabic if ar else en)

        def show(card, focus=None):
            return {"type": "card", "card": card, "props": cards.props(acc, card, focus)}

        def propose(kind, args=None):
            return {"type": "card", "card": "confirm", "props": actions.propose(session, kind, args or {})}

        try:
            yield from self.answer(intent, text, ar, acc, t, show, propose)
        except actions.ActionError as e:
            yield from self.say(e.text["ar" if ar else "en"])
        if intent in ("handover", "pay", "roaming", "addons", "send", "lost", "restore", "autopay", "autopay_off"):
            return
        yield {"type": "suggest", "items": SUGGEST.get(intent, SUGGEST["other"])[1 if ar else 0]}

    def answer(self, intent, text, ar, acc, t, show, propose):
        if intent == "usage":
            yield from self.work("usage")
            u = acc.usage()
            left, n, d = u["data"]["left"], u["days_data_will_last"], u["days_to_renewal"]
            if u["runs_out_early"]:
                yield from t("You have **%g GB** left. At your current pace that lasts about %d days, and your plan renews in %d." % (left, n, d),
                             "فاضلك **%g جيجا**. على استهلاكك الحالي هيكفوا حوالي %d أيام، وباقتك بتتجدد بعد %d أيام." % (left, n, d))
            else:
                yield from t("You have **%g GB** left, enough to reach your renewal in %d days at your current pace." % (left, d),
                             "فاضلك **%g جيجا**، وهيكفوك لحد التجديد بعد %d أيام على استهلاكك الحالي." % (left, d))
            yield show("usage")
        elif intent == "why_usage":
            yield from self.work("usage_history")
            h = acc.usage_history()
            yield from t("Mostly video. It took **%d%%** of the %g GB you used in the last 7 days, and one day alone reached %g GB. Lowering video quality on mobile data would help most." % (h["video_percent"], h["total"], h["peak"]["total"]),
                         "أغلبه فيديو. الفيديو أخد **%d%%** من الـ%g جيجا اللي استهلكتهم في آخر 7 أيام، وفي يوم واحد وصلت لـ%g جيجا. لو قللت جودة الفيديو على باقة الموبايل هتفرق جداً." % (h["video_percent"], h["total"], h["peak"]["total"]))
            yield show("usage_history")
        elif intent == "bill":
            yield from self.work("bill")
            b = acc.bill_view()
            if b["paid"]:
                yield from t("This bill is paid, so there's nothing due right now.", "الفاتورة دي مدفوعة، ومفيش حاجة مستحقة دلوقتي.")
            else:
                yield from t("Your bill is **%s**. That's %s more than last month, because of calls you made while roaming and a data add-on." % (egp(b["total"], 0), egp(b["change"], 0)),
                             "فاتورتك **%s**. دي أعلى من الشهر اللي فات بـ%s، بسبب مكالمات عملتها وإنت في التجوال وإضافة إنترنت." % (egp(b["total"], 1), egp(b["change"], 1)))
            yield show("bill")
        elif intent == "pay":
            yield from self.work("bill")
            card = propose("pay_bill")
            yield from t("Here's what you'd pay. Choose how, then slide to confirm.", "ده المبلغ المطلوب. اختار طريقة الدفع واسحب للتأكيد.")
            yield card
        elif intent == "addons":
            yield from self.work("addons")
            c = show("addons")
            s = c["props"]["short_by_gb"]
            if s:
                yield from t("At your current pace you'd be about **%g GB** short before renewal, so I've picked the add-on that covers it. You can change it." % s,
                             "على استهلاكك الحالي هينقصك حوالي **%g جيجا** قبل التجديد، فاخترتلك الإضافة اللي تكفي. تقدر تغيرها." % s)
            else:
                yield from t("Your data should last until renewal, so you may not need an add-on. Here are the options if you want one.",
                             "الإنترنت بتاعك المفروض يكفي لحد التجديد، فممكن متحتاجش إضافة. دي الاختيارات لو حابب.")
            yield c
        elif intent == "plans":
            yield from self.work("plans")
            m = re.search(r"advance", text, re.I)
            pv = acc.plans_view()
            plus = next(p for p in pv["plans"] if p["id"] == "red_plus")["price_change"]
            yield from t("You're on **RED Essential**. RED Plus would cover your recent usage and costs %s more a month before VAT." % egp(plus, 0),
                         "إنت على **RED Essential**. باقة RED Plus تكفي استهلاكك الأخير، وبتزيد %s في الشهر قبل الضريبة." % egp(plus, 1))
            yield show("plans", "red_advance" if m else None)
        elif intent == "roaming":
            yield from self.work("roaming")
            c = pick(COUNTRY_WORDS, text)
            cost = next(x for x in acc.bill["lines"] if x["id"] == "roaming")["amount"]
            yield from t("A bundle covers your data and calls while you're away. Without one last month, 11 minutes in Türkiye cost you %s." % egp(cost, 0),
                         "الباقة بتغطي الإنترنت والمكالمات وإنت مسافر. من غير باقة الشهر اللي فات، 11 دقيقة في تركيا كلفوك %s." % egp(cost, 1))
            yield show("roaming", c)
        elif intent == "network":
            yield from self.work("network")
            a = pick(AREA_WORDS, text) or "nasr_city"
            area = next(x for x in data.AREAS if x["id"] == a)
            if area["status"] == "ok":
                yield from t("Everything is working in %s. If it's still slow for you, a person can check your line." % area["name"]["en"],
                             "كل حاجة شغالة في %s. لو لسه بطيء عندك، موظف يقدر يفحص خطك." % area["name"]["ar"])
            else:
                yield from t("Yes, there's an issue in %s. Mobile data is slow, and we expect it fixed in about **%d hours**. Calls are fine." % (area["name"]["en"], area["fix_hours"]),
                             "أيوه، فيه مشكلة في %s. الإنترنت بطيء، ومتوقع يتصلّح خلال **%d ساعات** تقريباً. المكالمات شغالة." % (area["name"]["ar"], area["fix_hours"]))
            yield show("network", a)
        elif intent == "history":
            yield from self.work("bill_history")
            h = acc.bill_history()
            yield from t("Your bill is usually **%s**. This month is the highest of the last six, because of roaming calls and extra data." % egp(h["usual"], 0),
                         "فاتورتك في العادي **%s**. الشهر ده أعلى فاتورة في آخر 6 شهور، بسبب مكالمات التجوال والإنترنت الإضافي." % egp(h["usual"], 1))
            yield show("bill_history")
        elif intent == "services":
            yield from self.work("services")
            v = acc.services()
            n = sum(1 for s in v["items"] if s["price"] and not s["stopped"])
            if n:
                yield from t("You have **%d paid %s**, adding %s a month before VAT. Stop any you don't use." % (n, "service" if n == 1 else "services", egp(v["price"], 0)),
                             "عليك **%s**، بتزوّد %s في الشهر قبل الضريبة. وقّف اللي مش بتستخدمه." % ("خدمة واحدة مدفوعة" if n == 1 else "خدمتين مدفوعين", egp(v["price"], 1)))
            else:
                yield from t("You have no paid services, so nothing extra will be charged.", "مفيش عليك خدمات مدفوعة، ومفيش حاجة زيادة هتتحسب.")
            yield show("services")
        elif intent == "rewards":
            yield from self.work("rewards")
            c = show("rewards")
            yield from t("You have **{:,} points**. Your data is what's running low, so I've picked the biggest data reward you can get.".format(acc.points) if c["props"]["focus"] in ("r_2gb", "r_5gb", "r_10gb") and acc.usage()["runs_out_early"]
                         else "You have **{:,} points**. Here's what you can get.".format(acc.points),
                         "عندك **{:,} نقطة**. الإنترنت عندك قرّب يخلص، فاخترتلك أكبر مكافأة إنترنت تقدر تاخدها.".format(acc.points) if c["props"]["focus"] in ("r_2gb", "r_5gb", "r_10gb") and acc.usage()["runs_out_early"]
                         else "عندك **{:,} نقطة**. دي الحاجات اللي تقدر تاخدها.".format(acc.points))
            yield c
        elif intent == "send":
            yield from self.work("send_data")
            u = acc.usage()
            low = u["runs_out_early"]
            yield from t("You have **%g GB** left to share.%s" % (u["data"]["left"], " It may not last until renewal, so a small amount is safer." if low else ""),
                         "عندك **%g جيجا** تقدر تبعت منهم.%s" % (u["data"]["left"], " ممكن ميكفوش لحد التجديد، فالأحسن تبعت كمية صغيرة." if low else ""))
            yield show("send_data", pick(CONTACT_WORDS, text))
        elif intent == "sim":
            yield from self.work("sim")
            yield from t("Here's your SIM. If your phone asks for a PUK code, tap to show it below. Don't share it with anyone.",
                         "دي بيانات شريحتك. لو الموبايل طلب كود PUK، دوس عشان تشوفه تحت. متديهوش لحد.")
            yield show("sim")
        elif intent == "lost" and acc.sim["status"] == "blocked":
            yield from self.work("sim")
            yield from t("Your line is already blocked, so no one can use it. You can unblock it here when you're ready.",
                         "خطك موقوف خلاص، ومحدش يقدر يستخدمه. تقدر ترجّعه من هنا وقت ما تحب.")
            yield show("sim")
        elif intent == "lost":
            yield {"type": "status", "key": "sim"}
            card = propose("suspend_line")
            yield from t("Sorry to hear that. Block your line now so no one can use it. You keep your number, and a person can help you move it to a new phone.",
                         "ألف سلامة. وقّف خطك دلوقتي عشان محدش يستخدمه. رقمك محفوظ، وموظف يقدر يساعدك تنقله على موبايل جديد.")
            yield card
        elif intent == "restore":
            yield {"type": "status", "key": "sim"}
            card = propose("restore_line")
            yield from t("Good news. Confirm and your line will work again.", "خبر حلو. أكّد وخطك هيرجع يشتغل.")
            yield card
        elif intent in ("autopay", "autopay_off"):
            yield {"type": "status", "key": "bill"}
            card = propose(intent)
            if intent == "autopay":
                yield from t("Autopay pays each bill on its due date, so you won't miss one. Choose how to pay.",
                             "الدفع التلقائي بيدفع كل فاتورة في معادها، فمش هتفوتك واحدة. اختار طريقة الدفع.")
            else:
                yield from t("You can turn it off here.", "تقدر توقفه من هنا.")
            yield card
        elif intent == "handover":
            yield {"type": "status", "key": "handover"}
            card = propose("handover")
            yield from t("I can connect you to someone. They'll see this chat, so you won't have to repeat yourself.",
                         "أقدر أوصّلك بموظف. هيشوف المحادثة دي، فمش هتحتاج تعيد الكلام.")
            yield card
        elif intent == "number":
            yield from t("Your number is %s." % acc.number, "رقمك هو \u2066%s\u2069." % acc.number)
        elif intent == "thanks":
            yield from t("You're welcome. Anything else on your line?", "العفو. محتاج حاجة تانية على خطك؟")
        elif intent == "hello":
            yield from t("Hi %s. Ask me about your data, bill, plan, points, roaming or network." % acc.name["en"],
                         "أهلاً يا %s. اسألني عن الإنترنت أو الفاتورة أو الباقة أو النقط أو التجوال أو الشبكة." % acc.name["ar"])
        else:
            yield from t("I'm running on scripted answers right now, so I can only help with data, bills, plans, points, services, your SIM, roaming and network. I can also connect you to a person.",
                         "أنا شغال دلوقتي بردود جاهزة، فأقدر أساعدك في الإنترنت والفاتورة والباقات والنقط والخدمات والشريحة والتجوال والشبكة بس. وأقدر كمان أوصّلك بموظف.")
