/* ============================================================
   Remath Lab module 06 — Cellular automata & emergence.
   Pure part (generators, answers, solutions) is defined for
   every environment; the headless checker runs it without DOM
   and recomputes every answer through its own BigInt path.
   The interactive wiring below the guard is browser-only:
   a 1-D elementary CA (rule editor + space–time diagram) and
   Conway's Game of Life (grid, patterns, population chart).
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }

  // Output bit of an elementary rule for a 3-cell neighbourhood (0..7)
  function ruleBit(rule, nbhd) {
    return (rule >> nbhd) & 1;
  }

  // Rule number from the neighbourhoods that output 1 (indices 0..7)
  function ruleFromBits(indices) {
    let r = 0;
    indices.forEach(function (i) { r += Math.pow(2, i); });
    return r;
  }

  // Number of 1-bits
  function popcount(v) {
    let c = 0;
    while (v > 0) { if (v % 2 === 1) c++; v = Math.floor(v / 2); }
    return c;
  }

  // Conway's Life outcome for a cell. A dead cell that is not born STAYS
  // dead — it cannot die — so that state gets its own answer.
  function lifeOutcome(alive, n) {
    if (alive) return (n === 2 || n === 3) ? 'survives' : 'dies';
    return n === 3 ? 'born' : 'stays dead';
  }

  /* Every cell state Life can rule on — alive or dead × 0–8 neighbours, all
     18 — grouped by outcome. The drill draws an outcome first and one of
     its cases second, so every case comes up while the four answers stay
     equally likely (8 of the 18 states are "stays dead"). A dead cell is
     only offered "born or stays dead?", a live one "survives or dies?". */
  const LIFE_CASES = (function () {
    const byOutcome = { born: [], 'stays dead': [], survives: [], dies: [] };
    for (let alive = 0; alive <= 1; alive++) {
      for (let nb = 0; nb <= 8; nb++) byOutcome[lifeOutcome(alive, nb)].push({ alive: alive, nb: nb });
    }
    return byOutcome;
  })();
  const LIFE_OUTCOMES = ['born', 'stays dead', 'survives', 'dies'];
  const LIFE_OPTIONS = { 0: ['born', 'stays dead'], 1: ['survives', 'dies'] };
  const LIFE_VERDICT = { born: 'it is born', 'stays dead': 'it is not born, so it stays dead', survives: 'it survives', dies: 'it dies' };

  /* The outcome a typed answer names, read from its words: "not born" and
     "stays dead" are the staying-dead answer, "stays alive" is survival,
     and "nothing happens" keeps the cell as it is — so it is told whether
     the cell was alive. "dies" is never the answer for a dead cell. */
  const LIFE_CUES = {
    0: [['born', /\bborn\b|\bbirth\b|becomes alive/], ['stays dead', /\bdead\b|nothing happens|no change|unchanged/]],
    1: [['survives', /surviv|alive|lives on|nothing happens|no change|unchanged/], ['dies', /\bdies?|dying|death\b/]]
  };
  // A negation alone names the other outcome of the two offered: "not born" is "stays dead", "it does not die" is "survives".
  function lifeLabel(raw, alive) {
    if (!alive) return MP.readCues(raw, LIFE_CUES[0]);
    // for a live cell "born" or "becomes alive" belongs to the other drill and is no answer here
    if (MP.cue(raw, /\bborn\b|\bbirth\b|becomes alive/)) return 'born';
    return MP.readCues(raw, LIFE_CUES[1]);
  }

  function lifeCheck(expected, alive) {
    return function (u, raw) { return lifeLabel(raw, alive) === expected; };
  }

  // "2 are born and 1 dies" — the verbs agree with their numbers
  function colonyText(pop, births, deaths) {
    return 'A Life colony has ' + n(MP.fmt(pop)) + ' live cells; this generation ' +
      n(MP.fmt(births)) + (births === 1 ? ' is born' : ' are born') + ' and ' +
      n(MP.fmt(deaths)) + (deaths === 1 ? ' dies' : ' die');
  }

  /* Practice 1 — how many configurations a grid of cells has */
  function genCaCount(rng) {
    const w = MP.rangeInt(rng, 2, 9);
    const h = MP.rangeInt(rng, 2, 9);
    const answer = Math.pow(2, w * h);
    return {
      kind: 'ca-count',
      tag: 'configurations',
      params: { w: w, h: h },
      prompt: 'A Life grid of ' + n(MP.fmt(w) + ' × ' + MP.fmt(h)) + ' cells. How many live/dead patterns are possible?',
      answer: answer,
      solution:
        '<p>Each cell doubles the possibilities: ' + n('2^(' + MP.fmt(w) + ' × ' + MP.fmt(h) + ') = 2^' + MP.fmt(w * h) + ' = ' + MP.fmt(answer, answer >= 1e6 ? 3 : undefined)) + '.</p>' +
        '<p>Each extra cell doubles the count, as in module 04.</p>'
    };
  }

  /* Practice 2 — reading a bit out of a rule */
  function genCaBit(rng) {
    for (let t = 0; t < 40; t++) {
      const rule = MP.pick(rng, [30, 45, 60, 75, 90, 105, 110, 120, 150, 165, 180, 184, 195, 210, 225, 240]);
      MP.rangeInt(rng, 0, 7);            // a spare draw, kept so that the question on the page stays the same
      const nb = MP.rangeInt(rng, 4, 7); // 4a+2b+c with a the left cell
      const answer = ruleBit(rule, nb);
      const bits = function (v) {
        return String(Math.floor(v / 4) % 2) + String(Math.floor(v / 2) % 2) + String(v % 2);
      };
      const prompt = 'Rule ' + n(MP.fmt(rule)) + ': the neighbourhood ' + n(bits(nb)) + ' outputs what?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'ca-bit',
        tag: 'reading a rule',
        params: { rule: rule, nbhd: nb },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Neighbourhood ' + n(bits(nb)) + ' is the index ' + n(MP.fmt(nb)) + '; the rule\'s bit there is ' + n(MP.fmt(answer)) + '.</p>' +
          '<p>A rule is eight output bits, one per neighbourhood. Read bit ' + n(MP.fmt(nb)) + ' of ' + n(MP.fmt(rule)) + ', counting from ' + n('0') + ' on the right.</p>'
      };
    }
  }

  /* Practice 3 — building a rule number from its outputs */
  function genCaRuleFromBits(rng) {
    for (let t = 0; t < 40; t++) {
      const m = MP.rangeInt(rng, 2, 3);
      const indices = [];
      while (indices.length < m) {
        const i = MP.rangeInt(rng, 0, 7);
        if (indices.indexOf(i) < 0) indices.push(i);
      }
      const answer = ruleFromBits(indices);
      const bits = function (v) {
        return String(Math.floor(v / 4) % 2) + String(Math.floor(v / 2) % 2) + String(v % 2);
      };
      const list = indices.map(function (i) { return bits(i); }).join(', ');
      const prompt = 'A rule outputs 1 for the neighbourhoods ' + n(list) + ' and 0 for the rest. What is its rule number?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'ca-rule-from-bits',
        tag: 'building a rule',
        params: { indices: indices.slice(), rule: answer },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Each neighbourhood is a 3-bit index: ' + n(list) + ' → ' + n(indices.map(function (i) { return '2^' + MP.fmt(i); }).join(' + ')) + '.</p>' +
          '<p>Sum the powers: ' + n(MP.fmt(answer)) + '.</p>'
      };
    }
  }

  /* Practice 4 — the Game of Life's outcomes, over all 18 cell states */
  function genCaLife(rng) {
    const outcome = MP.pick(rng, LIFE_OUTCOMES);
    const c = MP.pick(rng, LIFE_CASES[outcome]);
    const neighbours = n(MP.fmt(c.nb)) + ' live neighbour' + (c.nb === 1 ? '' : 's');
    return {
      kind: 'ca-life',
      tag: 'Life rules',
      params: { nb: c.nb, alive: c.alive },
      outcomes: LIFE_OPTIONS[c.alive].slice(),
      outcome: outcome,
      answer: c.nb,
      check: lifeCheck(outcome, c.alive),
      prompt:
        'A Life cell is ' + (c.alive ? 'alive' : 'dead') + ' with ' + neighbours +
        '. What happens to it? (' + LIFE_OPTIONS[c.alive].join(' or ') + '?)',
      solution:
        '<p>' + (c.alive
          ? 'A live cell survives on exactly 2 or 3 live neighbours and dies on any other count. With ' + neighbours + ', ' + LIFE_VERDICT[outcome] + '.'
          : 'A dead cell is born only with exactly 3 live neighbours; otherwise it stays dead. With ' + neighbours + ', ' + LIFE_VERDICT[outcome] + '.') + '</p>'
    };
  }

  /* Practice 5 — population arithmetic for a generation */
  function genCaPopulation(rng) {
    for (let t = 0; t < 40; t++) {
      const pop = MP.rangeInt(rng, 5, 30);
      const births = MP.rangeInt(rng, 1, 6);
      const deaths = MP.rangeInt(rng, 0, 4);
      const answer = pop + births - deaths;
      const prompt = colonyText(pop, births, deaths) + '. What is the new population?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'ca-population',
        tag: 'population',
        params: { pop: pop, births: births, deaths: deaths },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>' + n(MP.fmt(pop) + ' + ' + MP.fmt(births) + ' − ' + MP.fmt(deaths) + ' = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  /* Practice 6 — rule 90's population: powers of two from parity */
  function genCaRule90Pop(rng) {
    for (let t = 0; t < 40; t++) {
      const row = MP.rangeInt(rng, 1, 63);
      const answer = Math.pow(2, popcount(row));
      const prompt = 'Rule 90 grows from one live cell. How many live cells does row ' + n(MP.fmt(row)) + ' have?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'ca-rule90-pop',
        tag: 'rule 90',
        params: { row: row },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>In binary ' + n(MP.fmt(row)) + ' is ' + n(row.toString(2)) + ', with ' + n(MP.fmt(popcount(row))) + (popcount(row) === 1 ? ' one' : ' ones') + '. Each one doubles the live cells: ' + n('2^' + MP.fmt(popcount(row)) + ' = ' + MP.fmt(answer)) + '.</p>' +
          '<p>The whole pattern is the Sierpinski triangle.</p>'
      };
    }
  }

  /* Placement generators — deliberately different functions from practice */

  function p6Bit(rng) {
    for (let t = 0; t < 40; t++) {
      const rule = MP.rangeInt(rng, 0, 255);
      const nb = MP.rangeInt(rng, 4, 7);
      const answer = ruleBit(rule, nb);
      const bits = function (v) {
        return String(Math.floor(v / 4) % 2) + String(Math.floor(v / 2) % 2) + String(v % 2);
      };
      const prompt = 'Rule ' + n(MP.fmt(rule)) + ': the neighbourhood ' + n(bits(nb)) + ' outputs what?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p6-bit',
        params: { rule: rule, nbhd: nb },
        prompt: prompt,
        answer: answer,
        solution: '<p>The ' + n(MP.fmt(nb)) + 'th bit of ' + n(MP.fmt(rule)) + ' is ' + n(MP.fmt(answer)) + '.</p>'
      };
    }
  }

  function p6Bitsum(rng) {
    for (let t = 0; t < 40; t++) {
      const m = MP.rangeInt(rng, 2, 3);
      const indices = [];
      while (indices.length < m) {
        const i = MP.rangeInt(rng, 0, 7);
        if (indices.indexOf(i) < 0) indices.push(i);
      }
      const answer = ruleFromBits(indices);
      const bits = function (v) {
        return String(Math.floor(v / 4) % 2) + String(Math.floor(v / 2) % 2) + String(v % 2);
      };
      const list = indices.map(function (i) { return bits(i); }).join(', ');
      const prompt = 'A rule outputs 1 for the neighbourhoods ' + n(list) + ' and 0 for the rest. What is its rule number?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p6-bitsum',
        params: { indices: indices.slice(), rule: answer },
        prompt: prompt,
        answer: answer,
        solution: '<p>Sum the powers of two: ' + n(indices.map(function (i) { return '2^' + MP.fmt(i); }).join(' + ')) + ' = ' + n(MP.fmt(answer)) + '.</p>'
      };
    }
  }

  function p6Pop(rng) {
    for (let t = 0; t < 40; t++) {
      const pop = MP.rangeInt(rng, 8, 40);
      const births = MP.rangeInt(rng, 2, 7);
      const deaths = MP.rangeInt(rng, 1, 5);
      const answer = pop + births - deaths;
      const prompt = colonyText(pop, births, deaths) + '. What is the new population?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p6-pop',
        params: { pop: pop, births: births, deaths: deaths },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n(MP.fmt(pop) + ' + ' + MP.fmt(births) + ' − ' + MP.fmt(deaths) + ' = ' + MP.fmt(answer)) + '.</p>'
      };
    }
  }

  function p6Rule90(rng) {
    for (let t = 0; t < 40; t++) {
      const row = MP.rangeInt(rng, 1, 63);
      const answer = Math.pow(2, popcount(row));
      const prompt = 'Rule 90 grows from one live cell. How many live cells does row ' + n(MP.fmt(row)) + ' have?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p6-rule90',
        params: { row: row },
        prompt: prompt,
        answer: answer,
        solution: '<p>2^' + n(MP.fmt(popcount(row))) + ' = ' + n(MP.fmt(answer)) + '.</p>'
      };
    }
  }

  function p6Grid(rng) {
    for (let t = 0; t < 40; t++) {
      const w = MP.rangeInt(rng, 2, 9);
      const h = MP.rangeInt(rng, 2, 9);
      const answer = Math.pow(2, w * h);
      const prompt = 'A Life grid of ' + n(MP.fmt(w) + ' × ' + MP.fmt(h)) + ' cells. How many live/dead patterns are possible?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p6-grid',
        params: { w: w, h: h },
        prompt: prompt,
        answer: answer,
        solution: '<p>' + n('2^(' + MP.fmt(w) + ' × ' + MP.fmt(h) + ') = 2^' + MP.fmt(w * h) + ' = ' + MP.fmt(answer, answer >= 1e6 ? 3 : undefined)) + '.</p>'
      };
    }
  }

  MP.register('06', {
    title: 'Cellular automata & emergence',
    placement: true,
    placementGens: [p6Bit, p6Bitsum, p6Pop, p6Rule90, p6Grid],
    exercises: [
      { id: 'ca-count', gen: genCaCount },
      { id: 'ca-bit', gen: genCaBit },
      { id: 'ca-rule-from-bits', gen: genCaRuleFromBits },
      { id: 'ca-life', gen: genCaLife },
      { id: 'ca-population', gen: genCaPopulation },
      { id: 'ca-rule90-pop', gen: genCaRule90Pop }
    ]
  });

  /* ============================================================
     INTERACTIVE — browser only
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['06'];

    MPUI.chrome({ moduleId: '06' });

    /* ----- placement + practice (shared engines) ----- */
    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1151,
      pass: 4,
      next: '07'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 601,
      items: mod.exercises
    });

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }

    /* ================= 1-D elementary CA ================= */
    const stCanvas = document.getElementById('ca-st');
    const ruleRead = document.getElementById('ca-rule-num');
    const stCtx = stCanvas.getContext('2d');
    const COLS = 101, ROWS = 64, CELL = 5;
    stCanvas.width = COLS * CELL;
    stCanvas.height = ROWS * CELL;

    const ca = { rule: 30, row: null, rows: [], gen: 0, initial: 'single' };

    function seedRow() {
      const row = new Uint8Array(COLS);
      if (ca.initial === 'single') row[Math.floor(COLS / 2)] = 1;
      else for (let i = 0; i < COLS; i++) row[i] = Math.random() < 0.3 ? 1 : 0;
      return row;
    }

    function caReset() {
      ca.row = seedRow();
      ca.rows = [ca.row.slice()];
      ca.gen = 0;
      drawCA();
      drawRuleBits();
    }

    function caStep() {
      const r = ca.rule;
      const next = new Uint8Array(COLS);
      for (let i = 0; i < COLS; i++) {
        const l = ca.row[(i - 1 + COLS) % COLS];
        const c = ca.row[i];
        const rr = ca.row[(i + 1) % COLS];
        const nb = (l << 2) | (c << 1) | rr;
        next[i] = ruleBit(r, nb);
      }
      ca.row = next;
      ca.rows.push(next);
      if (ca.rows.length > ROWS) ca.rows.shift();
      ca.gen++;
      drawCA();
    }

    function drawCA() {
      stCtx.fillStyle = css('--paper');
      stCtx.fillRect(0, 0, stCanvas.width, stCanvas.height);
      stCtx.fillStyle = css('--ink');
      ca.rows.forEach(function (row, r) {
        for (let i = 0; i < COLS; i++) {
          if (row[i]) stCtx.fillRect(i * CELL, r * CELL, CELL, CELL);
        }
      });
    }

    function drawRuleBits() {
      // the eight toggle buttons reflect the current rule's bits
      for (let nb = 7; nb >= 0; nb--) {
        const btn = document.querySelector('[data-nbhd="' + nb + '"]');
        if (btn) {
          const bit = ruleBit(ca.rule, nb);
          const label = btn.getAttribute('data-nb');
          btn.textContent = label + ' \u2192 ' + bit;
          btn.setAttribute('aria-pressed', bit === 1 ? 'true' : 'false');
        }
      }
      ruleRead.textContent = MP.fmt(ca.rule);
    }

    function syncPresets() {
      document.querySelectorAll('[data-preset]').forEach(function (o) {
        o.setAttribute('aria-pressed', Number(o.getAttribute('data-preset')) === ca.rule ? 'true' : 'false');
      });
    }
    document.querySelectorAll('[data-nbhd]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const nb = Number(btn.getAttribute('data-nbhd'));
        ca.rule = ca.rule ^ (1 << nb); // flip that bit
        syncPresets();
        caReset();
      });
    });
    document.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ca.rule = Number(btn.getAttribute('data-preset'));
        syncPresets();
        caReset();
      });
    });
    document.querySelectorAll('[data-init]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ca.initial = btn.getAttribute('data-init');
        document.querySelectorAll('[data-init]').forEach(function (o) {
          o.setAttribute('aria-pressed', o === btn ? 'true' : 'false');
        });
        caReset();
      });
    });

    let caTimer = 0;
    function caStop() { if (caTimer) { clearInterval(caTimer); caTimer = 0; document.getElementById('ca-run').textContent = 'Run'; } }
    document.getElementById('ca-step').addEventListener('click', function () { caStop(); caStep(); });
    document.getElementById('ca-run').addEventListener('click', function () {
      if (caTimer) { caStop(); return; }
      this.textContent = 'Pause';
      caTimer = setInterval(caStep, 90);
    });
    document.getElementById('ca-reset').addEventListener('click', function () { caStop(); caReset(); });

    /* ================= 2-D Game of Life ================= */
    const lifeCanvas = document.getElementById('life-grid');
    const lifeCtx = lifeCanvas.getContext('2d');
    const popCanvas = document.getElementById('life-pop');
    const GW = 64, GH = 40, PCELL = 8;
    lifeCanvas.width = GW * PCELL;
    lifeCanvas.height = GH * PCELL;

    const cursor = { i: GW / 2, j: GH / 2, on: false };      // the cell the keyboard is on
    const life = { grid: new Uint8Array(GW * GH), gen: 0, pops: [] };

    function lifeReset() {
      life.grid = new Uint8Array(GW * GH);
      life.gen = 0;
      life.pops = [];
      drawLife();
      drawPop();
      document.getElementById('life-gen').textContent = '0';
      document.getElementById('life-pop-count').textContent = '0';
    }

    function lifeCount(i, j) {
      let c = 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          const x = i + di, y = j + dj;
          if (x >= 0 && x < GW && y >= 0 && y < GH) c += life.grid[y * GW + x];
        }
      }
      return c;
    }

    function lifeStep() {
      const next = new Uint8Array(GW * GH);
      let pop = 0;
      for (let j = 0; j < GH; j++) {
        for (let i = 0; i < GW; i++) {
          const n = lifeCount(i, j);
          const alive = life.grid[j * GW + i];
          next[j * GW + i] = alive ? (n === 2 || n === 3 ? 1 : 0) : (n === 3 ? 1 : 0);
          if (next[j * GW + i]) pop++;
        }
      }
      life.grid = next;
      life.gen++;
      life.pops.push(pop);
      if (life.pops.length > 120) life.pops.shift();
      drawLife();
      drawPop();
      document.getElementById('life-gen').textContent = MP.fmt(life.gen);
      document.getElementById('life-pop-count').textContent = MP.fmt(pop, 6);
    }

    function drawLife() {
      lifeCtx.fillStyle = css('--paper');
      lifeCtx.fillRect(0, 0, lifeCanvas.width, lifeCanvas.height);
      lifeCtx.fillStyle = css('--ink');
      for (let j = 0; j < GH; j++) {
        for (let i = 0; i < GW; i++) {
          if (life.grid[j * GW + i]) lifeCtx.fillRect(i * PCELL + 1, j * PCELL + 1, PCELL - 2, PCELL - 2);
        }
      }
      if (cursor.on) {
        lifeCtx.strokeStyle = css('--accent');
        lifeCtx.lineWidth = 2;
        lifeCtx.strokeRect(cursor.i * PCELL, cursor.j * PCELL, PCELL, PCELL);
      }
    }

    function drawPop() {
      const P = MPUI.plot.frame(popCanvas, { height: 120, margin: { l: 40, r: 12, t: 10, b: 20 } });
      const maxPop = Math.max(10, Math.max.apply(null, life.pops.concat([1])) * 1.15);
      P.setDomain(0, Math.max(1, life.pops.length - 1), 0, maxPop);
      P.clear();
      P.grid();
      if (life.pops.length > 1) {
        P.line(life.pops.map(function (p, k) { return { x: k, y: p }; }),
          { color: css('--accent'), width: 1.6 });
      }
      P.aria('Population of the Life colony per generation, most recent ' + life.pops.length + ' generations.');
    }

    function lifeStamp(pattern) {
      const cx = Math.floor(GW / 2), cy = Math.floor(GH / 2);
      pattern.forEach(function (p) {
        life.grid[(cy + p[1]) * GW + (cx + p[0])] = 1;
      });
      drawLife();
      lifePopsNow();
    }

    // an edit changes the colony at its present generation: the last point moves, and only a step adds one
    function lifePopsNow() {
      let pop = 0;
      for (let k = 0; k < life.grid.length; k++) pop += life.grid[k];
      life.pops[Math.max(0, life.pops.length - 1)] = pop;
      drawPop();
      document.getElementById('life-pop-count').textContent = MP.fmt(pop, 6);
    }

    const PATTERNS = {
      glider: [[1, 0], [2, 1], [0, 2], [1, 2], [2, 2]],
      blinker: [[0, 1], [1, 1], [2, 1]],
      rpent: [[1, 0], [2, 0], [0, 1], [1, 1], [1, 2]]
    };
    document.querySelectorAll('[data-pattern]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        lifeStamp(PATTERNS[btn.getAttribute('data-pattern')]);
      });
    });
    document.getElementById('life-soup').addEventListener('click', function () {
      for (let k = 0; k < life.grid.length; k++) life.grid[k] = Math.random() < 0.3 ? 1 : 0;
      drawLife();
      lifePopsNow();
    });

    let lifeTimer = 0;
    function lifeStop() { if (lifeTimer) { clearInterval(lifeTimer); lifeTimer = 0; document.getElementById('life-run').textContent = 'Run'; } }
    document.getElementById('life-step').addEventListener('click', function () { lifeStop(); lifeStep(); });
    document.getElementById('life-run').addEventListener('click', function () {
      if (lifeTimer) { lifeStop(); return; }
      this.textContent = 'Pause';
      lifeTimer = setInterval(lifeStep, 150);
    });
    document.getElementById('life-reset').addEventListener('click', function () { lifeStop(); lifeReset(); });
    document.getElementById('life-clear').addEventListener('click', function () { lifeStop(); lifeReset(); });

    // a finished tap or click, never the start of a swipe that scrolls the page
    lifeCanvas.addEventListener('click', function (ev) {
      const rect = lifeCanvas.getBoundingClientRect();
      const i = Math.floor((ev.clientX - rect.left) / rect.width * GW);
      const j = Math.floor((ev.clientY - rect.top) / rect.height * GH);
      if (i >= 0 && i < GW && j >= 0 && j < GH) {
        const k = j * GW + i;
        life.grid[k] = life.grid[k] ? 0 : 1;
        drawLife();
        lifePopsNow();
      }
    });

    // the same by keyboard: arrows move a cursor, Space or Enter toggles its cell
    const lifeSay = document.getElementById('life-say');
    lifeCanvas.addEventListener('focus', function () { cursor.on = true; drawLife(); });
    lifeCanvas.addEventListener('blur', function () { cursor.on = false; drawLife(); });
    lifeCanvas.addEventListener('keydown', function (ev) {
      const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
      const k = cursor.j * GW + cursor.i;
      if (move) {
        cursor.i = MP.clamp(cursor.i + move[0], 0, GW - 1);
        cursor.j = MP.clamp(cursor.j + move[1], 0, GH - 1);
      } else if (ev.key === ' ' || ev.key === 'Enter') {
        life.grid[k] = life.grid[k] ? 0 : 1;
        lifePopsNow();
      } else return;
      ev.preventDefault();
      cursor.on = true;
      drawLife();
      lifeSay.textContent = 'column ' + (cursor.i + 1) + ', row ' + (cursor.j + 1) + ': ' + (life.grid[cursor.j * GW + cursor.i] ? 'alive' : 'dead');
    });

    /* ================= mode toggle ================= */
    document.querySelectorAll('[data-ca-mode]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const mode = btn.getAttribute('data-ca-mode');
        document.querySelectorAll('[data-ca-mode]').forEach(function (o) {
          o.setAttribute('aria-pressed', o === btn ? 'true' : 'false');
        });
        document.getElementById('ca1d-stage').style.display = mode === '1d' ? '' : 'none';
        document.getElementById('ca2d-stage').style.display = mode === '2d' ? '' : 'none';
        if (mode === '2d') drawPop(); else drawCA();
      });
    });

    caReset();
    for (let k = 0; k < 40; k++) caStep(); // the wedge is the module's hero image — arrive with it drawn
    lifeReset();
    MPUI.onResize(function () { drawCA(); drawLife(); drawPop(); });
  });
})();
