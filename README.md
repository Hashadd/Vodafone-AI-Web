# Vodafone AI on the web (Vodafone Egypt)

A chat home screen where Vodafone AI answers with interactive cards built from the Vodafone design system, in English and Egyptian Arabic.

**All account data, plan names, prices and bills are invented samples.** Nothing is charged or changed.

## Run

On a Mac, double-click `Start AVA.command`. Or, in a terminal:

```
.venv/bin/python -m server.app
```

Then open http://localhost:8040. On a new machine, first run `python3 -m venv .venv && .venv/bin/pip install -r requirements.txt`.
Reloading the page starts again with a fresh sample account.

## Published version

https://hashadd.github.io/Vodafone-AI-Web/ is this repository served by GitHub Pages, updated on every push to `main`. Pages can't run `server/`, so there the page gives the scripted answers itself, from `web/js/engine.js`. Live Claude and the Vodafone fonts only work on your own computer. To see that mode locally, open http://localhost:8040/?static.

After changing `server/data.py` or the tables in `server/agent_mock.py`, run `python3 export_engine_data.py`. The tests check that both give the same answers.

## What you can ask

Data left, what uses it, add-ons, sending data to family, points and rewards, current bill, past bills, paying, Autopay, extra services, plans, roaming, network, SIM and PUK, lost phone, talking to a person. Each works in English and Arabic.

## Scripted or live answers

- **Scripted** (default with no sign-in): keyword matching, no network. Good for a fixed demo.
- **Live Claude**: used automatically when a sign-in or key is found.
  `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`

Force one with `--agent scripted` or `--agent claude`. `AVA_MODEL` and `AVA_EFFORT` change the model (`claude-opus-5-6`) and effort (`low`).
Live mode has been tested against a stand-in API only, not real Claude.

## How it fits together

| Part | File |
|---|---|
| Sample account, plans, prices | `server/data.py` (replace with real systems) |
| Card catalogue | `server/cards.py`, `web/js/cards.js` |
| Actions and confirmation rules | `server/actions.py` |
| Live agent, its instructions and tools | `server/agent_claude.py` |
| Scripted agent | `server/agent_mock.py`, and `web/js/engine.js` for the published version |
| Design tokens from Figma | `web/css/tokens.css` |
| English and Arabic text | `web/js/i18n.js` |

The rules it keeps: the model picks a card, the server fills in every figure on it; the model can propose an action, only the customer's tap completes it; the server sets the price.

## Differences from Figma

Compared side by side with `bill summary card`, `addOnCard`, `flexQuotaCard`, `usageGraphs`, `receipt` and `slideToConfirm`.

- The home summaries, success card, and the usage, plan comparison, roaming, network, services, send data, SIM and confirmation cards are new compositions made from the system's tokens and parts. They need a design review; Figma has no exact component for them.
- The gauge turns amber when data will run out early. Figma shows it in green only.
- The usage chart stacks three data-viz colours chosen to stay distinct for colour-blind customers. Figma's version has one colour.
- The bill card shows its breakdown directly.
- Home shortcuts follow `iconActionPill`, with a glass illustration in place of its outline icon. The points card borrows the blue band from `voucherPointsCard` but not its layout. Illustrations come from the Vodafone Asset Library (`web/assets/art`).

- `chatBubble` is specified for a red background. On this light screen the customer's bubble uses `static/tertiary` and Vodafone AI's text has no bubble.
- Chat text uses a taller line height than the Body/16 token, for reading several lines.
- Figma's "Vodafone VF" isn't installed here, so the static Vodafone fonts are used. They are read from this Mac's font folder and are not in the project.

## Test

`.venv/bin/python -m unittest discover -s tests -t .`

## The version inside the app

The Ana Vodafone app has its own copy (`vodafone-ai/` in that project), with a close button, haptics, voice and the app's sample customer. `web/index.html`, `web/css/` and `web/js/app.js` are the same in both apart from file paths (relative here), so carry changes to those across. `web/js/engine.js`, `web/js/dom.js`, `web/js/cards.js`, `web/js/i18n.js` and `server/` differ on purpose.
