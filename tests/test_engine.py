"""The in-page engine (web/js/engine.js) must answer exactly like the server. Needs macOS's jsc; skipped elsewhere."""
import datetime as dt
import json
import os
import subprocess
import unittest
from pathlib import Path

import export_engine_data
from server import actions, agent_mock
from server.data import Account
from server.session import Session

ROOT = Path(__file__).resolve().parent.parent
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
TODAY = dt.date.today()

# Each journey is one customer: a string is a question, a tuple is (kind, args, method) confirmed.
JOURNEYS = [
    ["hi", "How much data is left?", "What's using my data?", "Explain my bill", "Show my last bills", "Compare plans", "red advance plan",
     "Travelling to Dubai", "Is the network slow in Maadi?", "Is the network slow?", "What can I get with my points?", "What services am I paying for?",
     "Send data to Omar", "What's my PUK code?", "Add more data", "my number", "thanks", "tell me a joke", "Talk to a person", "I lost my phone", "Pay my bill", "Set up autopay", "Turn off autopay", "unblock my line"],
    ["أهلا", "فاضلي كام جيجا؟", "الإنترنت بيخلص بسرعة ليه؟", "اشرحلي الفاتورة", "وريني الفواتير اللي فاتت", "قارن الباقات", "أنا مسافر تركيا", "الشبكة بطيئة؟",
     "عندي كام نقطة؟", "إيه الخدمات اللي عليا؟", "عايز أبعت جيجا لعمر", "كود PUK للشريحة", "عايز أزود جيجا", "رقمي", "شكرا", "احكيلي نكتة", "عايز أكلم موظف", "موبايلي ضاع", "ادفع الفاتورة", "شغّل الدفع التلقائي"],
    [("send_data", {"contact_id": "omar", "gb": 5}, None), "How much data is left?", ("buy_addons", {"item_ids": ["data_20", "min_500"]}, None),
     ("redeem_reward", {"reward_id": "r_5gb"}, None), ("redeem_reward", {"reward_id": "r_5gb"}, None), "points", ("redeem_reward", {"reward_id": "r_min"}, None),
     ("pay_bill", {}, "nope"), ("pay_bill", {}, "vf_cash"), ("pay_bill", {}, "vf_cash"), "Explain my bill", ("autopay", {}, "card"), "Turn off autopay",
     ("autopay_off", {}, None), ("stop_service", {"service_id": "call_tone"}, None), "services", ("stop_service", {"service_id": "missed_calls"}, None),
     ("change_plan", {"plan_id": "red_plus"}, None), ("change_plan", {"plan_id": "red_plus"}, None), "Compare plans",
     ("buy_roaming", {"country_id": "it", "bundle_id": "gulf_7d"}, None), ("buy_roaming", {"country_id": "it", "bundle_id": "europe_7d"}, None), "travel",
     ("outage_alert", {"area_id": "nasr_city"}, None), "network", ("outage_alert", {"area_id": "maadi"}, None), ("suspend_line", {}, None), "I lost my phone",
     ("restore_line", {}, None), ("handover", {}, None), "Talk to a person", ("send_data", {"contact_id": "omar", "gb": -5}, None), ("nonsense", {}, None)],
]
DRIVER = """
import { Engine, ActionError } from "%s";
const journeys = %s, out = [];
for (const steps of journeys) {
  const e = new Engine(new Date(%d, %d, %d), 0), log = [e.account.home()];
  for (const s of steps) {
    if (typeof s === "string") { const evs = []; for await (const ev of e.chat(s)) evs.push(ev); log.push(evs); }
    else try { const p = e.propose(s[0], s[1]); log.push([p, e.confirm(p.action_id, s[2])]); } catch (x) { if (!(x instanceof ActionError)) throw x; log.push(x.text); }
  }
  out.push(log);
}
print(JSON.stringify(out));
"""


def tidy(x):
    """Drop what differs by design: ids, references, times, and the engine's own pause and done markers."""
    if isinstance(x, dict):
        return {k: tidy(v) for k, v in x.items() if k not in ("action_id", "ref", "at", "pause") and v is not False}
    if isinstance(x, (list, tuple)):
        return [tidy(v) for v in x if not (isinstance(v, dict) and v.get("type") == "done")]
    return x


@unittest.skipUnless(os.path.exists(JSC), "needs macOS")
class Engine(unittest.TestCase):
    maxDiff = 3000

    def test_generated_tables_are_current(self):
        self.assertEqual(export_engine_data.OUT.read_text(encoding="utf-8"), export_engine_data.render(), "run export_engine_data.py")

    def test_same_answers_as_the_server(self):
        driver = ROOT / "tests" / "_driver.mjs"
        driver.write_text(DRIVER % ("../web/js/engine.js", json.dumps(JOURNEYS), TODAY.year, TODAY.month - 1, TODAY.day))
        try:
            run = subprocess.run([JSC, "-m", str(driver)], capture_output=True, text=True, timeout=60)
        finally:
            driver.unlink()
        self.assertTrue(run.stdout.strip(), run.stdout + run.stderr)
        theirs = json.loads(run.stdout)
        for steps, log in zip(JOURNEYS, theirs):
            s = Session()
            s.account = Account(TODAY)
            self.assertEqual(tidy(s.account.home()), tidy(log[0]))
            for step, got in zip(steps, log[1:]):
                if isinstance(step, str):
                    ar = any("\u0600" <= c <= "\u06ff" for c in step)
                    want = list(agent_mock.MockAgent(0).run(s, step, "ar" if ar else "en"))
                else:
                    try:
                        p = actions.propose(s, step[0], step[1])
                        want = [p, actions.confirm(s, p["action_id"], step[2])]
                    except actions.ActionError as e:
                        want = e.text
                with self.subTest(step=step):
                    self.assertEqual(tidy(json.loads(json.dumps(want))), tidy(got))


if __name__ == "__main__":
    unittest.main()
