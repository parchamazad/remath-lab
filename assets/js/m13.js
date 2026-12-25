/* ============================================================
   Remath Lab module 13 — Game theory.
   Pure part (the equilibrium finder, the shares that follow
   payoffs, the exact tournament, the generators, answers and
   solutions) is defined for every environment; the headless
   checker runs it without DOM and recomputes everything through
   its own implementations (its own equilibrium search, its own
   one-step rule, its own tournament).
   The interactive wiring below the guard is browser-only: the
   game arena, in three panels — an editable table, a population
   that follows its payoffs, and a tournament of programs.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }
  // A number that is not a measured quantity (a ratio, a count): the units rule leaves these alone.
  function pure(v, sig) { return '<span class="num" data-count="true">' + MP.fmt(v, sig) + '</span>'; }
  // Notation whose numbers are not measured quantities: declared unitless.
  function unitless(text) { return '<span class="num" data-unitless="true">' + text + '</span>'; }
  const fmt = MP.fmt;
  // a value as a solution prints it: in full while it is short, otherwise to four digits
  function shown(v) { return MP.terminatingShort(v) ? fmt(v) : fmt(Number(v.toPrecision(4))); }
  // the sign that goes before it
  function eq(v) { return MP.terminatingShort(v) ? ' = ' : ' ≈ '; }
  // a number of points, in the singular where it is one
  function pointWord(v) { return fmt(v) === '1' ? ' point' : ' points'; }
  function pts(v) { return n(fmt(v)) + pointWord(v); }
  // A formula hint is a seeded coin flip: about half the prompts state the rule the question tests,
  // the rest leave it to the solution, which always shows it.
  function wantsHint(rng) { return rng() < 0.5; }
  // a prompt must not print its own answer
  function shows(prompt, v) {
    const text = String(prompt).replace(/<[^>]*>/g, ' ');
    return [v, Number(v.toPrecision(3)), Number(v.toPrecision(4)), Number(v.toPrecision(6))].some(function (x) { return MP.standaloneNum(text, x); });
  }
  const PCT = ' (Give it as a percentage.)';
  const PURE = ' (Give it as a fraction or a decimal.)';
  const PTS = ' (Give it in points.)';

  /* ---------- a two-by-two game ----------
     Row chooses Top or Bottom, Column chooses Left or Right. a[i][j] is Row's payoff and b[i][j] Column's, where
     i = 0 is Top and j = 0 is Left. p is the chance that Row plays Top, q the chance that Column plays Left. */
  const ROWS = ['Top', 'Bottom'], COLS = ['Left', 'Right'];
  function cellName(i, j) { return ROWS[i] + '–' + COLS[j]; }
  // the replies that do best against a fixed choice of the other player (both, when they tie)
  function bestRows(g, j) { const d = g.a[0][j] - g.a[1][j]; return d > 0 ? [0] : d < 0 ? [1] : [0, 1]; }
  function bestCols(g, i) { const d = g.b[i][0] - g.b[i][1]; return d > 0 ? [0] : d < 0 ? [1] : [0, 1]; }
  function pureEquilibria(g) {
    const out = [];
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if (bestRows(g, j).indexOf(i) >= 0 && bestCols(g, i).indexOf(j) >= 0) out.push([i, j]);
    return out;
  }
  // the part of a stretch from lo to hi of [0, 1] where t × at1 + (1 − t) × at0 has the wanted sign (+1: ≥ 0, −1: ≤ 0, 0: = 0)
  function stretch(at0, at1, sign, lo, hi) {
    if (at0 === at1) return (sign === 0 ? at0 === 0 : sign * at0 >= 0) ? [lo, hi] : null;
    const zero = at0 / (at0 - at1), rising = at1 > at0;
    let from = lo, to = hi;
    if (sign === 0) { from = Math.max(lo, zero); to = Math.min(hi, zero); }
    else if ((sign > 0) === rising) from = Math.max(lo, zero);
    else to = Math.min(hi, zero);
    return from <= to ? [from, to] : null;
  }
  // Every equilibrium, as pieces { p: [from, to], q: [from, to] }: a point has from = to in both, and a tie between
  // payoffs can make a whole range. Each player's choice is one of "always the first", "always the second" or "mix";
  // the first is allowed where its gain over the second is ≥ 0, the second where it is ≤ 0, and a mix only where it is 0.
  function equilibria(g) {
    const rowGain = [g.a[0][1] - g.a[1][1], g.a[0][0] - g.a[1][0]];      // Top over Bottom, when Column plays Right (q = 0) and Left (q = 1)
    const colGain = [g.b[1][0] - g.b[1][1], g.b[0][0] - g.b[0][1]];      // Left over Right, when Row plays Bottom (p = 0) and Top (p = 1)
    const kinds = [[1, 1, 1], [0, 0, -1], [0, 1, 0]];                    // from, to, the sign the gain must have
    const pieces = [];
    kinds.forEach(function (P) {
      kinds.forEach(function (Q) {
        const p = stretch(colGain[0], colGain[1], Q[2], P[0], P[1]);
        const q = stretch(rowGain[0], rowGain[1], P[2], Q[0], Q[1]);
        if (p && q) pieces.push({ p: p, q: q });
      });
    });
    const inside = function (x, y) { return x.p[0] >= y.p[0] && x.p[1] <= y.p[1] && x.q[0] >= y.q[0] && x.q[1] <= y.q[1]; };
    return pieces.filter(function (x, i) {
      return !pieces.some(function (y, j) { return i !== j && inside(x, y) && !(inside(y, x) && i < j); });
    });
  }
  function isPoint(e) { return e.p[0] === e.p[1] && e.q[0] === e.q[1]; }
  function isMixed(e) { return isPoint(e) && e.p[0] > 0 && e.p[0] < 1 && e.q[0] > 0 && e.q[0] < 1; }
  // Row's chance of Top that leaves Column with nothing to choose between Left and Right: it is read from COLUMN's payoffs
  function mixRow(b11, b12, b21, b22) { return (b22 - b21) / (b11 - b12 - b21 + b22); }
  // Column's chance of Left that leaves Row with nothing to choose between Top and Bottom: from ROW's payoffs
  function mixCol(a11, a12, a21, a22) { return (a22 - a12) / (a11 - a12 - a21 + a22); }
  function payoffs(g, p, q) {
    const mean = function (m) { return p * q * m[0][0] + p * (1 - q) * m[0][1] + (1 - p) * q * m[1][0] + (1 - p) * (1 - q) * m[1][1]; };
    return [mean(g.a), mean(g.b)];
  }
  // Taking turns: Row answers Column's last choice, then Column answers Row's, each moving only when the move pays.
  function reply(g, cell, who) {
    const i = cell[0], j = cell[1];
    if (who === 0) return bestRows(g, j).indexOf(i) >= 0 ? [i, j] : [1 - i, j];
    return bestCols(g, i).indexOf(j) >= 0 ? [i, j] : [i, 1 - j];
  }

  /* ---------- a population that follows its payoffs ----------
     Two strategies, A and B, met at random. s = [A meets A, A meets B, B meets A, B meets B], none below zero. The share x
     playing A becomes x × A's payoff ÷ the average payoff. Where the average is zero nobody grows, and the share stays. */
  function popPay(s, x) { return [x * s[0] + (1 - x) * s[1], x * s[2] + (1 - x) * s[3]]; }
  function nextShare(s, x) {
    const f = popPay(s, x), mean = x * f[0] + (1 - x) * f[1];
    return mean > 0 ? x * f[0] / mean : x;
  }
  function shareRun(s, x0, steps) {
    const out = [x0];
    for (let k = 0; k < steps; k++) out.push(nextShare(s, out[k]));
    return out;
  }
  // the share at which both do equally well, strictly between nobody and everybody, or NaN
  function evenShare(s) {
    const d = s[0] - s[1] - s[2] + s[3], x = (s[3] - s[1]) / d;
    return d !== 0 && x > 0 && x < 1 ? x : NaN;
  }
  // what kind of game a population faces
  function popKind(s) {
    const ga = s[0] - s[2], gb = s[1] - s[3];                            // A's gain over B among As, and among Bs
    if (ga === 0 && gb === 0) return 'level';
    if (ga >= 0 && gb >= 0) return 'A';
    if (ga <= 0 && gb <= 0) return 'B';
    return ga > 0 ? 'tipping' : 'mix';
  }

  /* ---------- the tournament ----------
     Eight programs for the repeated prisoner's dilemma. Each is a small machine: in each state it cooperates with some
     chance, and what the two players then did decides its next state. A slip turns a move into its opposite. The average
     score is worked out exactly, by following the chance of every pair of states from round to round: nothing is drawn. */
  const PAY = { T: 5, R: 3, P: 1, S: 0 };
  const PROGRAMS = [
    { name: 'always cooperate', short: 'cooperate', coop: [1], next: function () { return 0; } },
    { name: 'always defect', short: 'defect', coop: [0], next: function () { return 0; } },
    { name: 'tit for tat', short: 'tit for tat', coop: [1, 0], next: function (s, me, you) { return you ? 0 : 1; } },
    { name: 'grim trigger', short: 'grim', coop: [1, 0], next: function (s, me, you) { return s === 1 || !you ? 1 : 0; } },
    { name: 'tit for two tats', short: 'two tats', coop: [1, 1, 0], next: function (s, me, you) { return you ? 0 : Math.min(2, s + 1); } },
    { name: 'generous tit for tat', short: 'generous', coop: [1, 1 / 3], next: function (s, me, you) { return you ? 0 : 1; } },
    { name: 'win-stay, lose-shift', short: 'win-stay', coop: [1, 0], next: function (s, me, you) { return you ? (me ? 0 : 1) : (me ? 1 : 0); } },
    { name: 'coin flip', short: 'coin flip', coop: [0.5], next: function () { return 0; } }
  ];
  const ALL = 255;                                                        // a field of programs is a sum of 1, 2, 4, 8 …: one bit each
  const matchMemo = {};
  // the average points a round that program i and program j each make against one another
  function match(i, j, rounds, slip) {
    const key = i + ',' + j + ',' + rounds + ',' + slip;
    if (matchMemo[key]) return matchMemo[key];
    const A = PROGRAMS[i], B = PROGRAMS[j], na = A.coop.length, nb = B.coop.length;
    const pa = A.coop.map(function (c) { return c * (1 - slip) + (1 - c) * slip; }), pb = B.coop.map(function (c) { return c * (1 - slip) + (1 - c) * slip; });
    let now = new Float64Array(na * nb), sa = 0, sb = 0;
    now[0] = 1;
    for (let r = 0; r < rounds; r++) {
      const then = new Float64Array(na * nb);
      for (let s = 0; s < na; s++) for (let t = 0; t < nb; t++) {
        const here = now[s * nb + t];
        if (!here) continue;
        for (let me = 0; me < 2; me++) for (let you = 0; you < 2; you++) {
          const w = here * (me ? pa[s] : 1 - pa[s]) * (you ? pb[t] : 1 - pb[t]);
          if (!w) continue;
          sa += w * (me ? (you ? PAY.R : PAY.S) : (you ? PAY.T : PAY.P));
          sb += w * (you ? (me ? PAY.R : PAY.S) : (me ? PAY.T : PAY.P));
          then[A.next(s, me, you) * nb + B.next(t, you, me)] += w;
        }
      }
      now = then;
    }
    const out = [sa / rounds, sb / rounds];
    matchMemo[key] = out;
    matchMemo[j + ',' + i + ',' + rounds + ',' + slip] = [out[1], out[0]];
    return out;
  }
  function fieldOf(mask) { return PROGRAMS.map(function (p, k) { return k; }).filter(function (k) { return (mask >> k) & 1; }); }
  // a program's score: its average over every program of the field, a copy of itself included
  function average(i, mask, rounds, slip) {
    const field = fieldOf(mask);
    return field.reduce(function (s, j) { return s + match(i, j, rounds, slip)[0]; }, 0) / field.length;
  }
  // the standings, best first; equal scores share a place
  function standings(mask, rounds, slip) {
    const rows = fieldOf(mask).map(function (i) { return { i: i, name: PROGRAMS[i].name, short: PROGRAMS[i].short, score: average(i, mask, rounds, slip) }; });
    rows.sort(function (x, y) { return Math.abs(x.score - y.score) > 1e-9 ? y.score - x.score : x.i - y.i; });
    rows.forEach(function (r, k) { r.place = k && Math.abs(rows[k - 1].score - r.score) <= 1e-9 ? rows[k - 1].place : k + 1; });
    return rows;
  }
  function winners(mask, rounds, slip) {
    return standings(mask, rounds, slip).filter(function (r) { return r.place === 1; }).map(function (r) { return r.name; }).join(' and ');
  }
  // the moves of a match between two programs that leave nothing to chance: 1 for cooperate, 0 for defect
  function moves(i, j, rounds) {
    const A = PROGRAMS[i], B = PROGRAMS[j], out = [];
    let s = 0, t = 0;
    for (let r = 0; r < rounds; r++) {
      const me = A.coop[s] >= 0.5 ? 1 : 0, you = B.coop[t] >= 0.5 ? 1 : 0;
      out.push([me, you]);
      s = A.next(s, me, you); t = B.next(t, you, me);
    }
    return out;
  }
  function total(i, j, rounds) {
    return moves(i, j, rounds).reduce(function (s, m) { return s + (m[0] ? (m[1] ? PAY.R : PAY.S) : (m[1] ? PAY.T : PAY.P)); }, 0);
  }

  /* ---------- the chance of another round ---------- */
  function grimNeeds(T, R, P) { return (T - R) / (T - P); }
  function titNeeds(T, R, P, S) { return Math.max((T - R) / (T - P), (T - R) / (R - S)); }

  // for the page's computed numbers (the calculator passes numbers only, so a program goes by its place in the list, from 1)
  MP.defineCalc('gtMixRow', mixRow);
  MP.defineCalc('gtMixCol', mixCol);
  MP.defineCalc('gtShare', function (aa, ab, ba, bb, x0, k) { return shareRun([aa, ab, ba, bb], x0, Math.round(k))[Math.round(k)]; });
  MP.defineCalc('gtEven', function (aa, ab, ba, bb) { return evenShare([aa, ab, ba, bb]); });
  MP.defineCalc('gtGrim', grimNeeds);
  MP.defineCalc('gtTit', titNeeds);
  MP.defineCalc('gtMatch', function (i, j, rounds, slip) { return match(Math.round(i) - 1, Math.round(j) - 1, Math.round(rounds), slip)[0]; });
  MP.defineCalc('gtTotal', function (i, j, rounds) { return total(Math.round(i) - 1, Math.round(j) - 1, Math.round(rounds)); });
  MP.defineCalc('gtAverage', function (i, mask, rounds, slip) { return average(Math.round(i) - 1, Math.round(mask), Math.round(rounds), slip); });
  MP.defineCalc('gtWinner', function (mask, rounds, slip) { return winners(Math.round(mask), Math.round(rounds), slip); });

  /* ============================================================
     PRACTICE
     ============================================================ */
  // the table a question shows: each cell is Row's points, then Column's
  function gameTable(g) {
    const cell = function (i, j) { return '<td>' + unitless(fmt(g.a[i][j]) + ', ' + fmt(g.b[i][j])) + '</td>'; };
    return '<table class="tbl gt-small"><thead><tr><th>Row’s points, Column’s points</th><th>Left</th><th>Right</th></tr></thead><tbody>' +
      '<tr><th>Top</th>' + cell(0, 0) + cell(0, 1) + '</tr><tr><th>Bottom</th>' + cell(1, 0) + cell(1, 1) + '</tr></tbody></table>';
  }
  // the table of a population game: the points of the strategy named at the left
  function popTable(s) {
    const cell = function (v) { return '<td>' + unitless(fmt(v)) + '</td>'; };
    return '<table class="tbl gt-small"><thead><tr><th>Points to the player at the left</th><th>meets red</th><th>meets blue</th></tr></thead><tbody>' +
      '<tr><th>red</th>' + cell(s[0]) + cell(s[1]) + '</tr><tr><th>blue</th>' + cell(s[2]) + cell(s[3]) + '</tr></tbody></table>';
  }
  function randomGame(rng, top) {
    const v = function () { return MP.rangeInt(rng, 0, top); };
    return { a: [[v(), v()], [v(), v()]], b: [[v(), v()], [v(), v()]] };
  }
  // a typed answer to a word question: the one option it names (none if it names several)
  function reads(want, table) {
    return function (u, typed) {
      const raw = String(typed).replace(/[()]/g, ' ');                    // "(top, left)" is a cell, and brackets are no pause in a sentence
      const back = table.filter(function (row) { return MP.takenBack(raw, row[1]); });       // "Top is not dominant" does not name Top
      const named = table.filter(function (row) { return back.indexOf(row) < 0 && MP.cue(raw, row[1]); });
      if (named.length > 1) return false;
      if (back.length) {                                                    // with two options, taking one back names the other
        if (named.length) return named[0][0] === want;
        const left = table.filter(function (row) { return back.indexOf(row) < 0; });
        return left.length === 1 && left[0][0] === want;
      }
      return MP.readCues(raw, table) === want;
    };
  }
  function turned(rng, list) { const k = MP.rangeInt(rng, 0, list.length - 1); return list.slice(k).concat(list.slice(0, k)); }

  /* ---------- Practice 1 — expected payoff against a mix ---------- */
  function genExpected(rng) {
    for (let t = 0; t < 100; t++) {
      const g = randomGame(rng, 12), who = MP.rangeInt(rng, 0, 1), move = MP.rangeInt(rng, 0, 1), c = MP.rangeInt(rng, 1, 9), hint = wantsHint(rng);
      const first = who === 0 ? g.a[move][0] : g.b[0][move], second = who === 0 ? g.a[move][1] : g.b[1][move];
      if (first === second) continue;
      const w = c / 10, answer = Number((w * first + (1 - w) * second).toFixed(6)), rest = Number((1 - w).toFixed(6));
      const me = who === 0 ? 'Row' : 'Column', you = who === 0 ? 'Column' : 'Row', mine = who === 0 ? ROWS[move] : COLS[move], opts = who === 0 ? COLS : ROWS;
      const prompt = gameTable(g) + you + ' plays ' + opts[0] + ' with probability ' + unitless(fmt(w)) + ' and ' + opts[1] + ' otherwise. What is ' + me + '’s expected payoff from playing ' + mine + '?' +
        (hint ? ' (Multiply each payoff by its chance, then add.)' : '') + PTS;
      if (shows(prompt, answer)) continue;
      const wrongWay = rest * first + w * second, other = who === 0 ? w * g.b[move][0] + rest * g.b[move][1] : w * g.a[0][move] + rest * g.a[1][move];
      if (Math.abs(wrongWay - answer) < 0.05 || Math.abs(other - answer) < 0.05) continue;
      const solution = '<p><strong>' + pts(answer) + '.</strong></p><p>Multiply each payoff by its chance, then add. ' + mine + ' gives ' + me + ' ' + pts(first) + ' when ' + you + ' plays ' + opts[0] + ' and ' + pts(second) + ' when ' + you + ' plays ' + opts[1] + ': ' +
        n(fmt(w) + ' × ' + fmt(first) + ' + ' + fmt(rest) + ' × ' + fmt(second) + ' = ' + fmt(answer)) + pointWord(answer) + '.</p><p>No single round need pay that: it is the long-run average.</p>';
      return { kind: 'gt-expected', tag: 'expected payoff', params: { g: g, who: who, move: move, w: w, hint: hint }, prompt: prompt, answer: answer, unit: 'points', solution: solution };
    }
  }

  /* ---------- Practice 2 — what a switch would gain ---------- */
  function genSwitch(rng) {
    for (let t = 0; t < 100; t++) {
      const g = randomGame(rng, 20), i = MP.rangeInt(rng, 0, 1), j = MP.rangeInt(rng, 0, 1), who = MP.rangeInt(rng, 0, 1);
      const now = who === 0 ? g.a[i][j] : g.b[i][j], then = who === 0 ? g.a[1 - i][j] : g.b[i][1 - j], answer = then - now;
      if (answer < 2) continue;
      const me = who === 0 ? 'Row' : 'Column', you = who === 0 ? 'Column' : 'Row', to = who === 0 ? ROWS[1 - i] : COLS[1 - j];
      const prompt = gameTable(g) + 'The players stand at ' + cellName(i, j) + '. ' + you + ' stays put. By how many points would ' + me + ' gain by switching alone?' + PTS;
      if (shows(prompt, answer)) continue;
      const solution = '<p><strong>' + pts(answer) + '.</strong></p><p>Only ' + me + ' moves, so compare ' + me + '’s two payoffs with ' + you + '’s choice held fixed: ' + to + ' pays ' + pts(then) + ', the present choice ' + pts(now) + ', and ' +
        n(fmt(then) + ' − ' + fmt(now) + ' = ' + fmt(answer)) + pointWord(answer) + '.</p><p>A switch that gains something means that ' + cellName(i, j) + ' is not an equilibrium.</p>';
      return { kind: 'gt-switch', tag: 'best response', params: { g: g, who: who, i: i, j: j }, prompt: prompt, answer: answer, unit: 'points', solution: solution };
    }
  }

  /* ---------- Practice 3 — a dominant strategy, or none (word drill) ---------- */
  const DOM_OUT = ['Top', 'Bottom', 'it depends on Column'];
  const DOM_CUES = [[DOM_OUT[0], /\btop\b/i], [DOM_OUT[1], /\bbottom\b/i], [DOM_OUT[2], /\bdepends?\b|\bneither(?: one| strategy| of (?:them|the two))?\b(?! (?:top|bottom)\b)|\bnone\b|\bno (?:strictly )?(?:dominant|strategy)\b/i]];
  function genDominant(rng) {
    const key = MP.rangeInt(rng, 0, 2), want = DOM_OUT[key];
    for (;;) {
      const g = randomGame(rng, 9);
      const m = g.a, d = [m[0][0] - m[1][0], m[0][1] - m[1][1]];
      if (d[0] === 0 || d[1] === 0) continue;
      if ((d[0] > 0 && d[1] > 0 ? 0 : d[0] < 0 && d[1] < 0 ? 1 : 2) !== key) continue;
      const list = turned(rng, DOM_OUT);
      const prompt = gameTable(g) + 'Which strategy, if either, is strictly dominant for Row? (' + list.join(' — ') + ')';
      const line = function (k) { const w = d[k] > 0 ? 0 : 1; return 'if Column plays ' + COLS[k] + ', ' + ROWS[w] + ' pays Row more (' + unitless(fmt(m[w][k]) + ' &gt; ' + fmt(m[1 - w][k])) + ')'; };
      const solution = '<p><strong>' + want + '.</strong></p><p>Look at Row’s payoffs only: ' + line(0) + '; ' + line(1) + '.</p><p>' +
        (key === 2 ? 'The better reply changes with Column’s choice, so nothing is dominant here.' : 'One strategy is better against everything Column can do. That is what strictly dominant means.') + '</p>';
      return { kind: 'gt-dominant', tag: 'dominance', params: { g: g }, outcomes: list, outcome: want, answer: 0, check: reads(want, DOM_CUES), prompt: prompt, solution: solution };
    }
  }

  /* ---------- Practice 4 — the one pure equilibrium (word drill) ---------- */
  const CELLS = [[0, 0], [0, 1], [1, 0], [1, 1]];
  const CELL_CUES = CELLS.map(function (c) {
    const r = ROWS[c[0]].toLowerCase(), k = COLS[c[1]].toLowerCase();
    return [cellName(c[0], c[1]), new RegExp('\\b(?:' + r + '\\W{0,3}(?:and )?' + k + '|' + k + '\\W{0,3}(?:and )?' + r + '|' + r[0] + k[0] + ')\\b', 'i')];
  });
  function genPure(rng) {
    const at = MP.rangeInt(rng, 0, 3), want = cellName(CELLS[at][0], CELLS[at][1]);
    for (;;) {
      const g = randomGame(rng, 9);
      if (g.a[0][0] === g.a[1][0] || g.a[0][1] === g.a[1][1] || g.b[0][0] === g.b[0][1] || g.b[1][0] === g.b[1][1]) continue;
      const found = pureEquilibria(g);
      if (found.length !== 1 || cellName(found[0][0], found[0][1]) !== want) continue;
      const list = turned(rng, CELLS.map(function (c) { return cellName(c[0], c[1]); }));
      const prompt = gameTable(g) + 'This game has exactly one equilibrium in which neither player mixes. Which cell is it? (' + list.join(' — ') + ')';
      const solution = '<p><strong>' + want + '.</strong></p><p>Mark each best response. Against Left, Row does best with ' + ROWS[bestRows(g, 0)[0]] + '; against Right, with ' + ROWS[bestRows(g, 1)[0]] +
        '. Against Top, Column does best with ' + COLS[bestCols(g, 0)[0]] + '; against Bottom, with ' + COLS[bestCols(g, 1)[0]] + '.</p><p>Only ' + want + ' carries both marks, so only there does neither player gain by switching alone.</p>';
      return { kind: 'gt-pure', tag: 'Nash equilibrium', params: { g: g }, outcomes: list, outcome: want, answer: 0, check: reads(want, CELL_CUES), prompt: prompt, solution: solution };
    }
  }

  // a game whose only equilibrium is a mix: each player's best response turns with the other's choice, in opposite senses
  function mixedGame(rng, top) {
    for (;;) {
      const g = randomGame(rng, top);
      const r0 = g.a[0][0] - g.a[1][0], r1 = g.a[0][1] - g.a[1][1], c0 = g.b[0][0] - g.b[0][1], c1 = g.b[1][0] - g.b[1][1];
      if (r0 * r1 < 0 && c0 * c1 < 0 && r0 * c0 < 0) return g;
    }
  }

  /* ---------- Practice 5 — the mix that leaves the other player indifferent ---------- */
  function genMixed(rng) {
    for (let t = 0; t < 300; t++) {
      const g = mixedGame(rng, 9), who = MP.rangeInt(rng, 0, 1), hint = wantsHint(rng);
      const p = mixRow(g.b[0][0], g.b[0][1], g.b[1][0], g.b[1][1]), q = mixCol(g.a[0][0], g.a[0][1], g.a[1][0], g.a[1][1]);
      const answer = who === 0 ? p : q;
      if (Math.abs(p - q) < 0.03 || Math.abs(1 - 2 * answer) < 0.03 || Math.abs(p + q - 1) < 0.03) continue;
      const me = who === 0 ? 'Row' : 'Column', you = who === 0 ? 'Column' : 'Row', mine = who === 0 ? ROWS : COLS, theirs = who === 0 ? COLS : ROWS;
      const v = who === 0 ? [g.b[0][0], g.b[1][0], g.b[0][1], g.b[1][1]] : [g.a[0][0], g.a[0][1], g.a[1][0], g.a[1][1]];   // you: first move against my first and second, then second move
      const prompt = gameTable(g) + 'The only equilibrium of this game is a mixed one. In it, with what probability does ' + me + ' play ' + mine[0] + '?' + (hint ? ' (Choose it so that ' + you + '’s two strategies pay ' + you + ' the same.)' : '') + PURE;
      if (shows(prompt, answer)) continue;
      const x = who === 0 ? 'p' : 'q', num = v[3] - v[1], den = v[0] - v[1] - v[2] + v[3], s = den < 0 ? -1 : 1;
      const side = function (a, b) { return fmt(a) + x + ' + ' + fmt(b) + '(1 − ' + x + ')'; };
      const solution = '<p><strong>' + pure(answer, MP.terminatingShort(answer) ? 6 : 4) + '.</strong></p><p>' + me + '’s mix must make ' + you + '’s two strategies pay ' + you + ' the same, so it is read from ' + you + '’s payoffs. With ' + unitless(x) + ' for the chance of ' + mine[0] + ', ' +
        theirs[0] + ' pays ' + you + ' ' + unitless(side(v[0], v[1])) + ' and ' + theirs[1] + ' pays ' + unitless(side(v[2], v[3])) + '. They are equal when ' + unitless(x + ' = ' + fmt(s * num) + ' ÷ ' + fmt(s * den) + (MP.terminatingShort(answer) ? ' = ' : ' ≈ ') + shown(answer)) + '.</p>' +
        '<p>' + me + '’s own payoffs never entered: they settle ' + you + '’s mix instead.</p>';
      return { kind: 'gt-mixed', tag: 'mixed equilibrium', params: { g: g, who: who, hint: hint }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Practice 6 — what the mixed equilibrium is worth ---------- */
  function genValue(rng) {
    for (let t = 0; t < 300; t++) {
      const g = mixedGame(rng, 9), who = MP.rangeInt(rng, 0, 1);
      const m = who === 0 ? g.a : [[g.b[0][0], g.b[1][0]], [g.b[0][1], g.b[1][1]]], me = who === 0 ? 'Row' : 'Column', you = who === 0 ? 'Column' : 'Row';
      const mine = who === 0 ? ROWS : COLS, theirs = who === 0 ? COLS : ROWS, w = mixCol(m[0][0], m[0][1], m[1][0], m[1][1]), answer = w * m[0][0] + (1 - w) * m[0][1];
      const den = m[0][0] - m[0][1] - m[1][0] + m[1][1], num = m[1][1] - m[0][1], s = den < 0 ? -1 : 1;
      const plain = (m[0][0] + m[0][1] + m[1][0] + m[1][1]) / 4;
      if (Math.abs(plain - answer) < 0.05) continue;
      const prompt = gameTable(g) + 'The only equilibrium of this game is a mixed one. What is ' + me + '’s expected payoff in it?' + PTS;
      if (shows(prompt, answer)) continue;
      const line = function (k) { const v = m[k][0] * num * s + m[k][1] * (den - num) * s; return '(' + fmt(m[k][0]) + ' × ' + fmt(s * num) + ' + ' + fmt(m[k][1]) + ' × ' + fmt(s * (den - num)) + ') ÷ ' + fmt(s * den) + eq(v / (s * den)) + shown(v / (s * den)); };
      const solution = '<p><strong>' + n(shown(answer)) + pointWord(answer) + '.</strong></p><p>In a mixed equilibrium ' + you + '’s mix leaves ' + me + '’s two strategies paying the same. That happens when ' + you + ' plays ' + theirs[0] + ' with probability ' + unitless(fmt(s * num) + ' ÷ ' + fmt(s * den)) + '.</p><p>Then ' +
        mine[0] + ' pays ' + me + ' ' + n(line(0)) + pointWord(answer) + ', and ' + mine[1] + ' pays ' + n(line(1)) + pointWord(answer) + '. Any mix of the two pays that as well.</p>';
      return { kind: 'gt-value', tag: 'mixed equilibrium', params: { g: g, who: who }, prompt: prompt, answer: answer, unit: 'points', solution: solution };
    }
  }

  /* ---------- Practice 7 — a match between two programs ---------- */
  const RULES = [
    'cooperates in every round', 'defects in every round', 'cooperates first, then copies the other’s last move',
    'cooperates until the other defects once, then defects for ever', 'cooperates, and defects only when the other has defected twice in a row'
  ];
  const PAIRS = [[1, 2], [2, 1], [1, 3], [3, 1], [1, 4], [4, 1], [6, 1], [1, 6]];
  const RULE_WSLS = 'cooperates first, repeats its move after 5 or 3 points and changes it after 1 or 0';
  function ruleText(k) { return k === 6 ? RULE_WSLS.replace(/\d/g, function (d) { return unitless(d); }) : RULES[k]; }
  function genMatch(rng) {
    for (let t = 0; t < 100; t++) {
      const pair = MP.pick(rng, PAIRS), rounds = MP.rangeInt(rng, 6, 40), i = pair[0], j = pair[1], answer = total(i, j, rounds);
      const prompt = 'In each round, two cooperators get ' + n('3') + ' points each, two defectors ' + n('1') + ' point each, and a lone defector ' + n('5') + ' points against ' + n('0') + ' points for the other. “' + PROGRAMS[i].name + '” ' + ruleText(i) + '. “' + PROGRAMS[j].name + '” ' + ruleText(j) +
        '. They meet for ' + n(fmt(rounds)) + ' rounds, with no slips. What is the total of “' + PROGRAMS[i].name + '”?' + PTS;
      if (shows(prompt, answer)) continue;
      const seq = moves(i, j, rounds), pay = seq.map(function (m) { return m[0] ? (m[1] ? 3 : 0) : (m[1] ? 5 : 1); });
      const counts = [5, 3, 1, 0].map(function (v) { return [pay.filter(function (x) { return x === v; }).length, v]; }).filter(function (c) { return c[0]; });
      const solution = '<p><strong>' + pts(answer) + '.</strong></p><p>Round by round it scores ' + unitless(pay.slice(0, 4).map(function (v) { return fmt(v); }).join(', ')) + (rounds > 4 ? ' and so on' : '') + '. Over the ' + n(fmt(rounds)) + ' rounds that is ' +
        n(counts.map(function (c) { return fmt(c[0]) + ' × ' + fmt(c[1]); }).join(' + ') + ' = ' + fmt(answer)) + pointWord(answer) + '.</p>';
      return { kind: 'gt-match', tag: 'repeated play', params: { i: i, j: j, rounds: rounds }, prompt: prompt, answer: answer, unit: 'points', solution: solution };
    }
  }

  /* ---------- Practice 8 — how likely another round must be ---------- */
  function dilemma(rng) {
    for (;;) {
      const S = MP.rangeInt(rng, 0, 3), P = S + MP.rangeInt(rng, 1, 5), R = P + MP.rangeInt(rng, 1, 7), T = R + MP.rangeInt(rng, 1, 8);
      if (2 * R > T + S) return { T: T, R: R, P: P, S: S };
    }
  }
  function dilemmaText(d) {
    return 'In a prisoner’s dilemma two cooperators get ' + pts(d.R) + ' each, two defectors get ' + pts(d.P) + ' each, and a lone defector gets ' + pts(d.T) + ' against ' + pts(d.S) + ' for the other.';
  }
  function genPatience(rng) {
    for (let t = 0; t < 200; t++) {
      const d = dilemma(rng), hint = wantsHint(rng), answer = grimNeeds(d.T, d.R, d.P);
      if (Math.abs(1 - 2 * answer) < 0.03) continue;
      const prompt = dilemmaText(d) + ' After every round there is another with probability ' + unitless('w') + '. Both play grim trigger: cooperate until the other defects, then defect for ever. What is the smallest ' + unitless('w') + ' at which defecting does not pay?' +
        (hint ? ' (Compare ' + unitless('R ÷ (1 − w)') + ' for staying loyal with ' + unitless('T + w P ÷ (1 − w)') + ' for defecting.)' : '') + PURE;
      if (shows(prompt, answer)) continue;
      const solution = '<p><strong>' + pure(answer, MP.terminatingShort(answer) ? 6 : 4) + '.</strong></p><p>Loyalty is worth ' + unitless('R ÷ (1 − w)') + '. Defecting takes ' + unitless('T') + ' once and ' + unitless('P') + ' ever after: ' + unitless('T + w P ÷ (1 − w)') + '. Loyalty is at least as good when ' + unitless('w ≥ (T − R) ÷ (T − P)') + '.</p><p>Here that is ' +
        unitless('(' + d.T + ' − ' + d.R + ') ÷ (' + d.T + ' − ' + d.P + ') = ' + (d.T - d.R) + ' ÷ ' + (d.T - d.P) + eq(answer) + shown(answer)) + ': the bigger the temptation, the likelier another round has to be.</p>';
      return { kind: 'gt-patience', tag: 'repeated play', params: { T: d.T, R: d.R, P: d.P, S: d.S, hint: hint }, prompt: prompt, answer: answer, unitless: true, solution: solution };
    }
  }

  /* ---------- Practice 9 — what a long relationship is worth ---------- */
  function genLongRun(rng) {
    for (let t = 0; t < 200; t++) {
      const d = dilemma(rng), w = MP.pick(rng, [0.5, 0.6, 0.75, 0.8, 0.9, 0.95]), loyal = MP.rangeInt(rng, 0, 1) === 1, stop = Number((1 - w).toFixed(6));
      const answer = Number((loyal ? d.R / stop : d.T + w * d.P / stop).toFixed(6)), rounds = Number((1 / stop).toFixed(6));
      const prompt = dilemmaText(d) + ' After every round there is another with probability ' + unitless(fmt(w)) + '. Your partner plays grim trigger: it cooperates until you defect, then defects for ever. What total do you expect if you ' + (loyal ? 'always cooperate' : 'always defect') + '?' + PTS;
      if (shows(prompt, answer)) continue;
      const solution = '<p><strong>' + pts(answer) + '.</strong></p><p>Round one is certain, round two has probability ' + unitless(fmt(w)) + ', round three ' + unitless(fmt(w) + '²') + ', and so on. That adds up to ' + n('1 ÷ (1 − ' + fmt(w) + ') = ' + fmt(rounds)) + ' rounds on average.</p><p>' +
        (loyal ? 'Every one of them pays ' + pts(d.R) + ': ' + n(fmt(d.R) + ' × ' + fmt(rounds) + ' = ' + fmt(answer)) + pointWord(answer) + '.'
          : 'The first pays ' + pts(d.T) + ' and each later one ' + pts(d.P) + ': ' + n(fmt(d.T) + ' + ' + fmt(d.P) + ' × (' + fmt(rounds) + ' − 1) = ' + fmt(answer)) + ' points.') + '</p>';
      return { kind: 'gt-long-run', tag: 'repeated play', params: { T: d.T, R: d.R, P: d.P, S: d.S, w: w, loyal: loyal }, prompt: prompt, answer: answer, unit: 'points', solution: solution };
    }
  }

  /* ---------- Practice 10 — the share at which both strategies do equally well ---------- */
  function popGame(rng, top) { const v = function () { return MP.rangeInt(rng, 0, top); }; return [v(), v(), v(), v()]; }
  function genEven(rng) {
    for (let t = 0; t < 400; t++) {
      const s = popGame(rng, 9), kind = popKind(s), x = evenShare(s);
      if (!(kind === 'tipping' || kind === 'mix') || !(x > 0.05 && x < 0.95) || Math.abs(x - 0.5) < 0.02) continue;
      const answer = 100 * x, num = s[3] - s[1], den = s[0] - s[1] - s[2] + s[3], sg = den < 0 ? -1 : 1;
      const prompt = popTable(s) + 'Players from a large population meet at random. At what share of red do red and blue earn the same on average?' + PCT;
      if (shows(prompt, answer)) continue;
      const solution = '<p><strong>' + n(shown(answer) + '%') + '.</strong></p><p>With ' + unitless('x') + ' for the share of red, red earns ' + unitless(fmt(s[0]) + 'x + ' + fmt(s[1]) + '(1 − x)') + ' and blue earns ' + unitless(fmt(s[2]) + 'x + ' + fmt(s[3]) + '(1 − x)') + '. They are equal at ' +
        unitless('x = ' + fmt(sg * num) + ' ÷ ' + fmt(sg * den)) + ', which is ' + n(shown(answer) + '%') + '.</p><p>' + (kind === 'tipping' ? 'Each does best among its own kind, so this share is a tipping point: above it red grows, below it red shrinks.' : 'Each does best among the other kind, so the population moves toward this share from either side.') + '</p>';
      return { kind: 'gt-even', tag: 'populations', params: { s: s }, prompt: prompt, answer: answer, unit: '%', solution: solution };
    }
  }

  /* ---------- Practice 11 — one generation of following the payoffs ---------- */
  function genNext(rng) {
    for (let t = 0; t < 400; t++) {
      const s = popGame(rng, 9), c = MP.rangeInt(rng, 1, 9), x = c / 10, hint = wantsHint(rng), f = popPay(s, x).map(function (v) { return Number(v.toFixed(6)); });
      const rest = Number((1 - x).toFixed(6)), mean = Number((x * f[0] + rest * f[1]).toFixed(6));
      if (!(f[0] > 0 && f[1] > 0) || Math.abs(f[0] - f[1]) < 0.3) continue;
      const answer = 100 * x * f[0] / mean;
      const prompt = popTable(s) + 'Players from a large population meet at random, and ' + n(fmt(100 * x) + '%') + ' of them are red. Next generation, each colour’s share is multiplied by its average payoff and divided by the average payoff of everyone. What share is red then?' +
        (hint ? ' (Next share = ' + unitless('x × red’s payoff ÷ the average payoff') + '.)' : '') + PCT;
      if (shows(prompt, answer)) continue;
      const solution = '<p><strong>' + n(shown(answer) + '%') + '.</strong></p><p>Red earns ' + n(fmt(x) + ' × ' + fmt(s[0]) + ' + ' + fmt(rest) + ' × ' + fmt(s[1]) + ' = ' + fmt(f[0])) + pointWord(f[0]) + ' and blue ' + n(fmt(x) + ' × ' + fmt(s[2]) + ' + ' + fmt(rest) + ' × ' + fmt(s[3]) + ' = ' + fmt(f[1])) + pointWord(f[1]) + '. Everyone together averages ' +
        n(fmt(x) + ' × ' + fmt(f[0]) + ' + ' + fmt(rest) + ' × ' + fmt(f[1]) + ' = ' + fmt(mean)) + pointWord(mean) + '.</p><p>Next share = ' + unitless('x × red’s payoff ÷ the average payoff') + ', here ' + unitless(fmt(x) + ' × ' + fmt(f[0]) + ' ÷ ' + fmt(mean) + eq(answer / 100) + shown(answer / 100)) + ': red ' + (f[0] > f[1] ? 'earns more than average and grows' : 'earns less than average and shrinks') + '.</p>';
      return { kind: 'gt-next', tag: 'populations', params: { s: s, x: x, hint: hint }, prompt: prompt, answer: answer, unit: '%', solution: solution };
    }
  }

  /* ---------- Practice 12 — where the population ends (word drill) ---------- */
  const END_OUT = ['red takes over', 'blue takes over', 'they settle into a mix'];
  const END_CUES = [
    [END_OUT[0], /(?<!blue (?:and|&) )\bred\b(?! (?:and|&) blue)/i],
    [END_OUT[1], /(?<!red (?:and|&) )\bblue\b(?! (?:and|&) red)/i],
    [END_OUT[2], /\bmix(?:ed|ture)?\b|\bboth (?:stay|survive|remain|persist|coexist)\b|\bcoexist\w*\b/i]
  ];
  function genEnd(rng) {
    const key = MP.rangeInt(rng, 0, 2);
    for (;;) {
      const s = popGame(rng, 9), c = MP.rangeInt(rng, 1, 9), x = c / 10, kind = popKind(s), e = evenShare(s);
      if (s[0] === s[2] || s[1] === s[3] || s[0] + s[1] === 0 || s[2] + s[3] === 0) continue;
      if (Number.isFinite(e) && Math.abs(e - x) < 0.06) continue;
      const end = kind === 'A' ? 0 : kind === 'B' ? 1 : kind === 'mix' ? 2 : x > e ? 0 : 1;
      if (end !== key) continue;
      const list = turned(rng, END_OUT);
      const prompt = popTable(s) + 'Players from a large population meet at random, and shares follow payoffs: whichever colour earns more grows. The population starts ' + n(fmt(100 * x) + '%') + ' red. How does it end? (' + list.join(' — ') + ')';
      const at = Number.isFinite(e) ? n((MP.terminatingShort(100 * e) ? '' : '≈ ') + shown(100 * e) + '%') : '';
      const why = kind === 'A' || kind === 'B' ? (kind === 'A' ? 'Red' : 'Blue') + ' earns more whoever it meets, so it grows from any start.'
        : kind === 'mix' ? 'Red does better among blues and blue does better among reds, so each grows when rare. They meet at the share where both earn the same, ' + at + ' red.'
          : 'Each colour does better among its own kind, so the start decides. The two earn the same at ' + at + ' red, and ' + n(fmt(100 * x) + '%') + ' lies ' + (x > e ? 'above' : 'below') + ' that tipping point.';
      return { kind: 'gt-end', tag: 'populations', params: { s: s, x: x }, outcomes: list, outcome: END_OUT[key], answer: 0, check: reads(END_OUT[key], END_CUES), prompt: prompt, solution: '<p><strong>' + END_OUT[key] + '.</strong></p><p>' + why + '</p>' };
    }
  }

  /* ============================================================
     PLACEMENT — what this module takes for granted
     ============================================================ */
  function p13Expected(rng) {
    for (let t = 0; t < 100; t++) {
      const c = MP.pick(rng, [10, 20, 25, 30, 40, 60, 70, 75, 80]), win = MP.rangeInt(rng, 6, 40), lose = MP.rangeInt(rng, 1, 12), p = c / 100;
      const answer = Number((p * win - (1 - p) * lose).toFixed(6)), rest = Number((1 - p).toFixed(6));
      const prompt = 'A gamble wins ' + pts(win) + ' with probability ' + unitless(fmt(p)) + ' and otherwise loses ' + pts(lose) + '. What is its expected value?' + PTS;
      if (answer === 0 || shows(prompt, answer) || shows(prompt, -answer)) continue;
      return { kind: 'p13-expected', params: { p: p, win: win, lose: lose }, prompt: prompt, answer: answer, unit: 'points',
        solution: '<p>' + n(fmt(p) + ' × ' + fmt(win) + ' − ' + fmt(rest) + ' × ' + fmt(lose) + ' = ' + fmt(answer)) + pointWord(answer) + '.</p>' };
    }
  }
  function p13Cross(rng) {
    for (let t = 0; t < 200; t++) {
      const m1 = MP.rangeInt(rng, 5, 12), m2 = MP.rangeInt(rng, 1, 4), c1 = MP.rangeInt(rng, 1, 9), c2 = MP.rangeInt(rng, 5, 30), answer = (c2 - c1) / (m1 - m2);
      if (c2 <= c1 || !MP.terminatingShort(answer)) continue;
      const prompt = 'For what value of ' + unitless('x') + ' does ' + unitless(m1 + 'x + ' + c1) + ' equal ' + unitless((m2 === 1 ? '' : m2) + 'x + ' + c2) + '? (It is a pure number.)';
      if (shows(prompt, answer)) continue;
      return { kind: 'p13-cross', params: { m1: m1, c1: c1, m2: m2, c2: c2 }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p>Gather the terms: ' + unitless('x = (' + c2 + ' − ' + c1 + ') ÷ (' + m1 + ' − ' + m2 + ') = ' + fmt(answer)) + '.</p>' };
    }
  }
  function p13Weighted(rng) {
    for (let t = 0; t < 200; t++) {
      const c = MP.rangeInt(rng, 1, 9), a = MP.rangeInt(rng, 1, 20), b = MP.rangeInt(rng, 1, 20), x = c / 10, rest = Number((1 - x).toFixed(6)), answer = Number((x * a + rest * b).toFixed(6));
      const prompt = 'In a crowd, ' + n(fmt(100 * x) + '%') + ' of the people score ' + pts(a) + ' and all the others score ' + pts(b) + '. What is the average score?' + PTS;
      if (a === b || shows(prompt, answer)) continue;
      return { kind: 'p13-weighted', params: { x: x, a: a, b: b }, prompt: prompt, answer: answer, unit: 'points',
        solution: '<p>' + n(fmt(x) + ' × ' + fmt(a) + ' + ' + fmt(rest) + ' × ' + fmt(b) + ' = ' + fmt(answer)) + pointWord(answer) + '.</p>' };
    }
  }
  function p13Again(rng) {
    for (let t = 0; t < 100; t++) {
      const w = MP.pick(rng, [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.2, 0.25, 0.75, 0.95, 0.85, 0.35, 0.45, 0.55, 0.65, 0.15, 0.1]), k = MP.rangeInt(rng, 2, 4), answer = Number(Math.pow(w, k).toPrecision(12));
      if (answer < 0.001 || (MP.terminatingShort(answer) && Number(answer.toFixed(6)) !== answer)) continue;      // no more than six decimals to print
      const prompt = 'After each round of a game there is another with probability ' + unitless(fmt(w)) + ', each time independently. What is the probability that at least ' + pure(k) + ' more rounds follow this one?' + PURE;
      if (shows(prompt, answer)) continue;
      return { kind: 'p13-again', params: { w: w, k: k }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p>Independent chances multiply: ' + unitless(new Array(k).fill(fmt(w)).join(' × ') + eq(answer) + shown(answer)) + '.</p>' };
    }
  }
  function p13Iterate(rng) {
    for (let t = 0; t < 200; t++) {
      const f = MP.pick(rng, [0.5, 1.5, 2, 0.8, 1.2]), c = MP.rangeInt(rng, 1, 9), x0 = MP.rangeInt(rng, 2, 12) * 5, x1 = Number((f * x0 + c).toFixed(6)), answer = Number((f * x1 + c).toFixed(6));
      const prompt = 'A rule replaces ' + unitless('x') + ' by ' + unitless(fmt(f) + ' × x + ' + c) + '. Starting from ' + unitless(fmt(x0)) + ', what is ' + unitless('x') + ' after two steps? (It is a pure number.)';
      if (x1 === x0 || shows(prompt, answer)) continue;
      return { kind: 'p13-iterate', params: { f: f, c: c, x0: x0 }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p>' + unitless(fmt(f) + ' × ' + fmt(x0) + ' + ' + c + ' = ' + fmt(x1)) + ', then ' + unitless(fmt(f) + ' × ' + fmt(x1) + ' + ' + c + ' = ' + fmt(answer)) + '.</p>' };
    }
  }

  MP.register('13', {
    title: 'Game theory',
    placement: true,
    placementGens: [p13Expected, p13Cross, p13Weighted, p13Again, p13Iterate],
    exercises: [
      { id: 'gt-expected', gen: genExpected },
      { id: 'gt-switch', gen: genSwitch },
      { id: 'gt-dominant', gen: genDominant },
      { id: 'gt-pure', gen: genPure },
      { id: 'gt-mixed', gen: genMixed },
      { id: 'gt-value', gen: genValue },
      { id: 'gt-match', gen: genMatch },
      { id: 'gt-patience', gen: genPatience },
      { id: 'gt-long-run', gen: genLongRun },
      { id: 'gt-even', gen: genEven },
      { id: 'gt-next', gen: genNext },
      { id: 'gt-end', gen: genEnd }
    ],
    sim: {
      ROWS: ROWS, COLS: COLS, cellName: cellName, bestRows: bestRows, bestCols: bestCols, pureEquilibria: pureEquilibria, equilibria: equilibria,
      isPoint: isPoint, isMixed: isMixed, mixRow: mixRow, mixCol: mixCol, payoffs: payoffs, reply: reply, stretch: stretch,
      popPay: popPay, nextShare: nextShare, shareRun: shareRun, evenShare: evenShare, popKind: popKind,
      PROGRAMS: PROGRAMS, PAY: PAY, ALL: ALL, match: match, fieldOf: fieldOf, average: average, standings: standings, winners: winners, moves: moves, total: total,
      grimNeeds: grimNeeds, titNeeds: titNeeds
    }
  });

  /* ============================================================
     BROWSER PART — the game arena: three panels
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['13'];
    const sim = mod.sim;

    MPUI.chrome({ moduleId: '13' });

    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1501,
      pass: 4,
      next: '14'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 1301,
      items: mod.exercises
    });

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }
    const ACCENT = css('--accent'), INK = css('--ink'), SOFT = css('--ink-soft'), FAINT = css('--ink-faint');
    const PAPER = css('--paper'), UI_FONT = css('--font-ui');
    const el = function (id) { return document.getElementById(id); };
    const put = function (id, text) { el(id).textContent = text; };
    // one row of the band above the plot, where no curve is drawn: the longest of the given wordings that fits
    function band(P, y, options, color) {
      const ctx = P.ctx, room = P.W - P.m.l - P.m.r - 24;
      ctx.font = '11px ' + UI_FONT;
      let text = options[options.length - 1];
      for (let k = 0; k < options.length; k++) {
        if (ctx.measureText(options[k]).width <= room) { text = options[k]; break; }
      }
      const w = ctx.measureText(text).width;
      ctx.fillStyle = PAPER;
      ctx.fillRect(P.m.l + 3, y - 8, w + 10, 16);
      P.label(text, P.m.l + 8, y, { size: 11, color: color || SOFT, mono: false });
    }
    const MARGIN = { l: 48, r: 18, t: 44, b: 30 };
    // the button of a row that stands for the present state is lit, however that state came about
    function light(attr, value) {
      document.querySelectorAll('[' + attr + ']').forEach(function (o) { o.setAttribute('aria-pressed', o.getAttribute(attr) === value ? 'true' : 'false'); });
    }
    function onClick(attr, fn) {
      document.querySelectorAll('[' + attr + ']').forEach(function (b) { b.addEventListener('click', function () { fn(b.getAttribute(attr)); }); });
    }

    const draw = {};
    let activeTab = 'table';
    onClick('data-lab', function (name) {
      activeTab = name;
      light('data-lab', name);
      document.querySelectorAll('[data-lab-stage]').forEach(function (s) { s.style.display = s.getAttribute('data-lab-stage') === name ? '' : 'none'; });
      draw[name]();
    });

    /* ----- Panel 1: one table -----
       Eight payoffs typed by hand. Each best response is marked in its cell; the plot shows both players' best
       responses to every mix, and the finder lists every equilibrium, ranges included. */
    const GAMES = {                                                       // Row's four payoffs, then Column's: Top–Left, Top–Right, Bottom–Left, Bottom–Right
      dilemma: [3, 0, 5, 1, 3, 5, 0, 1], stag: [4, 0, 3, 3, 4, 3, 0, 3], hawk: [0, 5, 1, 3, 0, 1, 5, 3], pennies: [1, -1, -1, 1, -1, 1, 1, -1], tie: [2, 2, 2, 0, 1, 0, 0, 1]
    };
    const LIMIT = 20;
    const table = { v: GAMES.stag.slice(), start: [0, 1], path: [[0, 1]], who: 0, still: 0, seen: {}, end: '' };
    const CELL_KEYS = ['00', '01', '10', '11'];
    const inputOf = function (k) { return el('lab-table-' + (k < 4 ? 'a' : 'b') + CELL_KEYS[k % 4]); };
    function theGame() { const v = table.v; return { a: [[v[0], v[1]], [v[2], v[3]]], b: [[v[4], v[5]], [v[6], v[7]]] }; }
    function restart() { table.path = [table.start.slice()]; table.who = 0; table.still = 0; table.seen = {}; table.end = ''; }
    function nextMove() {
      if (table.end) return;
      const g = theGame(), at = table.path[table.path.length - 1], to = sim.reply(g, at, table.who), key = at.join('') + table.who;
      if (to[0] === at[0] && to[1] === at[1]) table.still++;
      else {
        if (table.seen[key]) { table.end = 'loop'; return; }
        table.seen[key] = true;
        table.still = 0;
        table.path.push(to);
      }
      table.who = 1 - table.who;
      if (table.still === 2) table.end = 'rest';
    }
    function pathText() {
      const names = table.path.map(function (c) { return sim.cellName(c[0], c[1]); }).join(' → ');
      if (table.end === 'rest') return names + ': nobody wants to move';
      if (table.end === 'loop') return names + ', and round again for ever';
      return names + ' (' + (table.who === 0 ? 'Row' : 'Column') + ' moves next)';
    }
    const clean = function (v) { return Number(v.toFixed(9)); };          // an exact half stays one when it is rounded for show
    const span = function (r) { return MP.fmt(r[0], 3) + ' to ' + MP.fmt(r[1], 3); };
    function drawTable() {
      const g = theGame(), cells = sim.pureEquilibria(g), all = sim.equilibria(g), now = table.path[table.path.length - 1];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const ra = sim.bestRows(g, j).indexOf(i) >= 0, rb = sim.bestCols(g, i).indexOf(j) >= 0, here = now[0] === i && now[1] === j;
        put('lab-table-ma' + i + j, ra ? 'best' : '');
        put('lab-table-mb' + i + j, rb ? 'best' : '');
        el('lab-table-cell-' + i + j).setAttribute('data-equilibrium', ra && rb ? 'true' : 'false');
        put('lab-table-note-' + i + j, [ra && rb ? 'equilibrium' : '', here ? 'the players are here' : ''].filter(Boolean).join(', '));
      }
      const mixed = all.filter(sim.isMixed), ranges = all.filter(function (e) { return !sim.isPoint(e); });
      put('lab-table-pure', cells.length ? cells.map(function (c) { return sim.cellName(c[0], c[1]); }).join(' and ') : 'none');
      put('lab-table-mixed', ranges.length ? 'a tie makes a whole range: ' + ranges.map(function (e) { return 'Top ' + (e.p[0] === e.p[1] ? MP.fmt(e.p[0], 3) : span(e.p)) + ' with Left ' + (e.q[0] === e.q[1] ? MP.fmt(e.q[0], 3) : span(e.q)); }).join('; ')
        : mixed.length ? 'Row plays Top with probability ' + MP.fmt(mixed[0].p[0], 4) + ', Column plays Left with probability ' + MP.fmt(mixed[0].q[0], 4) : 'none');
      const pay = mixed.length && !ranges.length ? sim.payoffs(g, mixed[0].p[0], mixed[0].q[0]) : null;
      ['va', 'vb'].forEach(function (k, i) {
        put('lab-table-' + k, pay ? MP.fmt(clean(pay[i]), 4) : ranges.length ? 'no single mix' : 'none');
        put('lab-table-' + k + '-unit', pay ? 'points' : '');
      });
      const dr = [0, 1].map(function (j) { return g.a[0][j] - g.a[1][j]; }), dc = [0, 1].map(function (i) { return g.b[i][0] - g.b[i][1]; });
      const dom = function (d, names) { return d[0] > 0 && d[1] > 0 ? names[0] : d[0] < 0 && d[1] < 0 ? names[1] : 'none'; };
      put('lab-table-dominant', 'Row: ' + dom(dr, sim.ROWS) + '; Column: ' + dom(dc, sim.COLS));
      put('lab-table-path', pathText());
      const known = Object.keys(GAMES).filter(function (k) { return GAMES[k].every(function (x, i) { return x === table.v[i]; }); })[0] || '';
      light('data-table-game', known);
      light('data-table-start', table.start.join(''));

      const P = MPUI.plot.frame(el('lab-table-map'), { height: 340, margin: MARGIN });
      P.setDomain(-0.05, 1.05, -0.05, 1.05);
      P.clear();
      P.grid({ xTicks: [0, 0.25, 0.5, 0.75, 1], yTicks: [0, 0.25, 0.5, 0.75, 1] });
      const shade = function (p, q, color) {
        P.ctx.globalAlpha = 0.14;
        P.ctx.fillStyle = color;
        P.ctx.fillRect(P.sx(q[0]), P.sy(p[1]), P.sx(q[1]) - P.sx(q[0]), P.sy(p[0]) - P.sy(p[1]));
        P.ctx.globalAlpha = 1;
      };
      // Row's best responses: Top where its gain is at least zero, Bottom where it is at most zero, anything where it is zero
      const rows = function (sign) { return sim.stretch(dr[1], dr[0], sign, 0, 1); }, cols = function (sign) { return sim.stretch(dc[1], dc[0], sign, 0, 1); };
      const up = rows(1), down = rows(-1), any = rows(0), left = cols(1), right = cols(-1), either = cols(0);
      const rowStyle = { color: INK, width: 2.6 }, colStyle = { color: ACCENT, width: 2.6, dash: [7, 5] };
      if (any && any[0] < any[1]) shade([0, 1], any, INK);
      else {
        if (up) P.line([{ x: up[0], y: 1 }, { x: up[1], y: 1 }], rowStyle);
        if (down) P.line([{ x: down[0], y: 0 }, { x: down[1], y: 0 }], rowStyle);
        if (any) P.line([{ x: any[0], y: 0 }, { x: any[0], y: 1 }], rowStyle);
      }
      if (either && either[0] < either[1]) shade(either, [0, 1], ACCENT);
      else {
        if (left) P.line([{ x: 1, y: left[0] }, { x: 1, y: left[1] }], colStyle);
        if (right) P.line([{ x: 0, y: right[0] }, { x: 0, y: right[1] }], colStyle);
        if (either) P.line([{ x: 0, y: either[0] }, { x: 1, y: either[0] }], colStyle);
      }
      ranges.forEach(function (e) {
        if (e.p[0] === e.p[1] || e.q[0] === e.q[1]) P.line([{ x: e.q[0], y: e.p[0] }, { x: e.q[1], y: e.p[1] }], { color: INK, width: 6 });
      });
      all.filter(sim.isPoint).forEach(function (e) { P.dot(e.q[0], e.p[0], { r: 6, color: INK, ring: true }); });
      const points = all.filter(sim.isPoint).length;
      const count = ranges.length ? 'a tie: equilibria fill a whole range' + (points ? ', and more stand alone' : '') : points === 1 ? 'one equilibrium' : points + ' equilibria, each a dot';
      band(P, 10, ['across: Column’s chance of Left; up: Row’s chance of Top; dark: Row’s best response; dashed orange: Column’s', 'dark: Row’s best response; dashed orange: Column’s', 'dark: Row; dashed orange: Column']);
      band(P, 25, [count, ranges.length ? 'a whole range of equilibria' : count], ACCENT);
      P.aria('Best responses of both players. Equilibria: ' + all.map(function (e) {
        return sim.isPoint(e) ? 'Top with probability ' + MP.fmt(e.p[0], 3) + ' and Left with probability ' + MP.fmt(e.q[0], 3) : 'a range, Top from ' + span(e.p) + ' and Left from ' + span(e.q);
      }).join('; ') + '.');
    }
    function setGame(v) {
      table.v = v.slice();
      v.forEach(function (x, k) { inputOf(k).value = String(x); });
      restart();
      drawTable();
    }
    draw.table = drawTable;
    table.v.forEach(function (x, k) {
      const input = inputOf(k);
      // while a number is being typed (nothing yet, or a lone minus sign) the last payoff stands; on leaving, the box shows the payoff in use
      input.addEventListener('input', function () {
        const typed = String(input.value).trim(), v = Number(typed);
        if (typed === '' || !Number.isFinite(v)) return;
        table.v[k] = Math.max(-LIMIT, Math.min(LIMIT, Math.round(v))) + 0;
        restart();
        drawTable();
      });
      input.addEventListener('change', function () { input.value = String(table.v[k]); });
    });
    onClick('data-table-game', function (k) { setGame(GAMES[k]); });
    onClick('data-table-start', function (k) { table.start = [Number(k[0]), Number(k[1])]; restart(); drawTable(); });
    el('lab-table-next').addEventListener('click', function () { nextMove(); drawTable(); });
    el('lab-table-reset').addEventListener('click', function () { restart(); drawTable(); });

    /* ----- Panel 2: a crowd that follows its payoffs ----- */
    const CROWDS = { stag: [4, 0, 3, 3], hawk: [0, 5, 1, 3], dilemma: [3, 0, 5, 1] };
    const GENERATIONS = 40, SLIDERS = ['aa', 'ab', 'ba', 'bb'];
    const crowd = { s: CROWDS.stag.slice(), start: 70 };
    const KIND_TEXT = {
      level: 'A and B always earn the same, so the shares never move', A: 'A never earns less than B, so from any start A takes over', B: 'B never earns less than A, so from any start B takes over',
      tipping: 'each does best among its own kind: the share where they earn the same is a tipping point', mix: 'each does best among the other kind: the crowd moves toward the share where they earn the same'
    };
    function drawCrowd() {
      const s = crowd.s, run = sim.shareRun(s, crowd.start / 100, GENERATIONS), even = sim.evenShare(s), kind = sim.popKind(s), has = Number.isFinite(even);
      put('lab-crowd-now', MP.fmt(crowd.start));
      put('lab-crowd-one', MP.fmt(100 * run[1], 4));
      put('lab-crowd-end', MP.fmt(Number((100 * run[GENERATIONS]).toFixed(6)), 4));
      put('lab-crowd-even', has ? MP.fmt(100 * even, 4) : kind === 'level' ? 'every share' : 'none');
      put('lab-crowd-even-unit', has ? '%' : '');
      put('lab-crowd-kind', s[0] + s[1] + s[2] + s[3] === 0 ? 'nobody earns anything, so the shares never move' : KIND_TEXT[kind]);
      put('lab-crowd-start-val', String(crowd.start));
      SLIDERS.forEach(function (k, i) { put('lab-crowd-' + k + '-val', String(s[i])); });
      light('data-crowd-game', Object.keys(CROWDS).filter(function (k) { return CROWDS[k].every(function (x, i) { return x === s[i]; }); })[0] || '');

      const P = MPUI.plot.frame(el('lab-crowd-run'), { height: 320, margin: MARGIN });
      P.setDomain(0, GENERATIONS, -4, 104);
      P.clear();
      P.grid({ xTicks: [0, 10, 20, 30, 40], yTicks: [0, 25, 50, 75, 100] });
      [10, 30, 50, 70, 90].forEach(function (x0) {
        P.ctx.globalAlpha = 0.45;
        P.line(sim.shareRun(s, x0 / 100, GENERATIONS).map(function (x, k) { return { x: k, y: 100 * x }; }), { color: FAINT, width: 1 });
        P.ctx.globalAlpha = 1;
      });
      if (has) P.line([{ x: 0, y: 100 * even }, { x: GENERATIONS, y: 100 * even }], { color: INK, width: 1.2, dash: [5, 5] });
      const pts = run.map(function (x, k) { return { x: k, y: 100 * x }; });
      P.line(pts, { color: ACCENT, width: 2.4 });
      pts.forEach(function (p) { P.dot(p.x, p.y, { r: 2.6, color: ACCENT }); });
      band(P, 10, ['share of A in the crowd, in %, over ' + GENERATIONS + ' generations, starting at ' + crowd.start + '%', 'share of A in %, over ' + GENERATIONS + ' generations', 'share of A in %']);
      band(P, 25, [has ? 'dashed: A and B earn the same at ' + MP.fmt(100 * even, 4) + '%' : 'no share strictly between makes A and B earn the same', has ? 'equal at ' + MP.fmt(100 * even, 4) + '%' : 'no balance point'], ACCENT);
      P.aria('The share of A goes from ' + crowd.start + '% to ' + MP.fmt(100 * run[GENERATIONS], 3) + '% in ' + GENERATIONS + ' generations. ' + KIND_TEXT[kind] + '.');

      const top = Math.max(1, s[0], s[1], s[2], s[3]), Q = MPUI.plot.frame(el('lab-crowd-pay'), { height: 280, margin: MARGIN });
      Q.setDomain(0, 100, -0.05 * top, 1.05 * top);
      Q.clear();
      Q.grid({ xTicks: [0, 25, 50, 75, 100] });
      Q.line([{ x: 0, y: s[1] }, { x: 100, y: s[0] }], { color: INK, width: 2.4 });
      Q.line([{ x: 0, y: s[3] }, { x: 100, y: s[2] }], { color: ACCENT, width: 2.4, dash: [7, 5] });
      if (has) Q.dot(100 * even, sim.popPay(s, even)[0], { r: 5, color: INK, ring: true });
      band(Q, 10, ['points earned on average, for each share of A in %', 'points, by the share of A in %', 'points by share of A']);
      band(Q, 25, ['dark: what A earns; dashed orange: what B earns', 'dark: A; dashed orange: B'], ACCENT);
      Q.aria('A earns from ' + s[1] + ' points when it is rare to ' + s[0] + ' points when everyone plays it; B earns from ' + s[3] + ' points to ' + s[2] + ' points.' + (has ? ' The lines cross at ' + MP.fmt(100 * even, 3) + '%.' : ''));
    }
    draw.crowd = drawCrowd;
    el('lab-crowd-start').addEventListener('input', function () { crowd.start = Math.round(Number(el('lab-crowd-start').value)); drawCrowd(); });
    SLIDERS.forEach(function (k, i) { el('lab-crowd-' + k).addEventListener('input', function () { crowd.s[i] = Math.round(Number(el('lab-crowd-' + k).value)); drawCrowd(); }); });
    onClick('data-crowd-game', function (name) {
      crowd.s = CROWDS[name].slice();
      SLIDERS.forEach(function (k, i) { el('lab-crowd-' + k).value = String(crowd.s[i]); });
      drawCrowd();
    });

    /* ----- Panel 3: the tournament ----- */
    const RUNS = { short: [5, 0], long: [200, 0], slips: [200, 1] };
    const arena = { mask: sim.ALL, rounds: 200, slip: 0 };
    const TIT = 2;
    function drawArena() {
      const slip = arena.slip / 100, rows = sim.standings(arena.mask, arena.rounds, slip), first = rows.filter(function (r) { return r.place === 1; }), low = rows[rows.length - 1];
      const last = rows.filter(function (r) { return r.place === low.place; }), tit = rows.filter(function (r) { return r.i === TIT; })[0];
      const names = function (list) { return list.map(function (r) { return r.name; }).join(' and '); };
      put('lab-arena-winner', names(first));
      put('lab-arena-top', MP.fmt(clean(rows[0].score), 4));
      put('lab-arena-last', names(last));
      put('lab-arena-low', MP.fmt(clean(low.score), 4));
      put('lab-arena-tit', tit ? tit.place + ' of ' + rows.length + (rows.filter(function (r) { return r.place === tit.place; }).length > 1 ? ', tied' : '') : 'not entered');
      put('lab-arena-rounds-val', String(arena.rounds));
      put('lab-arena-slip-val', String(arena.slip));
      document.querySelectorAll('[data-arena-program]').forEach(function (b) { b.setAttribute('aria-pressed', (arena.mask >> Number(b.getAttribute('data-arena-program'))) & 1 ? 'true' : 'false'); });
      light('data-arena-run', Object.keys(RUNS).filter(function (k) { return arena.mask === sim.ALL && RUNS[k][0] === arena.rounds && RUNS[k][1] === arena.slip; })[0] || '');

      const canvas = el('lab-arena-table'), ROW = 28;
      let P = MPUI.plot.frame(canvas, { height: 44 + ROW * rows.length + 12, margin: { l: 0, r: 0, t: 44, b: 12 } });
      const wide = P.W >= 520, gutter = wide ? 176 : 112, room = P.W - gutter - 58;
      P.clear();
      const label = function (r) { return r.place + '  ' + (wide ? r.name : r.short); };
      rows.forEach(function (r, k) {
        const y = 44 + ROW * k + ROW / 2;
        P.ctx.fillStyle = r.place === 1 ? ACCENT : SOFT;
        P.ctx.fillRect(gutter, y - 8, Math.max(1, room * r.score / 5), 16);
        P.label(label(r), 12, y, { size: 12, color: INK, mono: false });
        P.label(clean(r.score).toFixed(3), gutter + Math.max(1, room * r.score / 5) + 6, y, { size: 12, color: INK });
      });
      const what = arena.rounds + (arena.rounds === 1 ? ' round' : ' rounds') + ' a match' + (arena.slip ? ', ' + arena.slip + '% of moves slip' : ', no slips');
      const caption = function (options, y) {
        P.ctx.font = '11px ' + UI_FONT;
        P.label(options.filter(function (t) { return P.ctx.measureText(t).width <= P.W - 28; })[0] || options[options.length - 1], 12, y, { size: 11, color: SOFT, mono: false });
      };
      caption(['average points per round, over every program entered: ' + what, 'points per round: ' + what, what], 14);
      P.aria('Standings: ' + rows.map(function (r) { return r.place + ', ' + r.name + ', ' + clean(r.score).toFixed(3); }).join('; ') + '.');

      const n = rows.length, left = 30, cell = Math.min(64, (P.W - left - 10) / n), high = 30;
      P = MPUI.plot.frame(el('lab-arena-grid'), { height: Math.round(54 + high * n + 10), margin: { l: 0, r: 0, t: 0, b: 0 } });
      P.clear();
      caption(['row against column, both numbered by standing: average points per round to the row', 'points per round to the row, against the column', 'points to the row'], 14);
      rows.forEach(function (r, i) {
        P.label(String(i + 1), left - 10, 54 + high * i + high / 2, { size: 11, color: FAINT, align: 'right' });
        P.label(String(i + 1), left + cell * i + cell / 2, 42, { size: 11, color: FAINT, align: 'center' });
        rows.forEach(function (c, j) {
          const v = clean(sim.match(r.i, c.i, arena.rounds, slip)[0]), x = left + cell * j, y = 54 + high * i;
          P.ctx.globalAlpha = 0.04 + 0.4 * v / 5;
          P.ctx.fillStyle = INK;
          P.ctx.fillRect(x + 1, y + 1, cell - 2, high - 2);
          P.ctx.globalAlpha = 1;
          P.label(cell >= 34 ? v.toFixed(2) : v.toFixed(1), x + cell / 2, y + high / 2, { size: 11, color: INK, align: 'center' });
        });
      });
      P.aria('Points per round to each program against each other. ' + rows.map(function (r) { return r.name + ': ' + rows.map(function (c) { return sim.match(r.i, c.i, arena.rounds, slip)[0].toFixed(2) + ' against ' + c.name; }).join(', '); }).join('. ') + '.');
    }
    draw.arena = drawArena;
    onClick('data-arena-program', function (k) {
      const mask = arena.mask ^ (1 << Number(k));
      if (sim.fieldOf(mask).length < 2) return;                          // a tournament needs two programs
      arena.mask = mask;
      drawArena();
    });
    onClick('data-arena-run', function (k) {
      arena.mask = sim.ALL; arena.rounds = RUNS[k][0]; arena.slip = RUNS[k][1];
      el('lab-arena-rounds').value = String(arena.rounds);
      el('lab-arena-slip').value = String(arena.slip);
      drawArena();
    });
    el('lab-arena-rounds').addEventListener('input', function () { arena.rounds = Math.max(1, Math.round(Number(el('lab-arena-rounds').value))); drawArena(); });
    el('lab-arena-slip').addEventListener('input', function () { arena.slip = Math.round(Number(el('lab-arena-slip').value)); drawArena(); });

    /* every panel is filled in on arrival; a hidden one is drawn again when its tab opens, at its true width */
    drawTable();
    drawCrowd();
    drawArena();
    MPUI.onResize(function () { draw[activeTab](); });
  });
})();
