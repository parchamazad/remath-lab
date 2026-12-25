/* ============================================================
   Remath Lab module 14 — Networks & power laws.
   Pure part (the networks and what is measured on them, the
   exact laws for very large ones, the generators, answers and
   solutions) is defined for every environment; the headless
   checker runs it without DOM and recomputes everything through
   its own implementations (its own searches through a network,
   its own laws, its own answers read from each question).
   The interactive wiring below the guard is browser-only: the
   network lab, in three panels — build one, compare the tails
   of three building rules, and take one apart.
   ============================================================ */
(function () {
  'use strict';

  const MP = (typeof window !== 'undefined' ? window : globalThis).MP;

  /* ============================================================
     PURE PART — everything the checker verifies
     ============================================================ */

  function n(s) { return '<span class="num">' + s + '</span>'; }
  // Notation and pure numbers whose digits are not measured quantities: declared unitless.
  function unitless(text) { return '<span class="num" data-unitless="true">' + text + '</span>'; }
  function pure(v, sig) { return '<span class="num" data-count="true">' + MP.fmt(v, sig) + '</span>'; }
  const fmt = MP.fmt;
  // a value as a solution prints it: in full while it is short, otherwise to four digits
  function whole(v) { return MP.terminatingShort(v) && Math.abs(v - Number(v.toFixed(6))) < 1e-12 * Math.max(1, Math.abs(v)); }
  function shown(v) { return whole(v) ? fmt(v) : fmt(Number(v.toPrecision(4))); }
  // the sign that goes before it
  function eq(v) { return whole(v) ? ' = ' : ' ≈ '; }
  // a count of things, in the singular where it prints as one
  function word(v, one) { return ' ' + one + (fmt(v) === '1' ? '' : 's'); }
  function many(v, one) { return n(shown(v)) + word(v, one); }
  const clean = function (v) { return Number(v.toFixed(9)); };

  // Every formula question comes in two forms of equal weight: half the seeds print the formula in the prompt,
  // the rest leave it to the solution, which always shows it.
  function wantsHint(rng) { return rng() < 0.5; }
  // a prompt must not print its own answer
  function shows(prompt, v) {
    const text = String(prompt).replace(/<[^>]*>/g, ' ');
    return [v, Number(v.toPrecision(3)), Number(v.toPrecision(4)), Number(v.toPrecision(6))].some(function (x) { return MP.standaloneNum(text, x); });
  }
  const PCT = ' (Give it as a percentage.)';
  const PURE = ' (Give it as a fraction or a decimal.)';

  /* ---------- four ways to build a network ----------
     A network is { n, links }: nodes are numbered from 0 in order of arrival, and a link is a pair [a, b] with a < b. */

  // every pair joined with probability p, independently. Rather than toss a coin for each pair, jump straight to the
  // next pair that is joined: the length of a run of failures has a known law.
  function byChance(count, p, rng) {
    const links = [];
    if (p > 0) {
      const stay = Math.log(1 - Math.min(p, 1 - 1e-12));
      let b = 1, a = -1;
      while (b < count) {
        a += 1 + Math.floor(Math.log(1 - rng()) / stay);
        while (a >= b && b < count) { a -= b; b++; }
        if (b < count) links.push([a, b]);
      }
    }
    return { n: count, links: links };
  }

  // m + 1 nodes all joined to each other, then one newcomer after another, each with m links to m different nodes:
  // chosen in proportion to the links they have (prefer), or all alike. A list with one entry for each end of each
  // link does the first: a node with three links stands in it three times.
  function grown(count, m, prefer, rng) {
    const links = [], ends = [];
    const join = function (a, b) { links.push([a, b]); ends.push(a, b); };
    for (let b = 1; b <= Math.min(m, count - 1); b++) for (let a = 0; a < b; a++) join(a, b);
    for (let v = m + 1; v < count; v++) {
      const to = [];
      while (to.length < m) {
        const a = prefer ? ends[Math.floor(rng() * ends.length)] : Math.floor(rng() * v);
        if (to.indexOf(a) < 0) to.push(a);
      }
      to.forEach(function (a) { join(a, v); });
    }
    return { n: count, links: links };
  }

  // a ring in which each node is linked to the `side` nearest on either side; then each link keeps one end and, with
  // probability s, swings the other to a node chosen at random
  function ring(count, side, s, rng) {
    const have = {}, list = [], key = function (a, b) { return a < b ? a * count + b : b * count + a; };
    for (let d = 1; d <= side; d++) for (let a = 0; a < count; a++) {
      const b = (a + d) % count, k = key(a, b);
      if (a !== b && !have[k]) { have[k] = 1; list.push([a, b]); }
    }
    list.forEach(function (l) {
      if (rng() >= s) return;
      for (let t = 0; t < 50; t++) {
        const b = Math.floor(rng() * count), k = key(l[0], b);
        if (b === l[0] || have[k]) continue;
        delete have[key(l[0], l[1])];
        have[k] = 1; l[1] = b;
        return;
      }
    });
    return { n: count, links: list.map(function (l) { return l[0] < l[1] ? l : [l[1], l[0]]; }) };
  }

  /* ---------- what is measured on a network ---------- */
  function degrees(g) {
    const d = new Array(g.n).fill(0);
    g.links.forEach(function (l) { d[l[0]]++; d[l[1]]++; });
    return d;
  }
  function neighbours(g) {
    const out = [];
    for (let i = 0; i < g.n; i++) out.push([]);
    g.links.forEach(function (l) { out[l[0]].push(l[1]); out[l[1]].push(l[0]); });
    return out;
  }
  // steps from one node to every other, −1 where no path leads
  function stepsFrom(near, from) {
    const d = new Array(near.length).fill(-1), queue = [from];
    d[from] = 0;
    for (let h = 0; h < queue.length; h++) near[queue[h]].forEach(function (v) { if (d[v] < 0) { d[v] = d[queue[h]] + 1; queue.push(v); } });
    return d;
  }
  // the pieces, largest first, each a list of nodes; the earlier first among equals
  function pieces(g) {
    const near = neighbours(g), seen = new Array(g.n).fill(false), out = [];
    for (let i = 0; i < g.n; i++) {
      if (seen[i]) continue;
      const list = [i];
      seen[i] = true;
      for (let h = 0; h < list.length; h++) near[list[h]].forEach(function (v) { if (!seen[v]) { seen[v] = true; list.push(v); } });
      out.push(list);
    }
    return out.map(function (p, k) { return [p, k]; }).sort(function (a, b) { return b[0].length - a[0].length || a[1] - b[1]; }).map(function (p) { return p[0]; });
  }
  // average steps between two different nodes of the largest piece (NaN when it is a single node)
  function meanSteps(g) {
    const near = neighbours(g), big = pieces(g)[0];
    let sum = 0;
    big.forEach(function (i) { const d = stepsFrom(near, i); big.forEach(function (j) { sum += d[j]; }); });
    return big.length > 1 ? sum / (big.length * (big.length - 1)) : NaN;
  }
  // the average number of links of the node at the end of a link: every node counted once for each link it has
  function linksAtAnEnd(d) {
    let once = 0, twice = 0;
    d.forEach(function (k) { once += k; twice += k * k; });
    return once ? twice / once : NaN;
  }
  // the share of nodes with at least k links
  function shareAtLeast(d, k) { let c = 0; d.forEach(function (v) { if (v >= k) c++; }); return c / d.length; }

  /* ---------- taking a network apart ----------
     The largest piece left after the first 0, 1, 2, … nodes of `order` are gone. Worked backward: start with nothing,
     put the nodes back last one first, and merge pieces as links reappear. */
  function losses(g, order) {
    const near = neighbours(g), up = [], size = new Array(g.n).fill(1), back = new Array(g.n).fill(false), out = new Array(g.n + 1).fill(0);
    for (let i = 0; i < g.n; i++) up.push(i);
    const root = function (x) { while (up[x] !== x) { up[x] = up[up[x]]; x = up[x]; } return x; };
    let best = 0;
    for (let k = g.n - 1; k >= 0; k--) {
      const v = order[k];
      back[v] = true;
      best = Math.max(best, 1);
      near[v].forEach(function (w) {
        if (!back[w]) return;
        const a = root(v), b = root(w);
        if (a === b) return;
        if (size[a] < size[b]) { up[a] = b; size[b] += size[a]; } else { up[b] = a; size[a] += size[b]; }
        best = Math.max(best, size[root(v)]);
      });
      out[k] = best;
    }
    return out;
  }
  // most links first, by the links each node had before anything was lost; the older first among equals
  function hubsFirst(g) {
    const d = degrees(g);
    return d.map(function (k, i) { return i; }).sort(function (a, b) { return d[b] - d[a] || a - b; });
  }
  function anyOrder(count, rng) {
    const o = [];
    for (let i = 0; i < count; i++) o.push(i);
    for (let i = count - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)), t = o[i]; o[i] = o[j]; o[j] = t; }
    return o;
  }

  /* ---------- exact laws for a very large network ---------- */
  // the chance of at least k links where links fall by chance, with a mean of c
  function tailChance(c, k) {
    let term = Math.exp(-c), i = 0;
    for (; i < k; i++) term *= c / (i + 1);
    let sum = 0;
    for (; i < k + 400 && term > 0; i++) { sum += term; term *= c / (i + 1); }
    return k <= 0 ? 1 : sum;
  }
  // growth with newcomers choosing all alike, and choosing in proportion to links
  function tailFlat(m, k) { return k <= m ? 1 : Math.pow(m / (m + 1), k - m); }
  function tailGrown(m, k) { return k <= m ? 1 : m * (m + 1) / (k * (k + 1)); }
  // the share of nodes in the giant piece of a network joined by chance: the larger solution of S = 1 − e^(−cS)
  function giant(c) {
    if (!(c > 1)) return 0;
    let s = 1;
    for (let k = 0; k < 200; k++) { const e = Math.exp(-c * s), next = s - (s - 1 + e) / (1 - c * e); if (Math.abs(next - s) < 1e-15) return next; s = next; }
    return s;
  }
  // the average steps between two nodes of a ring without shortcuts
  function ringSteps(count, side) {
    let sum = 0;
    for (let d = 1; d < count; d++) sum += Math.ceil(Math.min(d, count - d) / side);
    return sum / (count - 1);
  }

  /* ---------- the page's own experiments: twenty networks of a thousand nodes ---------- */
  const RULES = ['chance', 'flat', 'grown'];
  // rule: 'chance', 'flat' (growth, all alike) or 'grown' (growth with preference); each with about 2m links per node
  function network(rule, count, m, rng) {
    return rule === 'chance' ? byChance(count, Math.min(1, 2 * m / (count - 1)), rng) : grown(count, m, rule === 'grown', rng);
  }
  const TRIALS = 20, SIZE = 1000, kept = {};
  function trials(rule) {
    if (kept[rule]) return kept[rule];
    const runs = [];
    for (let t = 1; t <= TRIALS; t++) {
      const rng = MP.rng(1400 + 17 * t), g = network(rule, SIZE, 2, rng), order = anyOrder(SIZE, rng);
      runs.push({ g: g, order: order, any: losses(g, order), hubs: losses(g, hubsFirst(g)), most: Math.max.apply(null, degrees(g)) });
    }
    return (kept[rule] = runs);
  }
  // the largest piece, as a share of the thousand, once a share f of the nodes is gone; averaged over the twenty
  function lossShare(rule, how, f) {
    return MP.mean(trials(rule).map(function (r) { return r[how][Math.round(f * SIZE)] / SIZE; }));
  }
  function mostLinks(rule) { return MP.mean(trials(rule).map(function (r) { return r.most; })); }
  // a ring of 500 nodes, two links to either side, with a share s of its links swung to a random node; five rings
  const RING = 500;
  function rings(s) { return [1, 2, 3, 4, 5].map(function (t) { return ring(RING, 2, s, MP.rng(1450 + t)); }); }
  function shortcutSteps(s) {
    const key = 'ring ' + s;
    if (kept[key] === undefined) kept[key] = MP.mean(rings(s).map(meanSteps));
    return kept[key];
  }

  // for the page's computed numbers (the calculator passes numbers only: rule 1 is chance, 2 growth all alike, 3 growth with preference)
  MP.defineCalc('netGiant', giant);
  MP.defineCalc('netTail', function (rule, m, k) { return rule === 1 ? tailChance(2 * m, k) : rule === 2 ? tailFlat(m, k) : tailGrown(m, k); });
  MP.defineCalc('netRing', function (count, side) { return ringSteps(Math.round(count), Math.round(side)); });
  MP.defineCalc('netShort', shortcutSteps);
  MP.defineCalc('netLoss', function (rule, hubs, f) { return lossShare(RULES[Math.round(rule) - 1], hubs ? 'hubs' : 'any', f); });
  MP.defineCalc('netMost', function (rule) { return mostLinks(RULES[Math.round(rule) - 1]); });

  /* ---------- where the lab draws the nodes ----------
     Nodes push each other away, links pull their two ends together, and everything is drawn gently to the middle.
     Started from a spiral in order of arrival, so the same network always lands in the same place. */
  function layout(g) {
    const N = g.n, x = [], y = [], room = 1 / Math.sqrt(N), turn = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) { const r = 0.5 * Math.sqrt((i + 0.5) / N); x.push(r * Math.cos(i * turn)); y.push(r * Math.sin(i * turn)); }
    const ROUNDS = 90;
    for (let t = 0; t < ROUNDS; t++) {
      const fx = new Array(N).fill(0), fy = new Array(N).fill(0), most = 0.08 * (1 - t / ROUNDS) + 0.002;
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < i; j++) {
          const dx = x[i] - x[j], dy = y[i] - y[j], d2 = dx * dx + dy * dy + 1e-6, f = room * room / d2;
          fx[i] += dx * f; fy[i] += dy * f; fx[j] -= dx * f; fy[j] -= dy * f;
        }
        fx[i] -= 0.9 * x[i]; fy[i] -= 0.9 * y[i];
      }
      g.links.forEach(function (l) {
        const dx = x[l[0]] - x[l[1]], dy = y[l[0]] - y[l[1]], f = Math.sqrt(dx * dx + dy * dy) / room * 0.6;
        fx[l[0]] -= dx * f; fy[l[0]] -= dy * f; fx[l[1]] += dx * f; fy[l[1]] += dy * f;
      });
      for (let i = 0; i < N; i++) {
        const size = Math.sqrt(fx[i] * fx[i] + fy[i] * fy[i]), s = size > most ? most / size : 1;
        x[i] += fx[i] * s; y[i] += fy[i] * s;
      }
    }
    return x.map(function (v, i) { return [v, y[i]]; });
  }

  /* ============================================================
     PRACTICE
     ============================================================ */
  const LETTERS = 'ABCDEFGHIJ';
  // a link as a question writes it, and the list of them
  function linkText(l) { return LETTERS[l[0]] + '–' + LETTERS[l[1]]; }
  function listText(links) { return links.map(linkText).join(', '); }
  function mixed(rng, list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = MP.rangeInt(rng, 0, i), t = out[i]; out[i] = out[j]; out[j] = t; }
    return out;
  }
  // a small connected network: a tree in which each node hangs from one of the `reach` nodes before it, plus `extra`
  // links; then the names are dealt out at random
  function small(rng, count, reach, extra) {
    const links = [], have = {};
    const add = function (a, b) { if (a === b || have[a + ' ' + b] || have[b + ' ' + a]) return false; have[a + ' ' + b] = 1; links.push([a, b]); return true; };
    for (let b = 1; b < count; b++) add(MP.rangeInt(rng, Math.max(0, b - reach), b - 1), b);
    for (let t = 0, k = 0; k < extra && t < 60; t++) if (add(MP.rangeInt(rng, 0, count - 1), MP.rangeInt(rng, 0, count - 1))) k++;
    const names = [];
    for (let i = 0; i < count; i++) names.push(i);
    const to = mixed(rng, names);
    return { n: count, links: mixed(rng, links.map(function (l) { const a = to[l[0]], b = to[l[1]]; return a < b ? [a, b] : [b, a]; })) };
  }
  // a typed answer to a word question: the one option it names (none if it names several)
  function reads(want, table) {
    return function (u, typed) {
      const raw = String(typed).replace(/[()]/g, ' ');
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

  /* ---------- Practice 1 — nodes, links and the average between them ---------- */
  function genMean(rng) {
    for (let t = 0; t < 100; t++) {
      const count = MP.rangeInt(rng, 4, 60) * 5, back = MP.rangeInt(rng, 0, 1) === 1;
      if (back) {
        const c = MP.rangeInt(rng, 3, 24) / 2, answer = count * c / 2;
        if (!Number.isInteger(answer)) continue;
        const prompt = 'A network has ' + many(count, 'node') + ', with ' + many(c, 'link') + ' per node on average. How many links does it have in all?';
        if (shows(prompt, answer)) continue;
        return { kind: 'net-mean', tag: 'nodes and links', params: { count: count, c: c }, prompt: prompt, answer: answer, unit: 'links',
          solution: '<p><strong>' + many(answer, 'link') + '.</strong></p><p>Add up the links of every node: ' + n(fmt(count) + ' × ' + fmt(c) + ' = ' + fmt(2 * answer)) + ' links. Each link has been counted twice, once at each end, so halve it: ' + n(fmt(2 * answer) + ' ÷ 2 = ' + fmt(answer)) + ' links.</p>' };
      }
      const links = MP.rangeInt(rng, count, 5 * count), answer = 2 * links / count;
      if (!MP.terminatingShort(answer)) continue;
      const prompt = 'A network has ' + many(count, 'node') + ' and ' + many(links, 'link') + '. How many links does a node have on average?';
      if (shows(prompt, answer)) continue;
      return { kind: 'net-mean', tag: 'nodes and links', params: { count: count, links: links }, prompt: prompt, answer: answer, unit: 'links',
        solution: '<p><strong>' + many(answer, 'link') + '.</strong></p><p>Each link has two ends, so the links of all the nodes add up to ' + n('2 × ' + fmt(links) + ' = ' + fmt(2 * links)) + ' links. Shared among ' + many(count, 'node') + ' that is ' + n(fmt(2 * links) + ' ÷ ' + fmt(count) + ' = ' + fmt(answer)) + word(answer, 'link') + ' per node.</p>' };
    }
  }

  /* ---------- Practice 2 — how many links chance will make ---------- */
  function genPairs(rng) {
    for (let t = 0; t < 100; t++) {
      const count = MP.rangeInt(rng, 11, 90), p = MP.rangeInt(rng, 1, 30) / 100, hint = wantsHint(rng), pairs = count * (count - 1) / 2, answer = clean(pairs * p);
      const prompt = 'A network of ' + many(count, 'node') + ' is built by chance: each pair of nodes is joined with probability ' + unitless(fmt(p)) + ', independently. How many links do you expect?' + (hint ? ' (There are ' + unitless('n(n − 1) ÷ 2') + ' pairs among ' + unitless('n') + ' nodes.)' : '');
      if (shows(prompt, answer)) continue;
      return { kind: 'net-pairs', tag: 'joined by chance', params: { count: count, p: p, hint: hint }, prompt: prompt, answer: answer, unit: 'links',
        solution: '<p><strong>' + many(answer, 'link') + '.</strong></p><p>There are ' + unitless('n(n − 1) ÷ 2') + ' pairs: ' + unitless(fmt(count) + ' × ' + fmt(count - 1) + ' ÷ 2 = ' + fmt(pairs)) + '. Each becomes a link with probability ' + unitless(fmt(p)) + ', so expect ' + n(fmt(pairs) + ' × ' + fmt(p) + ' = ' + shown(answer)) + word(answer, 'link') + '.</p>' };
    }
  }

  /* ---------- Practice 3 — a node left alone ---------- */
  function genAlone(rng) {
    for (let t = 0; t < 100; t++) {
      const count = MP.rangeInt(rng, 6, 50), p = MP.rangeInt(rng, 1, 20) / 100, q = clean(1 - p), answer = Math.pow(q, count - 1);
      if (answer < 0.01) continue;
      const prompt = 'A network of ' + many(count, 'node') + ' is built by chance: each pair of nodes is joined with probability ' + unitless(fmt(p)) + ', independently. What is the probability that a given node has no links at all?' + PURE;
      if (shows(prompt, answer)) continue;
      return { kind: 'net-alone', tag: 'joined by chance', params: { count: count, p: p }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p><strong>' + pure(answer, whole(answer) ? 6 : 4) + '.</strong></p><p>The node could be joined to ' + many(count - 1, 'other node') + ', and each time it is not, with probability ' + unitless('1 − ' + fmt(p) + ' = ' + fmt(q)) + '. Independent chances multiply: ' + unitless(fmt(q) + '<sup>' + fmt(count - 1) + '</sup>' + eq(answer) + shown(answer)) + '.</p>' };
    }
  }

  /* ---------- Practice 4 — the fewest steps between two nodes ---------- */
  function genSteps(rng) {
    for (;;) {
      const g = small(rng, MP.rangeInt(rng, 7, 9), 3, MP.rangeInt(rng, 1, 3)), near = neighbours(g), a = MP.rangeInt(rng, 0, g.n - 1), d = stepsFrom(near, a);
      const far = d.map(function (v, i) { return i; }).filter(function (i) { return d[i] >= 2; });
      if (!far.length) continue;
      const b = MP.pick(rng, far), answer = d[b], path = [b];
      while (path[0] !== a) path.unshift(near[path[0]].filter(function (v) { return d[v] === d[path[0]] - 1; })[0]);
      const rings = [];
      for (let k = 1; k <= answer; k++) rings.push(n(fmt(k)) + word(k, 'step') + ' away: ' + d.map(function (v, i) { return i; }).filter(function (i) { return d[i] === k; }).map(function (i) { return LETTERS[i]; }).join(', '));
      return { kind: 'net-steps', tag: 'paths', params: { g: g, a: a, b: b }, answer: answer, unit: 'steps',
        prompt: 'A network has these links: ' + listText(g.links) + '. What is the fewest steps from ' + LETTERS[a] + ' to ' + LETTERS[b] + ', going along one link at each step?',
        solution: '<p><strong>' + many(answer, 'step') + '.</strong></p><p>Work outward from ' + LETTERS[a] + '. ' + rings.join('; ') + '. One shortest path is ' + path.map(function (i) { return LETTERS[i]; }).join('–') + '.</p>' };
    }
  }

  /* ---------- Practice 5 — what is left when the hub goes ---------- */
  function genCut(rng) {
    for (;;) {
      const g = small(rng, MP.rangeInt(rng, 8, 10), 9, MP.rangeInt(rng, 0, 3)), d = degrees(g), top = Math.max.apply(null, d);
      if (top < 4 || d.filter(function (k) { return k === top; }).length > 1) continue;
      const hub = d.indexOf(top), left = pieces({ n: g.n, links: g.links.filter(function (l) { return l[0] !== hub && l[1] !== hub; }) }).filter(function (p) { return p[0] !== hub; });
      if (left.length < 2 || left[0].length < 2) continue;
      const answer = left[0].length, names = left.map(function (p) { return p.slice().sort(function (a, b) { return a - b; }).map(function (i) { return LETTERS[i]; }).join(', '); });
      return { kind: 'net-cut', tag: 'losing a hub', params: { g: g, hub: hub }, answer: answer, unit: 'nodes',
        prompt: 'A network has these links: ' + listText(g.links) + '. Its most linked node fails, and all its links go with it. How many nodes are in the largest piece that is left?',
        solution: '<p><strong>' + many(answer, 'node') + '.</strong></p><p>The most linked node is ' + LETTERS[hub] + ', with ' + many(top, 'link') + '. Strike out every link that touches it and follow what remains. The pieces are: ' + names.join('; ') + '.</p>' };
    }
  }

  /* ---------- Practice 6 — the chance of exactly k links ---------- */
  function choose(a, b) { let r = 1; for (let i = 1; i <= b; i++) r = r * (a - b + i) / i; return Math.round(r); }
  function genExact(rng) {
    for (let t = 0; t < 200; t++) {
      const count = MP.rangeInt(rng, 6, 16), p = MP.rangeInt(rng, 2, 12) / 20, k = MP.rangeInt(rng, 2, 4), others = count - 1, q = clean(1 - p);
      const ways = choose(others, k), answer = ways * Math.pow(p, k) * Math.pow(q, others - k);
      if (answer < 0.02 || others - k < 2) continue;
      const prompt = 'A network of ' + many(count, 'node') + ' is built by chance: each pair of nodes is joined with probability ' + unitless(fmt(p)) + ', independently. What is the probability that a given node has exactly ' + many(k, 'link') + '?' + PURE;
      if (shows(prompt, answer)) continue;
      return { kind: 'net-exact', tag: 'joined by chance', params: { count: count, p: p, k: k }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p><strong>' + pure(answer, whole(answer) ? 6 : 4) + '.</strong></p><p>Of the ' + many(others, 'other node') + ', choose which ' + unitless(fmt(k)) + ' are joined to it: ' + unitless(fmt(ways)) + ' ways. Each way has probability ' + unitless(fmt(p) + '<sup>' + k + '</sup> × ' + fmt(q) + '<sup>' + (others - k) + '</sup>') + '. Together: ' +
          unitless(fmt(ways) + ' × ' + fmt(p) + '<sup>' + k + '</sup> × ' + fmt(q) + '<sup>' + (others - k) + '</sup>' + eq(answer) + shown(answer)) + '.</p>' };
    }
  }

  /* ---------- Practice 7 — a giant piece, or none (word drill) ---------- */
  const PIECE_OUT = ['one giant piece', 'only small pieces'];
  const PIECE_CUES = [[PIECE_OUT[0], /\bgiant\b|\b(?:one|a) (?:big|large|huge)\b/i], [PIECE_OUT[1], /\bsmall\b|\bfragments?\b|\bscattered\b|\btiny\b/i]];
  function genPiece(rng) {
    const key = MP.rangeInt(rng, 0, 1);
    for (;;) {
      const count = MP.rangeInt(rng, 2, 40) * 1000, c = key === 0 ? MP.rangeInt(rng, 15, 40) / 10 : MP.rangeInt(rng, 2, 7) / 10, p = Number((c / count).toPrecision(2)), mean = p * (count - 1);
      if (Number(p.toFixed(6)) !== p || (key === 0 ? mean < 1.4 : mean > 0.72)) continue;
      const list = turned(rng, PIECE_OUT);
      const prompt = 'A network of ' + many(count, 'node') + ' is built by chance: each pair of nodes is joined with probability ' + unitless(fmt(p)) + ', independently. What do you expect to see? (' + list.join(' — ') + ')';
      return { kind: 'net-piece', tag: 'the giant piece', params: { count: count, p: p }, outcomes: list, outcome: PIECE_OUT[key], answer: 0, check: reads(PIECE_OUT[key], PIECE_CUES), prompt: prompt,
        solution: '<p><strong>' + PIECE_OUT[key] + '.</strong></p><p>A node has about ' + n(fmt(count) + ' × ' + fmt(p) + ' = ' + fmt(clean(count * p))) + word(clean(count * p), 'link') + ' on average. The turning point is ' + n('1') + ' link per node: ' +
          (key === 0 ? 'above it, following links outward reaches more and more nodes, and a sizeable share of the network hangs together.' : 'below it, following links outward soon runs out of new nodes.') + '</p>' };
    }
  }

  /* ---------- Practice 8 — whom a newcomer picks ---------- */
  function genAttach(rng) {
    for (let t = 0; t < 100; t++) {
      const links = MP.rangeInt(rng, 20, 400), k = MP.rangeInt(rng, 3, Math.min(60, Math.floor(links / 2))), hint = wantsHint(rng), answer = k / (2 * links);
      const prompt = 'A growing network has ' + many(links, 'link') + ' so far, and one of its nodes has ' + many(k, 'link') + '. A newcomer brings a single link and picks its partner with a chance proportional to the links each node already has. What is the probability that it picks that node?' + (hint ? ' (Every link has two ends, so it counts for two nodes.)' : '') + PURE;
      if (shows(prompt, answer)) continue;
      return { kind: 'net-attach', tag: 'rich get richer', params: { links: links, k: k, hint: hint }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p><strong>' + pure(answer, whole(answer) ? 6 : 4) + '.</strong></p><p>Every link has two ends, so the links of all the nodes add up to ' + n('2 × ' + fmt(links) + ' = ' + fmt(2 * links)) + ' links. The node holds ' + unitless(fmt(k)) + ' of them: ' + unitless(fmt(k) + ' ÷ ' + fmt(2 * links) + eq(answer) + shown(answer)) + '.</p>' };
    }
  }

  /* ---------- Practice 9 — the tail that preference leaves ---------- */
  function genTail(rng) {
    for (let t = 0; t < 100; t++) {
      const m = MP.rangeInt(rng, 1, 6), k = MP.rangeInt(rng, m + 3, 60), hint = wantsHint(rng), answer = 100 * tailGrown(m, k);
      const prompt = 'A very large network has grown one node at a time. Each newcomer brought ' + many(m, 'link') + ' and picked partners in proportion to the links they had. What share of the nodes has at least ' + many(k, 'link') + '?' + (hint ? ' (The share is ' + unitless('m(m + 1) ÷ (k(k + 1))') + '.)' : '') + PCT;
      if (shows(prompt, answer)) continue;
      return { kind: 'net-tail', tag: 'power tails', params: { m: m, k: k, hint: hint }, prompt: prompt, answer: answer, unit: '%',
        solution: '<p><strong>' + n(shown(answer) + '%') + '.</strong></p><p>With ' + unitless('m') + ' links to each newcomer, the share with at least ' + unitless('k') + ' links is ' + unitless('m(m + 1) ÷ (k(k + 1))') + '. Here that is ' + unitless(fmt(m) + ' × ' + fmt(m + 1) + ' ÷ (' + fmt(k) + ' × ' + fmt(k + 1) + ') = ' + fmt(m * (m + 1)) + ' ÷ ' + fmt(k * (k + 1))) + ', or ' + n(shown(answer) + '%') + '.</p>' };
    }
  }

  /* ---------- Practice 10 — which kind of tail (word drill) ---------- */
  const TAIL_OUT = ['a power tail', 'an exponential tail'];
  const TAIL_CUES = [[TAIL_OUT[0], /\bpower\b|\bscale free\b|\bpareto\b/i], [TAIL_OUT[1], /\bexponential(?:ly)?\b/i]];
  function genKind(rng) {
    const key = MP.rangeInt(rng, 0, 1), from = MP.pick(rng, [4, 5, 6, 8, 10, 12, 20]), first = MP.rangeInt(rng, 10, 45), list = turned(rng, TAIL_OUT);
    const each = key === 0 ? MP.pick(rng, [2, 2.5, 3, 4, 5, 6, 8]) : MP.pick(rng, [1.4, 1.5, 1.6, 1.8, 2, 2.2, 2.5]);
    const by = key === 0 ? [each, each, each] : [each, Math.pow(each, 2), Math.pow(each, 4)];
    const share = [first];
    by.forEach(function (f) { share.push(share[share.length - 1] / f); });
    const ks = [1, 2, 4, 8].map(function (f) { return f * from; });
    const prompt = 'In a network, ' + n(fmt(share[0], 3) + '%') + ' of the nodes have at least ' + many(ks[0], 'link') + ', ' + n(fmt(share[1], 3) + '%') + ' at least ' + many(ks[1], 'link') + ', ' + n(fmt(share[2], 3) + '%') + ' at least ' + many(ks[2], 'link') + ' and ' + n(fmt(share[3], 3) + '%') + ' at least ' + many(ks[3], 'link') +
      '. Which kind of tail fits these four shares? (' + list.join(' — ') + ')';
    return { kind: 'net-kind', tag: 'power tails', params: { key: key, from: from, first: first, each: each }, outcomes: list, outcome: TAIL_OUT[key], answer: 0, check: reads(TAIL_OUT[key], TAIL_CUES), prompt: prompt,
      solution: '<p><strong>' + TAIL_OUT[key] + '.</strong></p><p>From row to row the number of links doubles, and the share is divided by about ' + unitless(key === 0 ? fmt(each) : by.map(function (f) { return fmt(f, 3); }).join(', then ')) + (key === 0 ? ' each time. ' : '. ') +
        (key === 0 ? 'That is a power: the same factor at every doubling, wherever it starts.' : 'The factor squares at every doubling. An exponential divides by the same factor for every link <em>added</em>, so doubling costs more and more.') + '</p><p>Four numbers can only say which of the two fits better. They do not prove a law.</p>' };
  }

  /* ---------- Practice 11 — the node at the end of a link ---------- */
  function genNeighbour(rng) {
    for (let t = 0; t < 200; t++) {
      const k = [MP.rangeInt(rng, 1, 3), MP.rangeInt(rng, 4, 8), MP.rangeInt(rng, 12, 40)], c = [MP.rangeInt(rng, 5, 20) * 5, MP.rangeInt(rng, 2, 10) * 2, MP.rangeInt(rng, 1, 4)];
      const nodes = c[0] + c[1] + c[2], once = k[0] * c[0] + k[1] * c[1] + k[2] * c[2], twice = k[0] * k[0] * c[0] + k[1] * k[1] * c[1] + k[2] * k[2] * c[2], answer = twice / once, plain = once / nodes;
      if (once % 2 || once > 600 || k[2] >= nodes) continue;                // no node can have more links than there are other nodes
      const row = function (i) { return '<tr><td>' + unitless(fmt(k[i])) + '</td><td>' + unitless(fmt(c[i])) + '</td></tr>'; };
      const prompt = '<table class="tbl gt-small"><thead><tr><th>Links per node</th><th>How many nodes</th></tr></thead><tbody>' + row(0) + row(1) + row(2) + '</tbody></table>Pick one link of this network at random, and one of its two ends at random. How many links does the node there have, on average?';
      if (shows(prompt, answer)) continue;
      const sum = function (f) { return [0, 1, 2].map(f).join(' + '); };
      return { kind: 'net-neighbour', tag: 'hubs next door', params: { k: k, c: c }, prompt: prompt, answer: answer, unit: 'links',
        solution: '<p><strong>' + many(answer, 'link') + '.</strong></p><p>A node with ' + unitless('k') + ' links sits at ' + unitless('k') + ' ends, so it is found ' + unitless('k') + ' times as often. All the ends: ' + unitless(sum(function (i) { return fmt(c[i]) + ' × ' + fmt(k[i]); }) + ' = ' + fmt(once)) + '. The links found at them: ' + unitless(sum(function (i) { return fmt(c[i]) + ' × ' + fmt(k[i]) + '²'; }) + ' = ' + fmt(twice)) + '. The average is ' +
          n(fmt(twice) + ' ÷ ' + fmt(once) + eq(answer) + shown(answer)) + word(answer, 'link') + '.</p><p>A node picked at random has only ' + n(fmt(once) + ' ÷ ' + fmt(nodes) + eq(plain) + shown(plain)) + word(plain, 'link') + ' on average.</p>' };
    }
  }

  /* ---------- Practice 12 — how much a chance network can lose ---------- */
  function genBreak(rng) {
    for (let t = 0; t < 100; t++) {
      const c = MP.rangeInt(rng, 12, 120) / 10, hint = wantsHint(rng), answer = 100 * (1 - 1 / c);
      const prompt = 'A very large network is joined by chance, with ' + many(c, 'link') + ' per node on average. Nodes now fail at random, and their links go with them. What share of the nodes must fail before the giant piece is gone?' + (hint ? ' (Losing a share ' + unitless('f') + ' of the nodes leaves ' + unitless('c(1 − f)') + ' links per node.)' : '') + PCT;
      if (c === 2 || shows(prompt, answer)) continue;
      return { kind: 'net-break', tag: 'taking it apart', params: { c: c, hint: hint }, prompt: prompt, answer: answer, unit: '%',
        solution: '<p><strong>' + n(shown(answer) + '%') + '.</strong></p><p>Each neighbour of a surviving node survives with probability ' + unitless('1 − f') + ', so the average falls to ' + unitless('c(1 − f)') + ' links. The giant piece goes when that reaches ' + n('1') + ' link per node: ' + unitless('f = 1 − 1 ÷ c = 1 − 1 ÷ ' + fmt(c) + eq(answer / 100) + shown(answer / 100)) + ', or ' + n(shown(answer) + '%') + '.</p><p>Losing the most linked nodes first would take fewer.</p>' };
    }
  }

  /* ============================================================
     PLACEMENT — what this module takes for granted
     ============================================================ */
  function p14Pairs(rng) {
    for (;;) {
      const count = MP.rangeInt(rng, 7, 80), answer = count * (count - 1) / 2;
      const prompt = 'At a party of ' + n(fmt(count)) + ' people, everyone shakes hands once with everyone else. How many handshakes is that? (It is a plain count.)';
      if (shows(prompt, answer)) continue;
      return { kind: 'p14-pairs', params: { count: count }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p>Each of ' + n(fmt(count)) + ' people meets ' + unitless(fmt(count - 1)) + ' others, and that counts every handshake twice: ' + unitless(fmt(count) + ' × ' + fmt(count - 1) + ' ÷ 2 = ' + fmt(answer)) + '.</p>' };
    }
  }
  function p14None(rng) {
    for (;;) {
      const p = MP.rangeInt(rng, 1, 30) / 50, k = MP.rangeInt(rng, 2, 5), q = clean(1 - p), answer = clean(Math.pow(q, k));
      const prompt = 'Each of ' + unitless(fmt(k)) + ' independent switches is on with probability ' + unitless(fmt(p)) + '. What is the probability that none of them is on?' + PURE;
      if (answer < 0.01 || shows(prompt, answer)) continue;
      return { kind: 'p14-none', params: { p: p, k: k }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p>Each is off with probability ' + unitless(fmt(q)) + ', and independent chances multiply: ' + unitless(fmt(q) + '<sup>' + k + '</sup>' + eq(answer) + shown(answer)) + '.</p>' };
    }
  }
  function p14Mean(rng) {
    for (;;) {
      const a = MP.rangeInt(rng, 2, 9), b = MP.rangeInt(rng, 1, 6), u = MP.rangeInt(rng, 1, 5), v = MP.rangeInt(rng, 6, 30), sum = a * u + b * v, answer = sum / (a + b);
      const prompt = unitless(fmt(a)) + ' boxes hold ' + many(u, 'card') + ' each and ' + unitless(fmt(b)) + ' more hold ' + many(v, 'card') + ' each. How many cards does a box hold on average?';
      if (b < 2 || !MP.terminatingShort(answer) || shows(prompt, answer)) continue;
      return { kind: 'p14-mean', params: { a: a, u: u, b: b, v: v }, prompt: prompt, answer: answer, unit: 'cards',
        solution: '<p>All the cards, shared among all the boxes: ' + n('(' + fmt(a) + ' × ' + fmt(u) + ' + ' + fmt(b) + ' × ' + fmt(v) + ') ÷ ' + fmt(a + b) + ' = ' + fmt(answer)) + word(answer, 'card') + '.</p>' };
    }
  }
  function p14Tail(rng) {
    for (;;) {
      const alpha = MP.pick(rng, [0.5, 1, 1.5, 2, 2.5, 3]), f = MP.pick(rng, [4, 9, 16, 25, 100]), first = MP.rangeInt(rng, 2, 60), answer = first / Math.pow(f, alpha);
      const prompt = 'A quantity has a Pareto tail with exponent ' + unitless('α = ' + fmt(alpha)) + ', and it exceeds some large value ' + unitless('x') + ' in ' + n(fmt(first) + '%') + ' of cases. In what share of cases does it exceed ' + unitless(fmt(f) + 'x') + '?' + PCT;
      if (answer < 0.001 || shows(prompt, answer)) continue;
      return { kind: 'p14-tail', params: { alpha: alpha, f: f, first: first }, prompt: prompt, answer: answer, unit: '%',
        solution: '<p>Multiplying the threshold by ' + unitless(fmt(f)) + ' divides the share by ' + unitless(fmt(f) + '<sup>' + fmt(alpha) + '</sup> = ' + fmt(clean(Math.pow(f, alpha)))) + ', wherever you start: ' + n(shown(answer) + '%') + '.</p>' };
    }
  }
  function p14Log(rng) {
    for (;;) {
      const base = MP.pick(rng, [3, 4, 5, 6, 8, 12, 15, 20, 30, 40, 50]), e = MP.rangeInt(rng, 3, 9), lead = MP.pick(rng, [1, 2, 5]), total = lead * Math.pow(10, e), answer = Math.log(total) / Math.log(base);
      const prompt = 'Starting from ' + unitless('1') + ' and multiplying by ' + unitless(fmt(base)) + ' again and again, after how many multiplications do you reach ' + unitless(fmt(total)) + '? (The answer need not be whole; it is a plain count.)';
      if (shows(prompt, answer)) continue;
      return { kind: 'p14-log', params: { base: base, total: total }, prompt: prompt, answer: answer, unitless: true,
        solution: '<p>“How many times must it multiply?” is a logarithm: ' + unitless('ln(' + fmt(total) + ') ÷ ln(' + fmt(base) + ')' + eq(answer) + shown(answer)) + '.</p>' };
    }
  }

  MP.register('14', {
    title: 'Networks & power laws',
    placement: true,
    placementGens: [p14Pairs, p14None, p14Mean, p14Tail, p14Log],
    exercises: [
      { id: 'net-mean', gen: genMean },
      { id: 'net-pairs', gen: genPairs },
      { id: 'net-alone', gen: genAlone },
      { id: 'net-steps', gen: genSteps },
      { id: 'net-cut', gen: genCut },
      { id: 'net-exact', gen: genExact },
      { id: 'net-piece', gen: genPiece },
      { id: 'net-attach', gen: genAttach },
      { id: 'net-tail', gen: genTail },
      { id: 'net-kind', gen: genKind },
      { id: 'net-neighbour', gen: genNeighbour },
      { id: 'net-break', gen: genBreak }
    ],
    sim: {
      byChance: byChance, grown: grown, ring: ring, network: network, RULES: RULES, trials: trials, rings: rings, SIZE: SIZE, TRIALS: TRIALS, RING: RING,
      degrees: degrees, pieces: pieces, meanSteps: meanSteps, linksAtAnEnd: linksAtAnEnd, shareAtLeast: shareAtLeast,
      losses: losses, hubsFirst: hubsFirst, anyOrder: anyOrder, layout: layout,
      tailChance: tailChance, tailFlat: tailFlat, tailGrown: tailGrown, giant: giant, ringSteps: ringSteps
    }
  });

  /* ============================================================
     BROWSER PART — the network lab: three panels
     ============================================================ */
  if (typeof document === 'undefined') return;

  document.addEventListener('DOMContentLoaded', function () {
    const MPUI = window.MPUI;
    const mod = MP.registry['14'];

    MPUI.chrome({ moduleId: '14' });

    MPUI.placement(document.getElementById('placement-mount'), {               // the last module: no `next`
      gens: mod.placementGens,
      seedBase: 1551,
      pass: 4
    });
    MPUI.exercises(document.getElementById('practice-mount'), {
      seedBase: 1401,
      items: mod.exercises
    });

    function css(name) {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    }
    const ACCENT = css('--accent'), INK = css('--ink'), SOFT = css('--ink-soft'), FAINT = css('--ink-faint');
    const PAPER = css('--paper'), UI_FONT = css('--font-ui');
    const el = function (id) { return document.getElementById(id); };
    const put = function (id, text) { el(id).textContent = text; };
    // one row of the band above the plot, where nothing is drawn: the longest of the given wordings that fits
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
    function light(attr, value) {
      document.querySelectorAll('[' + attr + ']').forEach(function (o) { o.setAttribute('aria-pressed', o.getAttribute(attr) === value ? 'true' : 'false'); });
    }
    function onClick(attr, fn) {
      document.querySelectorAll('[' + attr + ']').forEach(function (b) { b.addEventListener('click', function () { fn(b.getAttribute(attr)); }); });
    }
    function onSlide(id, fn) { el(id).addEventListener('input', function () { fn(Number(el(id).value)); }); }
    // what was worked out for a setting is kept while the reader moves about near it
    function keeper(make, room) {
      const have = new Map();
      return function () {
        const key = Array.prototype.join.call(arguments, ' ');
        if (!have.has(key)) {
          if (have.size >= room) have.delete(have.keys().next().value);
          have.set(key, make.apply(null, arguments));
        }
        return have.get(key);
      };
    }
    // a share, in %: three digits, and no string of zeros for what is next to nothing
    function percent(share) { const v = 100 * share; return v === 0 ? '0' : v < 1e-6 ? 'under 0.000001' : MP.fmt(v, 3); }

    const draw = {};
    let activeTab = 'build';
    onClick('data-lab', function (name) {
      activeTab = name;
      light('data-lab', name);
      document.querySelectorAll('[data-lab-stage]').forEach(function (s) { s.style.display = s.getAttribute('data-lab-stage') === name ? '' : 'none'; });
      draw[name]();
    });

    /* ----- Panel 1: build one ----- */
    const NAMES = { ring: 'a ring with shortcuts', chance: 'joined by chance', flat: 'grown, choosing at random', grown: 'grown, preferring the well linked' };
    const build = { rule: 'grown', count: 60, mean: 2, m: 1, swing: 5, seed: 1 };
    const built = keeper(function (rule, count, setting, seed) {
      const rng = MP.rng(9000 + seed);
      const g = rule === 'ring' ? ring(count, 2, setting / 100, rng) : rule === 'chance' ? byChance(count, setting / (count - 1), rng) : grown(count, setting, rule === 'grown', rng);
      return { g: g, at: layout(g), degree: degrees(g), pieces: pieces(g), steps: meanSteps(g) };
    }, 60);
    function drawBuild() {
      const setting = build.rule === 'ring' ? build.swing : build.rule === 'chance' ? build.mean : build.m;
      const b = built(build.rule, build.count, setting, build.seed), g = b.g, N = g.n, most = Math.max.apply(null, b.degree), big = b.pieces[0];
      put('lab-build-count-val', String(build.count));
      put('lab-build-mean-val', MP.fmt(build.mean));
      put('lab-build-m-val', String(build.m));
      put('lab-build-swing-val', String(build.swing));
      light('data-build-rule', build.rule);
      // only the setting that this rule uses is on show
      el('lab-build-mean-ctl').style.display = build.rule === 'chance' ? '' : 'none';
      el('lab-build-m-ctl').style.display = build.rule === 'flat' || build.rule === 'grown' ? '' : 'none';
      el('lab-build-swing-ctl').style.display = build.rule === 'ring' ? '' : 'none';
      const mean = 2 * g.links.length / N, next = linksAtAnEnd(b.degree);
      put('lab-build-links', String(g.links.length));
      put('lab-build-links-unit', g.links.length === 1 ? 'link' : 'links');
      put('lab-build-average', MP.fmt(mean, 3));
      put('lab-build-most', String(most));
      put('lab-build-most-unit', most === 1 ? 'link' : 'links');
      put('lab-build-next', Number.isFinite(next) ? MP.fmt(next, 3) : 'no links yet');
      put('lab-build-next-unit', Number.isFinite(next) ? 'links' : '');
      put('lab-build-piece', String(big.length));
      put('lab-build-piece-unit', (big.length === 1 ? 'node' : 'nodes') + ' of ' + N);
      put('lab-build-steps', Number.isFinite(b.steps) ? MP.fmt(b.steps, 3) : 'nowhere to go');
      put('lab-build-steps-unit', Number.isFinite(b.steps) ? (MP.fmt(b.steps, 3) === '1' ? 'step' : 'steps') : '');

      const P = MPUI.plot.frame(el('lab-build-map'), { height: 400, margin: { l: 22, r: 22, t: 58, b: 22 } });
      const xs = b.at.map(function (p) { return p[0]; }), ys = b.at.map(function (p) { return p[1]; });
      P.setDomain(Math.min.apply(null, xs), Math.max.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, ys));
      P.clear();
      const inBig = new Array(N).fill(false);
      big.forEach(function (i) { inBig[i] = true; });
      g.links.forEach(function (l) { P.line([{ x: b.at[l[0]][0], y: b.at[l[0]][1] }, { x: b.at[l[1]][0], y: b.at[l[1]][1] }], { color: SOFT, width: 0.8 }); });
      b.degree.forEach(function (k, i) {
        P.dot(b.at[i][0], b.at[i][1], { r: Math.min(15, 2.6 + 1.5 * Math.sqrt(k)), color: k === most && k > 0 ? ACCENT : inBig[i] ? INK : FAINT, ring: true });
      });
      band(P, 12, [NAMES[build.rule] + ': the more links, the bigger the dot', NAMES[build.rule]]);
      band(P, 27, [most === 0 ? 'no links at all' : 'orange: the most links, ' + most + '; dark: the largest piece; pale: the rest', 'orange: most links; dark: largest piece', 'orange: most links'], ACCENT);
      P.aria('A network of ' + N + ' nodes and ' + g.links.length + ' links, ' + NAMES[build.rule] + '. The most links on one node: ' + most + '. The largest piece has ' + big.length + ' nodes.');

      const last = Math.max(10, most), tally = new Array(last + 1).fill(0);
      b.degree.forEach(function (k) { tally[k]++; });
      const top = Math.max.apply(null, tally), Q = MPUI.plot.frame(el('lab-build-bars'), { height: 230, margin: MARGIN });
      Q.setDomain(-0.7, last + 0.7, 0, top * 1.05);
      Q.clear();
      Q.grid({ xTicks: MP.niceTicks(0, last, 8).filter(function (t) { return Number.isInteger(t); }), yTicks: MP.niceTicks(0, top, 5).filter(function (t) { return Number.isInteger(t); }) });
      tally.forEach(function (c, k) {
        if (!c) return;
        Q.ctx.fillStyle = k === most ? ACCENT : INK;
        Q.ctx.fillRect(Q.sx(k - 0.38), Q.sy(c), Q.sx(k + 0.38) - Q.sx(k - 0.38), Q.sy(0) - Q.sy(c));
      });
      band(Q, 10, ['up: how many nodes; across: how many links each of them has', 'nodes, by their number of links', 'nodes by links']);
      band(Q, 25, ['the average is ' + MP.fmt(mean, 3) + ', the most is ' + most, 'average ' + MP.fmt(mean, 3) + ', most ' + most], ACCENT);
      Q.aria('How many nodes have each number of links: ' + tally.map(function (c, k) { return c ? c + ' with ' + k : ''; }).filter(Boolean).join(', ') + '.');
    }
    draw.build = drawBuild;
    onClick('data-build-rule', function (k) { build.rule = k; drawBuild(); });
    onSlide('lab-build-count', function (v) { build.count = Math.round(v); drawBuild(); });
    onSlide('lab-build-mean', function (v) { build.mean = Math.round(v * 10) / 10; drawBuild(); });
    onSlide('lab-build-m', function (v) { build.m = Math.round(v); drawBuild(); });
    onSlide('lab-build-swing', function (v) { build.swing = Math.round(v); drawBuild(); });
    el('lab-build-again').addEventListener('click', function () { build.seed++; drawBuild(); });

    /* ----- Panel 2: the three tails ----- */
    const TAILS = [
      { rule: 'chance', exact: function (m, k) { return tailChance(2 * m, k); }, color: SOFT, dash: [2, 4] },
      { rule: 'flat', exact: tailFlat, color: INK, dash: [8, 5] },
      { rule: 'grown', exact: tailGrown, color: ACCENT, dash: [] }
    ];
    const tails = { m: 2, count: 1000, at: 20, paper: 'both', seed: 1 };
    // for one network: the most links, and how many nodes have at least k links, for every k up to that
    const counted = keeper(function (rule, count, m, seed) {
      const d = degrees(network(rule, count, m, MP.rng(9500 + seed))), most = Math.max.apply(null, d), have = new Array(most + 2).fill(0);
      d.forEach(function (k) { have[k]++; });
      for (let k = most; k >= 0; k--) have[k] += have[k + 1];
      return { most: most, atLeast: have };
    }, 60);
    function drawTails() {
      const N = tails.count, m = tails.m, log = Math.log10, both = tails.paper === 'both';
      put('lab-tails-m-val', String(m));
      put('lab-tails-at-val', String(tails.at));
      light('data-tails-count', String(N));
      light('data-tails-paper', tails.paper);
      const nets = TAILS.map(function (t) { return counted(t.rule, N, m, tails.seed); });
      const right = Math.max(100, nets[2].most) * 1.15, floor = -log(N) - 0.4;
      const across = function (k) { return both ? log(k) : k; };
      const P = MPUI.plot.frame(el('lab-tails-plot'), { height: 380, margin: MARGIN });
      P.setDomain(both ? -0.04 : 0, across(right), floor, 0.12);
      P.clear();
      const xt = both ? [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].filter(function (k) { return k <= right; }) : MP.niceTicks(0, right, 6);
      const yt = [];
      for (let e = 0; e >= floor; e--) yt.push(e);
      P.grid({ xTicks: xt.map(across), yTicks: yt, xLabels: false, yLabels: false });
      xt.forEach(function (k) { if (!both || k !== 2 || P.W > 500) P.label(MP.fmt(k), P.sx(across(k)), P.H - P.m.b + 10, { size: 10, color: FAINT, align: 'center' }); });
      yt.forEach(function (e) { P.label(MP.fmt(100 * Math.pow(10, e)) + '%', P.m.l - 6, P.sy(e), { size: 10, color: FAINT, align: 'right' }); });
      P.line([{ x: across(tails.at), y: floor }, { x: across(tails.at), y: 0.12 }], { color: FAINT, width: 1 });
      TAILS.forEach(function (t, i) {
        const pts = [];
        for (let k = 1; k <= right; k++) {
          const s = t.exact(m, k);
          if (!(log(s) >= floor)) break;
          pts.push({ x: across(k), y: log(s) });
        }
        P.line(pts, { color: t.color, width: 1.8, dash: t.dash });
        const net = nets[i];
        for (let k = 1; k <= net.most; k++) if (net.atLeast[k] !== net.atLeast[k + 1]) P.dot(across(k), log(net.atLeast[k] / N), { r: 2.8, color: t.color });
      });
      band(P, 10, ['share of nodes with at least so many links; lines: the law for a very large network; dots: one network', 'share of nodes with at least so many links', 'share with at least k links']);
      band(P, 25, ['dotted: joined by chance; dashed: grown at random; solid orange: grown with preference', 'dotted: chance; dashed: at random; orange: preference', 'orange: grown with preference'], ACCENT);
      const at = tails.at;
      TAILS.forEach(function (t, i) {
        const c = nets[i].atLeast[at] || 0;
        put('lab-tails-' + t.rule + '-exact', percent(t.exact(m, at)));
        put('lab-tails-' + t.rule + '-count', c + (c === 1 ? ' node' : ' nodes') + ' of ' + MP.fmt(N));
        put('lab-tails-' + t.rule + '-most', String(nets[i].most));
      });
      P.aria('Share of nodes with at least ' + at + ' links in a very large network: ' + TAILS.map(function (t) { return percent(t.exact(m, at)) + '% when ' + NAMES[t.rule]; }).join(', ') + '.');
    }
    draw.tails = drawTails;
    onSlide('lab-tails-m', function (v) { tails.m = Math.round(v); drawTails(); });
    onSlide('lab-tails-at', function (v) { tails.at = Math.round(v); drawTails(); });
    onClick('data-tails-count', function (k) { tails.count = Number(k); drawTails(); });
    onClick('data-tails-paper', function (k) { tails.paper = k; drawTails(); });
    el('lab-tails-again').addEventListener('click', function () { tails.seed++; drawTails(); });

    /* ----- Panel 3: take one apart ----- */
    const apart = { rule: 'grown', m: 2, lost: 10, seed: 1 };
    const broken = keeper(function (rule, m, seed) {
      const rng = MP.rng(9900 + seed), g = network(rule, SIZE, m, rng), d = degrees(g), order = hubsFirst(g);
      return { any: losses(g, anyOrder(SIZE, rng)), hubs: losses(g, order), degree: d, order: order };
    }, 60);
    function drawApart() {
      const b = broken(apart.rule, apart.m, apart.seed), gone = Math.round(apart.lost * SIZE / 100);
      const under = function (curve) { return curve.findIndex(function (v) { return v < SIZE / 20; }); };
      put('lab-apart-lost-val', String(apart.lost));
      put('lab-apart-m-val', String(2 * apart.m));
      light('data-apart-rule', apart.rule);
      put('lab-apart-any', MP.fmt(100 * b.any[gone] / SIZE));
      put('lab-apart-hubs', MP.fmt(100 * b.hubs[gone] / SIZE));
      put('lab-apart-any-end', MP.fmt(100 * under(b.any) / SIZE));
      put('lab-apart-hubs-end', MP.fmt(100 * under(b.hubs) / SIZE));
      put('lab-apart-top', String(b.degree[b.order[0]]));
      const P = MPUI.plot.frame(el('lab-apart-plot'), { height: 340, margin: MARGIN });
      P.setDomain(0, 100, -4, 104);
      P.clear();
      P.grid({ xTicks: [0, 20, 40, 60, 80, 100], yTicks: [0, 20, 40, 60, 80, 100] });
      P.line([{ x: apart.lost, y: -4 }, { x: apart.lost, y: 104 }], { color: FAINT, width: 1 });
      const pts = function (curve) { return curve.filter(function (v, k) { return k % 5 === 0; }).map(function (v, k) { return { x: 500 * k / SIZE, y: 100 * v / SIZE }; }); };
      P.line(pts(b.any), { color: INK, width: 2.2 });
      P.line(pts(b.hubs), { color: ACCENT, width: 2.2, dash: [7, 5] });
      P.dot(apart.lost, 100 * b.any[gone] / SIZE, { r: 5, color: INK, ring: true });
      P.dot(apart.lost, 100 * b.hubs[gone] / SIZE, { r: 5, color: ACCENT, ring: true });
      band(P, 10, ['up: the largest piece left, across: the nodes lost, both in % of the 1000 nodes', 'largest piece left, by nodes lost, in %', 'largest piece left, in %']);
      band(P, 25, ['dark: nodes lost at random; dashed orange: the most linked first', 'dark: at random; dashed orange: hubs first'], ACCENT);
      P.aria('With ' + apart.lost + '% of the nodes lost, the largest piece holds ' + MP.fmt(100 * b.any[gone] / SIZE) + '% of the network if they were lost at random and ' + MP.fmt(100 * b.hubs[gone] / SIZE) + '% if the most linked went first.');
    }
    draw.apart = drawApart;
    onClick('data-apart-rule', function (k) { apart.rule = k; drawApart(); });
    onSlide('lab-apart-lost', function (v) { apart.lost = Math.round(v); drawApart(); });
    onSlide('lab-apart-m', function (v) { apart.m = Math.round(v / 2); drawApart(); });
    el('lab-apart-again').addEventListener('click', function () { apart.seed++; drawApart(); });

    /* every panel is filled in on arrival; a hidden one is drawn again when its tab opens, at its true width */
    drawBuild();
    drawTails();
    drawApart();
    MPUI.onResize(function () { draw[activeTab](); });
  });
})();
