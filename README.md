# Learn & Earn

Live app: https://websnacks.github.io/learn-and-earn-public/

Maths + spelling practice for kids, as an offline Progressive Web App (PWA) for Android phones.

- Several children per phone, each with their own points, avatar and difficulty settings.
- Parent area behind a 4-digit PIN, one tab per subject:
  - 👧 Players: name, age, avatar, colour, maths practice settings (+ − × ÷, number range,
    times tables, round length) and which worksheet tests they get.
  - 🔤 Words: spelling word lists (optional example sentence after `|`), which players use each list,
    words per round.
  - 🎁 Rewards: each reward is for the players you tick (older rewards start ticked for everyone).
  - Bonus points, all activity and mistakes.
- Times-table tests: fixed 60-question worksheets (age 7-8: tables 2, 5, 10; age 9-10: 3 times table).
  A grown-up ticks which tests a child can do (👧 Players → Edit → Maths tests). The child works through them;
  practice sheets start with an in-order warm-up table that stays available as a "Stuck?" helper,
  Check/Baseline sheets have a 5-minute timer. Best score per test is shown.
- 🧮 Help me on every maths question (practice and tests): the child works it out in small steps
  with the keypad: counting dots for small sums, a written sum (column method, carrying and borrowing)
  for bigger + and −, counting in jumps for × and ÷, turning missing-number sums around.
  Answers found with help score as normal and are counted as "with 🧮 help" for the grown-up.
- Spelling words are read aloud by the phone's text-to-speech.
- Works offline after the first load.
- Multiple phones: Export on one phone, send the file, Import on the other. Merging is safe:
  nothing is counted twice.

## Privacy: your data stays on your device
- **No data is collected or sent anywhere.** There is no server, no account, no tracking,
  no analytics and no ads.
- **Everything is stored only on the device itself** (in the browser's local storage): children's
  names, points, word lists, rewards, activity and the PIN.
- Nothing leaves the device unless you choose to **Export** a file and share it yourself.
- Removing the app or clearing Chrome's site data deletes everything on that device.
- The app files are hosted on GitHub Pages. As with any website, GitHub may log standard
  visit information when the app is downloaded or updated (see GitHub's privacy statement);
  the app itself never sends your data there.
- Spelling words are read aloud by the device's own text-to-speech. Download the voice in
  Android settings so this also works offline.

## Points
| Action | Points |
|---|---|
| Correct answer (maths, or spelling on 1st try) | 10 |
| Spelling right on 2nd try | 5 |
| Every 5 in a row | +5 bonus |
| Reward given | − reward cost |
| Parent bonus / correction | ± any |

## Run locally (PC)
```
cd app
python -m http.server 8765
```
Open http://localhost:8765 (service worker works on localhost).

## Get it on the phones
Hosted on GitHub Pages: every push to `main` that touches `app/` redeploys it (`.github/workflows/pages.yml`).
Then in Chrome on the phone: open the URL → menu ⋮ → **Add to Home screen / Install app**.
After that it works offline.

## Structure
```
app/            the PWA (deploy this folder)
  index.html    shell
  app.js        all logic (views, maths/spelling, parent area, merge)
  help.js       🧮 Help me: step-by-step maths helper (shared design with Hometown Heroes)
  style.css
  sw.js         offline cache (bump CACHE name when releasing; lists every test file)
  tests/<set>/  test worksheets: index.json + one JSON per test
                {id, title, kind, timeLimitSec, warmup: [{text, ans}], questions: [{text, ans}]}
                missing-number questions use "?" for the gap, e.g. "? × 3 = 21"
  manifest.webmanifest, icons/
```
