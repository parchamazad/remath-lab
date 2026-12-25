/* ============================================================
   Remath Lab module 01 — Numbers & the number line.
   Pure part (generators, answers, solutions) is defined for
   every environment; the headless checker runs it without DOM.
   The interactive wiring below the guard is browser-only.
   Every problem carries a `kind`; the checker recomputes each
   answer through its own BigInt/rational implementations.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  // Wrap a preformatted string in a mono span for prompt/solution HTML.
  function n(s) { return '<span class="num">' + s + '</span>'; }

  /* Practice exercise 1 — order of operations: a + b × c (sometimes a − b × c) */
  function genTwoStep(rng) {
    const a = MP.rangeInt(rng, 2, 15);
    const b = MP.rangeInt(rng, 3, 12);
    const c = MP.rangeInt(rng, 3, 9);
    const sub = rng() < 0.5;
    const partial = MP.applyOp('*', b, c);
    const answer = MP.applyOp(sub ? '-' : '+', a, partial);
    const prompt = 'Compute ' + n(MP.fmt(a) + ' ' + (sub ? '−' : '+') + ' ' + MP.fmt(b) + ' × ' + MP.fmt(c)) + '.';
    if (MP.standaloneNum(prompt, answer)) return genTwoStep(rng);
    return {
      kind: 'two-step',
      tag: 'order of operations',
      params: { a: a, b: b, c: c, sub: sub },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>Multiplication binds tighter: ' + n(MP.fmt(b) + ' × ' + MP.fmt(c) + ' = ' + MP.fmt(partial)) + '.</p>' +
        '<p>Then the ' + (sub ? 'subtraction' : 'addition') + ': ' + n(MP.fmt(a) + ' ' + (sub ? '−' : '+') + ' ' + MP.fmt(partial) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice exercise 2 — subtracting a negative: a − (−b) */
  function genNegSub(rng) {
    const a = MP.rangeInt(rng, 2, 30);
    const b = MP.rangeInt(rng, 2, 15);
    const answer = MP.applyOp('-', a, -b);
    return {
      kind: 'neg-sub',
      tag: 'negatives',
      params: { a: a, b: b },
      prompt: 'Compute ' + n(MP.fmt(a) + ' − (' + MP.fmt(-b) + ')') + '.',
      answer: answer,
      solution:
        '<p>Subtraction is addition of the negation: ' + n(MP.fmt(a) + ' − (' + MP.fmt(-b) + ') = ' + MP.fmt(a) + ' + ' + MP.fmt(b)) + '.</p>' +
        '<p>Two turns cancel: ' + n(MP.fmt(a) + ' + ' + MP.fmt(b) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice exercise 3 — sign of a product, three variants */
  function genNegProd(rng) {
    const a = MP.rangeInt(rng, 3, 12);
    const b = MP.rangeInt(rng, 3, 12);
    const variant = MP.rangeInt(rng, 0, 2);
    let exprText, answer, why;
    if (variant === 0) {
      answer = MP.applyOp('*', -a, -b);
      exprText = MP.fmtP(-a) + ' × ' + MP.fmtP(-b);
      why = 'Two direction flips cancel: negative × negative = positive.';
    } else if (variant === 1) {
      answer = MP.applyOp('*', -a, b);
      exprText = MP.fmtP(-a) + ' × ' + MP.fmt(b);
      why = 'One flip: negative × positive = negative.';
    } else {
      answer = MP.applyOp('*', a, -b);
      exprText = MP.fmt(a) + ' × ' + MP.fmtP(-b);
      why = 'One flip: positive × negative = negative.';
    }
    return {
      kind: 'neg-prod',
      tag: 'signs',
      params: { a: a, b: b, variant: variant },
      prompt: 'Compute ' + n(exprText) + '.',
      answer: answer,
      solution:
        '<p>' + why + ' Magnitude first: ' + n(MP.fmt(a) + ' × ' + MP.fmt(b) + ' = ' + MP.fmt(MP.applyOp('*', a, b))) + '.</p>' +
        '<p>So ' + n(exprText + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice exercise 4 — the jump that reaches the target: k such that x + k = t */
  function genTarget(rng) {
    const x = MP.rangeInt(rng, -15, 5);
    const t = MP.rangeInt(rng, 3, 20);
    const answer = MP.applyOp('-', t, x);
    const prompt =
      'You stand at ' + n(MP.fmt(x)) + ' and want to reach ' + n(MP.fmt(t)) + ' in one jump. ' +
      'What jump size ' + n('k') + ' makes ' + n(MP.fmtP(x) + ' + k = ' + MP.fmt(t)) + ' true? (A negative k walks backward.)';
    if (MP.standaloneNum(prompt, answer)) return genTarget(rng);
    return {
      kind: 'target',
      tag: 'number line',
      params: { x: x, t: t },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>The jump is the distance with its direction: ' + n('k = ' + MP.fmt(t) + ' − ' + MP.fmtP(x)) + '.</p>' +
        '<p>Check it forward: ' + n(MP.fmtP(x) + ' + ' + MP.fmtP(answer) + ' = ' + MP.fmt(MP.applyOp('+', x, answer))) + ', the target.</p>'
    };
  }

  /* Practice exercise 5 — absolute value as distance */
  function genDistance(rng) {
    const a = MP.rangeInt(rng, -20, 20);
    let b = MP.rangeInt(rng, -20, 20);
    if (b === a) b = (b + 7 > 20) ? b - 7 : b + 7;
    const answer = Math.abs(MP.applyOp('-', a, b));
    const prompt = 'How far apart are ' + n(MP.fmt(a)) + ' and ' + n(MP.fmt(b)) + ' on the number line?';
    if (MP.standaloneNum(prompt, answer)) return genDistance(rng);
    return {
      kind: 'distance',
      tag: 'absolute value',
      params: { a: a, b: b },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>Distance ignores direction: ' + n('|' + MP.fmtP(a) + ' − ' + MP.fmtP(b) + '| = |' + MP.fmtP(b) + ' − ' + MP.fmtP(a) + '|') + '.</p>' +
        '<p>Either way the gap is ' + n('|' + MP.fmt(MP.applyOp('-', a, b)) + '| = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  /* Practice exercise 6 — scientific notation */
  function genMagnitude(rng) {
    const M = MP.rangeInt(rng, 11, 99);
    const dp = 1;
    const e = MP.rangeInt(rng, -2, 4);
    const m = M / Math.pow(10, dp);
    const answer = m * Math.pow(10, e);
    const prompt = 'Compute ' + n(MP.fmt(m) + ' × 10<sup>' + MP.fmt(e) + '</sup>') + '.';
    if (MP.standaloneNum(prompt, answer)) return genMagnitude(rng);
    return {
      kind: 'magnitude',
      tag: 'orders of magnitude',
      params: { M: M, dp: dp, e: e },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>The exponent counts place shifts: ' + n(MP.fmt(m) + ' × 10<sup>' + MP.fmt(e) + '</sup> = ' + MP.fmt(answer)) + '.</p>' +
        (e >= 0
          ? '<p>Move the point ' + (e === 1 ? 'one place' : MP.fmt(e) + ' places') + ' to the right.</p>'
          : '<p>A negative exponent moves the point ' + (e === -1 ? 'one place' : MP.fmt(-e) + ' places') + ' to the left.</p>')
    };
  }

  /* Practice exercise 7 — decimal arithmetic */
  function genDecimal(rng) {
    const dp = rng() < 0.5 ? 1 : 2;
    const lo = dp === 1 ? 1 : 10;
    const hi = dp === 1 ? 9 : 90;
    const a = MP.rangeInt(rng, lo, hi);
    const b = MP.rangeInt(rng, lo, hi);
    const x = a / Math.pow(10, dp);
    const y = b / Math.pow(10, dp);
    const answer = MP.applyOp('+', x, y);
    return {
      kind: 'decimal',
      tag: 'decimals',
      params: { a: a, b: b, dp: dp },
      prompt: 'Compute ' + n(MP.fmt(x) + ' + ' + MP.fmt(y)) + '.',
      answer: answer,
      tol: 1e-9,
      solution:
        '<p>Line up the points and add: ' + n(MP.fmt(x) + ' + ' + MP.fmt(y) + ' = ' + MP.fmt(answer)) + '.</p>' +
        '<p>Computers store most decimals approximately (see the read section). What you see here is the stored value, rounded for display.</p>'
    };
  }

  /* Placement generators — deliberately different functions from practice */

  function pGenOrder(rng) {
    const d = MP.rangeInt(rng, 2, 15);
    const a = MP.rangeInt(rng, 2, 15);
    const b = MP.rangeInt(rng, 3, 9);
    const c = MP.rangeInt(rng, 2, 7);
    const partial = MP.applyOp('*', b, c);
    const sum = MP.applyOp('+', d, a);
    const answer = MP.applyOp('-', sum, partial);
    const prompt = 'Compute ' + n(MP.fmt(d) + ' + ' + MP.fmt(a) + ' − ' + MP.fmt(b) + ' × ' + MP.fmt(c)) + '.';
    if (MP.standaloneNum(prompt, answer)) return pGenOrder(rng);
    return {
      kind: 'p-order',
      params: { d: d, a: a, b: b, c: c },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>Multiplication first: ' + n(MP.fmt(b) + ' × ' + MP.fmt(c) + ' = ' + MP.fmt(partial)) + '.</p>' +
        '<p>Then left to right: ' + n(MP.fmt(d) + ' + ' + MP.fmt(a) + ' = ' + MP.fmt(sum)) + ', so ' + n(MP.fmt(sum) + ' − ' + MP.fmt(partial) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function pGenChain(rng) {
    const a = MP.rangeInt(rng, 2, 9);
    const b = MP.rangeInt(rng, 2, 12);
    const c = MP.rangeInt(rng, 2, 9);
    const mid = MP.applyOp('+', -a, b);
    const answer = MP.applyOp('-', mid, c);
    const prompt = 'Compute ' + n('(' + MP.fmt(-a) + ') + ' + MP.fmt(b) + ' − ' + MP.fmt(c)) + '.';
    if (MP.standaloneNum(prompt, answer)) return pGenChain(rng);
    return {
      kind: 'p-chain',
      params: { a: a, b: b, c: c },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>Left to right: ' + n('(' + MP.fmt(-a) + ') + ' + MP.fmt(b) + ' = ' + MP.fmtP(mid)) + '.</p>' +
        '<p>Then ' + n(MP.fmtP(mid) + ' − ' + MP.fmt(c) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function pGenFlip(rng) {
    const k = MP.rangeInt(rng, 2, 9);
    const b = MP.rangeInt(rng, 2, 9);
    const a = k * b;
    const answer = MP.applyOp('/', -a, b);
    return {
      kind: 'p-flip',
      params: { k: k, b: b },
      prompt: 'Compute ' + n('(' + MP.fmt(-a) + ') ÷ ' + MP.fmt(b)) + '.',
      answer: answer,
      solution:
        '<p>Sign first: negative ÷ positive = negative.</p>' +
        '<p>Magnitude: ' + n(MP.fmt(a) + ' ÷ ' + MP.fmt(b) + ' = ' + MP.fmt(k)) + ', so ' + n('(' + MP.fmt(-a) + ') ÷ ' + MP.fmt(b) + ' = ' + MP.fmt(answer)) + '.</p>'
    };
  }

  function pGenDist(rng) {
    const a = MP.rangeInt(rng, 2, 15);
    const b = MP.rangeInt(rng, 2, 15);
    const answer = MP.applyOp('+', a, b);
    return {
      kind: 'p-dist',
      params: { a: a, b: b },
      prompt: 'How far is ' + n(MP.fmt(-a)) + ' from ' + n(MP.fmt(b)) + '?',
      answer: answer,
      solution:
        '<p>Distance ignores direction: ' + n('|' + MP.fmt(-a) + ' − ' + MP.fmt(b) + '| = |' + MP.fmt(-(a + b)) + '|') + '.</p>' +
        '<p>The gap from ' + n(MP.fmt(-a)) + ' up to ' + n(MP.fmt(b)) + ' is ' + n(MP.fmt(answer)) + '.</p>'
    };
  }

  function pGenMag(rng) {
    const M1 = MP.rangeInt(rng, 2, 9);
    const e1 = MP.rangeInt(rng, 1, 3);
    const M0 = MP.rangeInt(rng, 1, 9);
    const e0 = MP.rangeInt(rng, 0, e1 - 1);
    const big = M1 * Math.pow(10, e1);
    const small = M0 * Math.pow(10, e0);
    const answer = MP.applyOp('+', big, small);
    return {
      kind: 'p-mag',
      params: { M1: M1, e1: e1, M0: M0, e0: e0 },
      prompt: 'Compute ' + n(MP.fmt(M1) + ' × 10<sup>' + MP.fmt(e1) + '</sup> + ' + MP.fmt(M0) + ' × 10<sup>' + MP.fmt(e0) + '</sup>') + '.',
      answer: answer,
      solution:
        '<p>Powers of ten are place values: ' + n(MP.fmt(big) + ' + ' + MP.fmt(small)) + '.</p>' +
        '<p>Add: ' + n(MP.fmt(answer)) + '.</p>'
    };
  }

  MP.register('01', {
    title: 'Numbers & the number line',
    placement: true,
    placementGens: [pGenOrder, pGenChain, pGenFlip, pGenDist, pGenMag],
    exercises: [
      { id: 'two-step', gen: genTwoStep },
      { id: 'neg-sub', gen: genNegSub },
      { id: 'neg-prod', gen: genNegProd },
      { id: 'target', gen: genTarget },
      { id: 'distance', gen: genDistance },
      { id: 'magnitude', gen: genMagnitude },
      { id: 'decimal', gen: genDecimal }
    ]
  });

  /* ============================================================
     INTERACTIVE — browser only
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['01'];

    MPUI.chrome({ moduleId: '01' });

    /* ----- placement + practice (shared engines) ----- */
    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 901,
      pass: 4,
      next: '02'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 101,
      items: mod.exercises
    });

    /* ----- number-line playground (built on the shared plot layer) ----- */
    const canvas = document.getElementById('nl-canvas');
    const ledgerEl = document.getElementById('nl-ledger');
    const statusEl = document.getElementById('nl-status');
    const operand = document.getElementById('nl-operand');
    const operandVal = document.getElementById('nl-operand-val');
    const jumpBtn = document.getElementById('nl-jump');

    const GLYPH = { '+': '+', '-': '−', '*': '×', '/': '÷' };
    const FULL = [-100, 100];

    const state = { x: 0, op: '+', target: null, hits: 0, steps: [], jumps: 0 };      // jumps: taken since the target was set
    let domain = { lo: -20, hi: 20 };

    const nl = MPUI.plot.numberline(canvas, {
      domain: domain,
      height: 150,
      markers: [],
      ariaLabel: 'Number line playground. A draggable dot marks your position; a dashed ring marks the target. Ctrl or Command with the wheel zooms, as do plus and minus; arrow keys pan, double-click resets.'
    });

    const zoom = MPUI.plot.zoomable(canvas, function (view) {
      domain = { lo: view.x0, hi: view.x1 };
      draw();
    }, { domain: FULL, initial: [-20, 20], dragPan: false, minSpan: 4 });

    function status(text, stateName) {
      statusEl.textContent = text;
      statusEl.setAttribute('data-state', stateName || 'wait');
    }

    function currentMarkers(posOverride) {
      const markers = [{ x: posOverride === undefined ? state.x : posOverride, kind: 'you', label: MP.fmt(posOverride === undefined ? state.x : posOverride) }];
      if (state.target !== null) markers.push({ x: state.target, kind: 'target', label: 'target ' + MP.fmt(state.target) });
      return markers;
    }

    function draw(posOverride) {
      nl.redraw(currentMarkers(posOverride), domain);
    }

    function renderLedger() {
      ledgerEl.textContent = state.steps.length
        ? state.steps.slice(-6).join('    ')
        : 'No jumps yet. Every jump you make is listed here.';
    }

    function checkHit(x) {
      if (state.target !== null && Math.abs(x - state.target) < 1e-9) {
        state.hits++;
        status((state.jumps ? 'Hit the target in ' + state.jumps + (state.jumps === 1 ? ' jump' : ' jumps') : 'On the target, carried there by hand') + ', ' + state.hits + (state.hits === 1 ? ' hit' : ' hits') + ' so far.', 'ok');
        return true;
      }
      return false;
    }

    function guardJump() {
      const k = Number(operand.value);
      jumpBtn.disabled = (state.op === '/' && k === 0);
      if (jumpBtn.disabled) status('Division by zero is undefined. Move the jump size off 0 first.');
    }

    /* controls: operation segment */
    document.querySelectorAll('.opseg [data-op]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.op = btn.getAttribute('data-op');
        document.querySelectorAll('.opseg [data-op]').forEach(function (b) {
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        guardJump();
        if (!jumpBtn.disabled) status('Operation set to ' + GLYPH[state.op] + ', jump size ' + MP.fmt(Number(operand.value)) + '.');
      });
    });

    /* controls: operand slider (half steps, so × 0.5 and ÷ 0.5 are playable) */
    operand.addEventListener('input', function () {
      operandVal.textContent = MP.fmt(Number(operand.value));
      guardJump();
    });

    /* jump: animate x -> applyOp(op, x, k) on the shared primitives */
    jumpBtn.addEventListener('click', function () {
      const k = Number(operand.value);
      if (jumpBtn.disabled) return;
      let to;
      try {
        to = MP.applyOp(state.op, state.x, k);
      } catch (e) {
        status(String(e.message), 'no');
        return;
      }
      if (!isFinite(to)) { status('That jump leaves the number line.', 'no'); return; }

      const from = state.x;
      jumpBtn.disabled = true;
      MPUI.anim(420, function (t) {
        draw(MP.lerp(from, to, MP.easeOutCubic(t)));
      }, function () {
        state.x = to;
        state.jumps++;
        state.steps.push(MP.fmtP(from) + ' ' + GLYPH[state.op] + ' ' + MP.fmtP(k) + ' = ' + MP.fmt(to));
        renderLedger();
        draw();
        jumpBtn.disabled = false;
        if (!checkHit(to)) status('Now at ' + MP.fmt(to) + '.', 'wait');
        // keep the camera on the action
        if (to < domain.lo + 2 || to > domain.hi - 2) {
          const span = domain.hi - domain.lo;
          zoom.set(to - span / 2, to + span / 2);
        }
      });
    });

    /* new target (runtime-computed, never stored) */
    document.getElementById('nl-newtarget').addEventListener('click', function () {
      const r = MP.rng((Date.now() & 0x7fffffff) ^ (state.steps.length * 7919 + state.hits));
      let t;
      do { t = MP.rangeInt(r, -18, 18); } while (Math.abs(t - state.x) < 3);
      state.target = t;
      state.jumps = 0;
      draw();
      status('New target at ' + MP.fmt(t) + '. Reach it exactly.', 'wait');
    });

    /* reset */
    document.getElementById('nl-reset').addEventListener('click', function () {
      state.x = 0;
      state.target = null;
      state.hits = 0;
      state.jumps = 0;
      state.steps = [];
      zoom.set(-20, 20);
      draw();
      renderLedger();
      status('Back to 0. The line still remembers nothing.', 'wait');
    });

    /* drag the dot (snaps to integers) */
    canvas.classList.add('drag-x');
    let dragging = false, before = 0;                       // `before`: where the dot stood, for a touch that turns out to be a scroll
    function moveMarkerTo(ev) {
      const rect = canvas.getBoundingClientRect();
      const x = Math.round(nl.pxToX(ev.clientX - rect.left));
      if (x >= domain.lo && x <= domain.hi && x !== state.x) {
        state.x = x;
        draw();
      }
    }
    canvas.addEventListener('pointerdown', function (ev) {
      dragging = true;
      before = state.x;
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      moveMarkerTo(ev);
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (dragging) moveMarkerTo(ev);
    });
    canvas.addEventListener('pointerup', function (ev) {
      if (!dragging) return;
      dragging = false;
      if (!checkHit(state.x)) status('Now at ' + MP.fmt(state.x) + '.', 'wait');
      void ev;
    });
    canvas.addEventListener('pointercancel', function () {
      if (!dragging) return;
      dragging = false;
      state.x = before;
      draw();
    });

    renderLedger();
    status('Drag the dot, or set an operation and jump. New target deals a goal.');
    draw();
    MPUI.onResize(function () { draw(); });
  });
})();
