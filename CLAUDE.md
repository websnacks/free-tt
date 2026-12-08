# Learn & Earn

Simple offline-capable learning apps for children (maths, spelling), built as
Progressive Web Apps (PWAs) and installed on Android tablets/phones via Chrome
"Add to Home screen".

## Rules
- Keep a worklog: append an entry to `worklog.md` after almost every interaction
  (what was done, what was found, next step).
- Apps must work fully offline after first load (service worker + local storage).
- No build step unless clearly needed: plain HTML/CSS/JS.
- The PWA lives in `app/`. Bump `CACHE` in `app/sw.js` and `VERSION` in `app/app.js` on each release.
- Data model must stay mergeable: items carry `updated` and are soft-deleted (`deleted: true`);
  points come only from append-only `events` with unique ids. Never remove/rewrite events.
- Privacy promise (README "Privacy"): no data leaves the device. Any change that sends data anywhere
  (cloud sync, analytics, external fonts/CDNs) must update that section first and be agreed with the user.

## Roadmap
1. (done) v0.1 combined app: profiles, maths, spelling, PIN parent area, rewards, export/import merge.
2. Host on HTTPS (GitHub Pages/Netlify) and install on the phones.
3. Cloud sync (e.g. Supabase/Firebase) so phones sync automatically; needed for "more families".
4. Accounts per family ("households") if other people use it.
5. More content: maths levels per age (fractions, place value), spelling tests per school week.
