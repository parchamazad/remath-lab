/* ============================================================
   Remath Lab module 03 — Functions & graphs.
   Pure part (generators, answers, solutions) is defined for
   every environment; the headless checker runs it without DOM
   and recomputes every answer through its own BigInt path.
   The interactive wiring below the guard is browser-only and
   builds on the shared plot layer (MPUI.plot.frame).
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }

  // "mx + b" with a real minus, no "+ −3", and honest constant/linear forms
  function linStr(m, b) {
    if (m === 0) return MP.fmt(b);
    const head = m === 1 ? 'x' : m === -1 ? '−x' : MP.fmt(m) + 'x';
    if (b === 0) return head;
    return head + (b < 0 ? ' − ' + MP.fmt(-b) : ' + ' + MP.fmt(b));
  }

  // True when the answer appears in the text as a standalone number —
  // generators rejection-sample to avoid prompts that give themselves away.
  // (Shared implementation lives in core: MP.standaloneNum.)
  const standaloneNum = function (text, v) { return MP.standaloneNum(text, v); };

  /* Practice 1 — evaluating a linear machine (slopes: negative, fractional) */
  function genFnEval(rng) {
    for (let t = 0; t < 40; t++) {
      let m2 = MP.rangeInt(rng, -6, 6);
      while (m2 === 0) m2 = MP.rangeInt(rng, -6, 6);
      const m = m2 / 2;
      const b = MP.rangeInt(rng, 1, 9);
      const x = MP.rangeInt(rng, 2, 12);
      const answer = m * x + b;
      const prompt = 'If f(x) = ' + n(linStr(m, b)) + ', what is f(' + n(MP.fmt(x)) + ')?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'fn-eval',
        tag: 'evaluating',
        params: { m: m, b: b, x: x },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Substitute: ' + n('f(' + MP.fmt(x) + ') = ' + MP.fmt(m) + ' × ' + MP.fmt(x) + ' + ' + MP.fmt(b) + ' = ' + MP.fmt(m * x) + ' + ' + MP.fmt(b) + ' = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  /* Practice 2 — slope as a rate (the b cancels; slopes may be 0 or negative) */
  function genFnRate(rng) {
    for (let t = 0; t < 40; t++) {
      const m = MP.rangeInt(rng, -6, 6) / 2;
      const b = MP.rangeInt(rng, 1, 9);
      const x1 = MP.rangeInt(rng, 0, 4);
      const dx = MP.rangeInt(rng, 2, 5);
      const answer = m * dx;
      const prompt = 'For f(x) = ' + n(linStr(m, b)) + ', how much does f(x) change when x climbs from ' + n(MP.fmt(x1)) + ' to ' + n(MP.fmt(x1 + dx)) + '?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'fn-rate',
        tag: 'slope as rate',
        params: { m: m, b: b, x1: x1, dx: dx },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Only the slope moves f: the change is ' + n(MP.fmt(m) + ' × ' + MP.fmt(dx) + ' = ' + MP.fmt(answer)) + (answer < 0 ? ', a fall, because the slope is negative.' : m === 0 ? ', so nothing moves: the line is level.' : '.') + '</p>' +
          '<p>The ' + n(MP.fmt(b)) + ' cancels, because it sets the starting height and not the rate.</p>'
      };
    }
  }

  /* Practice 3 — the zero crossing (slope ≠ 1 so the answer is never shown) */
  function genFnRoot(rng) {
    for (let t = 0; t < 40; t++) {
      let m2 = MP.rangeInt(rng, -12, 12);
      while (m2 === 0) m2 = MP.rangeInt(rng, -12, 12);
      const m = m2 / 2;
      const x0 = MP.rangeInt(rng, 1, 12);
      const b = -m * x0;
      const answer = x0;
      const prompt = 'Where does f(x) = ' + n(linStr(m, b)) + ' cross zero?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'fn-root',
        tag: 'zero crossing',
        params: { m: m, b: b },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Solve ' + n('0 = ' + linStr(m, b)) + ': ' + n(linStr(m, 0) + ' = ' + MP.fmt(-b)) + ', so ' + n('x = ' + MP.fmt(-b) + ' ÷ ' + MP.fmtP(m) + ' = ' + MP.fmt(answer)) + '.</p>' +
          '<p>Check it forward: ' + n('f(' + MP.fmt(answer) + ') = ' + MP.fmt(m * answer + b)) + '.</p>'
      };
    }
  }

  /* Practice 4 — rebuilding a machine from its table */
  function genFnTable(rng) {
    for (let t = 0; t < 40; t++) {
      let m2 = MP.rangeInt(rng, -6, 6);
      while (m2 === 0) m2 = MP.rangeInt(rng, -6, 6);
      const m = m2 / 2;
      const c = MP.rangeInt(rng, 1, 9);
      const x = MP.rangeInt(rng, 5, 10);
      const answer = m * x + c;
      const prompt =
        'A straight-line function gives ' + n('f(1) = ' + MP.fmt(m + c)) + ', ' + n('f(2) = ' + MP.fmt(2 * m + c)) + ', ' +
        n('f(3) = ' + MP.fmt(3 * m + c)) + '. What is f(' + n(MP.fmt(x)) + ')?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'fn-table',
        tag: 'from a table',
        params: { m: m, c: c, x: x },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Each step of x adds ' + n(MP.fmt(m)) + ', the slope. Working back to zero: ' + n('f(0) = ' + MP.fmt(c)) + ', so f(x) = ' + n(linStr(m, c)) + '.</p>' +
          '<p>Then f(' + n(MP.fmt(x)) + ') = ' + n(MP.fmt(m * x + c)) + '.</p>'
      };
    }
  }

  /* Practice 5 — a nonlinear machine */
  function genFnNonlin(rng) {
    for (let t = 0; t < 40; t++) {
      const c = MP.rangeInt(rng, -5, 5);
      const x = MP.rangeInt(rng, 2, 9);
      const answer = x * x + c;
      const prompt = 'If f(x) = ' + n('x²' + (c === 0 ? '' : c < 0 ? ' − ' + MP.fmt(-c) : ' + ' + MP.fmt(c))) + ', what is f(' + n(MP.fmt(x)) + ')?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'fn-nonlin',
        tag: 'nonlinear',
        params: { c: c, x: x },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Square first: ' + n(MP.fmt(x) + '² = ' + MP.fmt(x * x)) + '.</p>' +
          '<p>Then ' + (c === 0 ? 'nothing is added, so f(' + n(MP.fmt(x)) + ') = ' + n(MP.fmt(answer)) : n((c < 0 ? '− ' : '+ ') + MP.fmt(Math.abs(c)) + ' gives ' + MP.fmt(answer))) + '.</p>'
      };
    }
  }

  /* Practice 6 — running the machine backwards (the inverse) */
  function genFnInverse(rng) {
    for (let t = 0; t < 40; t++) {
      let m2 = MP.rangeInt(rng, -12, 12);
      while (m2 === 0) m2 = MP.rangeInt(rng, -12, 12);
      const m = m2 / 2;
      const b = MP.rangeInt(rng, 1, 9);
      const x0 = MP.rangeInt(rng, 1, 12);
      const y = m * x0 + b;
      const answer = x0;
      const prompt = 'f(x) = ' + n(linStr(m, b)) + ' gives ' + n(MP.fmt(y)) + ' for which input x?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'fn-inverse',
        tag: 'backwards',
        params: { m: m, b: b, y: y },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Run it backwards: ' + n(MP.fmt(y) + ' − ' + MP.fmt(b) + ' = ' + MP.fmt(y - b)) + ', then ' + n('÷ ' + MP.fmtP(m)) + ' gives ' + n('x = ' + MP.fmt(answer)) + '.</p>' +
          '<p>Check: ' + n('f(' + MP.fmt(answer) + ') = ' + MP.fmt(m * answer + b)) + '.</p>'
      };
    }
  }

  /* Practice 7 — slope from rise and run (negative, zero, fractional) */
  function genFnSlope(rng) {
    for (let t = 0; t < 40; t++) {
      const run = MP.rangeInt(rng, 2, 6);
      const rise = MP.rangeInt(rng, -12, 12);
      const answer = rise / run;
      const move = rise === 0
        ? 'stays level'
        : (rise > 0 ? 'climbs ' + n(MP.fmt(rise)) : 'falls ' + n(MP.fmt(-rise)));
      const prompt = 'A line ' + move + ' across ' + n(MP.fmt(run)) + '. What is its slope?';
      if (standaloneNum(prompt, answer)) continue;
      const ratio = MP.ratioText(rise, run);
      const approx = ratio.indexOf('/') >= 0 ? ' ≈ ' + MP.fmt(Number(answer.toPrecision(3))) : '';
      return {
        kind: 'fn-slope',
        tag: 'slope',
        params: { rise: rise, run: run },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>The slope is the rise per step across: ' + n(MP.fmt(rise) + ' ÷ ' + MP.fmt(run) + ' = ' + ratio + approx) + (rise < 0 ? '. The negative sign means falling.' : rise === 0 ? ', a level line.' : ' up for every one across.') + '</p>'
      };
    }
  }

  /* Practice 8 — fixed points: where f(x) = x */
  function genFnFixed(rng) {
    for (let t = 0; t < 40; t++) {
      let m2 = MP.rangeInt(rng, -4, 6);
      while (m2 === 2) m2 = MP.rangeInt(rng, -4, 6); // m = 1 has no unique fixed point
      const m = m2 / 2;
      const x0 = MP.rangeInt(rng, -3, 6);
      const b = x0 * (1 - m);
      const answer = x0;
      const prompt = 'For the function f(x) = ' + n(linStr(m, b)) + ', at which input does the output equal the input (f(x) = x)?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'fn-fixed',
        tag: 'fixed points',
        params: { m: m, b: b },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Solve ' + n('f(x) = x') + ': ' + n(linStr(m, b) + ' = x') + ' gives ' + n('(' + MP.fmt(m) + ' − 1)x = ' + MP.fmt(-b)) + ', so ' + n('x = ' + MP.fmt(b) + ' ÷ ' + MP.fmtP(1 - m) + ' = ' + MP.fmt(answer)) + '.</p>' +
          '<p>On the graph it is where the line crosses the diagonal y = x. Put a fixed point in, and the same number comes out.</p>'
      };
    }
  }

  /* Placement generators — deliberately different functions from practice */

  function p3Eval(rng) {
    for (let t = 0; t < 40; t++) {
      const c = MP.rangeInt(rng, -9, 9);
      const x = MP.rangeInt(rng, 2, 15);
      const answer = x + c;
      const rule = c < 0 ? 'x − ' + MP.fmt(-c) : 'x + ' + MP.fmt(c);
      const prompt = 'If f(x) = ' + n(rule) + ', what is f(' + n(MP.fmt(x)) + ')?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p3-eval',
        params: { c: c, x: x },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n(MP.fmt(x) + ' ' + (c < 0 ? '− ' : '+ ') + MP.fmt(Math.abs(c)) + ' = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  function p3Slope(rng) {
    for (let t = 0; t < 40; t++) {
      const run = MP.rangeInt(rng, 2, 9);
      const rise = MP.rangeInt(rng, -12, 12);
      const answer = rise / run;
      const move = rise === 0
        ? 'stays level'
        : (rise > 0 ? 'climbs ' + n(MP.fmt(rise)) : 'falls ' + n(MP.fmt(-rise)));
      const prompt = 'A line ' + move + ' across ' + n(MP.fmt(run)) + '. Slope?';
      if (standaloneNum(prompt, answer)) continue;
      const ratio = MP.ratioText(rise, run);
      const approx = ratio.indexOf('/') >= 0 ? ' ≈ ' + MP.fmt(Number(answer.toPrecision(3))) : '';
      return {
        kind: 'p3-slope',
        params: { rise: rise, run: run },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n(MP.fmt(rise) + ' ÷ ' + MP.fmt(run) + ' = ' + ratio + approx) + '.</p>'
      };
    }
  }

  function p3Root(rng) {
    for (let t = 0; t < 40; t++) {
      const m = MP.rangeInt(rng, 2, 9);
      const x0 = MP.rangeInt(rng, 1, 12);
      const c = m * x0;
      const answer = x0;
      const prompt = 'Where does f(x) = ' + n(MP.fmt(m) + 'x − ' + MP.fmt(c)) + ' cross zero?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p3-root',
        params: { m: m, c: c },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n(linStr(m, 0) + ' = ' + MP.fmt(c)) + ', so ' + n('x = ' + MP.fmt(c) + ' ÷ ' + MP.fmtP(m) + ' = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  function p3Table(rng) {
    for (let t = 0; t < 40; t++) {
      let m2 = MP.rangeInt(rng, -6, 6);
      while (m2 === 0) m2 = MP.rangeInt(rng, -6, 6);
      const m = m2 / 2;
      const c = MP.rangeInt(rng, 1, 15);
      const x = MP.rangeInt(rng, 3, 9);
      const answer = m * x + c;
      const prompt = 'A straight-line function gives ' + n('f(1) = ' + MP.fmt(m + c)) + ' and ' + n('f(2) = ' + MP.fmt(2 * m + c)) + '. What is f(' + n(MP.fmt(x)) + ')?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p3-table',
        params: { m: m, c: c, x: x },
        prompt: prompt,
        answer: answer,
        solution: '<p>Each step adds ' + n(MP.fmt(m)) + ': ' + n('f(' + MP.fmt(x) + ') = ' + MP.fmt(m * x + c)) + '.</p>'
      };
    }
  }

  function p3Nonlin(rng) {
    for (let t = 0; t < 40; t++) {
      const c = MP.rangeInt(rng, 1, 9);
      const x = MP.rangeInt(rng, 2, 9);
      const answer = x * x - c;
      const prompt = 'If f(x) = ' + n('x² − ' + MP.fmt(c)) + ', what is f(' + n(MP.fmt(x)) + ')?';
      if (standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p3-nonlin',
        params: { c: c, x: x },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n(MP.fmt(x) + '² = ' + MP.fmt(x * x)) + ', minus ' + n(MP.fmt(c)) + ' gives ' + n(MP.fmt(x * x - c)) + '.</p>'
      };
    }
  }

  MP.register('03', {
    title: 'Functions & graphs',
    placement: true,
    placementGens: [p3Eval, p3Slope, p3Root, p3Table, p3Nonlin],
    exercises: [
      { id: 'fn-eval', gen: genFnEval },
      { id: 'fn-rate', gen: genFnRate },
      { id: 'fn-root', gen: genFnRoot },
      { id: 'fn-table', gen: genFnTable },
      { id: 'fn-nonlin', gen: genFnNonlin },
      { id: 'fn-inverse', gen: genFnInverse },
      { id: 'fn-slope', gen: genFnSlope },
      { id: 'fn-fixed', gen: genFnFixed }
    ]
  });

  /* ============================================================
     INTERACTIVE — browser only
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['03'];

    MPUI.chrome({ moduleId: '03' });

    /* ----- placement + practice (shared engines) ----- */
    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1001,
      pass: 4,
      next: '04'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 301,
      items: mod.exercises
    });

    /* ----- function machine + grapher (shared plot primitives) ----- */
    const canvas = document.getElementById('fn-canvas');
    const rdX = document.getElementById('rd-x');
    const rdFx = document.getElementById('rd-fx');
    const rdRule = document.getElementById('rd-rule');
    const rdM = document.getElementById('rd-m');
    const sliderM = document.getElementById('fn-m');
    const sliderB = document.getElementById('fn-b');
    const valM = document.getElementById('fn-m-val');
    const valB = document.getElementById('fn-b-val');

    const LO = -4, HI = 4;
    const HUMP_R = 3.9;
    const state = { fn: 'line', m: 1.5, b: 2, x: 1 };

    function domainFor() {
      // the hump lives on [0, 1] — its domain, honestly drawn
      return state.fn === 'hump' ? [0, 1] : [LO, HI];
    }
    function ruleStr() {
      if (state.fn === 'square') return 'x²/4';
      if (state.fn === 'abs') return '|x|';
      if (state.fn === 'hump') return MP.fmt(HUMP_R) + '·x(1 − x)';
      return linStr(state.m, state.b);
    }
    function f(x) {
      if (state.fn === 'square') return x * x / 4;
      if (state.fn === 'abs') return Math.abs(x);
      if (state.fn === 'hump') return HUMP_R * x * (1 - x);
      return state.m * x + state.b;
    }
    function fixedPoints() {
      if (state.fn === 'line') {
        if (state.m === 1) return [];
        const x = state.b / (1 - state.m);
        return [x];
      }
      if (state.fn === 'square') return [0, 4];
      if (state.fn === 'hump') return [0, 1 - 1 / HUMP_R];
      return []; // |x|: every non-negative input is fixed — a continuum, not dots
    }

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }

    function draw() {
      const lo = domainFor()[0];
      const hi = domainFor()[1];
      const P = MPUI.plot.frame(canvas, { height: 340, margin: { l: 44, r: 16, t: 14, b: 28 } });
      P.setDomain(lo, hi, lo, hi);
      P.clear();
      P.grid();

      // the axes, a touch darker than the grid
      P.line([{ x: lo, y: 0 }, { x: hi, y: 0 }], { color: css('--line'), width: 1.4 });
      P.line([{ x: 0, y: lo }, { x: 0, y: hi }], { color: css('--line'), width: 1.4 });

      // the diagonal y = x: where a curve meets it, output equals input
      P.line([{ x: lo, y: lo }, { x: hi, y: hi }], { color: css('--ink-faint'), width: 1.2, dash: [6, 5] });

      // the curve: the machine's whole biography
      const pts = [];
      for (let k = 0; k <= 220; k++) {
        const x = lo + (hi - lo) * (k / 220);
        pts.push({ x: x, y: f(x) });
      }
      P.line(pts, { color: css('--ink'), width: 1.8 });

      // fixed points: hollow rings on the diagonal
      fixedPoints().forEach(function (p) {
        if (p < lo - 1e-9 || p > hi + 1e-9) return;
        P.ctx.beginPath();
        P.ctx.arc(P.sx(p), P.sy(p), 6, 0, Math.PI * 2);
        P.ctx.strokeStyle = css('--ink');
        P.ctx.lineWidth = 1.5;
        P.ctx.stroke();
      });

      if (state.fn === 'line') {
        // slope triangle: one across, m up — the unit rate, drawn
        P.line([
          { x: state.x, y: f(state.x) },
          { x: state.x + 1, y: f(state.x) },
          { x: state.x + 1, y: f(state.x + 1) }
        ], { color: css('--ink-soft'), width: 1.4, dash: [5, 4] });
        P.dot(0, state.b, { r: 3.5, color: css('--ink-soft') });
      }

      // the live input: trace and machine output
      P.line([{ x: state.x, y: 0 }, { x: state.x, y: f(state.x) }], { color: css('--ink-soft'), width: 1.4, dash: [4, 4] });
      P.dot(state.x, 0, { r: 3.5, color: css('--ink') });
      const out = f(state.x);
      if (out >= lo && out <= hi) {
        P.dot(state.x, out, { r: 5.5, color: css('--accent'), ring: true });
      } else {
        // beyond the window: a hollow ring on its edge says which way, and that it is not the output itself
        P.ctx.beginPath();
        P.ctx.arc(P.sx(state.x), Math.max(P.m.t + 6, Math.min(P.H - P.m.b - 6, P.sy(out))), 5, 0, Math.PI * 2);
        P.ctx.strokeStyle = css('--accent');
        P.ctx.lineWidth = 2;
        P.ctx.stroke();
      }

      P.aria('Function grapher. The curve shows ' + ruleStr() + ' with the diagonal y = x; a draggable input at x = ' + MP.fmt(state.x) + ' traces up to its output ' + MP.fmt(f(state.x)) + '.');
      canvas.setAttribute('aria-valuemin', String(lo));
      canvas.setAttribute('aria-valuemax', String(hi));
      canvas.setAttribute('aria-valuenow', String(state.x));
      canvas.setAttribute('aria-valuetext', 'x = ' + MP.fmt(state.x) + ', output ' + MP.fmt(f(state.x)));
      return P;
    }

    function readouts() {
      rdX.textContent = MP.fmt(state.x);
      rdFx.textContent = MP.fmt(f(state.x));
      rdRule.textContent = 'f(x) = ' + ruleStr();
      rdM.textContent = state.fn === 'line'
        ? MP.fmt(state.m) + ' per one across'
        : state.fn === 'hump'
          ? MP.fmt(HUMP_R * (1 - 2 * state.x)) + ' at this x'
          : 'only for the line and the hump';
    }

    function fullDraw() { draw(); readouts(); }

    /* drag the input along the x-axis (snap: halves, or 0.05 on the hump) */
    canvas.classList.add('drag-x');
    canvas.setAttribute('tabindex', '0');
    canvas.setAttribute('data-role', 'slider');             // the chart is also the control that moves the input
    canvas.addEventListener('keydown', function (ev) {
      const step = state.fn === 'hump' ? 0.05 : 0.5, lo = domainFor()[0], hi = domainFor()[1];
      const by = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: 4 * step, PageDown: -4 * step }[ev.key];
      const to = ev.key === 'Home' ? lo : ev.key === 'End' ? hi : by === undefined ? null : state.x + by;
      if (to === null) return;
      ev.preventDefault();
      state.x = Math.round(MP.clamp(to, lo, hi) / step) * step;
      state.x = Number(state.x.toFixed(2));
      fullDraw();
    });
    let dragging = false, before = 0;                       // `before`: the input as it was, for a touch that turns out to be a scroll
    function moveInputTo(ev) {
      const rect = canvas.getBoundingClientRect();
      const P = canvas.__plotRef;
      if (!P) return;
      const snap = state.fn === 'hump' ? 20 : 2;
      const x = Math.round(P.ux(ev.clientX - rect.left) * snap) / snap;
      const lo = domainFor()[0];
      const hi = domainFor()[1];
      if (x >= lo && x <= hi && x !== state.x) {
        state.x = x;
        draw();
        rdX.textContent = MP.fmt(state.x);
        rdFx.textContent = MP.fmt(f(state.x));
        rdM.textContent = state.fn === 'hump' ? MP.fmt(HUMP_R * (1 - 2 * state.x)) + ' at this x' : rdM.textContent;
      }
    }
    canvas.addEventListener('pointerdown', function (ev) {
      dragging = true;
      before = state.x;
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      moveInputTo(ev);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (dragging) moveInputTo(ev);
    });
    canvas.addEventListener('pointerup', function () { dragging = false; });
    canvas.addEventListener('pointercancel', function () {
      if (!dragging) return;
      dragging = false;
      state.x = before;
      fullDraw();
    });

    /* controls: rule presets */
    document.querySelectorAll('.opseg [data-fn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.fn = btn.getAttribute('data-fn');
        document.querySelectorAll('.opseg [data-fn]').forEach(function (other) {
          other.setAttribute('aria-pressed', other === btn ? 'true' : 'false');
        });
        const line = state.fn === 'line';
        sliderM.disabled = !line;
        sliderB.disabled = !line;
        if (state.fn === 'hump' && (state.x < 0 || state.x > 1)) state.x = 0.4;
        fullDraw();
      });
    });

    /* controls: slope and intercept */
    sliderM.addEventListener('input', function () {
      state.m = Number(sliderM.value);
      valM.textContent = MP.fmt(state.m);
      fullDraw();
    });
    sliderB.addEventListener('input', function () {
      state.b = Number(sliderB.value);
      valB.textContent = MP.fmt(state.b);
      fullDraw();
    });

    fullDraw();
    MPUI.onResize(fullDraw);
  });
})();
