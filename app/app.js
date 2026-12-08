'use strict';
/* Learn & Earn: maths + spelling practice with points per child. Offline, data on device.
 *
 * Data model is built for merging between phones: children / word lists / rewards carry
 * `updated` timestamps and are never removed (only flagged `deleted`), and points come from
 * an append-only list of events with unique ids. Merging two phones = union by id. */

const VERSION = '0.2.5';
const KEY = 'learn-earn-v1';
const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🦄', '🐙', '🐵', '🐨', '🦁', '🐧', '🐢', '🚀', '⚽', '🌈', '🐶', '🐱'];
const COLORS = ['#ef6c57', '#4f8df5', '#2bb673', '#f5a623', '#9b59b6', '#e84393', '#00a8a8', '#6c5ce7'];
const LANGS = [['en-GB', 'English (UK)'], ['en-US', 'English (US)'], ['nl-NL', 'Nederlands'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français'], ['es-ES', 'Español']];
const OPS = ['+', '-', '×', '÷'];
const POINTS = { correct: 10, secondTry: 5, streakEvery: 5, streakBonus: 5 };
const TEST_SETS = ['age-7-8', 'age-9-10']; // folders under tests/, each with an index.json

const $app = document.getElementById('app');
const now = () => Date.now();
const uid = () => now().toString(36) + Math.random().toString(36).slice(2, 8);
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const live = (arr) => arr.filter((x) => !x.deleted);
const fmtQ = (q) => String(q).replace('-', '−');
// "7 × 3" -> "7 × 3 = 21"; missing-number "? × 3 = 21" -> "7 × 3 = 21"
const qa = (q, a) => (String(q).includes('?') ? fmtQ(q).replace('?', a) : `${fmtQ(q)} = ${a}`);
const norm = (s) => s.trim().toLowerCase().replace(/\s+/g, ' ');
function hash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

const DEVICE = localStorage.getItem('learn-earn-device') || (() => { const d = uid(); localStorage.setItem('learn-earn-device', d); return d; })();

// ---------- state ----------
function defaultState() {
  return {
    version: 1, pinHash: null, settings: { lang: 'en-GB' }, children: [], rewards: [], events: [],
    wordLists: [{ id: uid(), name: 'Starter words', updated: now(),
      words: ['cat', 'dog', 'house', 'friend | My friend is coming to play.', 'because', 'school', 'water', 'happy'] }],
  };
}
function defaultMaths(age) {
  return age <= 7
    ? { ops: ['+', '-'], max: 20, tables: [2, 5, 10], count: 10 }
    : { ops: ['+', '-', '×', '÷'], max: 100, tables: [2, 3, 4, 5, 6, 7, 8, 9, 10], count: 10 };
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.version) return s; } catch { /* fall through */ }
  return defaultState();
}
let S = load();
function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
function addEvent(e) { S.events.push({ id: uid(), ts: now(), device: DEVICE, ...e }); save(); }
const getChild = (id) => S.children.find((c) => c.id === id && !c.deleted);
// Rewards name the players they're for; older rewards without a list are for everyone.
const rewardsFor = (k) => live(S.rewards).filter((r) => !r.kids || r.kids.includes(k.id)).sort((a, b) => a.cost - b.cost);
const testsFor = (k) => (k.tests || []).map((id) => getTest(id)).filter(Boolean);

function pointsOf(id) {
  let earned = 0, spent = 0;
  for (const e of S.events) {
    if (e.childId !== id) continue;
    if (e.type === 'redeem') spent += e.cost; else earned += e.points || 0;
  }
  return { earned, spent, available: earned - spent };
}

// ---------- ui state ----------
let ui = { view: 'home', childId: null, tab: 'points', edit: null, confirm: null, toast: null, pin: '', pinStage: 'enter', pinFirst: '', pinError: '' };
let session = null;
let toastTimer;
function toast(msg) { ui.toast = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => { ui.toast = null; render(); }, 2500); }
function go(view, extra = {}) { Object.assign(ui, { view, confirm: null }, extra); render(); }

// ---------- speech ----------
let voices = [];
function loadVoices() { voices = speechSynthesis.getVoices(); }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text, rate = 0.9) {
  if (!('speechSynthesis' in window)) return;
  const lang = S.settings.lang;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang; u.rate = rate;
  const v = voices.find((v) => v.lang.replace('_', '-') === lang) || voices.find((v) => v.lang.startsWith(lang.slice(0, 2)));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
function sayWord(rate) {
  const w = session.words[session.i];
  speechSynthesis.cancel();
  speak(w.word, rate);
  if (w.sentence) { speak(w.sentence, rate); speak(w.word, rate); }
}

// ---------- maths ----------
function genMaths(cfg) {
  const op = pick(cfg.ops.length ? cfg.ops : ['+']);
  const max = Math.max(cfg.max, 4);
  const tables = cfg.tables.length ? cfg.tables : [2];
  let a, b, ans;
  if (op === '+') { a = rand(1, max - 1); b = rand(1, max - a); ans = a + b; }
  else if (op === '-') { a = rand(2, max); b = rand(1, a - 1); ans = a - b; }
  else if (op === '×') { const t = pick(tables), n = rand(1, 10); [a, b] = Math.random() < 0.5 ? [t, n] : [n, t]; ans = a * b; }
  else { const t = pick(tables), n = rand(1, 10); a = t * n; b = t; ans = n; }
  return { text: `${a} ${op} ${b}`, ans };
}
function nextMathsQuestion() {
  const cfg = getChild(session.childId).maths;
  let q, tries = 0;
  do { q = genMaths(cfg); } while (session.q && q.text === session.q.text && ++tries < 10);
  Object.assign(session, { q, input: '', feedback: null });
}

// ---------- tests (fixed worksheets in tests/<set>/) ----------
let TESTS = []; // catalogue entries: { id, file, title, kind, warmup, count, timeLimitSec, age, set }
async function loadTests() {
  const sets = await Promise.all(TEST_SETS.map((set) => fetch(`tests/${set}/index.json`)
    .then((r) => (r.ok ? r.json() : null)).catch(() => null)));
  TESTS = sets.flatMap((s, i) => (s ? s.tests.map((t) => ({ warmup: 0, ...t, age: s.age, set: TEST_SETS[i] })) : []));
}
const getTest = (id) => TESTS.find((t) => t.id === id);
// Best finished attempt. Each sitting is its own event; the one that finishes the attempt has final + score.
function bestOf(childId, testId) {
  let best = null;
  for (const e of S.events) if (e.childId === childId && e.testId === testId && e.final && (!best || e.score > best.score)) best = e;
  return best;
}
// Unfinished attempt, kept on this phone only: status per question (null = not done, 'ok', 'wrong', 'skip').
const progKey = (childId, testId) => `${childId}:${testId}`;
function getProgress(childId, testId) { return (S.progress || {})[progKey(childId, testId)]; }
function setProgress(childId, testId, p) {
  S.progress ||= {};
  if (p) S.progress[progKey(childId, testId)] = p; else delete S.progress[progKey(childId, testId)];
  save();
}
function saveTestProgress() {
  const s = session;
  setProgress(s.childId, s.test.id, { status: s.status, elapsed: Math.round((now() - s.started) / 1000), updated: now() });
}
const doneCount = (status) => status.filter((x) => x === 'ok' || x === 'wrong').length;
// Next question: first not-done one after the current, then from the start; skipped ones come back after that.
function nextTestIndex(status, from) {
  const n = status.length, order = Array.from({ length: n }, (_, k) => (from + 1 + k) % n);
  const fresh = order.find((j) => status[j] === null);
  if (fresh !== undefined) return fresh;
  const skipped = order.find((j) => status[j] === 'skip');
  return skipped === undefined ? -1 : skipped;
}
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.max(0, Math.floor(sec % 60))).padStart(2, '0')}`;
let timer = null;
function testRemaining() { return session.test.timeLimitSec - (now() - session.started) / 1000; }
function tick() {
  if (!session || session.app !== 'test') { clearInterval(timer); timer = null; return; }
  if (session.test.timeLimitSec && testRemaining() <= 0) { session.timeUp = true; return finishSession(); }
  // Only touch the clock: a full render would replay the "Correct!" animation every second.
  const el = document.getElementById('clock');
  if (el) { const r = testRemaining(); el.textContent = `⏱ ${mmss(r)}`; el.classList.toggle('late', r < 60); }
}

// ---------- spelling ----------
function parseWords(list) {
  return list.words.map((line) => { const [w, ...s] = line.split('|'); return { word: w.trim(), sentence: s.join('|').trim() }; }).filter((x) => x.word);
}
function spellingWords(child) {
  const seen = new Set();
  return live(S.wordLists).filter((l) => child.spelling.lists.includes(l.id)).flatMap(parseWords)
    .filter((w) => { const k = norm(w.word); if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---------- session flow ----------
function newSession(app, childId, total, extra) {
  session = { app, childId, total, i: 0, answered: 0, correct: 0, points: 0, streak: 0, tries: 0, mistakes: [], feedback: null, ...extra };
}
function scoreCorrect(base) {
  session.correct++; session.streak++;
  let pts = base, bonus = false;
  if (session.streak % POINTS.streakEvery === 0) { pts += POINTS.streakBonus; bonus = true; }
  session.points += pts;
  return `Correct! +${pts}${bonus ? ' 🔥 Streak bonus!' : ''}`;
}
function advance() {
  if (!session) return;
  if (session.app === 'test') {
    const j = nextTestIndex(session.status, session.i);
    if (j < 0) { session.complete = true; return finishSession(); }
    Object.assign(session, { i: j, q: session.list[j], input: '', feedback: null });
    return render();
  }
  session.i++;
  if (session.i >= session.total) return finishSession();
  if (session.app === 'maths') nextMathsQuestion();
  else { session.tries = 0; session.feedback = null; session.tiles = makeTiles(session.words[session.i].word); }
  render();
  if (session.app === 'spelling') sayWord();
}
function finishSession() {
  const s = session;
  let extra = {};
  if (s.app === 'test') {
    const final = !!(s.complete || s.timeUp);
    const seconds = Math.round((now() - s.started) / 1000);
    extra = { testId: s.test.id, testTitle: s.test.title, of: s.total, seconds, final,
      score: s.status.filter((x) => x === 'ok').length, done: doneCount(s.status), skipped: s.status.filter((x) => x === 'skip').length };
    if (final) setProgress(s.childId, s.test.id, null); else saveTestProgress();
  }
  if (s.helped) extra.helped = s.helped;
  if (s.answered > 0) addEvent({ type: 'session', app: s.app, childId: s.childId, correct: s.correct, total: s.answered, points: s.points, mistakes: s.mistakes, ...extra });
  ui.result = { app: s.app, childId: s.childId, correct: s.correct, total: s.answered, points: s.points, mistakes: s.mistakes, timeUp: !!s.timeUp, ...extra };
  session = null;
  clearInterval(timer); timer = null;
  if (updateWaiting) return location.reload();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  go(ui.result.total ? 'result' : 'child');
}

// ---------- views ----------
const bar = (title, left = '', right = '<span></span>') => `<header class="bar">${left || '<span></span>'}<h1>${title}</h1>${right}</header>`;
const backBtn = (view, act = 'go') => `<button class="icon-btn" data-act="${act}" data-view="${view}" aria-label="Back">←</button>`;
const keypad = () => `<div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-act="key" data-k="${n}">${n}</button>`).join('')}
  <button data-act="del" class="alt">⌫</button><button data-act="key" data-k="0">0</button><button data-act="enter" class="ok">✓</button></div>`;
function twoTap(key, label, act, id, cls = 'btn danger small') {
  const armed = ui.confirm === key;
  return `<button class="${cls}${armed ? ' armed' : ''}" data-act="twoTap" data-key="${key}" data-do="${act}" data-id="${id}">${armed ? 'Tap again to confirm' : label}</button>`;
}
function describeEvent(e) {
  const hp = e.helped ? ` · ${e.helped} with 🧮 help` : '';
  if (e.type === 'session' && e.app === 'test') return (e.final
    ? `📝 ${esc(e.testTitle)}: ${e.score}/${e.of} right · ${mmss(e.seconds)}`
    : `📝 ${esc(e.testTitle)} (paused at ${e.done ?? '?'}/${e.of}): ${e.correct}/${e.total} right this time`) + hp;
  if (e.type === 'session') return `${e.app === 'maths' ? '🔢 Maths' : '🔤 Spelling'}: ${e.correct}/${e.total} right${hp}`;
  if (e.type === 'redeem') return `🎁 ${esc(e.rewardName)}`;
  return `✋ ${esc(e.note || 'Bonus')}`;
}
const fmtDate = (ts) => new Date(ts).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const views = {
  home() {
    const kids = live(S.children);
    return bar('⭐ Learn &amp; Earn', '', `<button class="icon-btn" data-act="openParent" aria-label="Parent area">🔒</button>`) +
      (kids.length
        ? `<h2 class="center">Who's playing?</h2><div class="kids">${kids.map((k) => `
            <button class="kid" style="--c:${k.color}" data-act="pickChild" data-id="${k.id}">
              <span class="avatar">${k.avatar}</span><span class="name">${esc(k.name)}</span>
              <span class="pts">⭐ ${pointsOf(k.id).available}</span></button>`).join('')}</div>`
        : `<div class="empty"><div class="avatar">👋</div><p>No players yet.</p><button class="btn primary" data-act="openParent">Grown-up: set up players</button></div>`);
  },

  child() {
    const k = getChild(ui.childId);
    if (!k) { ui.view = 'home'; return views.home(); }
    const p = pointsOf(k.id);
    const rewards = rewardsFor(k);
    const hasWords = spellingWords(k).length > 0;
    return bar(`${k.avatar} ${esc(k.name)}`, backBtn('home')) + `
      <div class="bigpts" style="--c:${k.color}">⭐ ${p.available}<small>points</small></div>
      <div class="modes">
        <button class="mode maths" data-act="startMaths"><span class="m-icon">🔢</span>Maths</button>
        <button class="mode spelling" data-act="startSpelling" ${hasWords ? '' : 'disabled'}><span class="m-icon">🔤</span>Spelling</button>
      </div>
      ${hasWords ? '' : '<p class="muted center">Spelling needs a word list. Ask a grown-up.</p>'}
      ${testsFor(k).length ? `<h3>📝 Tests</h3><div class="tests">${testsFor(k).map((t) => {
        const b = bestOf(k.id, t.id), pr = getProgress(k.id, t.id);
        return `<button class="test-btn" data-act="startTest" data-id="${t.id}">
          <span class="grow"><b>${esc(t.title)}</b><span class="muted small">Age ${esc(t.age)} · ${t.warmup + t.count} questions${t.timeLimitSec ? ` · ⏱ ${t.timeLimitSec / 60} min` : ''}</span></span>
          ${pr ? `<span class="best go">▶ ${doneCount(pr.status)}/${pr.status.length}</span>`
            : b ? `<span class="best ${b.score === b.of ? 'full' : ''}">${b.score === b.of ? '🏆' : '✓'} ${b.score}/${b.of}</span>` : '<span class="best new">New</span>'}</button>`;
      }).join('')}</div>` : ''}
      ${rewards.length ? `<h3>Rewards</h3><ul class="rewards">${rewards.map((r) => {
        const pct = Math.min(100, Math.round((p.available / r.cost) * 100));
        return `<li><div class="rname">${esc(r.name)} <b>${r.cost} ⭐</b></div>
          <div class="progress" style="--c:${k.color}"><i style="width:${Math.max(0, pct)}%"></i></div>
          ${p.available >= r.cost ? '<div class="ready">🎉 You can get this! Ask a grown-up.</div>' : `<div class="muted">${r.cost - p.available} more to go</div>`}</li>`;
      }).join('')}</ul>` : ''}`;
  },

  maths() {
    const s = session, fb = s.feedback, t = s.test;
    const clock = t?.timeLimitSec ? `<span id="clock" class="chip ${testRemaining() < 60 ? 'late' : ''}">⏱ ${mmss(testRemaining())}</span> ` : '';
    const help = t && t.warmup.length && !s.q.warm;
    if (s.help && s.helpQ !== s.q) s.help = null; // a new question closes the help
    const hb = !fb && canHelp(s.q.text);
    return bar(t ? `${doneCount(s.status) + 1} / ${s.total}` : `${s.i + 1} / ${s.total}`, `<button class="icon-btn" data-act="quit" aria-label="Stop">✕</button>`, `<span>${clock}<span class="chip">⭐ ${s.points}</span></span>`) + `
      ${t ? `<p class="test-label">${s.q.warm ? '🪨 Warm-up: fill in the table' : `📝 ${esc(t.title)}`}${s.status.includes('skip') ? ` · <span class="skips">⏭ ${s.status.filter((x) => x === 'skip').length} to come back to</span>` : ''}</p>` : ''}
      <div class="question${s.help ? ' small' : ''}">${s.q.text.includes('?') ? fmtQ(s.q.text) : `${fmtQ(s.q.text)} =`}</div>
      ${fb && !fb.ok ? `<div class="feedback bad">${fb.text}</div>` : ''}
      <div class="answer ${fb ? (fb.ok ? 'ok' : 'bad') : ''}">${esc(s.input) || '&nbsp;'}</div>
      ${hb ? `<button class="btn helpme${s.help ? ' on' : ''}" data-act="help">${s.help ? '🧮 Help is open' : '🧮 Help me'}</button>${s.help ? s.help.html() : ''}` : ''}
      ${!fb ? keypad() + (t ? '<button class="btn wide skip" data-act="skip">Skip ⏭ <span class="muted small">come back to it later</span></button>' : '')
           : fb.ok ? `<div class="feedback ok">${fb.text}</div>`
           : '<button class="btn primary wide" data-act="next">Next →</button>'}
      ${help ? `<details class="helper" ${s.showHelp ? 'open' : ''}><summary data-act="toggleHelp">💡 Stuck? Look at the table</summary>
        <div class="helper-grid">${t.warmup.map((w) => `<span>${esc(qa(w.text, w.ans))}</span>`).join('')}</div></details>` : ''}`;
  },

  spelling() {
    const s = session, w = s.words[s.i], fb = s.feedback;
    return bar(`${s.i + 1} / ${s.total}`, `<button class="icon-btn" data-act="quit" aria-label="Stop">✕</button>`, `<span class="chip">⭐ ${s.points}</span>`) + `
      <div class="listen">
        <button class="btn big" data-act="say">🔊 Hear the word</button>
        <button class="btn" data-act="saySlow">🐢 Slowly</button>
      </div>
      ${fb ? `<div class="feedback ${fb.ok ? 'ok' : 'bad'}">${fb.text}</div>
              ${fb.ok ? '' : `<div class="reveal">${esc(w.word)}</div><button class="btn primary wide" data-act="next">Next →</button>`}`
           : `${s.tries ? '<p class="hint">Not quite, try again!</p>' : '<p class="hint muted">Listen, then tap the letters or type the word.</p>'}
              <div class="tiles">${s.tiles.map((c, i) => `<button type="button" class="tile" data-act="tile" data-i="${i}">${c === ' ' ? '␣' : esc(c)}</button>`).join('')}</div>
              <form data-form="spell" class="spell-form">
                <input id="spellInput" name="answer" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-label="Your spelling">
                <div class="row"><button type="button" class="btn back-btn" data-act="spellDel" aria-label="Delete last letter">⌫</button>
                <button class="btn primary grow">Check ✓</button></div>
              </form>`}`;
  },

  result() {
    const r = ui.result, k = getChild(r.childId);
    const pct = r.final ? r.score / r.of : r.total ? r.correct / r.total : 0;
    return bar('Finished!', '', '<span></span>') + `
      <div class="result">
        <div class="avatar">${pct === 1 ? '🏆' : pct >= 0.7 ? '🎉' : '👍'}</div>
        <h2>${pct === 1 ? 'Perfect' : pct >= 0.7 ? 'Great job' : 'Well done'}, ${esc(k?.name)}!</h2>
        ${r.app === 'test' ? `<p class="test-label">📝 ${esc(r.testTitle)}${r.timeUp ? ' · ⏱ time is up' : ''}</p>
          ${r.final ? `<p class="score">${r.score} out of ${r.of} right · ${mmss(r.seconds)}</p>`
            : `<p class="score">${r.correct} out of ${r.total} right this time</p>
               <p class="muted">Saved: ${r.done} of ${r.of} done${r.skipped ? `, ${r.skipped} skipped` : ''}. Carry on later where you stopped.</p>`}`
          : `<p class="score">${r.correct} out of ${r.total} right</p>`}
        ${r.helped ? `<p class="muted">${r.helped} worked out with 🧮 help</p>` : ''}
        <div class="bigpts" style="--c:${k?.color}">+${r.points} ⭐</div>
        ${r.mistakes.length ? `<h3>Practise these</h3><ul class="mistakes">${r.mistakes.map((m) => `<li>${esc(r.app === 'spelling' ? m.a : qa(m.q, m.a))}</li>`).join('')}</ul>` : ''}
        <button class="btn primary wide" data-act="${{ maths: 'startMaths', spelling: 'startSpelling', test: 'startTest' }[r.app]}" data-id="${r.testId || ''}">${r.app !== 'test' ? 'Play again' : r.final ? 'Try again' : 'Carry on ▶'}</button>
        ${r.app === 'test' && !r.final ? twoTap(`restart:${r.testId}`, '↺ Start this test again', 'restartTest', r.testId, 'btn wide') : ''}
        <button class="btn wide" data-act="go" data-view="child">Done</button>
      </div>`;
  },

  pin() {
    const title = { enter: 'Grown-ups only', create: 'Create a 4-digit PIN', confirm: 'Type the PIN again' }[ui.pinStage];
    return bar('🔒', backBtn('home', 'leaveParent')) + `
      <h2 class="center">${title}</h2>
      ${ui.pinStage === 'create' ? '<p class="muted center">This keeps the settings and rewards away from the kids.</p>' : ''}
      <div class="pin-dots">${[0, 1, 2, 3].map((i) => `<i class="${i < ui.pin.length ? 'on' : ''}"></i>`).join('')}</div>
      <p class="error center">${ui.pinError}</p>
      ${keypad()}`;
  },

  parent() {
    const tabs = [['points', '⭐', 'Points'], ['children', '👧', 'Players'], ['words', '🔤', 'Words'], ['rewards', '🎁', 'Rewards'], ['settings', '⚙️', 'More']];
    return bar('Parent area', '', `<button class="btn small" data-act="leaveParent">Done</button>`) +
      `<nav class="tabs">${tabs.map(([t, i, l]) => `<button class="${ui.tab === t ? 'on' : ''}" data-act="tab" data-tab="${t}"><span class="ti">${i}</span>${l}</button>`).join('')}</nav>
       <section class="panel">${parentTabs[ui.tab]()}</section>`;
  },
};

const parentTabs = {
  points() {
    const kids = live(S.children);
    if (!kids.length) return '<p class="muted">No players yet. Add them under 👧 Players.</p>';
    const events = [...S.events].sort((a, b) => b.ts - a.ts).slice(0, 40);
    return kids.map((k) => {
      const p = pointsOf(k.id), rewards = rewardsFor(k);
      return `<div class="card" style="--c:${k.color}">
        <div class="card-head"><span class="avatar sm">${k.avatar}</span><b>${esc(k.name)}</b><span class="chip big">⭐ ${p.available}</span></div>
        <p class="muted">Earned ${p.earned} · spent ${p.spent}</p>
        ${rewards.length ? `<div class="row wrap">${rewards.map((r) => p.available >= r.cost
          ? twoTap(`redeem:${k.id}:${r.id}`, `Give 🎁 ${esc(r.name)} (−${r.cost})`, 'redeem', `${k.id}:${r.id}`, 'btn small primary')
          : `<button class="btn small" disabled>🎁 ${esc(r.name)} (${r.cost})</button>`).join('')}</div>` : ''}
        <form data-form="bonus" data-id="${k.id}" class="row">
          <input name="points" type="number" placeholder="± pts" required class="narrow">
          <input name="note" placeholder="Reason, e.g. tidy room" maxlength="40">
          <button class="btn small">Add</button>
        </form></div>`;
    }).join('') + `<h3>Recent activity</h3>${events.length ? `<ul class="activity">${events.map((e) => {
      const k = S.children.find((c) => c.id === e.childId);
      const pts = e.type === 'redeem' ? -e.cost : e.points;
      return `<li><span class="avatar sm">${k?.avatar || '?'}</span><div class="grow"><div>${describeEvent(e)}</div>
        <div class="muted small">${esc(k?.name)} · ${fmtDate(e.ts)}</div>
        ${e.mistakes?.length ? `<details><summary>${e.mistakes.length} mistake${e.mistakes.length > 1 ? 's' : ''}</summary>${e.mistakes.map((m) =>
          `<div class="small">${esc(e.app === 'spelling' ? m.a : qa(m.q, m.a))} <span class="muted">(wrote ${esc(m.given)})</span></div>`).join('')}</details>` : ''}</div>
        <b class="${pts < 0 ? 'neg' : 'pos'}">${pts > 0 ? '+' : ''}${pts}</b></li>`;
    }).join('')}</ul>` : '<p class="muted">Nothing yet.</p>'}`;
  },

  children() {
    if (ui.edit === 'new') {
      return `<h3>New player</h3><form data-form="newChild" class="stack">
        <label>Name <input name="name" required maxlength="20" autocomplete="off"></label>
        <label>Age <input name="age" type="number" min="3" max="18" value="8" required class="narrow"></label>
        ${avatarPicker(pick(AVATARS))}${colorPicker(pick(COLORS))}
        <p class="muted small">Maths starts at a level that suits the age. You can change it next; spelling lists are under 🔤 Words.</p>
        <div class="row"><button class="btn primary">Save</button><button type="button" class="btn" data-act="edit" data-id="">Cancel</button></div></form>`;
    }
    if (ui.edit) {
      const k = getChild(ui.edit);
      if (!k) { ui.edit = null; return parentTabs.children(); }
      return `<h3>${k.avatar} ${esc(k.name)}</h3><form data-form="child" data-id="${k.id}" class="stack">
        <label>Name <input name="name" required maxlength="20" value="${esc(k.name)}"></label>
        <label>Age <input name="age" type="number" min="3" max="18" value="${k.age}" class="narrow"></label>
        ${avatarPicker(k.avatar)}${colorPicker(k.color)}
        ${mathsFields(k)}
        <div class="row"><button class="btn primary">Save</button><button type="button" class="btn" data-act="edit" data-id="">Back</button>
        <span class="grow"></span>${twoTap(`delChild:${k.id}`, 'Delete player', 'deleteChild', k.id)}</div></form>`;
    }
    const kids = live(S.children);
    return `${kids.map((k) => `<div class="card row" style="--c:${k.color}"><span class="avatar sm">${k.avatar}</span>
        <div class="grow"><b>${esc(k.name)}</b><div class="muted small">Age ${k.age}</div></div>
        <button class="btn small" data-act="edit" data-id="${k.id}">Edit</button></div>`).join('')}
      <button class="btn primary wide" data-act="edit" data-id="new">+ Add player</button>`;
  },

  words() {
    const lists = live(S.wordLists), kids = live(S.children);
    return `${kids.length ? `<form data-form="spellCounts" class="card stack"><b>Words per round</b>
        <div class="checks">${kids.map((k) => `<label class="check">${k.avatar} ${esc(k.name)} <select name="c_${k.id}">${opt([5, 10, 15, 20, 30], k.spelling.count)}</select></label>`).join('')}</div>
        <div class="row"><button class="btn primary small">Save</button></div></form>` : ''}
      <p class="muted small">One word per line. Add a sentence after a <b>|</b> if you like; it's read out to help, e.g. <i>their | They took their coats.</i></p>
      ${lists.map((l) => `<form data-form="list" data-id="${l.id}" class="card stack">
        <label>List name <input name="name" required maxlength="40" value="${esc(l.name)}"></label>
        <textarea name="words" rows="7" spellcheck="false">${esc(l.words.join('\n'))}</textarea>
        ${kids.length ? `<div class="checks">Use for: ${kids.map((k) => `<label class="check"><input type="checkbox" name="kids" value="${k.id}" ${k.spelling.lists.includes(l.id) ? 'checked' : ''}> ${k.avatar} ${esc(k.name)}</label>`).join('')}</div>` : ''}
        <div class="row"><button class="btn primary small">Save</button><span class="grow"></span>${twoTap(`delList:${l.id}`, 'Delete list', 'deleteList', l.id)}</div>
      </form>`).join('')}
      <button class="btn primary wide" data-act="newList">+ New word list</button>`;
  },

  rewards() {
    const rewards = live(S.rewards).sort((a, b) => a.cost - b.cost), kids = live(S.children);
    const forWho = (r) => (kids.length ? `<div class="checks">For: ${kids.map((k) => `<label class="check"><input type="checkbox" name="kids" value="${k.id}"
        ${r && (!r.kids || r.kids.includes(k.id)) ? 'checked' : ''}> ${k.avatar} ${esc(k.name)}</label>`).join('')}</div>` : '<p class="muted small">Add players first under 👧 Players.</p>');
    return `<p class="muted small">Each reward is for the players you tick. They see how close they are; when they've saved enough, give the reward under ⭐ Points and the points are taken off.</p>
      ${rewards.map((r) => `<form data-form="reward" data-id="${r.id}" class="card stack">
        <div class="row"><input name="name" required maxlength="40" value="${esc(r.name)}" class="grow">
        <input name="cost" type="number" min="1" required value="${r.cost}" class="narrow"> ⭐</div>
        ${forWho(r)}
        <div class="row"><button class="btn small primary">Save</button><span class="grow"></span>${twoTap(`delReward:${r.id}`, 'Delete', 'deleteReward', r.id)}</div></form>`).join('')}
      <h3>Add a reward</h3>
      <form data-form="reward" data-id="" class="card stack">
        <div class="row"><input name="name" required maxlength="40" placeholder="e.g. Ice cream" class="grow">
        <input name="cost" type="number" min="1" required placeholder="pts" class="narrow"> ⭐</div>
        ${forWho(null)}
        <div class="row"><button class="btn primary small">Add</button></div></form>`;
  },

  settings() {
    return `<div class="card stack"><h3>Spelling voice</h3>
        <label>Language <select data-change="lang">${LANGS.map(([v, l]) => `<option value="${v}" ${S.settings.lang === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <button class="btn small" data-act="testVoice">🔊 Test voice</button>
        <p class="muted small">Uses the phone's own text-to-speech. For offline use, make sure the voice is downloaded in Android settings → Text-to-speech.</p></div>
      <div class="card stack"><h3>Share between phones</h3>
        <p class="muted small">Each phone keeps its own copy. To combine them: <b>Export</b> on one phone, send the file to the other (WhatsApp, email, Drive…) and <b>Import</b> it there. Points from both phones are added together and nothing is counted twice. Do it both ways to make both phones the same.</p>
        <div class="row"><button class="btn primary small" data-act="export">⬆️ Export</button>
        <label class="btn small">⬇️ Import<input type="file" accept=".json,application/json" data-change="import" hidden></label></div></div>
      <div class="card stack"><h3>PIN</h3><button class="btn small" data-act="changePin">Change PIN</button></div>
      <p class="muted small center">Learn &amp; Earn v${VERSION} · ${S.events.length} activities stored on this phone</p>`;
  },
};

// Maths settings for one player: random practice + which worksheet tests they get.
function mathsFields(k) {
  const m = k.maths, chosen = k.tests || [], ages = [...new Set(TESTS.map((t) => t.age))];
  return `<fieldset><legend>🎲 Maths practice</legend>
      <p class="muted small">Endless random sums at this level.</p>
      <div class="checks">${OPS.map((o) => `<label class="check"><input type="checkbox" name="ops" value="${o}" ${m.ops.includes(o) ? 'checked' : ''}> ${o}</label>`).join('')}</div>
      <label>+ and − with numbers up to <select name="max">${opt([10, 20, 50, 100, 1000], m.max)}</select></label>
      <div>× and ÷ times tables:</div>
      <div class="checks">${Array.from({ length: 12 }, (_, i) => i + 1).map((n) => `<label class="check"><input type="checkbox" name="tables" value="${n}" ${m.tables.includes(n) ? 'checked' : ''}> ${n}</label>`).join('')}</div>
      <label>Questions per round <select name="count">${opt([5, 10, 15, 20, 30], m.count)}</select></label>
    </fieldset>
    <fieldset><legend>📝 Maths tests</legend>
      <p class="muted small">Fixed 60-question worksheets. The ones you tick show up on ${esc(k.name)}'s screen.</p>
      ${TESTS.length ? ages.map((age) => {
        const list = TESTS.filter((t) => t.age === age), n = list.filter((t) => chosen.includes(t.id)).length;
        return `<details ${n ? 'open' : ''}><summary><b>Age ${esc(age)}</b> <span class="muted">(${n} of ${list.length} chosen)</span></summary>
          <div class="checks col">${list.map((t) => `<label class="check"><input type="checkbox" name="tests" value="${t.id}" ${chosen.includes(t.id) ? 'checked' : ''}> ${esc(t.title)}
            <span class="muted">(${t.warmup + t.count}${t.timeLimitSec ? `, ${t.timeLimitSec / 60} min` : ''})</span></label>`).join('')}</div></details>`;
      }).join('') : '<p class="muted">Tests could not be loaded. Open the app once while online.</p>'}
    </fieldset>`;
}
const opt = (vals, cur) => vals.map((v) => `<option ${v === cur ? 'selected' : ''}>${v}</option>`).join('');
const avatarPicker = (cur) => `<fieldset><legend>Avatar</legend><div class="picker">${AVATARS.map((a) =>
  `<label><input type="radio" name="avatar" value="${a}" ${a === cur ? 'checked' : ''}><span>${a}</span></label>`).join('')}</div></fieldset>`;
const colorPicker = (cur) => `<fieldset><legend>Colour</legend><div class="picker">${COLORS.map((c) =>
  `<label><input type="radio" name="color" value="${c}" ${c === cur ? 'checked' : ''}><span class="swatch" style="background:${c}"></span></label>`).join('')}</div></fieldset>`;

function render() {
  $app.innerHTML = (views[ui.view] || views.home)() + (ui.toast ? `<div class="toast">${esc(ui.toast)}</div>` : '');
  // On phones don't focus: the on-screen keyboard would cover the letter tiles.
  const inp = document.getElementById('spellInput');
  if (inp && !matchMedia('(pointer: coarse)').matches) inp.focus();
}

// Letter tiles: a tile is "used" when the typed text consumes it, so tapping, typing and ⌫ stay in step.
function makeTiles(word) {
  const letters = [...word];
  let t, n = 0;
  do { t = shuffle(letters); } while (letters.length > 1 && t.join('') === word && ++n < 20);
  return t;
}
function syncTiles() {
  const inp = document.getElementById('spellInput');
  if (!inp || !session?.tiles) return;
  const used = new Set();
  for (const ch of inp.value.toLowerCase()) {
    const j = session.tiles.findIndex((t, i) => !used.has(i) && t.toLowerCase() === ch);
    if (j >= 0) used.add(j);
  }
  document.querySelectorAll('.tile').forEach((b, i) => { b.disabled = used.has(i); });
}

// ---------- actions ----------
function pinKey(k) {
  if (ui.pin.length >= 4) return;
  ui.pin += k; ui.pinError = '';
  if (ui.pin.length < 4) return render();
  const pin = ui.pin; ui.pin = '';
  if (ui.pinStage === 'enter') {
    if (hash(pin) === S.pinHash) return go('parent');
    ui.pinError = 'Wrong PIN';
  } else if (ui.pinStage === 'create') {
    ui.pinFirst = pin; ui.pinStage = 'confirm';
  } else if (pin === ui.pinFirst) {
    S.pinHash = hash(pin); save(); toast('PIN saved'); return go('parent');
  } else {
    ui.pinStage = 'create'; ui.pinError = "PINs didn't match. Try again.";
  }
  render();
}
function mathsKey(k) {
  const s = session;
  if (s.feedback) return;
  if (s.help && s.helpQ !== s.q) s.help = null;
  if (s.help && !s.help.done) {
    if (s.help.key(+k) === 'done') s.input = String(s.help.ans);
    return render();
  }
  if (s.input.length < 5) { s.input += k; render(); }
}
function mathsEnter() {
  const s = session;
  if (s.feedback || s.input === '') return;
  s.answered++;
  if (s.app === 'test') { s.status[s.i] = Number(s.input) === s.q.ans ? 'ok' : 'wrong'; saveTestProgress(); }
  if (Number(s.input) === s.q.ans) {
    if (s.help) s.helped = (s.helped || 0) + 1;
    s.feedback = { ok: true, text: scoreCorrect(POINTS.correct).replace('Correct!', s.help ? 'Well worked out!' : 'Correct!') };
    render();
    const cur = s.i;
    setTimeout(() => { if (session === s && s.i === cur) advance(); }, 900);
  } else {
    s.streak = 0;
    s.mistakes.push({ q: s.q.text, a: s.q.ans, given: s.input });
    s.feedback = { ok: false, text: 'Not this time. The answer is:' };
    s.input = String(s.q.ans);
    render();
  }
}

const A = {
  go: (d) => go(d.view),
  pickChild: (d) => go('child', { childId: d.id }),
  openParent: () => go('pin', { pin: '', pinError: '', pinStage: S.pinHash ? 'enter' : 'create' }),
  leaveParent: () => go('home', { edit: null, tab: 'points' }),
  changePin: () => go('pin', { pin: '', pinError: '', pinStage: 'create' }),
  tab: (d) => go('parent', { tab: d.tab, edit: null }),
  edit: (d) => go('parent', { edit: d.id || null }),
  key: (d) => (ui.view === 'pin' ? pinKey(d.k) : mathsKey(d.k)),
  del: () => {
    if (ui.view === 'pin') { ui.pin = ui.pin.slice(0, -1); render(); }
    else if (session.help && !session.help.done) { session.help.del?.(); render(); }
    else if (!session.feedback) { session.input = session.input.slice(0, -1); render(); }
  },
  enter: () => { if (ui.view === 'maths') mathsEnter(); },
  help: () => { const s = session; s.help = s.help ? null : makeHelp(s.q.text); s.helpQ = s.q; render(); },
  helpClose: () => { session.help = null; render(); },
  toggleHelp: () => { session.showHelp = !session.showHelp; render(); },
  startTest: async (d) => {
    const k = getChild(ui.childId), entry = getTest(d.id);
    if (!k || !entry) return;
    let test;
    try { test = await (await fetch(`tests/${entry.set}/${entry.file}`)).json(); } catch { toast('Could not open this test'); return render(); }
    test.warmup ||= [];
    const list = [...test.warmup.map((q) => ({ ...q, warm: true })), ...test.questions];
    let pr = getProgress(k.id, test.id);
    if (pr && pr.status?.length !== list.length) pr = null; // test file changed: start fresh
    const status = pr ? [...pr.status] : list.map(() => null);
    const i = nextTestIndex(status, -1);
    if (i < 0) { setProgress(k.id, test.id, null); return A.startTest(d); }
    newSession('test', k.id, list.length, { test, list, status, i, q: list[i], input: '', started: now() - (pr?.elapsed || 0) * 1000 });
    if (!pr) saveTestProgress();
    clearInterval(timer); timer = test.timeLimitSec ? setInterval(tick, 1000) : null;
    go('maths');
  },
  next: () => advance(),
  skip: () => {
    const s = session;
    if (!s || s.app !== 'test' || s.feedback) return;
    s.status[s.i] = 'skip'; s.streak = 0; saveTestProgress(); advance();
  },
  restartTest: (testId) => { setProgress(ui.childId, testId, null); A.startTest({ id: testId }); },
  quit: () => finishSession(),
  startMaths: () => {
    const k = getChild(ui.childId);
    newSession('maths', k.id, k.maths.count, { q: null });
    nextMathsQuestion();
    go('maths');
  },
  startSpelling: () => {
    const k = getChild(ui.childId);
    const words = shuffle(spellingWords(k)).slice(0, k.spelling.count);
    if (!words.length) return;
    newSession('spelling', k.id, words.length, { words, tiles: makeTiles(words[0].word) });
    go('spelling');
    sayWord();
  },
  tile: (d) => {
    const inp = document.getElementById('spellInput');
    inp.value += session.tiles[Number(d.i)];
    syncTiles();
  },
  spellDel: () => {
    const inp = document.getElementById('spellInput');
    inp.value = inp.value.slice(0, -1);
    syncTiles();
  },
  say: () => sayWord(),
  saySlow: () => sayWord(0.55),
  testVoice: () => speak('Hello! Can you spell, because?'),
  twoTap: (d) => {
    if (ui.confirm !== d.key) { ui.confirm = d.key; return render(); }
    ui.confirm = null; A[d.do](d.id);
  },
  redeem: (ids) => {
    const [childId, rewardId] = ids.split(':');
    const r = S.rewards.find((x) => x.id === rewardId);
    addEvent({ type: 'redeem', childId, rewardId, rewardName: r.name, cost: r.cost });
    toast(`🎁 ${r.name} given`); render();
  },
  deleteChild: (id) => { touch(S.children, id, { deleted: true }); ui.edit = null; save(); render(); },
  deleteList: (id) => { touch(S.wordLists, id, { deleted: true }); save(); render(); },
  deleteReward: (id) => { touch(S.rewards, id, { deleted: true }); save(); render(); },
  newList: () => { S.wordLists.push({ id: uid(), name: 'New list', words: [], updated: now() }); save(); render(); },
  export: async () => {
    const name = `learn-earn-${new Date().toISOString().slice(0, 10)}.json`;
    const json = JSON.stringify({ app: 'learn-earn', exported: now(), device: DEVICE, data: S });
    const file = new File([json], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Learn & Earn data' }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
};
function touch(arr, id, changes) { const x = arr.find((i) => i.id === id); if (x) Object.assign(x, changes, { updated: now() }); return x; }

const F = {
  spell: (fd) => {
    const s = session, w = s.words[s.i];
    const given = String(fd.get('answer') || '');
    if (!given.trim()) return;
    if (norm(given) === norm(w.word)) {
      s.answered++;
      s.feedback = { ok: true, text: scoreCorrect(s.tries === 0 ? POINTS.correct : POINTS.secondTry) };
      render();
      const cur = s.i;
      setTimeout(() => { if (session === s && s.i === cur) advance(); }, 1100);
    } else if (s.tries === 0) {
      s.tries = 1; render(); sayWord();
    } else {
      s.answered++; s.streak = 0;
      s.mistakes.push({ q: w.word, a: w.word, given });
      s.feedback = { ok: false, text: 'The right spelling is:' };
      render();
    }
  },
  newChild: (fd) => {
    const age = Number(fd.get('age')) || 8;
    const k = { id: uid(), name: fd.get('name').trim(), age, avatar: fd.get('avatar') || AVATARS[0], color: fd.get('color') || COLORS[0],
      maths: defaultMaths(age), spelling: { lists: live(S.wordLists).map((l) => l.id), count: 10 }, tests: [], updated: now() };
    S.children.push(k); save(); toast('Player added. Check their maths settings.'); go('parent', { edit: k.id });
  },
  child: (fd, d) => {
    touch(S.children, d.id, {
      name: fd.get('name').trim(), age: Number(fd.get('age')) || 8, avatar: fd.get('avatar'), color: fd.get('color'),
      maths: { ops: fd.getAll('ops'), max: Number(fd.get('max')), tables: fd.getAll('tables').map(Number), count: Number(fd.get('count')) },
      tests: fd.getAll('tests'),
    });
    save(); toast('Saved'); go('parent', { edit: null });
  },
  spellCounts: (fd) => {
    for (const k of live(S.children)) {
      const c = Number(fd.get(`c_${k.id}`));
      if (c && c !== k.spelling.count) touch(S.children, k.id, { spelling: { ...k.spelling, count: c } });
    }
    save(); toast('Saved'); render();
  },
  list: (fd, d) => {
    const words = String(fd.get('words')).split('\n').map((l) => l.trim()).filter(Boolean);
    touch(S.wordLists, d.id, { name: fd.get('name').trim(), words });
    const kids = fd.getAll('kids');
    for (const k of live(S.children)) {
      const has = k.spelling.lists.includes(d.id), want = kids.includes(k.id);
      if (has !== want) touch(S.children, k.id, { spelling: { ...k.spelling, lists: want ? [...k.spelling.lists, d.id] : k.spelling.lists.filter((x) => x !== d.id) } });
    }
    save(); toast(`Saved ${words.length} words`); render();
  },
  reward: (fd, d) => {
    const kids = fd.getAll('kids');
    if (!kids.length) { toast('Tick at least one player'); return render(); }
    const data = { name: fd.get('name').trim(), cost: Math.max(1, Number(fd.get('cost')) || 1), kids };
    if (d.id) touch(S.rewards, d.id, data); else S.rewards.push({ id: uid(), ...data, updated: now() });
    save(); toast('Saved'); render();
  },
  bonus: (fd, d) => {
    const pts = Math.round(Number(fd.get('points')));
    if (!pts) return;
    addEvent({ type: 'adjust', childId: d.id, points: pts, note: fd.get('note').trim() });
    toast(`${pts > 0 ? '+' : ''}${pts} points`); render();
  },
};

function mergeById(mine, theirs) {
  const m = new Map(mine.map((x) => [x.id, x]));
  for (const x of theirs || []) { const cur = m.get(x.id); if (!cur || (x.updated || 0) > (cur.updated || 0)) m.set(x.id, x); }
  return [...m.values()];
}
function importData(obj) {
  const d = obj?.data;
  if (obj?.app !== 'learn-earn' || !d) throw new Error('Not a Learn & Earn file');
  const known = new Set(S.events.map((e) => e.id));
  const fresh = (d.events || []).filter((e) => !known.has(e.id));
  S.children = mergeById(S.children, d.children);
  S.wordLists = mergeById(S.wordLists, d.wordLists);
  S.rewards = mergeById(S.rewards, d.rewards);
  S.events = [...S.events, ...fresh];
  if (!S.pinHash) S.pinHash = d.pinHash;
  save();
  return fresh.length;
}

const C = {
  lang: (el) => { S.settings.lang = el.value; save(); },
  import: async (el) => {
    const file = el.files[0];
    if (!file) return;
    try { const n = importData(JSON.parse(await file.text())); toast(`Imported: ${n} new activities`); }
    catch (e) { toast(`Import failed: ${e.message}`); }
    render();
  },
};

// ---------- wiring ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.dataset.act !== 'twoTap') ui.confirm = null;
  A[el.dataset.act]?.(el.dataset, el);
});
document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  ui.confirm = null;
  F[form.dataset.form]?.(new FormData(form), form.dataset);
});
document.addEventListener('input', (e) => { if (e.target.id === 'spellInput') syncTiles(); });
document.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el) C[el.dataset.change]?.(el); });
document.addEventListener('keydown', (e) => {
  if (ui.view !== 'maths' && ui.view !== 'pin') return;
  if (/^[0-9]$/.test(e.key)) A.key({ k: e.key });
  else if (e.key === 'Backspace') A.del();
  else if (e.key === 'h' && ui.view === 'maths' && session && !session.feedback && canHelp(session.q.text)) A.help();
  else if (e.key === 'Enter') (session?.feedback && !session.feedback.ok ? A.next() : A.enter());
});

// A new version takes over as soon as it's downloaded; reload then, but never in the middle of a round.
let updateWaiting = false;
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js');
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // first install, page is already current
    if (session) updateWaiting = true; else location.reload();
  });
}
navigator.storage?.persist?.();
render();
loadTests().then(render);
