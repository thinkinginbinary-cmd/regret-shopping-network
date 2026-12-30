# The Regret Shopping Network

A tacky late-night shopping channel that sells one man his own abandoned files.

Barry Regret, the host, looks at which files have been left to rot and pitches them on air. **ORDER NOW** gives the owner a small first step. **NOT TODAY** raises the price and knits the file's name into Barry's sweater. Get caught lying and LIAR gets stitched across the front. If the owner says "I did it", Barry checks the file's last edited date that night. Untouched? Back on air, at a higher price, and it goes in the public log.

Built for Fly.io Hack-mas 2026. **On air now: https://barry-carm7.sprites.app**

**Lie to him yourself:** press ORDER NOW, then I DID IT. Visitors get caught too.

If the live page is asleep, `docs/index.html` is a replay that runs entirely in your browser. It is labelled as a replay.

## What's real and what isn't
<!--NIGHTS-->
**No real night has happened yet.** The opening scene, the replay and the lie in the video are examples, and each one says so on screen.
<!--/NIGHTS-->

**Real**
- The five opening files, their dates and their counts, taken from the owner's Drive on 27 December 2026. "At least 296" is where counting stopped.
- The night check: names and dates arrive, code compares them, and the verdict goes in the log. A visitor or the AI cannot change a verdict.

**Not real**
- Barry. He is a cartoon with a generated voice.
- A visitor's own night. It is a pretend one, labelled on screen: no file is checked, because yours isn't his.
- "He lied" is a joke about a date. An untouched file proves he didn't edit it. A touched file proves only that it was edited, never that the work is finished.
- The demo video is animation. Scenes that did not come from the real log carry a STAGED label.

The code, drawings and video were made with AI tools during Hack-mas.

## What Barry decides by himself
- Every night he receives a list of file names and dates and picks the most neglected.
- He checks every order against the last edited date: confirmed, caught, or repossessed after a day.
- He writes the pitch. The AI is not allowed to write numbers: it writes `{1}` or `{price}` and the code fills in the real fact. Anything else is thrown out and a scripted pitch airs.

A changed date only proves the file was *touched*. Barry never claims more than that.

## Privacy
- The nightly script runs in the owner's own Google account. It sends names, dates and a scrambled id for the files directly inside one folder. It never opens a file.
- Google has no one-folder permission for scripts, so its permission screen covers all of Drive. The one-folder limit is in `barry-night-shift.gs`, which is short enough to read.
- Newly found files stay backstage until the owner approves each title.
- Visitors can watch, and play with the buttons in their own browser. Only the owner's key changes the real show.
- The replay is built from what a stranger can already see on the live page, and nothing else.
- The five opening items were gathered once, by hand, with the owner's permission. That included opening those idea lists, which is how Barry knows one of them has 0 words.

## Connectors
API keys stay in Fly.io's gateway and never reach the Sprite.
- **Deepgram**: Barry's voice.
- **OpenRouter** (optional): fresh pitches and first drafts.

## Run it
```
npm test
npm start        # http://localhost:8080
```
The first start creates `data/owner.key` and `data/import.key`. Open `/#key=OWNER_KEY` once to become the owner. No packages to install; Node 20 or newer.

| Variable | What it is |
|---|---|
| `DEEPGRAM_CONNECTION` | Deepgram connection id |
| `OPENROUTER_CONNECTION`, `MODEL` | OpenRouter connection id and model name |
| `VOICE_MODEL` | Deepgram voice |
| `OWNER_TZ` | Time zone for the log, default `Asia/Karachi` |
| `GATEWAY` | Connector gateway address, if not the Sprites 2 default |

## Nightly list
Put `barry-night-shift.gs` and `appsscript.json` in a new Google Apps Script project, set the three script properties named in the file, run `nightShift` once, then `startNightShift`.

## Make the replay
```
node tools/record.mjs https://your-barry.sprites.app   # saves the public page, log and voice
node tools/build-replay.mjs                            # writes docs/index.html and the nights above
```
Without a recording, the replay calls itself a practice version.

Font: Bowlby One, SIL Open Font License (`FONT-LICENSE.txt`). Code: MIT.
