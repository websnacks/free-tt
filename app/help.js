'use strict';
/* 🧮 Help me (ported from Hometown Heroes): the child works a maths question out in small steps.
 * makeHelp(text) returns null when there is no help for the question, or an object:
 *   key(digit) -> 'done' | true (right) | false (wrong), del(), html(), ans, done.
 * Steps: 'col' (a written sum, column method with carrying/borrowing), 'ask' (one line, □ is the box),
 * 'chips' (a row of boxes, e.g. counting in 5s). Question text: "7 × 8", "12 - 5", "? × 3 = 21", "4 × ? = 20". */
(() => {
  const num = (n) => Number(n).toLocaleString('en-GB');
  const cap1 = (s) => s[0].toUpperCase() + s.slice(1);

  /* ---- the written sum (column method) for + and − ---- */
  function colHelp([a, op, b], { inner = false } = {}) {
    const ans = op === '+' ? a + b : a - b;
    const w = Math.max(String(a).length, String(b).length, String(ans).length);
    const digits = (n) => String(n).padStart(w, ' ').split('').map((c) => (c === ' ' ? null : +c));
    const H = { i: 0, len: String(ans).length, cells: Array(w).fill(null), carry: Array(w).fill(0), top: digits(a), bot: digits(b), now: digits(a),
      struck: Array(w).fill(false), plus10: Array(w).fill(false), tries: 0, tip: '', expr: '', no: false, jolt: false, done: false, carryAt: null };
    const at = (arr, i) => arr[w - 1 - i], setAt = (arr, i, v) => { arr[w - 1 - i] = v; }; // i = column, counted from the right
    const name = (i) => ['ones', 'tens', 'hundreds', 'thousands', 'ten thousands'][i] || 'next column';
    const empty = (i) => at(H.top, i) === null && at(H.bot, i) === null;
    const colSum = (i) => (at(H.top, i) || 0) + (at(H.bot, i) || 0) + at(H.carry, i);
    const expected = () => (op === '+' ? colSum(H.i) % 10 : (at(H.now, H.i) || 0) + (at(H.plus10, H.i) ? 10 : 0) - (at(H.bot, H.i) || 0));
    function prep() { // the tip (and any borrowing) for the column we are on
      const i = H.i, bb = at(H.bot, i) || 0, Nm = cap1(name(i));
      H.tries = 0; H.no = false;
      if (op === '+') {
        H.expr = [at(H.top, i), at(H.bot, i), at(H.carry, i) || null].filter((x) => x !== null).join(' + ');
        H.tip = empty(i) ? `${Nm}: only the carried <b>1</b>. Write <b>1</b>.` : `${Nm}: <b>${H.expr}</b> = ?`;
        return;
      }
      const top = at(H.now, i);
      if (top < bb) { // borrow from the next column (over zeros if needed)
        let j = i + 1; while (at(H.now, j) === 0) { setAt(H.struck, j, true); setAt(H.now, j, 9); j++; }
        setAt(H.struck, j, true); setAt(H.now, j, at(H.now, j) - 1); setAt(H.plus10, i, true);
        H.expr = `${top + 10} − ${bb}`;
        H.tip = `${Nm}: <b>${top} − ${bb}</b> is too small, so borrow from the ${name(i + 1)}. <b>${H.expr}</b> = ?`;
      } else { H.expr = `${top} − ${bb}`; H.tip = `${Nm}: <b>${H.expr}</b> = ?`; }
    }
    function key(d) {
      if (H.done) return true;
      if (H.carryAt !== null) {
        if (d !== 1) { H.no = H.jolt = true; H.tip = `Not quite. The <b>1</b> you carry goes in the small box above the ${name(H.carryAt)}.`; return false; }
        setAt(H.carry, H.carryAt, 1); H.carryAt = null; prep(); H.tip = `Yes! ${H.tip}`; return true;
      }
      const e = expected(), i = H.i;
      if (d !== e) {
        H.tries++; H.no = H.jolt = true;
        const full = op === '+' ? colSum(i) : e;
        H.tip = empty(i) ? 'Not quite. Here you only write the carried <b>1</b>.'
          : H.tries >= 2 ? `<b>${H.expr}</b> = <b>${full}</b>${full !== e ? `: write the <b>${e}</b> here.` : '. Type it in!'}`
          : `Not quite. Count <b>${H.expr}</b> again!`;
        return false;
      }
      setAt(H.cells, i, d); H.no = false;
      const s = op === '+' ? colSum(i) : 0; H.i++;
      if (H.i >= H.len) { H.done = true; H.tip = `Well done! ${num(a)} ${op} ${num(b)} = <b>${num(ans)}</b>. Press ✓ to check it.`; return 'done'; }
      if (s >= 10) { H.carryAt = i + 1; H.tip = `${s} is too big for one box. You wrote the <b>${d}</b>; now write the <b>1</b> in the small box above the ${name(i + 1)}.`; return true; }
      prep(); H.tip = `Yes! ${H.tip}`; return true;
    }
    function html() {
      const hl = (k) => (!H.done && H.carryAt === null && w - 1 - k === H.i ? ' hl' : ''), cell = (x) => (x === null ? '' : x);
      const carryRow = `<span class="carry"></span>${Array.from({ length: w }, (_, k) => `<span class="carry">${op === '+' ? (H.carryAt === w - 1 - k ? '<i class="cbox"></i>' : H.carry[k] ? 1 : '') : (H.struck[k] ? H.now[k] : '')}</span>`).join('')}`;
      const top = `<span></span>${H.top.map((x, k) => `<span class="${hl(k)}${H.struck[k] ? ' struck' : ''}">${H.plus10[k] ? '<sup>1</sup>' : ''}${cell(x)}</span>`).join('')}`;
      const bot = `<span>${op}</span>${H.bot.map((x, k) => `<span class="${hl(k)}">${cell(x)}</span>`).join('')}`;
      const res = `<span></span>${H.cells.map((x, k) => {
        const r = w - 1 - k; if (r >= H.len) return '<span></span>';
        const now = !H.done && H.carryAt === null && r === H.i;
        return `<span class="cell${x !== null ? ' done' : ''}${now ? ' now' : ''}">${x !== null ? x : ''}</span>`;
      }).join('')}`;
      const jolt = H.jolt; H.jolt = false;
      const grid = `<div class="grid${jolt && inner ? ' shake' : ''}" style="grid-template-columns: 26px repeat(${w}, 36px)">${carryRow}${top}${bot}<span class="line"></span>${res}</div>`;
      if (inner) return grid;
      return `<div class="colhelp${jolt ? ' shake' : ''}"><h4>🧮 Write it down ${closeBtn}</h4>${grid}<div class="tip${H.no ? ' no' : ''}">${H.tip}</div></div>`;
    }
    prep();
    return { key, html, ans, get done() { return H.done; }, get tip() { return H.tip; }, get no() { return H.no; } };
  }
  const closeBtn = '<button data-act="helpClose" aria-label="Close the help">✕</button>';

  /* ---- step builders ---- */
  const zeros = (p) => String(p).length - 1, zeroWord = (z) => ['', 'a 0', '00', '000'][z];
  function hDots(a, op, b, say = '') { // small sums: count the dots
    const n = op === '+' ? a + b : a, ans = op === '+' ? a + b : a - b;
    const dots = Array.from({ length: n }, (_, i) => `<i class="${op === '+' ? (i < a ? 'y' : 'b') : i >= a - b ? 'y x' : 'y'}"></i>${i % 10 === 4 ? '<s></s>' : ''}${i % 10 === 9 && i < n - 1 ? '<br>' : ''}`).join('');
    return [{ k: 'ask', say, html: `<div class="hdots">${dots}</div><div class="hq">${a} ${op} ${b} = □</div>`, ans,
      tip: op === '+' ? 'Count all the dots: the yellow ones and the blue ones.' : `${b} dot${b === 1 ? ' is' : 's are'} crossed out. Count the dots that are left.` }];
  }
  const hAdd = (a, op, b, say = '') => ((op === '+' ? a + b : a) <= 20 ? hDots(a, op, b, say) : [{ k: 'col', a, op, b, say }]);
  const jumps = (st, n) => Array.from({ length: n }, (_, i) => st * (i + 1));
  const jumpTips = (vals, st) => vals.map((v, i) => (i ? `${num(vals[i - 1])} + ${num(st)} = ?` : `The first jump is <b>${num(st)}</b>.`));
  function hMul(a, b, say = '') {
    const p10 = (n) => [10, 100, 1000].includes(n), pre = say ? `${say} ` : '';
    if (p10(a) || p10(b)) {
      const [m, p] = p10(b) ? [a, b] : [b, a];
      return [{ k: 'ask', say, html: `<div class="hq">${num(m)} × ${num(p)} = □</div>`, ans: a * b, tip: `Times ${num(p)}: write ${num(m)} and put ${zeroWord(zeros(p))} on the end.` }];
    }
    if (a <= 12 && b <= 12) { // count in jumps
      const easy = [5, 2], [s, n] = easy.includes(b) ? [b, a] : easy.includes(a) ? [a, b] : a >= b ? [a, b] : [b, a], vals = jumps(s, n);
      return [{ k: 'chips', say: `${pre}${a} × ${b}: count in ${s}s, ${n} time${n > 1 ? 's' : ''}.`, vals, labels: vals.map((_, i) => i + 1), all: true, tips: jumpTips(vals, s) }];
    }
    const [big, sm] = a >= b ? [a, b] : [b, a], ds = String(big).split(''), parts = ds.map((d, i) => +d * 10 ** (ds.length - 1 - i)).filter(Boolean);
    const out = parts.map((p, i) => ({ k: 'ask', say: i ? '' : parts.length > 1 ? `${pre}${num(big)} × ${sm}: split ${num(big)} into ${parts.map(num).join(' + ')}.` : say,
      html: `<div class="hq">${num(p)} × ${sm} = □</div>`, ans: p * sm,
      tip: zeros(p) ? `First ${String(p)[0]} × ${sm}, then put ${zeroWord(zeros(p))} on the end.` : `${p} × ${sm}: count in ${p}s, ${sm} times.` }));
    let acc = parts[0] * sm;
    parts.slice(1).forEach((p, i) => { out.push(...hAdd(acc, '+', p * sm, i ? 'And add the next one:' : 'Now add them up:')); acc += p * sm; });
    return out;
  }
  function hDiv(n, b, say = '') {
    if (b === 1 || !Number.isInteger(n / b)) return [];
    const pre = say ? `${say} ` : '';
    if ([10, 100, 1000].includes(b)) return [{ k: 'ask', say, html: `<div class="hq">${num(n)} ÷ ${num(b)} = □</div>`, ans: n / b, tip: `Divide by ${num(b)}: take ${['', 'the last 0', 'the last 00', 'the last 000'][zeros(b)]} off ${num(n)}.` }];
    const j = n / b;
    if (j > 20 && b % 2 === 0) return [{ k: 'ask', say, html: `<div class="hq">Half of ${num(n)} = □</div>`, ans: n / 2, tip: `Half: share ${num(n)} into 2 equal parts.` }, ...hDiv(n / 2, b / 2, `Now ${num(n / 2)} ÷ ${b / 2}.`)];
    const vals = jumps(b, j);
    return [{ k: 'chips', say: `${pre}${num(n)} ÷ ${b}: count in ${b}s until you get to ${num(n)}.`, vals, labels: vals.map((_, i) => i + 1), tips: jumpTips(vals, b) },
      { k: 'ask', html: `<div class="hq">How many jumps? ${num(n)} ÷ ${b} = □</div>`, ans: j, tip: 'Count your jumps: look at the small numbers under the boxes.' }];
  }

  /* ---- question text -> steps ---- */
  function helpSteps(text) {
    const t = String(text).replace(/-/g, '−').replace(/(\d),(\d)/g, '$1$2').replace(/\s+/g, ' ').trim();
    let m;
    if ((m = /^(\d+) \+ (\d+)$/.exec(t))) return hAdd(+m[1], '+', +m[2]);
    if ((m = /^(\d+) − (\d+)$/.exec(t)) && +m[1] >= +m[2]) return hAdd(+m[1], '−', +m[2]);
    if ((m = /^(\d+) × (\d+)$/.exec(t))) return hMul(+m[1], +m[2]);
    if ((m = /^(\d+) ÷ (\d+)$/.exec(t))) return hDiv(+m[1], +m[2]);
    const turn = (a, op, b) => `Turn it around: ${num(a)} ${op} ${num(b)}.`;
    if ((m = /^\? \+ (\d+) = (\d+)$/.exec(t)) || (m = /^(\d+) \+ \? = (\d+)$/.exec(t))) return +m[2] >= +m[1] ? hAdd(+m[2], '−', +m[1], turn(+m[2], '−', +m[1])) : [];
    if ((m = /^(\d+) − \? = (\d+)$/.exec(t))) return +m[1] >= +m[2] ? hAdd(+m[1], '−', +m[2], turn(+m[1], '−', +m[2])) : [];
    if ((m = /^\? − (\d+) = (\d+)$/.exec(t))) return hAdd(+m[2], '+', +m[1], turn(+m[2], '+', +m[1]));
    if ((m = /^\? × (\d+) = (\d+)$/.exec(t)) || (m = /^(\d+) × \? = (\d+)$/.exec(t))) return hDiv(+m[2], +m[1], 'Turn it around.');
    if ((m = /^(\d+) ÷ \? = (\d+)$/.exec(t))) return hDiv(+m[1], +m[2], 'Turn it around.');
    if ((m = /^\? ÷ (\d+) = (\d+)$/.exec(t))) return hMul(+m[2], +m[1], 'Turn it around.');
    return [];
  }

  /* ---- the step-by-step helper ---- */
  function stepHelp(steps) {
    const st = { i: 0, ci: 0, typed: '', tries: 0, tip: '', no: false, jolt: false, done: false, sub: null, ans: null }, res = [];
    const box = (v, now) => `<span class="hbox${now ? ' now' : ' ok'}">${v}</span>`;
    const tipOf = (s) => (s.k === 'chips' ? s.tips[st.ci] : s.tip);
    const want = () => { const s = steps[st.i]; return String(s.k === 'chips' ? s.vals[st.ci] : s.ans); };
    function begin() {
      const s = steps[st.i]; st.ci = 0; st.typed = ''; st.tries = 0; st.no = false;
      st.sub = s.k === 'col' ? colHelp([s.a, s.op, s.b], { inner: true }) : null;
      st.tip = st.sub ? '' : tipOf(s);
    }
    function next(v) {
      res[st.i] = v; st.i++; st.sub = null;
      if (st.i >= steps.length) { st.done = true; st.ans = v; st.tip = `Well done! The answer is <b>${num(v)}</b>. Press ✓ to check it.`; return 'done'; }
      begin(); if (!st.sub) st.tip = `Yes! ${st.tip}`;
      return true;
    }
    function key(d) {
      if (st.done) return true;
      if (st.sub) { const r = st.sub.key(d); return r === 'done' ? next(st.sub.ans) : r; }
      const s = steps[st.i], w = want(), t = st.typed + d;
      if (!w.startsWith(t)) { st.tries++; st.no = st.jolt = true; st.tip = st.tries >= 2 ? `It is <b>${w}</b>. Type it in!` : `Not quite. ${tipOf(s)}`; return false; }
      st.typed = t; st.no = false;
      if (t.length < w.length) return true;
      if (s.k === 'chips' && ++st.ci < s.vals.length) { st.typed = ''; st.tries = 0; st.tip = `Yes! ${tipOf(s)}`; return true; }
      return next(s.k === 'chips' ? (s.res ?? s.vals[s.vals.length - 1]) : +w);
    }
    const del = () => { if (!st.sub) st.typed = st.typed.slice(0, -1); };
    function body(s, i) {
      const done = i < st.i, now = i === st.i && !st.done;
      if (s.k === 'col') return done ? `<div class="hq">${num(s.a)} ${s.op} ${num(s.b)} = ${box(num(res[i]))}</div>` : st.sub.html();
      if (s.k === 'ask') return s.html.replace('□', done ? box(num(res[i])) : box(st.typed, true));
      return `<div class="hchips">${s.vals.map((v, c) => {
        const show = done || c < st.ci, cur = now && c === st.ci;
        if (!show && !cur && !s.all) return '';
        return `<span class="hchip"><span>${show ? box(num(v)) : cur ? box(st.typed, true) : '<span class="hbox"></span>'}</span>${s.labels ? `<small>${s.labels[c]}</small>` : ''}</span>`;
      }).join('')}</div>`;
    }
    function html() {
      const rows = steps.slice(0, st.done ? steps.length : st.i + 1).map((s, i) => `<div class="hst${i < st.i ? ' done' : ''}">${s.say ? `<p>${s.say}</p>` : ''}${body(s, i)}</div>`).join('');
      const jolt = st.jolt; st.jolt = false;
      const tip = st.sub ? st.sub.tip : st.tip, no = st.sub ? st.sub.no : st.no;
      return `<div class="colhelp steps${jolt ? ' shake' : ''}"><h4>🧮 Let's work it out ${closeBtn}</h4>
        <div class="hsteps">${rows}</div><div class="tip${no ? ' no' : ''}">${tip}</div></div>`;
    }
    begin();
    return { key, del, html, get ans() { return st.ans; }, get done() { return st.done; } };
  }

  window.canHelp = (text) => helpSteps(text).length > 0;
  window.makeHelp = (text) => {
    const s = helpSteps(text);
    if (!s.length) return null;
    return s.length === 1 && s[0].k === 'col' && !s[0].say ? colHelp([s[0].a, s[0].op, s[0].b]) : stepHelp(s);
  };
})();
