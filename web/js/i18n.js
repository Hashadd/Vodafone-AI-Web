const S = {
  en: {
    greeting: n => `How can I help, ${n}?`, placeholder: "Ask Vodafone anything",
    // Shown one after another in the empty box on the home page. Each is something it answers (tests/test_ava.py)
    examples: ["Ask how much data is left", "Ask what's using your data", "Ask to have your bill explained", "Ask what your points can get you", "Ask to send data to your family", "Ask about roaming for a trip", "Ask for help with a lost phone"],
    send: "Send", stop: "Stop",
    newChat: "New chat", close: "Close", otherLang: "عربي", otherLangLabel: "التبديل إلى العربية", dark: "Dark mode", light: "Light mode",
    start: {
      data: "Data", left: n => `${n} GB left`, early: n => `May run out in ${n} ${n === 1 ? "day" : "days"}`, fine: d => `Enough until ${d}`, askData: "How much data is left?",
      bill: "Bill", billPaid: "Paid", nothing: "Nothing due now", askBill: "Explain my bill", more: "More things to ask",
      actions: [["send", "Send data", "Send data to family"], ["rewards", "Use points", "What can I get with my points?"], ["travel", "Travelling", "I'm travelling soon"], ["services", "Services", "What services am I paying for?"], ["network", "Network", "Is the network slow?"], ["sim", "Lost phone", "I lost my phone"]],
    },
    status: { think: "Thinking", usage: "Checking your usage", bill: "Reading your bill", plans: "Comparing plans", addons: "Finding add-ons", roaming: "Checking roaming", network: "Checking the network", handover: "Finding someone to help", services: "Checking your services", rewards: "Checking your points", sim: "Checking your SIM" },
    err: { auth: "Vodafone AI isn't signed in to Claude, so it can't answer. Check the sign-in and restart the server.", busy: "Vodafone AI is busy right now. Try again in a moment.", offline: "Vodafone AI can't connect right now. Check your connection and try again.", server: "That didn't work. Your line hasn't changed." }, retry: "Try again", stopped: "Stopped",
    data: "Data", minutes: "Minutes", sms: "SMS", gb: "GB", min: "min", leftOf: (n, u) => `${u} left of ${n}`, used: "Used",
    renews: d => `Renews ${d}`, lasts: n => `Your data may run out in about ${n} ${n === 1 ? "day" : "days"}, before it renews.`, enough: "You have enough data to reach your renewal.",
    addData: "Add data", whatUses: "See what uses it", askAdd: "Add more data", askWhy: "What's using my data?",
    last7: "Data used, last 7 days", avg: a => `Average ${a}`, video: "Video", social: "Social", other: "Everything else", allDays: "7 days", asTable: "Show as a table", day: "Day", total: "Total", tapDay: "Tap a day to see its details",
    bill: "Current bill", due: d => `Due ${d}`, paid: "Paid", moreThan: a => `${a} more than last month`, newItem: "New this month", subtotal: "Subtotal", vat: "VAT (14%)", lastMonth: "Last month", payBill: "Pay bill", plansBtn: "Compare plans",
    comparePlans: "Compare plans", current: "Yours now", price: "Price a month", perk: "Extras", beforeVat: "Prices before 14% VAT", moveTo: p => `Move to ${p}`, booked: (p, d) => `${p} starts ${d}.`,
    addons: "Add to your line", untilRenew: d => `Valid until ${d}`, chosen: "Total with VAT", pickOne: "Choose an add-on", cont: "Continue",
    roaming: "Roaming bundles", where: "Where are you going?", days: n => `${n} days`, bundle: (g, m) => `${g} GB and ${m} minutes`, roamingOn: "You have a roaming bundle ready. It starts when you first connect abroad.",
    network: "Network status", ok: "Working", degraded: "Slow", mobile: "Mobile data", calls: "Calls", home: "Home internet", fix: h => `Expected fix in about ${h} hours`, textMe: "Text me when it's fixed", willText: "We'll text you when it's fixed.", person: "Talk to a person", askPerson: "Talk to a person",
    last6: "Last 6 bills", tapMonth: "Tap a month to see what changed", usual: "Usual bill", noChange: "Your usual bill, no extras", pastBills: "See past bills", askPast: "Show my last bills",
    autopaySet: "Set up Autopay", autopayOn: "Autopay is on from your next bill", month: "Month", amount: "Amount",
    services: "Extra services", servicesSub: "On your next bill, before 14% VAT", since: d => `Since ${d}`, included: "Included", stopIt: "Stop", stopped: "Stopped", aMonth: "Extra each month",
    sendData: "Send data", who: "Who is it for?", howMuch: "How much?", youKeep: "You'll have left", noneToSend: "You don't have enough data left to share.",
    rewards: "Your points", points: n => `${n} points`, morePts: n => `${n} more to unlock`, pickReward: "Choose a reward",
    sim: "Your SIM", active: "Active", blocked: "Blocked", number: "Number", simType: "SIM type", puk: "PUK code", show: "Show", hide: "Hide", block: "Block my line", unblock: "Unblock my line", askBlock: "I lost my phone", askUnblock: "Unblock my line",
    upFrom: (a, u) => `left now, up from ${a} ${u}`, downFrom: (a, u) => `left now, down from ${a} ${u}`, paysWith: "will pay each bill on its due date", startsOn: d => `Starts ${d}`, next: "What next?",
    nextFor: { pay_bill: ["Set up autopay", "Show my last bills"], buy_addons: ["What's using my data?"], change_plan: ["How much data is left?"], buy_roaming: ["Is the network slow?"], autopay: ["Explain my bill"], stop_service: ["What services am I paying for?"], send_data: ["How much data is left?"], redeem_reward: ["How many points do I have?"], suspend_line: ["Talk to a person", "Unblock my line"], restore_line: ["Is the network slow?"] },
    payWith: "Pay with", starts: "Starts", cancel: "Cancel", cancelled: "Cancelled. Nothing changed.", ref: "Reference", when: "Time", paidWith: "Paid with", nowHave: "Data left now", wait: n => `Someone will join in about ${n} minutes.`, slideHint: "Press the right arrow until it reaches the end, or press Enter", working: "Working on it",
  },
  ar: {
    greeting: n => `أقدر أساعدك إزاي يا ${n}؟`, placeholder: "اسأل فودافون عن أي حاجة",
    examples: ["اسأل فاضلك كام جيجا", "اسأل الإنترنت بيخلص بسرعة ليه", "اطلب شرح الفاتورة", "اسأل عندك كام نقطة", "ابعت جيجا لحد من العيلة", "اسأل عن التجوال وانت مسافر", "اطلب مساعدة لو موبايلك ضاع"],
    send: "إرسال", stop: "إيقاف",
    newChat: "محادثة جديدة", close: "إغلاق", otherLang: "English", otherLangLabel: "Switch to English", dark: "الوضع الداكن", light: "الوضع الفاتح",
    start: {
      data: "الإنترنت", left: n => `فاضل ${n} جيجا`, early: n => `ممكن يخلص خلال ${n === 1 ? "يوم" : n === 2 ? "يومين" : n <= 10 ? n + " أيام" : n + " يوم"}`, fine: d => `يكفي لحد ${d}`, askData: "فاضلي كام جيجا؟",
      bill: "الفاتورة", billPaid: "مدفوعة", nothing: "مفيش حاجة مستحقة", askBill: "اشرحلي الفاتورة", more: "حاجات تانية تسأل عنها",
      actions: [["send", "ابعت جيجا", "عايز أبعت جيجا لحد"], ["rewards", "نقطك", "أقدر آخد إيه بالنقط؟"], ["travel", "مسافر", "أنا مسافر قريب"], ["services", "الخدمات", "إيه الخدمات اللي عليا؟"], ["network", "الشبكة", "الشبكة بطيئة؟"], ["sim", "موبايلي ضاع", "موبايلي ضاع"]],
    },
    status: { think: "بفكّر", usage: "بشوف استهلاكك", bill: "بقرا فاتورتك", plans: "بقارن الباقات", addons: "بشوف الإضافات", roaming: "بشوف التجوال", network: "بفحص الشبكة", handover: "بدوّر على حد يساعدك", services: "بشوف خدماتك", rewards: "بشوف نقطك", sim: "بشوف شريحتك" },
    err: { auth: "Vodafone AI مش مسجل دخول على Claude ومش هيقدر يرد. راجع تسجيل الدخول وشغّل السيرفر تاني.", busy: "Vodafone AI مشغول دلوقتي. جرّب كمان شوية.", offline: "Vodafone AI مش قادر يتصل دلوقتي. راجع الإنترنت وجرّب تاني.", server: "حصلت مشكلة. مفيش أي تغيير على خطك." }, retry: "جرّب تاني", stopped: "اتوقف",
    data: "الإنترنت", minutes: "الدقايق", sms: "الرسايل", gb: "جيجا", min: "دقيقة", leftOf: (n, u) => `${u} فاضلين من ${n}`, used: "المستهلك",
    renews: d => `التجديد ${d}`, lasts: n => `الإنترنت ممكن يخلص خلال ${n === 1 ? "يوم" : n === 2 ? "يومين" : n <= 10 ? n + " أيام" : n + " يوم"} تقريباً، قبل معاد التجديد.`, enough: "عندك إنترنت يكفي لحد التجديد.",
    addData: "زوّد إنترنت", whatUses: "شوف بيروح في إيه", askAdd: "عايز أزود جيجا", askWhy: "الإنترنت بيخلص بسرعة ليه؟",
    last7: "استهلاك آخر 7 أيام", avg: a => `المتوسط ${a}`, video: "فيديو", social: "سوشيال", other: "باقي الاستخدام", allDays: "7 أيام", asTable: "اعرضها كجدول", day: "اليوم", total: "الإجمالي", tapDay: "دوس على يوم عشان تشوف تفاصيله",
    bill: "الفاتورة الحالية", due: d => `آخر معاد ${d}`, paid: "مدفوعة", moreThan: a => `أعلى من الشهر اللي فات بـ${a}`, newItem: "جديد الشهر ده", subtotal: "الإجمالي قبل الضريبة", vat: "ضريبة القيمة المضافة (14%)", lastMonth: "الشهر اللي فات", payBill: "ادفع الفاتورة", plansBtn: "قارن الباقات",
    comparePlans: "قارن الباقات", current: "باقتك", price: "السعر الشهري", perk: "المميزات", beforeVat: "الأسعار قبل ضريبة 14%", moveTo: p => `انقل على ${p}`, booked: (p, d) => `${p} هتبدأ ${d}.`,
    addons: "زوّد على خطك", untilRenew: d => `صالحة لحد ${d}`, chosen: "الإجمالي بالضريبة", pickOne: "اختار إضافة", cont: "كمّل",
    roaming: "باقات التجوال", where: "مسافر فين؟", days: n => `${n} ${n <= 10 ? "أيام" : "يوم"}`, bundle: (g, m) => `${g} جيجا و${m} دقيقة`, roamingOn: "عندك باقة تجوال جاهزة. هتبدأ أول ما تتصل بالشبكة برّه.",
    network: "حالة الشبكة", ok: "شغالة", degraded: "بطيئة", mobile: "إنترنت الموبايل", calls: "المكالمات", home: "إنترنت البيت", fix: h => `متوقع تتصلّح خلال ${h} ساعات تقريباً`, textMe: "ابعتولي رسالة لما تتصلّح", willText: "هنبعتلك رسالة لما تتصلّح.", person: "كلّم موظف", askPerson: "عايز أكلم موظف",
    last6: "آخر 6 فواتير", tapMonth: "دوس على شهر عشان تشوف إيه اللي اتغيّر", usual: "فاتورتك المعتادة", noChange: "فاتورتك المعتادة، من غير زيادات", pastBills: "الفواتير اللي فاتت", askPast: "وريني الفواتير اللي فاتت",
    autopaySet: "شغّل الدفع التلقائي", autopayOn: "الدفع التلقائي شغال من الفاتورة الجاية", month: "الشهر", amount: "المبلغ",
    services: "خدمات إضافية", servicesSub: "على فاتورتك الجاية، قبل ضريبة 14%", since: d => `من ${d}`, included: "ضمن الباقة", stopIt: "وقّف", stopped: "متوقفة", aMonth: "الزيادة كل شهر",
    sendData: "ابعت جيجا", who: "هتبعت لمين؟", howMuch: "كام جيجا؟", youKeep: "هيفضلك", noneToSend: "الإنترنت الفاضل مش كفاية عشان تبعت منه.",
    rewards: "نقطك", points: n => `${n} نقطة`, morePts: n => `ناقصك ${n} نقطة`, pickReward: "اختار مكافأة",
    sim: "شريحتك", active: "شغالة", blocked: "موقوفة", number: "الرقم", simType: "نوع الشريحة", puk: "كود PUK", show: "اعرض", hide: "اخفي", block: "وقّف خطي", unblock: "رجّع خطي", askBlock: "موبايلي ضاع", askUnblock: "رجّع خطي",
    upFrom: (a, u) => `فاضلين دلوقتي، بدل ${a} ${u}`, downFrom: (a, u) => `فاضلين دلوقتي، بدل ${a} ${u}`, paysWith: "هيدفع كل فاتورة في آخر معادها", startsOn: d => `بتبدأ ${d}`, next: "تحب تعمل إيه تاني؟",
    nextFor: { pay_bill: ["شغّل الدفع التلقائي", "وريني الفواتير اللي فاتت"], buy_addons: ["الإنترنت بيخلص بسرعة ليه؟"], change_plan: ["فاضلي كام جيجا؟"], buy_roaming: ["الشبكة بطيئة؟"], autopay: ["اشرحلي الفاتورة"], stop_service: ["إيه الخدمات اللي عليا؟"], send_data: ["فاضلي كام جيجا؟"], redeem_reward: ["عندي كام نقطة؟"], suspend_line: ["عايز أكلم موظف", "رجّع خطي"], restore_line: ["الشبكة بطيئة؟"] },
    payWith: "الدفع بـ", starts: "بتبدأ", cancel: "إلغاء", cancelled: "اتلغى. مفيش حاجة اتغيرت.", ref: "الرقم المرجعي", when: "الوقت", paidWith: "اتدفعت بـ", nowHave: "الإنترنت الفاضل دلوقتي", wait: n => `حد من فريقنا هيكون معاك خلال ${n} دقايق تقريباً.`, slideHint: "دوس على السهم الشمال لحد الآخر، أو دوس Enter", working: "ثواني",
  },
};
export const t = lang => S[lang];
export const isArabic = s => /[\u0600-\u06FF]/.test(s);
export const money = (p, lang) => {
  const n = (p / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return lang === "ar" ? `${n} ج.م` : `EGP ${n}`;
};
export const num = n => n.toLocaleString("en-US");
const loc = lang => lang === "ar" ? "ar-EG-u-nu-latn" : "en-GB";
export const date = (iso, lang) => new Date(iso + "T12:00").toLocaleDateString(loc(lang), { day: "numeric", month: "long" });
export const month = (iso, lang, size = "long") => new Date(iso + "T12:00").toLocaleDateString(loc(lang), { month: lang === "ar" ? "long" : size });
export const weekday = (iso, lang) => new Date(iso + "T12:00").toLocaleDateString(loc(lang), { weekday: lang === "ar" ? "long" : "short" }).replace(/^يوم /, "");
export const time = (iso, lang) => new Date(iso).toLocaleString(loc(lang), { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
