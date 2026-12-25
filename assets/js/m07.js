/* ============================================================
   Remath Lab module 07 — Probability & expected value.
   Pure part (generators, answers, solutions, simulations) is
   defined for every environment; the headless checker runs it
   without DOM and recomputes every answer through its own exact
   rational path. The interactive wiring below the guard is
   browser-only: the probability lab.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }

  // How a probability question invites its answer. `percent` marks the
  // questions that ask for a percentage (the engine then reads a bare
  // "16.67" as 16.67%).
  const FORM = ' (Give a fraction or a decimal. A percentage is fine too.)';
  const AS_PCT = ' (Give it as a percentage.)';
  const COLORS = ['red', 'blue', 'green', 'yellow', 'white', 'black'];
  const FACE_WORD = ['one', 'two', 'three', 'four', 'five', 'six'];
  const FACE_PLURAL = ['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'];

  // A probability k/d with every way of saying it, all computed: the
  // reduced fraction, a short decimal (fractions that repeat are never
  // printed as long decimals) and a percentage.
  function chance(k, d) {
    const g = MP.gcd(k, d);
    const value = k / d;
    const exact = MP.ratioText(k, d);
    const terminates = exact.indexOf('/') < 0;
    return {
      frac: MP.fracStr(k, d),
      num: k / g, den: d / g,
      value: value, terminates: terminates,
      dec: terminates ? exact : MP.fmt(Number(value.toPrecision(3))),
      pct: terminates ? MP.ratioText(100 * k, d) : MP.fmt(Number((100 * value).toPrecision(4)))
    };
  }

  // "3/8 = 0.375 (37.5%)" — or "1/6 ≈ 0.167 (about 16.67%)"
  function showChance(c) {
    if (c.frac === '0') return n('0');
    return n(c.frac) + (c.terminates ? ' = ' + n(c.dec) : ' ≈ ' + n(c.dec)) +
      (c.terminates ? ' (' : ' (about ') + n(c.pct) + '%)';
  }

  function drawColors(rng, k) {
    const pool = COLORS.slice();
    const out = [];
    while (out.length < k) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return out;
  }
  function marbles(k, color) { return n(MP.fmt(k)) + ' ' + color + (k === 1 ? ' marble' : ' marbles'); }
  function bag(counts, colors) {
    const parts = counts.map(function (c, i) { return marbles(c, colors[i]); });
    return parts.length === 2 ? parts[0] + ' and ' + parts[1]
      : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }
  const dieWord = function (x) { return 'a ' + FACE_WORD[x - 1]; };

  /* Practice 1 — equally likely outcomes: favourable over total */
  function genProbBasic(rng) {
    for (let t = 0; t < 40; t++) {
      const colors = drawColors(rng, 3);
      const counts = [MP.rangeInt(rng, 1, 9), MP.rangeInt(rng, 1, 9), MP.rangeInt(rng, 1, 9)];
      const ask = MP.rangeInt(rng, 0, 2);
      const total = counts[0] + counts[1] + counts[2];
      const x = counts[ask];
      const answer = x / total;
      const prompt = 'A bag holds ' + bag(counts, colors) + '. One marble is drawn at random. What is the probability that it is ' + colors[ask] + '?' + FORM;
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'prob-basic', tag: 'counting chances', prob: true,
        params: { counts: counts.slice(), ask: ask },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>Of the ' + n(MP.fmt(total)) + ' marbles, ' + n(MP.fmt(x)) + (x === 1 ? ' is' : ' are') + ' ' + colors[ask] +
          ', and every marble is equally likely to be drawn.</p>' +
          '<p>So the probability of drawing ' + colors[ask] + ' is ' + showChance(chance(x, total)) + '.</p>'
      };
    }
  }

  /* Practice 2 — "or" adds the chances of events that cannot both happen */
  const DIE_MIX = [
    { text: 'an even number', faces: [2, 4, 6], other: 'a 5', ofaces: [5] },
    { text: 'an odd number', faces: [1, 3, 5], other: 'a 4', ofaces: [4] },
    { text: 'a number greater than 4', faces: [5, 6], other: 'a 1', ofaces: [1] },
    { text: 'a number less than 3', faces: [1, 2], other: 'a 6', ofaces: [6] },
    { text: 'a prime number', faces: [2, 3, 5], other: 'a 6', ofaces: [6] }
  ];
  function genProbOr(rng) {
    const family = MP.pick(rng, ['die2', 'die3', 'die-mix', 'bag']);
    if (family === 'die2') {
      const a = MP.rangeInt(rng, 1, 5);
      const b = MP.rangeInt(rng, a + 1, 6);
      return {
        kind: 'prob-or', tag: 'or means add', prob: true,
        params: { family: 'die', faces: [a, b] },
        prompt: 'A fair die is rolled once. What is the probability that it shows ' + n(MP.fmt(a)) + ' or ' + n(MP.fmt(b)) + '?' + FORM,
        answer: 2 / 6,
        solution:
          '<p>A die cannot land on ' + n(MP.fmt(a)) + ' and ' + n(MP.fmt(b)) + ' at once, so the two chances add: ' +
          n(MP.fracStr(1, 6)) + ' + ' + n(MP.fracStr(1, 6)) + ' = ' + n(MP.fracStr(2, 6)) + '.</p>' +
          '<p>P = ' + showChance(chance(2, 6)) + '.</p>'
      };
    }
    if (family === 'die3') {
      const x = MP.rangeInt(rng, 1, 4);
      const y = MP.rangeInt(rng, x + 1, 5);
      const z = MP.rangeInt(rng, y + 1, 6);
      return {
        kind: 'prob-or', tag: 'or means add', prob: true,
        params: { family: 'die', faces: [x, y, z] },
        prompt: 'A fair die is rolled once. What is the probability that it shows ' + n(MP.fmt(x)) + ', ' + n(MP.fmt(y)) + ' or ' + n(MP.fmt(z)) + '?' + FORM,
        answer: 3 / 6,
        solution:
          '<p>The three faces are mutually exclusive, so their chances add: ' +
          n(MP.fracStr(1, 6)) + ' + ' + n(MP.fracStr(1, 6)) + ' + ' + n(MP.fracStr(1, 6)) + ' = ' + n(MP.fracStr(3, 6)) + '.</p>' +
          '<p>P = ' + showChance(chance(3, 6)) + '.</p>'
      };
    }
    if (family === 'die-mix') {
      const m = MP.pick(rng, DIE_MIX);
      const count = m.faces.length + m.ofaces.length;
      return {
        kind: 'prob-or', tag: 'or means add', prob: true,
        params: { family: 'die', faces: m.faces.concat(m.ofaces) },
        prompt: 'A fair die is rolled once. What is the probability that it shows ' + m.text + ' or ' + m.other + '?' + FORM,
        answer: count / 6,
        solution:
          '<p>' + m.text.charAt(0).toUpperCase() + m.text.slice(1) + ' covers ' + n(MP.fmt(m.faces.length)) + ' faces and ' + m.other + ' covers ' +
          n(MP.fmt(m.ofaces.length)) + ' more, with no face counted twice: ' + n(MP.fmt(m.faces.length)) + '/6 + ' + n(MP.fmt(m.ofaces.length)) + '/6 = ' + n(MP.fmt(count)) + '/6.</p>' +
          '<p>P = ' + showChance(chance(count, 6)) + '.</p>'
      };
    }
    const colors = drawColors(rng, 3);
    const counts = [MP.rangeInt(rng, 1, 9), MP.rangeInt(rng, 1, 9), MP.rangeInt(rng, 1, 9)];
    const first = MP.rangeInt(rng, 0, 2);
    const second = (first + 1 + MP.rangeInt(rng, 0, 1)) % 3;
    const total = counts[0] + counts[1] + counts[2];
    const both = counts[first] + counts[second];
    return {
      kind: 'prob-or', tag: 'or means add', prob: true,
      params: { family: 'bag', counts: counts.slice(), ask: [first, second] },
      prompt: 'A bag holds ' + bag(counts, colors) + '. One marble is drawn at random. What is the probability that it is ' + colors[first] + ' or ' + colors[second] + '?' + FORM,
      answer: both / total,
      solution:
        '<p>The ' + colors[first] + ' and ' + colors[second] + ' marbles together are ' + n(MP.fmt(both)) + ' of the ' + n(MP.fmt(total)) +
        '. A single draw cannot be both colours, so the chances add.</p>' +
        '<p>P = ' + showChance(chance(both, total)) + '.</p>'
    };
  }

  /* Practice 3 — the complement: P(not A) = 1 − P(A) */
  function genProbComplement(rng) {
    const family = MP.pick(rng, ['die', 'bag', 'spinner', 'coin']);
    if (family === 'die') {
      const x = MP.rangeInt(rng, 1, 6);
      return {
        kind: 'prob-complement', tag: 'the complement', prob: true,
        params: { family: 'die', face: x },
        prompt: 'A fair die is rolled once. What is the probability that it does not show ' + dieWord(x) + '?' + FORM,
        answer: 5 / 6,
        solution:
          '<p>Everything except ' + dieWord(x) + ' is the other five faces of the six.</p>' +
          '<p>P(not ' + dieWord(x) + ') = 1 − P(' + dieWord(x) + ') = ' + n('1 − ' + MP.fracStr(1, 6)) + ' = ' + showChance(chance(5, 6)) + '.</p>'
      };
    }
    if (family === 'bag') {
      const colors = drawColors(rng, 2);
      const a = MP.rangeInt(rng, 1, 9);
      const b = MP.rangeInt(rng, 1, 9);
      return {
        kind: 'prob-complement', tag: 'the complement', prob: true,
        params: { family: 'bag', counts: [a, b] },
        prompt: 'A bag holds ' + bag([a, b], colors) + '. One marble is drawn at random. What is the probability that it is not ' + colors[0] + '?' + FORM,
        answer: b / (a + b),
        solution:
          '<p>Not drawing ' + colors[0] + ' means drawing ' + colors[1] + '. This is the complement rule: P(not A) = 1 − P(A).</p>' +
          '<p>P = ' + n('1 − ' + MP.fracStr(a, a + b)) + ' = ' + showChance(chance(b, a + b)) + '.</p>'
      };
    }
    if (family === 'spinner') {
      const N = MP.rangeInt(rng, 4, 12);
      const K = MP.rangeInt(rng, 1, N - 1);
      return {
        kind: 'prob-complement', tag: 'the complement', prob: true,
        params: { family: 'spinner', sectors: N, blue: K },
        prompt: 'A spinner has ' + n(MP.fmt(N)) + ' equal sectors, ' + n(MP.fmt(K)) + ' of them blue. What is the probability that it does not land on blue?' + FORM,
        answer: (N - K) / N,
        solution:
          '<p>Of the ' + n(MP.fmt(N)) + ' sectors, ' + n(MP.fmt(N - K)) + (N - K === 1 ? ' is' : ' are') + ' not blue.</p>' +
          '<p>P(not blue) = ' + n('1 − ' + MP.fracStr(K, N)) + ' = ' + showChance(chance(N - K, N)) + '.</p>'
      };
    }
    const k = MP.rangeInt(rng, 2, 6);
    const face = MP.pick(rng, ['tails', 'heads']);
    const other = face === 'tails' ? 'heads' : 'tails';
    return {
      kind: 'prob-complement', tag: 'the complement', prob: true,
      params: { family: 'coin', flips: k, face: face },
      prompt: 'A fair coin is flipped ' + n(MP.fmt(k)) + ' times. What is the probability of getting at least one ' + (face === 'tails' ? 'tail' : 'head') + '?' + FORM,
      answer: 1 - Math.pow(2, -k),
      solution:
        '<p>The only run with no ' + face + ' is ' + n(MP.fmt(k)) + ' ' + other + ' in a row, with probability ' + n('(1/2)^' + MP.fmt(k)) + ' = ' + n(MP.fracStr(1, Math.pow(2, k))) + '.</p>' +
        '<p>At least one is the complement: P = ' + n('1 − ' + MP.fracStr(1, Math.pow(2, k))) + ' = ' + showChance(chance(Math.pow(2, k) - 1, Math.pow(2, k))) + '.</p>'
    };
  }

  /* Practice 4 — two dice: thirty-six equally likely pairs */
  const DICE_EVENTS = (function () {
    const ev = [];
    for (let s = 2; s <= 12; s++) ev.push({ type: 'sum', a: s, text: 'the two dice show a total of ' + s });
    for (let x = 1; x <= 6; x++) ev.push({ type: 'atleast', a: x, text: 'at least one die shows ' + x });
    for (let x = 1; x <= 6; x++) ev.push({ type: 'exactone', a: x, text: 'exactly one die shows ' + x });
    ev.push({ type: 'same', a: 0, text: 'both dice show the same number' });
    for (let k = 4; k <= 10; k++) ev.push({ type: 'sumge', a: k, text: 'the total is ' + k + ' or more' });
    for (let k = 4; k <= 10; k++) ev.push({ type: 'sumle', a: k, text: 'the total is ' + k + ' or less' });
    for (let d = 1; d <= 5; d++) ev.push({ type: 'diff', a: d, text: 'the numbers differ by exactly ' + d });
    [2, 3, 5, 6, 8, 10, 12, 18, 24, 36].forEach(function (p) { ev.push({ type: 'product', a: p, text: 'the two numbers multiply to ' + p }); });
    for (let m = 2; m <= 4; m++) ev.push({ type: 'bothge', a: m, text: 'both dice show ' + m + ' or more' });
    ev.push({ type: 'redgt', a: 0, text: 'the red die shows more than the blue one' });
    ev.push({ type: 'sumeven', a: 0, text: 'the total is even' });
    for (let k = 1; k <= 6; k++) ev.push({ type: 'max', a: k, text: 'the higher of the two numbers is ' + k });
    return ev;
  })();

  // How many of the 36 pairs qualify — by formula, not by listing them
  // (the checker counts the pairs itself).
  function diceCount(type, a) {
    switch (type) {
      case 'sum': return 6 - Math.abs(a - 7);
      case 'atleast': return 11;
      case 'exactone': return 10;
      case 'same': return 6;
      case 'diff': return 2 * (6 - a);
      case 'bothge': return (7 - a) * (7 - a);
      case 'redgt': return 15;
      case 'sumeven': return 18;
      case 'max': return 2 * a - 1;
      case 'sumge': return a <= 7 ? 36 - (a - 1) * (a - 2) / 2 : (13 - a) * (14 - a) / 2;
      case 'sumle': return a <= 7 ? a * (a - 1) / 2 : 36 - (12 - a) * (13 - a) / 2;
      default: {
        let c = 0;
        for (let d = 1; d <= 6; d++) if (a % d === 0 && a / d <= 6) c++;
        return c;
      }
    }
  }
  function diceWhy(type, a, c) {
    switch (type) {
      case 'sum': return 'The splits of ' + n(MP.fmt(a)) + ' across two dice number ' + n(MP.fmt(c)) + '.';
      case 'atleast': return 'Of the 36 pairs, 25 show no ' + n(MP.fmt(a)) + ' at all; the other ' + n(MP.fmt(c)) + ' show at least one.';
      case 'exactone': return 'One die shows ' + n(MP.fmt(a)) + ' and the other shows one of the five other faces, on either die: 2 × 5 = ' + n(MP.fmt(c)) + ' pairs.';
      case 'same': return 'The doubles run from 1 + 1 to 6 + 6: ' + n(MP.fmt(c)) + ' pairs.';
      case 'diff': return 'Counting both orders and both sides: ' + n(MP.fmt(c)) + ' pairs differ by exactly ' + n(MP.fmt(a)) + '.';
      case 'bothge': return 'Each die shows ' + n(MP.fmt(a)) + ' or more on ' + n(7 - a) + ' of its faces, so ' + n(7 - a) + ' × ' + n(7 - a) + ' = ' + n(MP.fmt(c)) + ' pairs qualify.';
      case 'redgt': return 'By symmetry the red die is higher as often as the blue one is: ' + n(MP.fmt(c)) + ' pairs each, with 6 ties.';
      case 'sumeven': return 'The total is even exactly when the two dice agree in parity: ' + n(MP.fmt(c)) + ' pairs.';
      case 'max': return 'Both dice at most ' + n(MP.fmt(a)) + ' happens in ' + n(a * a) + ' pairs and both at most ' + n(a - 1) + ' in ' + n((a - 1) * (a - 1)) + '; the difference, ' + n(MP.fmt(c)) + ' pairs, has ' + n(MP.fmt(a)) + ' as its higher number.';
      default: return n(MP.fmt(c)) + ' of the 36 pairs qualify.';
    }
  }
  function genProbTwoDice(rng) {
    const ev = MP.pick(rng, DICE_EVENTS);
    const c = diceCount(ev.type, ev.a);
    return {
      kind: 'prob-two-dice', tag: 'two dice', prob: true,
      params: { type: ev.type, a: ev.a },
      prompt: 'Two fair dice are rolled, one red and one blue. What is the probability that ' + ev.text + '?' + FORM,
      answer: c / 36,
      solution:
        '<p>Two dice make ' + n('6 × 6 = 36') + ' equally likely pairs. ' + diceWhy(ev.type, ev.a, c) + '</p>' +
        '<p>So P = ' + showChance(chance(c, 36)) + '.</p>'
    };
  }

  /* Practice 5 — "and" multiplies the chances of independent events */
  const DIE_COIN = [
    { text: 'a six', faces: 1, coin: 'heads' },
    { text: 'an even number', faces: 3, coin: 'tails' },
    { text: 'a number greater than 4', faces: 2, coin: 'heads' },
    { text: 'a prime number', faces: 3, coin: 'heads' },
    { text: 'a six', faces: 1, coin: 'tails' },
    { text: 'an odd number', faces: 3, coin: 'heads' }
  ];
  const TWO_DICE_AND = [
    { text: 'both dice show an even number', faces: 3 },
    { text: 'both dice show a six', faces: 1 },
    { text: 'both dice show 5 or more', faces: 2 },
    { text: 'neither die shows a six', faces: 5 }
  ];
  function genProbAnd(rng) {
    const family = MP.pick(rng, ['coins', 'bag2', 'bag2', 'dicecoin', 'twodice']);
    if (family === 'coins') {
      const k = MP.rangeInt(rng, 2, 6);
      const h = MP.rangeInt(rng, 0, k);
      const headWord = h === 1 ? ' head' : ' heads';
      const ways = MP.evalCalc('ncr(' + k + ',' + h + ')');
      return {
        kind: 'prob-and', tag: 'and means multiply', prob: true,
        params: { family: 'coins', flips: k, heads: h },
        prompt: 'A fair coin is flipped ' + n(MP.fmt(k)) + ' times. What is the probability of getting exactly ' + n(MP.fmt(h)) + headWord + '?' + FORM,
        answer: ways / Math.pow(2, k),
        solution:
          '<p>Any one sequence of ' + n(MP.fmt(k)) + ' flips has probability ' + n('(1/2)^' + MP.fmt(k)) + ' = ' + n(MP.fracStr(1, Math.pow(2, k))) +
          ', because the flips are independent and their chances multiply. Of those sequences, ' + n(MP.fmt(ways)) + ' show exactly ' + n(MP.fmt(h)) + headWord + '.</p>' +
          '<p>So P = ' + n(ways + ' × ' + MP.fracStr(1, Math.pow(2, k))) + ' = ' + showChance(chance(ways, Math.pow(2, k))) + '.</p>'
      };
    }
    if (family === 'bag2') {
      const colors = drawColors(rng, 2);
      const a = MP.rangeInt(rng, 1, 9);
      const b = MP.rangeInt(rng, 1, 9);
      const T = a + b;
      const v = MP.rangeInt(rng, 0, 3);
      const text = ['the first marble is ' + colors[0] + ' and the second is ' + colors[1],
        'the first marble is ' + colors[1] + ' and the second is ' + colors[0],
        'both marbles are ' + colors[0],
        'both marbles are ' + colors[1]][v];
      // first draw: colours[0] for variants 0 and 2; second draw: colours[0] for 1 and 2
      const p1 = v === 0 || v === 2 ? a : b;
      const p2 = v === 1 || v === 2 ? a : b;
      return {
        kind: 'prob-and', tag: 'and means multiply', prob: true,
        params: { family: 'bag2', counts: [a, b], variant: v },
        prompt: 'A bag holds ' + bag([a, b], colors) + '. One marble is drawn, put back, and the bag shaken before a second draw. What is the probability that ' + text + '?' + FORM,
        answer: (p1 / T) * (p2 / T),
        solution:
          '<p>Putting the first marble back keeps the draws independent, so their chances multiply.</p>' +
          '<p>P = ' + n(MP.fracStr(p1, T) + ' × ' + MP.fracStr(p2, T)) + ' = ' + showChance(chance(p1 * p2, T * T)) + '.</p>'
      };
    }
    if (family === 'dicecoin') {
      const d = MP.pick(rng, DIE_COIN);
      return {
        kind: 'prob-and', tag: 'and means multiply', prob: true,
        params: { family: 'dicecoin', faces: d.faces },
        prompt: 'A fair die is rolled and a fair coin is flipped. What is the probability of ' + d.text + ' and ' + d.coin + '?' + FORM,
        answer: (d.faces / 6) * 0.5,
        solution:
          '<p>The die and the coin do not influence each other, so the chances multiply: ' + n(MP.fracStr(d.faces, 6)) + ' × ' + n(MP.fracStr(1, 2)) + '.</p>' +
          '<p>P = ' + showChance(chance(d.faces, 12)) + '.</p>'
      };
    }
    const d = MP.pick(rng, TWO_DICE_AND);
    return {
      kind: 'prob-and', tag: 'and means multiply', prob: true,
      params: { family: 'twodice', faces: d.faces },
      prompt: 'Two fair dice are rolled. What is the probability that ' + d.text + '?' + FORM,
      answer: (d.faces / 6) * (d.faces / 6),
      solution:
        '<p>On its own, each die qualifies on ' + n(MP.fmt(d.faces)) + ' of its 6 faces; the dice are independent, so the chances multiply: ' +
        n(MP.fracStr(d.faces, 6) + ' × ' + MP.fracStr(d.faces, 6)) + '.</p>' +
        '<p>P = ' + showChance(chance(d.faces * d.faces, 36)) + '.</p>'
    };
  }

  /* Practice 6 — a probability is a long-run share: how many to expect */
  function genProbCount(rng) {
    const family = MP.pick(rng, ['die', 'coin', 'bag']);
    let prompt, answer, why, what, params;
    if (family === 'die') {
      const x = MP.rangeInt(rng, 1, 6);
      const N = 6 * MP.rangeInt(rng, 2, 100);
      answer = N / 6;
      what = 'rolls';
      params = { family: 'die', face: x, rolls: N };
      prompt = 'A fair die is rolled ' + n(MP.fmt(N)) + ' times. About how many ' + FACE_PLURAL[x - 1] + ' should you expect, in the long run?';
      why = 'Each roll shows ' + dieWord(x) + ' with probability ' + n(MP.fracStr(1, 6)) + ', so across ' + n(MP.fmt(N)) + ' rolls about ' + n(MP.fmt(N) + ' × ' + MP.fracStr(1, 6)) + ' are ' + FACE_PLURAL[x - 1];
    } else if (family === 'coin') {
      const N = 2 * MP.rangeInt(rng, 5, 250);
      answer = N / 2;
      what = 'flips';
      params = { family: 'coin', flips: N };
      prompt = 'A fair coin is flipped ' + n(MP.fmt(N)) + ' times. About how many heads should you expect, in the long run?';
      why = 'Each flip is heads with probability ' + n(MP.fracStr(1, 2)) + ', so across ' + n(MP.fmt(N)) + ' flips about ' + n(MP.fmt(N) + ' × ' + MP.fracStr(1, 2)) + ' are heads';
    } else {
      const colors = drawColors(rng, 2);
      const a = MP.rangeInt(rng, 1, 9);
      const b = MP.rangeInt(rng, 1, 9);
      const T = a + b;
      const M = T * MP.rangeInt(rng, 2, 40);
      answer = a * M / T;
      what = 'draws';
      params = { family: 'bag', counts: [a, b], draws: M };
      prompt = 'A bag holds ' + bag([a, b], colors) + '. A marble is drawn ' + n(MP.fmt(M)) + ' times, put back after each draw. About how many ' + colors[0] + ' marbles should you expect, in the long run?';
      why = 'Each draw is ' + colors[0] + ' with probability ' + n(MP.fracStr(a, T)) + ', so across ' + n(MP.fmt(M)) + ' draws about ' + n(MP.fmt(M) + ' × ' + MP.fracStr(a, T)) + ' are ' + colors[0];
    }
    if (MP.standaloneNum(prompt, answer)) return genProbCount(rng);
    return {
      kind: 'prob-count', tag: 'how many to expect',
      params: params,
      prompt: prompt,
      answer: answer,
      solution: '<p>' + why + ': about ' + n(MP.fmt(answer)) + '.</p><p>That number is a long-run average. Any one run of ' + what + ' may land near it or not.</p>'
    };
  }

  /* Practice 7 — birthdays: the assumption is stated in every prompt */
  const BIRTHDAY_ASSUMPTION = 'Assume birthdays fall on any of 365 days with equal probability, and ignore leap years.';
  function genProbBirthday(rng) {
    if (rng() < 0.7) {
      const k = MP.rangeInt(rng, 10, 80);
      const miss = Math.pow(364 / 365, k);
      const answer = 1 - miss;
      return {
        kind: 'prob-birthday', tag: 'birthdays', prob: true,
        params: { family: 'mine', people: k },
        prompt: BIRTHDAY_ASSUMPTION + ' In a group of ' + n(MP.fmt(k)) + ' people, what is the probability that at least one of them has the same birthday as you?' + FORM,
        answer: answer,
        solution:
          '<p>Any one person misses your birthday with probability ' + n(MP.fracStr(364, 365)) + '. People are independent, so all ' + n(MP.fmt(k)) + ' miss it with probability ' +
          n('(364/365)^' + MP.fmt(k)) + ' ≈ ' + n(MP.fmt(Number(miss.toPrecision(3)))) + '.</p>' +
          '<p>At least one match is the complement: P = 1 − (364/365)^' + n(MP.fmt(k)) + ' ≈ ' + n(MP.fmt(Number(answer.toPrecision(3)))) +
          ' (about ' + n(MP.fmt(Number((100 * answer).toPrecision(3)))) + '%).</p>'
      };
    }
    const k = MP.rangeInt(rng, 3, 9);
    let q = 1;
    for (let d = 1; d < k; d++) q *= (365 - d) / 365;
    return {
      kind: 'prob-birthday', tag: 'birthdays', prob: true,
      params: { family: 'distinct', people: k },
      prompt: BIRTHDAY_ASSUMPTION + ' In a group of ' + n(MP.fmt(k)) + ' people, what is the probability that no two of them share a birthday?' + FORM,
      answer: q,
      solution:
        '<p>The first person can be born any day. Each next person must miss everyone so far: ' + n(MP.fracStr(364, 365)) + ', then ' + n(MP.fracStr(363, 365)) + ', and so on. The chances multiply because the people are independent.</p>' +
        '<p>For ' + n(MP.fmt(k)) + ' people that product is ≈ ' + n(MP.fmt(Number(q.toPrecision(3)))) + ' (about ' + n(MP.fmt(Number((100 * q).toPrecision(3)))) + '%).</p>'
    };
  }

  /* Practice 8 — base rates: a positive result is not a diagnosis. Every
     number in the solution is computed from the stated sensitivity,
     specificity and prevalence. */
  function genProbBaseRate(rng) {
    const P = MP.pick(rng, [50, 100, 200, 250, 500, 1000]);
    const S = MP.pick(rng, [90, 95, 98, 99]);
    const C = MP.pick(rng, [90, 95, 98, 99]);
    const N = 200 * P;
    const sick = N / P;
    const healthy = N - sick;
    const tp = sick * S / 100;
    const fp = healthy * (100 - C) / 100;
    const positives = tp + fp;
    const variant = MP.pick(rng, ['fp', 'ppv']);
    const ask = variant === 'fp';
    const answer = (ask ? fp : tp) / positives;
    return {
      kind: 'prob-base-rate', tag: 'base rates', prob: true, percent: true,
      params: { prevalence: P, sensitivity: S, specificity: C, pop: N, variant: variant },
      prompt:
        'A disease affects ' + n('1 in ' + MP.fmt(P)) + ' people. A test detects it in ' + n(MP.fmt(S) + '%') + ' of sick people and correctly clears ' + n(MP.fmt(C) + '%') +
        ' of healthy people. Among everyone who tests positive, what percentage ' + (ask ? 'are false alarms (healthy people who tested positive)' : 'are actually sick') + '?' + AS_PCT,
      answer: answer,
      solution:
        '<p>Count it out per ' + n(MP.fmt(N)) + ' people instead of reasoning about percentages:</p>' +
        '<p>' + n(MP.fmt(N) + ' ÷ ' + P) + ' = ' + n(MP.fmt(sick)) + ' are sick and ' + n(MP.fmt(healthy)) + ' are healthy. Of the sick, ' + n(MP.fmt(sick) + ' × ' + S + '/100') + ' = ' + n(MP.fmt(tp)) +
        ' test positive. Of the healthy, ' + n(MP.fmt(healthy) + ' × ' + (100 - C) + '/100') + ' = ' + n(MP.fmt(fp)) + ' test positive anyway.</p>' +
        '<p>That is ' + n(MP.fmt(tp) + ' + ' + MP.fmt(fp) + ' = ' + MP.fmt(positives)) + ' positive results in all, of which ' + n(MP.fmt(ask ? fp : tp)) + ' ' + (!ask && tp === 1 ? 'is' : 'are') +
        ' ' + (ask ? 'false alarms' : 'genuinely sick') + ': ' + showChance(chance(ask ? fp : tp, positives)) + '.</p>' +
        '<p>The test is ' + n(MP.fmt(S) + '%') + ' accurate on sick people, but most people are healthy, so ' + (fp > tp ? 'most positive results come from healthy people' : 'a large part of the positive results still come from healthy people') + '. That is a base rate at work.</p>'
    };
  }

  /* Practice 9 — expected value: a long-run average, not one outcome.
     Priced like a real scratch card: the prize always exceeds the price, and
     four cards in five return less than they cost (real tickets pay out some
     50–80% of their price). The rest are the rare generous ones, for contrast. */
  const CARD_CHANCES = [[1, 2], [1, 3], [1, 4], [2, 5], [1, 5], [1, 6], [3, 4], [1, 8], [3, 5], [1, 10], [7, 8], [1, 16], [1, 20]];
  const CARD_PRICES = [1, 2, 3, 5, 10, 20];
  const CARD_PAYOUT_LOSING = [0.5, 0.6, 0.65, 0.7, 0.75, 0.8];
  const CARD_PAYOUT_WINNING = [1.25, 1.5, 2, 3];
  // One card: prize W for k of N cards, price C — or null when the prompt would print its own answer
  function evCard(W, k, N, C) {
    const gross = (W * k) / N;
    const answer = (W * k - C * N) / N;
    const prompt = 'A scratch card pays $' + n(MP.fmt(W)) + ' with probability ' + n(MP.fmt(k) + ' in ' + MP.fmt(N)) + ' (' + n(MP.fmt(k)) + ' winning card' + (k === 1 ? '' : 's') + ' in ' + n(MP.fmt(N)) +
      ') and nothing otherwise. The card costs $' + n(MP.fmt(C)) + '. What is the expected value of buying one card (its long-run average gain)?';
    if (MP.standaloneNum(prompt, answer)) return null;
    return {
      kind: 'ev-game', tag: 'long-run average',
      params: { prize: W, k: k, of: N, cost: C },
      prompt: prompt,
      answer: answer,
      solution:
        '<p>Multiply each outcome by its probability and add. A win brings $' + n(MP.fmt(W - C)) + ' with probability ' + n(MP.fmt(k) + ' in ' + MP.fmt(N)) + '; a loss costs $' + n(MP.fmt(C)) +
        ' with probability ' + n(MP.fracStr(N - k, N)) + '.</p>' +
        '<p>Expected value = ' + n(MP.fmt(W) + ' × ' + MP.fracStr(k, N) + ' − ' + MP.fmt(C)) + ' = ' + n(MP.fmt(gross) + ' − ' + MP.fmt(C)) + ' = ' + n('$' + MP.fmtP(answer)) + '.</p>' +
        '<p>' + (answer < 0
          ? 'Negative: the card returns less than it costs, as real scratch cards are priced to do. The seller keeps the difference.'
          : 'Positive: this card returns more than it costs. Real tickets are almost never priced this generously.') +
        ' Either way that is a long-run average, not what any one card does: across many cards the average gain per card closes in on this number, while a single card simply wins or loses.</p>'
    };
  }
  function genEvGame(rng) {
    for (let t = 0; t < 400; t++) {
      const ch = MP.pick(rng, CARD_CHANCES);
      const k = ch[0], N = ch[1];
      const C = MP.pick(rng, CARD_PRICES);
      const generous = rng() >= 0.8;
      const payout = MP.pick(rng, generous ? CARD_PAYOUT_WINNING : CARD_PAYOUT_LOSING);
      const raw = payout * C * N / k;                // a prize that returns `payout` of the price, on average
      if (Math.abs(raw - Math.round(raw)) > 1e-9) continue;
      const W = Math.round(raw);
      if (W < 3 * C) continue;                       // winning must be worth noticeably more than the ticket
      const card = evCard(W, k, N, C);
      if (card) return card;
    }
    // every rejection above is rare; this losing card (a 70% payout) satisfies every constraint
    return evCard(7, 1, 5, 2);
  }

  /* Practice 10 — the fair price: where the expected value is exactly zero */
  function genEvFairPrice(rng) {
    for (let t = 0; t < 40; t++) {
      let prompt, price, chances, work, params;
      if (rng() < 0.6) {
        const k = MP.rangeInt(rng, 2, 6);
        const m = MP.rangeInt(rng, 2, 30);
        const W = 6 * m;
        const p = MP.fracStr(7 - k, 6);
        price = m * (7 - k);
        params = { family: 'die', least: k, prize: W };
        prompt = 'A fair die is rolled. If it shows ' + (k === 6 ? 'a ' + n('6') : n(MP.fmt(k)) + ' or more') + ', a game pays $' + n(MP.fmt(W)) + '; otherwise it pays nothing. What ticket price gives the game an expected value of exactly zero, a long-run break-even?';
        chances = 'The die shows ' + (k === 6 ? 'a ' + n('6') : n(MP.fmt(k)) + ' or more') + ' on ' + n(MP.fmt(7 - k)) + ' of its 6 faces, so the chance of winning is ' + n(p) + '.';
        work = n(MP.fmt(W) + ' × ' + p) + ' = ' + n(MP.fmt(price)) + '.';
      } else {
        const f = MP.rangeInt(rng, 2, 4);
        const m = MP.rangeInt(rng, 2, 40);
        const W = m * Math.pow(2, f);
        price = m;
        params = { family: 'coin', flips: f, prize: W };
        prompt = 'A fair coin is flipped ' + n(MP.fmt(f)) + ' times. If every flip lands heads, a game pays $' + n(MP.fmt(W)) + '; otherwise it pays nothing. What ticket price gives the game an expected value of exactly zero, a long-run break-even?';
        chances = 'The one winning sequence has probability ' + n(MP.fracStr(1, Math.pow(2, f))) + '.';
        work = n(MP.fmt(W) + ' × ' + MP.fracStr(1, Math.pow(2, f))) + ' = ' + n(MP.fmt(price)) + '.';
      }
      if (MP.standaloneNum(prompt, price)) continue;
      return {
        kind: 'ev-fair-price', tag: 'long-run average',
        params: params,
        prompt: prompt,
        answer: price,
        solution:
          '<p>' + chances + ' With a ticket price P the expected value is (chance of winning) × prize − P; it is zero when P equals the prize times that chance.</p>' +
          '<p>P = ' + work + '</p>' +
          '<p>At that price the game is fair: the long-run average gain is exactly zero, although every single play still wins or loses.</p>'
      };
    }
  }

  /* Placement generators — deliberately different functions from practice */

  function p7Spinner(rng) {
    const N = MP.rangeInt(rng, 3, 12);
    const K = MP.rangeInt(rng, 1, N - 1);
    return {
      kind: 'p7-spinner',
      params: { sectors: N, blue: K },
      prob: true,
      prompt: 'A spinner has ' + n(MP.fmt(N)) + ' equal sectors, ' + n(MP.fmt(K)) + ' of them blue. What is the probability that it lands on blue?' + FORM,
      answer: K / N,
      solution: '<p>' + n(MP.fmt(K)) + ' of the ' + n(MP.fmt(N)) + ' sectors are blue and all are equally likely: P = ' + showChance(chance(K, N)) + '.</p>'
    };
  }

  // The coin has no memory: a run of heads does not make tails more likely
  function p7Memory(rng) {
    if (rng() < 0.5) {
      const k = MP.rangeInt(rng, 2, 9);
      const seen = MP.pick(rng, ['heads', 'tails']);
      const ask = rng() < 0.5 ? seen : (seen === 'heads' ? 'tails' : 'heads');
      const phrasing = MP.pick(rng, ['has just landed ' + seen + ' ' + n(MP.fmt(k)) + ' times in a row', 'has shown ' + n(MP.fmt(k)) + ' ' + seen + ' in a row']);
      const answer = 0.5;
      return {
        kind: 'p7-memory',
        params: { family: 'coin', run: k, seen: seen, ask: ask },
        prob: true,
        prompt: 'A fair coin ' + phrasing + '. What is the probability that the next flip lands ' + ask + '?' + FORM,
        answer: answer,
        solution:
          '<p>The coin has no memory: every flip is independent, so the next flip is ' + n(MP.fracStr(1, 2)) + ' ' + ask + ' however many ' + seen + ' came before.</p>' +
          (ask === seen ? '<p>Expecting the run to go on is a mistake, and expecting it to break because ' + (seen === 'heads' ? 'tails' : 'heads') + ' is due is another: that one is the gambler\'s fallacy.</p>'
            : '<p>Expecting ' + ask + ' to be more likely now is the gambler\'s fallacy.</p>')
      };
    }
    const k = MP.rangeInt(rng, 2, 9);
    const x = MP.pick(rng, [1, 6]);
    const not = rng() < 0.5;
    return {
      kind: 'p7-memory',
      params: { family: 'die', run: k, face: x, not: not },
      prob: true,
      prompt: 'A fair die has just shown ' + dieWord(x) + ' ' + n(MP.fmt(k)) + ' times in a row. What is the probability that the next roll shows ' + (not ? 'something other than ' : '') + dieWord(x) + '?' + FORM,
      answer: not ? 5 / 6 : 1 / 6,
      solution:
        '<p>The die has no memory: each face stays at ' + n(MP.fracStr(1, 6)) + ' on every roll, whatever came before. ' +
        (not ? 'The other five faces make ' + n(MP.fracStr(5, 6)) + '.' : '') + '</p>' +
        '<p>P = ' + showChance(chance(not ? 5 : 1, 6)) + '.</p>'
    };
  }

  function p7Count(rng) {
    const N = 2 * MP.rangeInt(rng, 2, 100);
    const face = MP.pick(rng, ['heads', 'tails']);
    return {
      kind: 'p7-count',
      params: { flips: N, face: face },
      prompt: 'A fair coin is flipped ' + n(MP.fmt(N)) + ' times. About how many ' + face + ' should you expect, in the long run?',
      answer: N / 2,
      solution: '<p>Each flip is ' + face + ' half the time, so across ' + n(MP.fmt(N)) + ' flips the long-run average is ' + n(MP.fmt(N) + ' × ' + MP.fracStr(1, 2)) + ' = ' + n(MP.fmt(N / 2)) + '.</p>'
    };
  }

  function p7Percent(rng) {
    const N = MP.pick(rng, [2, 4, 5, 8, 10, 16, 20, 25, 32, 40, 50]);
    const k = MP.rangeInt(rng, 1, N - 1);
    if (MP.gcd(k, N) !== 1) return p7Percent(rng);
    const c = chance(k, N);
    return {
      kind: 'p7-percent',
      params: { num: k, den: N },
      prob: true, percent: true,
      prompt: 'The probability of an event is ' + n(MP.fracStr(k, N)) + '. What is that, as a percentage?' + AS_PCT,
      answer: k / N,
      solution: '<p>' + n(MP.fracStr(k, N) + ' = ' + c.dec) + ', and a probability of ' + n(c.dec) + ' is ' + n(c.pct) + '%.</p>'
    };
  }

  function p7Ev(rng) {
    for (let t = 0; t < 40; t++) {
      const N = MP.pick(rng, [2, 3, 4, 5, 6, 8, 10]);
      const W = N * MP.rangeInt(rng, 2, 30);
      const answer = W / N;
      const prompt = 'A raffle sells ' + n(MP.fmt(N)) + ' tickets; one of them wins $' + n(MP.fmt(W)) + '. What is the expected value of one ticket (its long-run average payout, before any costs)?';
      if (MP.standaloneNum(prompt, answer)) continue;
      return {
        kind: 'p7-ev',
        params: { tickets: N, prize: W },
        prompt: prompt,
        answer: answer,
        solution:
          '<p>One ticket in ' + n(MP.fmt(N)) + ' wins $' + n(MP.fmt(W)) + ': the expected value is ' + n(MP.fmt(W) + ' × ' + MP.fracStr(1, N)) + ' = ' + n(MP.fmt(answer)) +
          ', a long-run average over many tickets, not what any single ticket pays.</p>'
      };
    }
  }

  /* ----- simulations (pure, seeded) — the lab runs them and the checker
         re-runs its own versions against the same exact answers ----- */

  const COIN_MAX = 200000;
  // Flips a coin `flips` times into state { n, heads, prop, gap }, where
  // prop[i] is the share of heads and gap[i] is heads − tails after i flips.
  function simCoin(flips, rng, state) {
    for (let i = 0; i < flips && state.n < COIN_MAX; i++) {
      if (rng() < 0.5) state.heads++;
      state.n++;
      state.prop[state.n] = state.heads / state.n;
      state.gap[state.n] = 2 * state.heads - state.n;
    }
    return state;
  }
  function newCoin() { return { n: 0, heads: 0, prop: new Float64Array(COIN_MAX + 1), gap: new Float64Array(COIN_MAX + 1) }; }

  function simDice(rolls, rng, counts) {
    for (let i = 0; i < rolls; i++) counts[Math.min(5, Math.floor(rng() * 6))]++;
    return counts;
  }

  // Balls through `rows` of pegs, each going right with probability one half
  function simGalton(rows, balls, rng, counts) {
    for (let b = 0; b < balls; b++) {
      let k = 0;
      for (let r = 0; r < rows; r++) if (rng() < 0.5) k++;
      counts[k]++;
    }
    return counts;
  }

  // Plays a game that pays `prize` with probability 1/oneIn, ticket `cost`,
  // into state { n, total, avg } — avg[i] is the mean payoff per play so far.
  function simPayoff(prize, oneIn, cost, plays, rng, state) {
    for (let i = 0; i < plays && state.n < COIN_MAX; i++) {
      state.total += rng() < 1 / oneIn ? prize - cost : -cost;
      state.n++;
      state.avg[state.n] = state.total / state.n;
    }
    return state;
  }
  function newPayoff() { return { n: 0, total: 0, avg: new Float64Array(COIN_MAX + 1) }; }

  // Monty Hall. Three doors, one car. The player picks one; the host opens
  // one of the other two. `knowing`: the host knows where the car is and
  // always reveals a goat. Otherwise the host opens one of the other two at
  // random — when that reveals the car (counted in hostCars) the game is set
  // aside. Among the rest, switching takes the remaining door.
  function simMonty(games, knowing, rng, tally) {
    for (let g = 0; g < games; g++) {
      const car = Math.floor(rng() * 3);
      const pick = Math.floor(rng() * 3);
      let host;
      if (knowing) {
        host = pick === car ? pick + 1 + Math.floor(rng() * 2) : 3 - pick - car;
      } else {
        host = pick + 1 + Math.floor(rng() * 2);
      }
      host %= 3;
      tally.last = { car: car, pick: pick, host: host };
      if (host === car) { tally.hostCars++; continue; }
      const other = 3 - pick - host;
      if (other === car) tally.switchWins++; else tally.stayWins++;
      tally.games++;
    }
    return tally;
  }

  MP.register('07', {
    title: 'Probability & expected value',
    placement: true,
    placementGens: [p7Spinner, p7Memory, p7Count, p7Percent, p7Ev],
    exercises: [
      { id: 'prob-basic', gen: genProbBasic },
      { id: 'prob-or', gen: genProbOr },
      { id: 'prob-complement', gen: genProbComplement },
      { id: 'prob-two-dice', gen: genProbTwoDice },
      { id: 'prob-and', gen: genProbAnd },
      { id: 'prob-count', gen: genProbCount },
      { id: 'prob-birthday', gen: genProbBirthday },
      { id: 'prob-base-rate', gen: genProbBaseRate },
      { id: 'ev-game', gen: genEvGame },
      { id: 'ev-fair-price', gen: genEvFairPrice }
    ],
    sim: { coin: simCoin, newCoin: newCoin, dice: simDice, galton: simGalton, payoff: simPayoff, newPayoff: newPayoff, monty: simMonty }
  });

  /* ============================================================
     INTERACTIVE — browser only: the probability lab
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['07'];
    const sim = mod.sim;

    MPUI.chrome({ moduleId: '07' });

    MPUI.placement(document.getElementById('placement-mount'), {
      gens: mod.placementGens,
      seedBase: 1201,
      pass: 4,
      next: '08'
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 701,
      items: mod.exercises
    });

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }
    const ACCENT = css('--accent'), INK = css('--ink'), SOFT = css('--ink-soft'), FAINT = css('--ink-faint'), LINE = css('--line-soft');

    const draw = {};

    /* ----- lab tabs ----- */
    document.querySelectorAll('[data-lab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const mode = btn.getAttribute('data-lab');
        document.querySelectorAll('[data-lab]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        document.querySelectorAll('[data-lab-stage]').forEach(function (s) {
          s.style.display = s.getAttribute('data-lab-stage') === mode ? '' : 'none';
        });
        draw[mode]();
      });
    });

    /* ----- coin: the share converges, the gap does not ----- */
    const coin = sim.newCoin();
    const rdCoinN = document.getElementById('lab-coin-n');
    const rdCoinH = document.getElementById('lab-coin-h');
    const rdCoinShare = document.getElementById('lab-coin-share');
    const rdCoinGap = document.getElementById('lab-coin-gap');

    // at most ~1500 points, always including the last one
    function sampled(arr, upto) {
      const pts = [];
      const step = Math.max(1, Math.floor(upto / 1500));
      for (let i = 0; i <= upto; i += step) pts.push({ x: i, y: arr[i] });
      if (pts[pts.length - 1].x !== upto) pts.push({ x: upto, y: arr[upto] });
      return pts;
    }
    draw.coin = function () {
      const N = Math.max(coin.n, 20);
      const P = MPUI.plot.frame(document.getElementById('lab-coin-p'), { height: 250, margin: { l: 44, r: 14, t: 14, b: 28 } });
      P.setDomain(0, N, 0, 1);
      P.clear();
      P.grid();
      P.line([{ x: 0, y: 0.5 }, { x: N, y: 0.5 }], { color: FAINT, width: 1.2, dash: [6, 5] });
      if (coin.n > 0) P.line(sampled(coin.prop, coin.n), { color: ACCENT, width: 1.8 });
      P.label('share of heads', P.m.l + 8, P.m.t + 6, { size: 11, color: SOFT, mono: false });
      P.label('1/2 in the long run', P.W - P.m.r - 6, P.sy(0.5) - 8, { align: 'right', size: 10, color: FAINT, mono: false });
      P.aria('Share of heads over ' + coin.n + ' flips: ' + MP.fmt(coin.n ? coin.prop[coin.n] : 0, 4) + ', converging on one half.');

      let top = 4;
      for (let i = 1; i <= coin.n; i++) if (Math.abs(coin.gap[i]) > top) top = Math.abs(coin.gap[i]);
      const G = MPUI.plot.frame(document.getElementById('lab-coin-g'), { height: 250, margin: { l: 44, r: 14, t: 14, b: 28 } });
      G.setDomain(0, N, 0, top * 1.15);
      G.clear();
      G.grid();
      const typical = [];
      for (let i = 1; i <= N; i += Math.max(1, Math.floor(N / 300))) typical.push({ x: i, y: Math.sqrt(2 * i / Math.PI) });
      G.line(typical, { color: FAINT, width: 1.2, dash: [6, 5] });
      if (coin.n > 0) {
        const gap = new Float64Array(coin.n + 1);
        for (let i = 0; i <= coin.n; i++) gap[i] = Math.abs(coin.gap[i]);
        G.line(sampled(gap, coin.n), { color: INK, width: 1.8 });
      }
      G.label('|heads − tails|', G.m.l + 8, G.m.t + 6, { size: 11, color: SOFT, mono: false });
      G.label('dotted: typical size √(2n/π)', G.m.l + 8, G.m.t + 22, { size: 10, color: FAINT, mono: false });
      G.aria('Absolute difference between heads and tails over ' + coin.n + ' flips: ' + Math.abs(coin.gap[coin.n] || 0) + '. It grows on average.');
    };
    function readCoin() {
      rdCoinN.textContent = MP.fmt(coin.n);
      rdCoinH.textContent = MP.fmt(coin.heads);
      rdCoinShare.textContent = coin.n ? MP.fmt(coin.prop[coin.n], 4) : '—';
      rdCoinGap.textContent = coin.n ? MP.fmt(coin.gap[coin.n]) : '—';
    }
    function coinFlip(k) {
      sim.coin(k, Math.random, coin);
      draw.coin();
      readCoin();
    }
    document.querySelectorAll('[data-coin]').forEach(function (btn) {
      btn.addEventListener('click', function () { coinFlip(Number(btn.getAttribute('data-coin'))); });
    });
    document.getElementById('lab-coin-reset').addEventListener('click', function () {
      Object.assign(coin, sim.newCoin());
      draw.coin();
      readCoin();
    });

    /* ----- dice: each face's share closes in on one sixth ----- */
    const dice = { n: 0, counts: [0, 0, 0, 0, 0, 0] };
    const rdDiceN = document.getElementById('lab-dice-n');
    const rdDiceLead = document.getElementById('lab-dice-lead');
    const rdDiceShare = document.getElementById('lab-dice-share');
    draw.dice = function () {
      let most = 0;
      dice.counts.forEach(function (c, i) { if (c > dice.counts[most]) most = i; });
      const expect = dice.n / 6;
      const top = Math.max(2, expect * 1.5, dice.counts[most] * 1.15);
      const P = MPUI.plot.frame(document.getElementById('lab-dice'), { height: 300, margin: { l: 48, r: 16, t: 22, b: 28 } });
      P.setDomain(0.5, 6.5, 0, top);
      P.clear();
      P.grid({ xTicks: [1, 2, 3, 4, 5, 6], yTicks: MP.niceTicks(0, top, 5) });
      const ctx = P.ctx;
      dice.counts.forEach(function (c, i) {
        if (!c) return;
        const x0 = P.sx(i + 1 - 0.34), x1 = P.sx(i + 1 + 0.34);
        const y = P.sy(c);
        ctx.fillStyle = i === most && dice.n ? ACCENT : INK;
        ctx.fillRect(x0, y, x1 - x0, P.sy(0) - y);
        ctx.fillStyle = INK;
        ctx.font = '11px ' + css('--font-mono');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(MP.fmt(c), (x0 + x1) / 2, y - 3);
      });
      if (dice.n) {
        P.line([{ x: 0.5, y: expect }, { x: 6.5, y: expect }], { color: FAINT, width: 1.2, dash: [6, 5] });
        // named in the band above the frame, in the line's own colour: at the line it ran through the counts over the bars
        P.label('expected ' + MP.fmt(expect, 4) + ' each', P.W - P.m.r - 4, P.m.t - 11, { align: 'right', size: 10, color: FAINT, mono: false });
      }
      P.aria('Bar chart of how often each of the six faces has come up in ' + dice.n + ' rolls. Counts: ' + dice.counts.join(', ') + '.');
    };
    function readDice() {
      let most = 0;
      dice.counts.forEach(function (c, i) { if (c > dice.counts[most]) most = i; });
      rdDiceN.textContent = MP.fmt(dice.n);
      rdDiceLead.textContent = dice.n ? FACE_WORD[most] : '—';
      rdDiceShare.textContent = dice.n ? MP.fmt(dice.counts[most] / dice.n, 4) : '—';
    }
    function diceRoll(k) {
      sim.dice(k, Math.random, dice.counts);
      dice.n += k;
      draw.dice();
      readDice();
    }
    document.querySelectorAll('[data-dice]').forEach(function (btn) {
      btn.addEventListener('click', function () { diceRoll(Number(btn.getAttribute('data-dice'))); });
    });
    document.getElementById('lab-dice-reset').addEventListener('click', function () {
      dice.n = 0;
      dice.counts = [0, 0, 0, 0, 0, 0];
      draw.dice();
      readDice();
    });

    /* ----- Galton board: multiplied chances pile into a bell ----- */
    const gal = { rows: 10, balls: 0, counts: new Array(15).fill(0) };
    const rdGalBalls = document.getElementById('lab-galton-balls');
    const rdGalRows = document.getElementById('lab-galton-rowcount');
    const rdGalPeak = document.getElementById('lab-galton-peak');
    draw.galton = function () {
      const r = gal.rows;
      let most = 0;
      for (let k = 0; k <= r; k++) if (gal.counts[k] > gal.counts[most]) most = k;
      const top = Math.max(1, gal.counts[most]);
      const P = MPUI.plot.frame(document.getElementById('lab-galton'), { height: 380, margin: { l: 16, r: 16, t: 10, b: 26 } });
      P.setDomain(-0.5, r + 0.5, 0, 1);
      P.clear();
      const ctx = P.ctx;
      // pegs
      ctx.fillStyle = SOFT;
      for (let row = 0; row < r; row++) {
        const y = P.sy(0.97 - row * (0.27 / Math.max(1, r - 1)));
        for (let j = 0; j <= row; j++) {
          ctx.beginPath();
          ctx.arc(P.sx(j + (r - row) / 2), y, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // bins
      for (let k = 0; k <= r; k++) {
        const x0 = P.sx(k - 0.4), x1 = P.sx(k + 0.4);                              // bin k is centred on k, midway between two pegs of the last row
        const h = 0.62 * gal.counts[k] / top;
        ctx.fillStyle = k === most && gal.balls ? ACCENT : INK;
        ctx.fillRect(x0, P.sy(h), x1 - x0, P.sy(0) - P.sy(h));
        if (gal.balls) {
          // where the bin would be in the long run
          const expect = 0.62 * gal.balls * MP.evalCalc('ncr(' + r + ',' + k + ')') / Math.pow(2, r) / top;
          ctx.strokeStyle = ACCENT;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x0, P.sy(expect));
          ctx.lineTo(x1, P.sy(expect));
          ctx.stroke();
        }
        ctx.fillStyle = FAINT;
        ctx.font = '10px ' + css('--font-mono');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(MP.fmt(k), (x0 + x1) / 2, P.sy(0) + 6);
      }
      P.aria('Galton board with ' + r + ' rows after ' + gal.balls + ' balls. Balls per bin: ' + gal.counts.slice(0, r + 1).join(', ') +
        '. Red marks show the long-run share of each bin.');
    };
    function readGal() {
      let most = 0;
      for (let k = 0; k <= gal.rows; k++) if (gal.counts[k] > gal.counts[most]) most = k;
      rdGalBalls.textContent = MP.fmt(gal.balls);
      rdGalRows.textContent = MP.fmt(gal.rows);
      rdGalPeak.textContent = gal.balls ? 'bin ' + most : '—';
    }
    function galDrop(k) {
      sim.galton(gal.rows, k, Math.random, gal.counts);
      gal.balls += k;
      draw.galton();
      readGal();
    }
    document.querySelectorAll('[data-galton]').forEach(function (btn) {
      btn.addEventListener('click', function () { galDrop(Number(btn.getAttribute('data-galton'))); });
    });
    const galRows = document.getElementById('lab-galton-rows');
    galRows.addEventListener('input', function () {
      gal.rows = Number(galRows.value);
      document.getElementById('lab-galton-rows-val').textContent = MP.fmt(gal.rows);
      gal.balls = 0;
      gal.counts = new Array(15).fill(0);
      draw.galton();
      readGal();
    });
    document.getElementById('lab-galton-reset').addEventListener('click', function () {
      gal.balls = 0;
      gal.counts = new Array(15).fill(0);
      draw.galton();
      readGal();
    });

    /* ----- long-run average: the average payoff closes in on the expected value ----- */
    const pay = { prize: 30, oneIn: 8, cost: 5 };   // a typical losing game: it returns 75% of the ticket price
    const payoff = sim.newPayoff();
    const rdPayEv = document.getElementById('lab-payoff-ev');
    const rdPayAvg = document.getElementById('lab-payoff-avg');
    const rdPayN = document.getElementById('lab-payoff-n');
    const expectedValue = function () { return pay.prize / pay.oneIn - pay.cost; };
    draw.payoff = function () {
      const ev = expectedValue();
      const N = Math.max(payoff.n, 20);
      const lo = Math.min(-pay.cost, ev), hi = Math.max(pay.prize - pay.cost, ev);
      const pad = Math.max(2, (hi - lo) * 0.12);
      const P = MPUI.plot.frame(document.getElementById('lab-payoff'), { height: 320, margin: { l: 48, r: 16, t: 22, b: 28 } });
      P.setDomain(0, N, lo - pad, hi + pad);
      P.clear();
      P.grid();
      P.line([{ x: 0, y: ev }, { x: N, y: ev }], { color: ACCENT, width: 1.6, dash: [7, 5] });
      if (payoff.n > 0) P.line(sampled(payoff.avg, payoff.n), { color: INK, width: 1.7 });
      P.ctx.font = '10px ' + css('--font-ui');
      const evText = 'expected value (long-run average): ' + MP.fmt(ev) + ' per play';   // too long for a chart on a small phone
      const evFits = P.ctx.measureText(evText).width <= P.W - P.m.l - P.m.r - 24;
      P.label(evFits ? evText : 'expected value (long-run average): ' + MP.fmt(ev), P.m.l + 8, P.sy(ev) - 16, { size: 10, color: css('--accent-deep'), mono: false });
      P.label('average payoff so far', P.m.l + 8, P.m.t + 6, { size: 11, color: SOFT, mono: false });
      P.aria('Average payoff per play over ' + payoff.n + ' plays: ' + (payoff.n ? MP.fmt(payoff.avg[payoff.n], 4) : 'none yet') +
        '. The expected value, a long-run average, is ' + MP.fmt(ev) + ' per play.');
    };
    function readPay() {
      rdPayEv.textContent = MP.fmt(expectedValue());
      rdPayAvg.textContent = payoff.n ? MP.fmt(payoff.avg[payoff.n], 4) : '—';
      rdPayN.textContent = MP.fmt(payoff.n);
    }
    function payReset() {
      Object.assign(payoff, sim.newPayoff());
      draw.payoff();
      readPay();
    }
    function payPlay(k) {
      sim.payoff(pay.prize, pay.oneIn, pay.cost, k, Math.random, payoff);
      draw.payoff();
      readPay();
    }
    document.querySelectorAll('[data-pay]').forEach(function (btn) {
      btn.addEventListener('click', function () { payPlay(Number(btn.getAttribute('data-pay'))); });
    });
    document.getElementById('lab-payoff-reset').addEventListener('click', payReset);
    const prizeSlider = document.getElementById('lab-payoff-prize');
    const costSlider = document.getElementById('lab-payoff-cost');
    prizeSlider.addEventListener('input', function () {
      pay.prize = Number(prizeSlider.value);
      document.getElementById('lab-payoff-prize-val').textContent = MP.fmt(pay.prize);
      payReset();
    });
    costSlider.addEventListener('input', function () {
      pay.cost = Number(costSlider.value);
      document.getElementById('lab-payoff-cost-val').textContent = MP.fmt(pay.cost);
      payReset();
    });
    document.querySelectorAll('[data-onein]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        pay.oneIn = Number(btn.getAttribute('data-onein'));
        document.querySelectorAll('[data-onein]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        payReset();
      });
    });

    /* ----- Monty Hall: stay or switch, against a host who knows or guesses ----- */
    const monty = { knowing: true, games: 0, switchWins: 0, stayWins: 0, hostCars: 0, last: null };
    const rdMontyGames = document.getElementById('lab-monty-games');
    const rdMontySwitch = document.getElementById('lab-monty-switch');
    const rdMontyStay = document.getElementById('lab-monty-stay');
    const rdMontyCars = document.getElementById('lab-monty-cars');
    draw.monty = function () {
      const P = MPUI.plot.frame(document.getElementById('lab-monty'), { height: 190, margin: { l: 16, r: 16, t: 10, b: 10 } });
      P.setDomain(0, 3, 0, 1);
      P.clear();
      const ctx = P.ctx;
      const g = monty.last;
      for (let d = 0; d < 3; d++) {
        const x0 = P.sx(d + 0.12), x1 = P.sx(d + 0.88);
        const y0 = P.sy(0.9), y1 = P.sy(0.08);
        const opened = g && g.host === d;
        ctx.fillStyle = opened ? css('--surface-2') : css('--surface');
        ctx.strokeStyle = opened ? SOFT : INK;
        ctx.lineWidth = g && g.pick === d ? 2.4 : 1.2;
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
        ctx.fillStyle = INK;
        ctx.font = '12px ' + css('--font-ui');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const mid = (x0 + x1) / 2;
        if (g && (opened || monty.revealed)) ctx.fillText(g.car === d ? 'car' : 'goat', mid, (y0 + y1) / 2);
        if (g && g.pick === d) ctx.fillText('your pick', mid, y0 + 14);
        if (opened) ctx.fillText('opened by the host', mid, y1 - 14);
        ctx.fillStyle = FAINT;
        ctx.font = '10px ' + css('--font-mono');
        ctx.fillText('door ' + (d + 1), mid, P.sy(0.02) - 2);
      }
      const pct = function (k) { return monty.games ? MP.fmt(100 * k / monty.games, 4) + '%' : '—'; };
      P.aria('Most recent Monty Hall game out of ' + monty.games + ': switching has won ' + pct(monty.switchWins) +
        ', staying ' + pct(monty.stayWins) + (monty.knowing ? '.' : '; the host uncovered the car in ' + monty.hostCars + ' games, set aside.'));
    };
    function readMonty() {
      const pct = function (k) { return monty.games ? MP.fmt(100 * k / monty.games, 4) + '%' : '—'; };
      rdMontyGames.textContent = MP.fmt(monty.games);
      rdMontySwitch.textContent = pct(monty.switchWins);
      rdMontyStay.textContent = pct(monty.stayWins);
      rdMontyCars.textContent = monty.knowing ? 'cannot happen' : MP.fmt(monty.hostCars);
    }
    function montyReset() {
      Object.assign(monty, { games: 0, switchWins: 0, stayWins: 0, hostCars: 0, last: null, revealed: false });
      draw.monty();
      readMonty();
    }
    function montyRun(k) {
      sim.monty(k, monty.knowing, Math.random, monty);
      monty.revealed = true;
      draw.monty();
      readMonty();
    }
    document.querySelectorAll('[data-monty]').forEach(function (btn) {
      btn.addEventListener('click', function () { montyRun(Number(btn.getAttribute('data-monty'))); });
    });
    document.getElementById('lab-monty-reset').addEventListener('click', montyReset);
    document.querySelectorAll('[data-host]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        monty.knowing = btn.getAttribute('data-host') === 'knows';
        document.querySelectorAll('[data-host]').forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
        montyReset();
      });
    });

    /* ----- arrive with every experiment already running ----- */
    monty.revealed = false;
    coinFlip(2000);
    diceRoll(600);
    galDrop(2000);
    payPlay(2000);
    montyRun(2000);
    draw.coin();

    MPUI.onResize(function () { draw.coin(); draw.dice(); draw.galton(); draw.payoff(); draw.monty(); });
  });
})();
