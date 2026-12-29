// Owner: development. Pure puzzle rules: no DOM. Shelves here are arrays of tea indexes, bottom first.
(typeof window !== 'undefined' ? window : typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis).Logic = (() => {   // no DOM: also runs in mini games and Node
  const CAP = 4;
  const runLen = x => { if (!x.length) return 0; const t = x[x.length - 1]; let r = 1; while (r < x.length && x[x.length - 1 - r] === t) r++; return r; };
  // The gold bell (金铃, cfg.gold): one extra bell, GOLD in boards and cup.c in the game (bell kinds stay below it).
  // It moves alone; it goes on top of any bell and any bell goes on top of it (not into the small box, not onto a
  // hook). A cord of 3 bells of one kind + the gold bell is finished, and the 4th bell of that kind is taken away
  // with it, wherever it hangs (takeExtra). It is optional: a level is won with it left alone on a cord.
  const GOLD = 99;
  // Kind of a finished cord: CAP bells, all one kind apart from at most one gold bell, none covered or tied. -1 if not.
  const fullKind = x => {
    if (x.length !== CAP) return -1;
    let k = -1, g = 0;
    for (const v of x) {
      if (v === GOLD) { if (g++) return -1; continue; }
      if (v >= TAG) return -1;
      if (k < 0) k = v; else if (v !== k) return -1;
    }
    return k;
  };
  const full = x => fullKind(x) >= 0;
  const solved = sh => sh.every(x => !x.length || full(x) || (x.length === 1 && x[0] === GOLD));
  // Linked bells (连环铃, red thread) in solver boards: a tied bell is color + TAG * tie number, so it matches nothing
  // (it can't be lifted, can't join a run, and its cord can't be complete) until both ends are on top and the
  // thread comes loose (step() turns both back into plain colors). A bell of its color can still go on top of it.
  // Covered bells ('?', cfg.h) in solver boards: + COV. A covered bell matches nothing either, so runs stop at it and
  // a cord with a covered bell is not complete; it is uncovered when it becomes the top of its cord (step()).
  // Encoding: color + TAG * thread + COV * covered.
  const TAG = 100, COV = 10000;
  const COL = v => v % TAG;
  const tieNo = v => Math.floor((v % COV) / TAG);

  /* Level rules beyond plain cords. R is null (none) or {seal: [], only: [], link: [], box, lock: [], gold}, one
     seal/only/lock entry per shelf:
       seal[i] = N > 0: shelf i is sealed (封条挂绳) until N cords are served; nothing comes off or goes on it before.
       only[i] = c >= 0: shelf i is a hook (专用挂钩) that takes only bells of color c (taking off is normal).
       link = [[i, k, i2, k2], ...]: at the start, the bell at shelf i position k and the one at i2/k2 are tied by a
       red thread (连环铃); in boards the tie is carried by the bells themselves (TAG above; cup.t in the game).
       box = index of the small box (小盒子), or -1: a shelf right after the empty cords that holds at most BOX bells,
       all of one kind (like any cord: a bell goes only on its own kind or into an empty box). It is never a finished
       cord, so a level is won only with the box empty. Bells come out of it like off any cord.
       lock[i] = c >= 0: shelf i is locked (风铃锁) until a cord of color c is finished; nothing comes off or goes on
       it before (like a seal, but waiting for one kind).
       gold = index of the shelf the gold bell (金铃) starts on alone (the last empty cord), or -1 (see GOLD).
     Shelves past the arrays (the extra shelf) have neither. All of it depends only on the board, so undo just works. */
  const BOX = 2;
  const isBox = (R, i) => !!R && R.box === i;
  const capOf = (R, i) => (isBox(R, i) ? BOX : CAP);
  const sealAt = (R, i) => (R && R.seal && R.seal[i] > 0 ? R.seal[i] : 0);
  const onlyAt = (R, i) => (R && R.only && R.only[i] != null && R.only[i] >= 0 ? R.only[i] : -1);
  const doneCount = sh => sh.reduce((t, x) => t + (full(x) ? 1 : 0), 0);
  const sealedNow = (R, i, done) => sealAt(R, i) > done;
  const lockKind = (R, i) => (R && R.lock && R.lock[i] != null && R.lock[i] >= 0 ? R.lock[i] : -1);
  const doneKinds = sh => { const out = new Set(); sh.forEach(x => { const k = fullKind(x); if (k >= 0) out.add(k); }); return out; };
  const lockedNow = (R, i, kinds) => { const c = lockKind(R, i); return c >= 0 && !kinds.has(c); };
  // Seeds the rules of a level from its config: s = seal count on one filled cord, or a list of counts, one per sealed
  // cord (s: [1, 3] = two sealed cords, opening after 1 and 3 served cords); k = hooks among the empty cords;
  // l = red threads, each tying two buried bells (not on top) on two different filled cords (not a sealed one);
  // box = 1: a small box after the empty cords (its shelf is added by board() / withLinks());
  // lock = how many filled cords are locked (each waits for a different color; a board whose lock can't open is
  // rejected by valid()); gold = 1: the gold bell, alone on the last empty cord (added by board() / withLinks()).
  // Locks are drawn last, so levels without them draw exactly as before.
  function rulesFor(cfg, seed) {
    if (!cfg.s && !cfg.k && !cfg.l && !cfg.box && !cfg.lock && !cfg.gold) return null;
    const r = rng((seed ^ 0x5bd1e995) >>> 0), m = cfg.n + cfg.e;
    const R = { seal: Array(m).fill(0), only: Array(m).fill(-1), link: [], box: cfg.box ? m : -1, lock: Array(m).fill(-1), gold: cfg.gold ? m - 1 : -1 };
    for (const N of [].concat(cfg.s || [])) {             // a single number draws exactly as before
      let i = Math.floor(r() * cfg.n);
      while (R.seal[i]) i = Math.floor(r() * cfg.n);
      R.seal[i] = N;
    }
    const colors = [...Array(cfg.n).keys()];
    for (let k = 0; k < Math.min(cfg.k || 0, cfg.e); k++) R.only[cfg.n + k] = colors.splice(Math.floor(r() * colors.length), 1)[0];
    const pairs = new Set(), used = new Set();
    for (let tries = 0; R.link.length < (cfg.l || 0) && tries < 200; tries++) {
      const i = Math.floor(r() * cfg.n), i2 = Math.floor(r() * cfg.n), k = Math.floor(r() * (CAP - 1)), k2 = Math.floor(r() * (CAP - 1));
      if (i === i2 || R.seal[i] || R.seal[i2] || used.has(i * 8 + k) || used.has(i2 * 8 + k2) || pairs.has(Math.min(i, i2) * 64 + Math.max(i, i2))) continue;
      used.add(i * 8 + k); used.add(i2 * 8 + k2); pairs.add(Math.min(i, i2) * 64 + Math.max(i, i2));
      R.link.push([i, k, i2, k2]);
    }
    const free = [...Array(cfg.n).keys()];
    for (let tries = 0, q = 0; q < (cfg.lock || 0) && tries < 200; tries++) {
      const i = Math.floor(r() * cfg.n);
      if (R.seal[i] || R.lock[i] >= 0 || R.link.some(l => l[0] === i || l[2] === i)) continue;
      R.lock[i] = free.splice(Math.floor(r() * free.length), 1)[0]; q++;
    }
    return R;
  }
  // A color board with R's red threads put on (tied bells tagged) and, if h, every bell but the top one covered;
  // the small box's empty shelf is added if the board doesn't have it yet. The board itself is not changed.
  function withLinks(sh, R, h = 0) {
    const out = sh.map(x => x.slice());
    if (R && R.box >= 0) while (out.length <= R.box) out.push([]);
    if (R && R.gold >= 0 && !out.some(x => x.some(v => COL(v) === GOLD))) out[R.gold].push(GOLD);
    if (R && R.link) R.link.forEach(([i, k, i2, k2], q) => { out[i][k] = COL(out[i][k]) + TAG * (q + 1); out[i2][k2] = COL(out[i2][k2]) + TAG * (q + 1); });
    if (h) out.forEach(x => x.forEach((v, k) => { if (k < x.length - 1) x[k] = v + COV; }));
    return out;
  }
  // A cord j just finished with the gold bell: the last bell of its kind leaves the board (with its thread, if tied:
  // the other end comes loose). Returns [shelf, position] of that bell, or null.
  function takeExtra(n, j) {
    if (!n[j].includes(GOLD)) return null;
    const kind = fullKind(n[j]); if (kind < 0) return null;
    for (let i = 0; i < n.length; i++) {
      if (i === j || full(n[i])) continue;
      const p = n[i].findIndex(v => v !== GOLD && COL(v) === kind);
      if (p < 0) continue;
      const t = tieNo(n[i][p]); n[i].splice(p, 1);
      if (t) n.forEach(x => x.forEach((v, q) => { if (v !== GOLD && tieNo(v) === t) x[q] = v - TAG * t; }));
      return [i, p];
    }
    return null;
  }
  // Applies move m ({i, j, k}) to a copy of board s; a thread whose two bells are now both on top comes loose.
  function step(s, m) {
    const n = s.map(x => x.slice());
    n[m.j].push(...n[m.i].splice(n[m.i].length - m.k, m.k));
    takeExtra(n, m.j);
    n.forEach(x => { if (x.length && x[x.length - 1] >= COV) x[x.length - 1] -= COV; });   // new tops are uncovered
    const tops = n.map(x => (x.length ? x[x.length - 1] : -1)), tied = tops.filter(v => v >= TAG);
    tied.forEach(v => {
      if (tied.filter(w => tieNo(w) === tieNo(v)).length < 2) return;
      n.forEach(x => { if (x.length && x[x.length - 1] === v) x[x.length - 1] = COL(v); });
    });
    return n;
  }

  function movesOf(sh, R = null) {
    const out = [], done = R ? doneCount(sh) : 0, kinds = R && R.lock ? doneKinds(sh) : null;
    sh.forEach((a, i) => {
      if (!a.length || full(a) || sealedNow(R, i, done) || a[a.length - 1] >= TAG) return;   // tied bell: stays
      if (kinds && lockedNow(R, i, kinds)) return;
      const top = a[a.length - 1], run = runLen(a), emptyDone = new Set();
      sh.forEach((b, j) => {
        const cap = capOf(R, j);
        if (i === j || b.length >= cap || sealedNow(R, j, done) || (kinds && lockedNow(R, j, kinds))) return;
        if (top === GOLD && isBox(R, j)) return;
        const t = onlyAt(R, j); if (t >= 0 && t !== top) return;
        if (!b.length) {
          const kind = isBox(R, j) ? 'box' : t;                 // empty cords alike: try one; the box is its own
          if ((run === a.length && t === onlyAt(R, i) && !isBox(R, i) && !isBox(R, j)) || emptyDone.has(kind)) return;
          emptyDone.add(kind); out.push({ i, j, k: Math.min(run, cap), p: t >= 0 ? 1 : 0 }); return;
        }
        const bt = b[b.length - 1];
        if (COL(bt) !== top && top !== GOLD && bt !== GOLD) return;
        const k = Math.min(run, cap - b.length); out.push({ i, j, k, p: k === run && bt === top ? 2 : 1 });
      });
    });
    return out.sort((a, b) => b.p - a.p);
  }

  // Depth-first search; returns a list of [from, to] moves, or null.
  // R = level rules (see rulesFor), or null. Red threads and covered bells must already be on the board
  // (withLinks, solverBoard).
  // ms: optional time limit in milliseconds (then it gives up like at `limit`). Iterative, so a long line of
  // moves can't overflow the call stack on a phone.
  function search(start, R, limit, ms, countSeen) {
    const key = stateKey(R), seen = new Set(), until = ms === Infinity ? Infinity : Date.now() + ms;
    const s0 = start.map(x => x.slice()), stack = [], path = [];
    let nodes = 0, gaveUp = false;
    const enter = st => {
      if (solved(st)) return 1;
      if (!countSeen && ++nodes > limit) { gaveUp = true; return 0; }
      const k = key(st); if (seen.has(k)) return 0;
      if (countSeen && seen.size >= limit) { gaveUp = true; return 0; }
      if ((seen.size & 127) === 0 && Date.now() > until) { gaveUp = true; return 0; }
      seen.add(k); stack.push({ st, ms: movesOf(st, R), q: 0 }); return 0;
    };
    if (enter(s0)) return { win: true, path };
    while (stack.length && !gaveUp) {
      const top = stack[stack.length - 1];
      if (top.q >= top.ms.length) { stack.pop(); path.pop(); continue; }
      const m = top.ms[top.q++], n = step(top.st, m);
      path.push([m.i, m.j]);
      if (enter(n)) return { win: true, path };
      if (stack[stack.length - 1] === top) path.pop();
    }
    return { win: false, gaveUp, path: null };
  }
  function solve(start, limit = 250000, R = null, ms = Infinity) {
    const r = search(start, R, limit, ms, false);
    return r.win ? r.path : null;
  }

  // Hint: the move a player would see as good, not just the first move of some solution. Moves are ranked only by
  // what the player can see (tops, "?" bells as unknown): finish a cord; stack a whole run on its own kind (longer
  // runs first); uncover a "?" bell or a tied bell; part of a run on its own kind; and last, a move to an empty cord.
  // The best-ranked move after which the level can still be won (canWin, which may look under "?" bells: it is only
  // a safety check) is the hint. If none is proven within the budget, the first move of a solver path.
  // Returns [from, to] or null (no winning line).
  // Groups out of place as the player sees them (a "?" bell is a group of its own): lower is closer to done.
  function seenGroups(sh) {
    let g = 0; const bottoms = new Map();
    for (const x of sh) {
      if (!x.length) continue;
      const c0 = x[0] >= COV ? -1 : COL(x[0]); if (c0 >= 0) bottoms.set(c0, (bottoms.get(c0) || 0) + 1); else g++;
      for (let k = 1; k < x.length; k++) if (x[k] >= COV || COL(x[k]) !== COL(x[k - 1])) g++;
    }
    for (const m of bottoms.values()) g += m - 1;
    return g;
  }
  const clean = x => x.length > 0 && x.every(v => v < TAG && v !== GOLD && v === x[0]);
  function hintRank(sh, m) {
    const from = sh[m.i], to = sh[m.j], rest = from.length - m.k, top = from[from.length - 1];
    if (to.length && full(step(sh, m)[m.j])) return 1000 - m.k;          // finishes a cord (the few onto the many)
    // Whole run onto its own kind (the bigger the pile it joins, the better: move the few onto the many, not back);
    // part of a run onto its own kind (it fills that cord without finishing it); a move to an empty cord.
    let v = to.length ? (m.p === 2 ? 500 + 10 * to.length : 30) : 50;
    const uncovers = rest && from[rest - 1] >= TAG;
    if (uncovers) v += 100;                                            // uncovers a "?" bell or reaches a tied bell
    // Part of a run that only splits a pile in two and shows nothing new: the next hint would pour it back.
    else if (to.length && m.p !== 2 && rest && COL(from[rest - 1]) === COL(top)) v = 5;
    if (!rest) v += 20;                                                 // frees a cord
    // A clean cord (all one kind, nothing hidden) is where its kind collects. Pouring it onto a cord with other bells
    // under that kind only has to be poured back later (the back-and-forth the user saw): rank it below everything
    // but dead ends. Stacking onto a clean cord is the better of two same-kind moves.
    if (to.length && clean(from) && !rest && !clean(to)) v = 10;
    else if (to.length && clean(to) && m.p === 2) v += 40;
    return v + 5 * (seenGroups(sh) - seenGroups(step(sh, m)));
  }
  // seen: state keys (stateKey(R)) of positions already played; a hint never leads back to one of them.
  // ms: time budget. If no candidate is proven winnable in time, the best-ranked one not proven dead is used.
  function hintMove(start, R = null, seen = null, tries = 10, limit = 5000, ms = Infinity) {
    const key = stateKey(R), until = ms === Infinity ? Infinity : Date.now() + ms;
    const ranked = movesOf(start, R).filter(m => !seen || !seen.has(key(step(start, m))))
      .map(m => ({ m, v: hintRank(start, m) })).sort((x, y) => y.v - x.v);
    let maybe = null; const tried = new Set();
    for (const { m } of ranked.slice(0, tries)) {
      const left = until - Date.now(); if (left <= 0) break;
      // Two moves can reach the same position (9 onto 99, or 99 onto 9): only the better-ranked one is a candidate.
      const k = key(step(start, m)); if (tried.has(k)) continue; tried.add(k);
      const r = canWin(step(start, m), R, limit, left);
      if (r === true) return [m.i, m.j];
      if (r === null && !maybe) maybe = [m.i, m.j];
    }
    if (maybe) return maybe;
    const p = solve(start, undefined, R, Math.max(0, until - Date.now()));
    return p && p.length ? p[0] : null;
  }


  // Can this board still be won? true = yes, false = no (every reachable position was tried), null = unknown (gave up
  // after `limit` positions). Positions are counted once, so a dead end is usually proven in a few hundred.
  function canWin(start, R = null, limit = 20000, ms = Infinity) {
    const r = search(start, R, limit, ms, true);
    return r.win ? true : r.gaveUp ? null : false;
  }

  // Key of a board for "seen before" checks. Plain cords are interchangeable; sealed and hook cords are not.
  function stateKey(R) {
    const tag = i => (sealAt(R, i) ? 'S' + i : '') + (onlyAt(R, i) >= 0 ? 'T' + onlyAt(R, i) : '') + (isBox(R, i) ? 'B' : '') + (lockKind(R, i) >= 0 ? 'L' + lockKind(R, i) : '') + ':';
    return R ? s => s.map((x, i) => tag(i) + x.join(',')).sort().join('|') : s => s.map(x => x.join(',')).sort().join('|');
  }

  function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Shuffled board of n teas (CAP cups each, n full shelves) plus e empty shelves.
  function gen(n, e, seed) {
    const r = rng(seed), pool = [];
    for (let c = 0; c < n; c++) for (let k = 0; k < CAP; k++) pool.push(c);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const sh = []; for (let s = 0; s < n; s++) sh.push(pool.slice(s * CAP, s * CAP + CAP));
    for (let k = 0; k < e; k++) sh.push([]);
    return sh;
  }
  // A board is playable if no shelf starts with a run of 3+ and the solver finds a path of at least minLen moves.
  // h: the level covers every bell but the top one (cfg.h).
  function valid(sh, minLen, R = null, h = 0) {
    if (sh.some(x => x.length && runLen(x) >= 3)) return null;
    const p = solve(withLinks(sh, R, h), 60000, R);
    return p && p.length >= minLen ? p : null;
  }
  // Color layout of level L: the config's seed, or (if missing or unplayable) the first playable fallback seed.
  // tools/ (difficulty.js, tune.js) use these same functions, so the tools and the game build identical puzzles.
  // board() also gives the level's rules (null if none); layout() is just the colors.
  function board(cfg, L) {
    for (let a = 0; a < 800; a++) {
      const seed = a === 0 && cfg.seed ? cfg.seed : L * 7919 + a * 131, sh = gen(cfg.n, cfg.e, seed), R = rulesFor(cfg, seed);
      if (valid(sh, cfg.n * 2, R, cfg.h)) { if (R && R.gold >= 0) sh[R.gold].push(GOLD); if (R && R.box >= 0) sh.push([]); return { sh, R }; }
    }
    return null;
  }
  const layout = (cfg, L) => { const b = board(cfg, L); return b ? b.sh : null; };
  // Builds level L from its config. Returns shelves of cup objects: {c: bell kind, id: unique per level, h: 1 if covered}.
  // pal (from palette()) maps the layout's color index to a bell kind; without it, kind = color index.
  // level() also returns the rules with hook colors turned into bell kinds: {sh, rules} (rules null if none).
  // A bell tied by a red thread gets t = thread number (1, 2, ...); both ends of a thread share it.
  function level(cfg, L, pal) {
    const b = board(cfg, L); if (!b) return null;
    let id = 0;
    const sh = b.sh.map(x => x.map((c, k) => ({ c: c === GOLD ? GOLD : pal ? pal[c] : c, id: id++, h: cfg.h && k < x.length - 1 ? 1 : 0 })));
    if (b.R) b.R.link.forEach(([i, k, i2, k2], q) => { sh[i][k].t = q + 1; sh[i2][k2].t = q + 1; });
    const kind = c => (c >= 0 && pal ? pal[c] : c);
    const rules = b.R && { seal: b.R.seal.slice(), only: b.R.only.map(kind), link: b.R.link.map(x => x.slice()), box: b.R.box,
      lock: b.R.lock.map(kind), gold: b.R.gold };
    return { sh, rules };
  }
  const makeLevel = (cfg, L, pal) => { const l = level(cfg, L, pal); return l ? l.sh : null; };

  /* ---------- Chapters, bell kinds and the collection ----------
     chapters = CHAPTERS (js/levels.js): [{bells: [kind, ...]}, ...], 10 levels each.
     kinds = how many bell kinds the view can draw (View.TEAS.length); kinds the view lacks are left out. */
  const PER_CHAPTER = 10;
  const chapterOf = L => Math.max(0, Math.floor((L - 1) / PER_CHAPTER));
  const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // Every bell kind that has appeared by chapter ch (0-based).
  function bellPool(chapters, ch, kinds = Infinity) {
    const out = [];
    for (let k = 0; k <= ch && k < chapters.length; k++) out.push(...chapters[k].bells);
    return out.filter(b => b < kinds);
  }
  // palette[color index] = bell kind for level L with n kinds. Chapter 1 keeps kind = color index (levels 1-10
  // look exactly as before). Later levels always include their chapter's new bells; the rest is a fixed pick
  // from earlier chapters, so a level shows the same bells every time it is played. Themed chapters (7-11, ten
  // new bells each) show only their own bells.
  function palette(L, n, chapters, kinds = Infinity) {
    const id = [...Array(n).keys()];
    if (!chapters || !chapters.length) return id;
    const ch = Math.min(chapterOf(L), chapters.length - 1);
    const pool = bellPool(chapters, ch, kinds);
    if (ch === 0 || pool.length < n) return id;
    const own = chapters[ch].bells.filter(b => b < kinds);
    const r = rng(L * 7717 + 13);
    // A themed chapter brings at least as many new bells as a level shows: levels take turns over them only.
    // Level i of the chapter takes n of them from position 3i (mod m), so across the chapter's 10 levels each
    // bell is on several levels and all of them get collected.
    if (own.length >= n) {
      const m = own.length, ring = shuffle(own.slice(), rng(ch * 104729 + 7)), i = (L - 1) % PER_CHAPTER;
      return shuffle([...Array(n).keys()].map(k => ring[(3 * i + k) % m]), r);
    }
    const fresh = own;
    const rest = shuffle(pool.filter(b => !fresh.includes(b)), r);
    return shuffle(fresh.concat(rest.slice(0, n - fresh.length)), r);
  }

  /* Copper coins (铜钱): earned by winning, spent on restarting a level. */
  // Coins are scarce on purpose: a first-time 3-star win pays 10, so a restart (20) or a booster bought with coins
  // (hint 30, undo 20, extra cord 60) costs a few levels' worth. The rewarded video stays the main way to get boosters.
  const COINS = { win: { 3: 10, 2: 6, 1: 3 }, replay: 1, start: 30, restart: 20, buy: { hint: 30, undo: 20, extra: 60 } };
  // Daily limit: 10 new levels (won for the first time) a day; after that each new level costs 100 coins or one
  // rewarded video, paid when starting it (a ticket for that level, kept until it is won). Won levels can always be
  // replayed. prog.daily = {day, wins, ticket}; day = the local day number, reset when it changes.
  const DAILY = { free: 10, coins: 100 };
  function dayOf(prog, day) {
    if (!prog.daily || prog.daily.day !== day) prog.daily = { day, wins: 0, ticket: 0 };
    return prog.daily;
  }
  const canPlay = (prog, L, day) => !!prog.stars[L] || dayOf(prog, day).wins < DAILY.free || prog.daily.ticket === L;
  const dayLeft = (prog, day) => Math.max(0, DAILY.free - dayOf(prog, day).wins);
  function noteWin(prog, L, firstWin, day) {
    const d = dayOf(prog, day);
    if (firstWin) d.wins++;
    if (d.ticket === L) d.ticket = 0;
  }
  function ticket(prog, L, day) { dayOf(prog, day).ticket = L; }
  // Journey map (游历图卷): one stop per chapter. Its gift box is ready once every level of the chapter is won, and
  // opens once. Coins stay scarce (the user: coins came too easily), so a box pays about 4 first-time 3-star wins.
  const JOURNEY = { coins: ch => (ch < 6 ? 40 : 60) };
  function journey(prog, levels) {
    const out = [], chests = prog.chests || [];
    for (let ch = 0; ch * PER_CHAPTER < levels.length; ch++) {
      const from = ch * PER_CHAPTER + 1, to = Math.min(levels.length, from + PER_CHAPTER - 1);
      let won = 0, stars = 0;
      for (let L = from; L <= to; L++) if (prog.stars[L] > 0) { won++; stars += prog.stars[L]; }
      out.push({ from, to, won, stars, chest: chests.includes(ch) ? 'open' : won === to - from + 1 ? 'ready' : 'lock', coins: JOURNEY.coins(ch) });
    }
    return out;
  }
  // Opens chapter ch's box if it is ready: adds its coins and returns them (0 = not ready or already open).
  function openChest(prog, levels, ch) {
    const c = journey(prog, levels)[ch];
    if (!c || c.chest !== 'ready') return 0;
    prog.chests = (prog.chests || []).concat(ch); prog.coins += c.coins;
    return c.coins;
  }

  // Daily goals (每日小目标): 3 goals a local day (same day as the daily limit), drawn from POOL by the day number
  // and kept in the save, so they don't change during the day. Each claimed goal pays `each`; once all 3 are claimed,
  // a box pays `box`, and a video can pay it once more. Kinds the game reports (goalEvent):
  //   serve = a cord served; win = any win (replays count); three = a 3-star win; nohint = a win without hints;
  //   tight = a win in at most best + 3 moves (only levels whose shortest solution is known).
  const GOALS = {
    each: 5, box: 15,
    pool: [
      { kind: 'serve', need: 12, text: '送出 12 串风铃' }, { kind: 'serve', need: 20, text: '送出 20 串风铃' },
      { kind: 'win', need: 3, text: '通关 3 关' }, { kind: 'win', need: 5, text: '通关 5 关' },
      { kind: 'three', need: 2, text: '2 关拿到三星' }, { kind: 'nohint', need: 1, text: '不用提示通关 1 关' },
      { kind: 'tight', need: 1, text: '用不超过最少步数 +3 步通关 1 关' }
    ]
  };
  // Today's goals, drawn on the first call of the day: 3 different kinds.
  function goalsOf(prog, day) {
    if (prog.goals && prog.goals.day === day) return prog.goals;
    const r = rng((day * 7919 + 13) | 0), ids = [], kinds = new Set();
    while (ids.length < 3) {
      const i = Math.floor(r() * GOALS.pool.length);
      if (kinds.has(GOALS.pool[i].kind)) continue;
      kinds.add(GOALS.pool[i].kind); ids.push(i);
    }
    return (prog.goals = { day, ids, have: [0, 0, 0], got: [false, false, false], box: 0 });   // box: 0 shut, 1 open, 2 doubled
  }
  // The game reports what happened; every goal of that kind moves on (up to its need).
  function goalEvent(prog, day, kind, n = 1) {
    const g = goalsOf(prog, day);
    g.ids.forEach((id, i) => { const p = GOALS.pool[id]; if (p.kind === kind) g.have[i] = Math.min(p.need, g.have[i] + n); });
  }
  function goalsView(prog, day) {
    const g = goalsOf(prog, day);
    const list = g.ids.map((id, i) => { const p = GOALS.pool[id]; return { text: p.text, have: g.have[i], need: p.need, coins: GOALS.each, done: g.have[i] >= p.need, got: g.got[i] }; });
    return { list, box: { coins: GOALS.box, ready: g.got.every(Boolean) && g.box === 0, got: g.box > 0 }, canDouble: g.box === 1 };
  }
  // Claims goal i / opens the box / doubles the box: adds the coins and returns them (0 = not possible now).
  function claimGoal(prog, day, i) {
    const g = goalsOf(prog, day), p = GOALS.pool[g.ids[i]];
    if (!p || g.got[i] || g.have[i] < p.need) return 0;
    g.got[i] = true; prog.coins += GOALS.each; return GOALS.each;
  }
  function openGoalBox(prog, day) {
    const g = goalsOf(prog, day);
    if (!g.got.every(Boolean) || g.box !== 0) return 0;
    g.box = 1; prog.coins += GOALS.box; return GOALS.box;
  }
  function doubleGoalBox(prog, day) {
    const g = goalsOf(prog, day);
    if (g.box !== 1) return 0;
    g.box = 2; prog.coins += GOALS.box; return GOALS.box;
  }
  // Things ready to claim, for the red dots on the map and goals buttons.
  function marks(prog, levels, day) {
    const v = goalsView(prog, day);
    return { map: journey(prog, levels).filter(c => c.chest === 'ready').length, goals: v.list.filter(x => x.done && !x.got).length + (v.box.ready ? 1 : 0) };
  }

  // Coins for a win: by stars the first time a level is won, a small amount for winning it again.
  const winCoins = (stars, firstWin) => (firstWin ? COINS.win[stars] || 0 : COINS.replay);
  // Takes n coins if the player has them. Returns true if paid.
  function spend(prog, n) { if (!(prog.coins >= n)) return false; prog.coins -= n; return true; }

  // Player progress, saved as-is under 'teashop.v1':
  //   {unlocked, stars: {L: 1-3}, last, mute, got: {bells: [kind], scenes: [chapter]}, scene: 'auto' | chapter,
  //    first: day, coins, taught: ['seal' | 'hook' | 'link'], daily: {day, wins, ticket}, chests: [chapter],
  //    goals: {day, ids: [3 pool indexes], have: [3], got: [3 booleans], box: 0 | 1 | 2} (or null: drawn when needed)}
  // Older saves have no got / scene / first: rebuild them so the album matches what the player has done.
  function fixProgress(p, levels, chapters, kinds = Infinity, today = 0) {
    const o = Object.assign({ unlocked: 1, stars: {}, last: 1, mute: false }, p && typeof p === 'object' && !Array.isArray(p) ? p : {});
    if (!o.stars || typeof o.stars !== 'object') o.stars = {};
    o.unlocked = Math.max(1, Math.min(levels.length, +o.unlocked || 1));
    o.last = Math.max(1, Math.min(o.unlocked, +o.last || 1));
    const ok = a => Array.isArray(a) && a.every(Number.isInteger);
    if (!o.got || !ok(o.got.bells) || !ok(o.got.scenes)) {
      const bells = new Set(), scenes = new Set([0]);
      Object.keys(o.stars).forEach(k => {
        const L = +k; if (!(L >= 1 && L <= levels.length) || !(o.stars[k] > 0)) return;
        palette(L, levels[L - 1].n, chapters, kinds).forEach(b => bells.add(b));     // a won level served every kind on it
      });
      for (let c = 0; c <= chapterOf(o.unlocked); c++) scenes.add(c);
      o.got = { bells: [...bells].sort((a, b) => a - b), scenes: [...scenes].sort((a, b) => a - b) };
    }
    if (o.scene !== 'auto' && !o.got.scenes.includes(o.scene)) o.scene = 'auto';
    if (!Number.isInteger(o.first)) o.first = today;
    // which rule explanations (View.teach: 'seal', 'hook') the player has seen
    if (!Array.isArray(o.taught) || !o.taught.every(t => typeof t === 'string')) o.taught = [];
    // Saves from before coins: the starting purse plus what their won levels would have paid.
    if (!(Number.isInteger(o.coins) && o.coins >= 0)) o.coins = COINS.start + Object.values(o.stars).reduce((t, v) => t + winCoins(v, true), 0);
    const d = o.daily;
    if (!d || typeof d !== 'object' || !Number.isInteger(d.day) || !Number.isInteger(d.wins) || d.wins < 0 || !Number.isInteger(d.ticket)) o.daily = { day: today, wins: 0, ticket: 0 };
    const chs = Math.ceil(levels.length / PER_CHAPTER);
    o.chests = Array.isArray(o.chests) ? [...new Set(o.chests.filter(c => Number.isInteger(c) && c >= 0 && c < chs))] : [];
    const g = o.goals, n3 = (a, f) => Array.isArray(a) && a.length === 3 && a.every(f);
    if (!(g && typeof g === 'object' && Number.isInteger(g.day) && n3(g.ids, i => Number.isInteger(i) && i >= 0 && i < GOALS.pool.length)
      && n3(g.have, v => Number.isInteger(v) && v >= 0) && n3(g.got, v => typeof v === 'boolean') && [0, 1, 2].includes(g.box))) o.goals = null;
    return o;
  }
  // Adds item id to the album list ('bells' | 'scenes'). Returns true if it is new.
  function collect(prog, list, id) {
    const a = prog.got[list]; if (a.includes(id)) return false;
    a.push(id); a.sort((x, y) => x - y); return true;
  }
  // Background for level L: the player's chosen scene, or the level's own chapter.
  const sceneFor = (prog, L) => (prog.scene === 'auto' || prog.scene == null ? chapterOf(L) : prog.scene);

  /* ---------- Rules on game state ----------
     S is the state game.js keeps (see CONTRACT.md): S.sh = shelves of cups {c, id, h}, S.moves,
     S.hist = undo snapshots (JSON strings), S.extra = extra shelf added. Still no DOM here. */
  const HIST_MAX = 80;
  // The kind of a cord's bells apart from the gold bell: -1 if mixed or none. (Use it, not x[0].c, for a served cord.)
  const kindOf = x => { let k = -1; for (const o of x) { if (o.c === GOLD) continue; if (k < 0) k = o.c; else if (o.c !== k) return -1; } return k; };
  // A cord is served when it holds CAP bells of one kind (one of them may be the gold bell), none still covered ('?')
  // and none tied by a red thread.
  const served = x => x.length === CAP && x.every(o => !o.t && !o.h) && x.filter(o => o.c === GOLD).length <= 1 && kindOf(x) >= 0;
  const colorsOf = sh => sh.map(x => x.map(o => o.c));
  // The board for Logic.solve (hints): colors, with tied bells tagged.
  const solverBoard = sh => sh.map(x => x.map(o => o.c + TAG * (o.t || 0) + COV * (o.h ? 1 : 0)));
  // Cups that lift together from shelf x: the top cup and the same tea right below it, stopping at the
  // first covered cup (the player can't see it, so it never moves or lights up with the run) and at a tied bell.
  // A tied bell on top can't be lifted: 0. The view uses this for the lifted highlight.
  function liftLen(x) {
    if (!x || !x.length || x[x.length - 1].t) return 0;
    const top = x[x.length - 1].c; let r = 1;
    while (r < x.length && !x[x.length - 1 - r].h && !x[x.length - 1 - r].t && x[x.length - 1 - r].c === top) r++;
    return r;
  }
  // Red threads whose two bells are both on top come loose (t cleared). Returns the thread numbers loosened.
  function loosen(sh) {
    const tops = sh.map(x => x[x.length - 1]).filter(o => o && o.t), out = [];
    tops.forEach(o => { if (o.t && tops.filter(p => p.t === o.t).length === 2) out.push(o.t); });
    const ts = [...new Set(out)];
    tops.forEach(o => { if (ts.includes(o.t)) o.t = 0; });
    return ts;
  }
  // Served cords so far, and how many more must be served before sealed shelf i opens (0 = open or no seal).
  const servedCount = sh => sh.reduce((t, x) => t + (served(x) ? 1 : 0), 0);
  const sealLeft = (sh, R, i) => Math.max(0, sealAt(R, i) - servedCount(sh));
  // The bell kind shelf i's lock still waits for, or -1 (open, or no lock). It opens once a cord of that kind is served.
  const lockAt = (sh, R, i) => { const c = lockKind(R, i); return c >= 0 && !sh.some(x => served(x) && kindOf(x) === c) ? c : -1; };
  // A cord j just served with the gold bell: the last cup of its kind leaves the board, wherever it hangs (a tied one
  // takes its thread along). Returns {id, c, from, at, to} of that cup, or null.
  function takeExtraCup(sh, j) {
    const x = sh[j]; if (!served(x) || !x.some(o => o.c === GOLD)) return null;
    const c = kindOf(x);
    for (let i = 0; i < sh.length; i++) {
      if (i === j || served(sh[i])) continue;
      const p = sh[i].findIndex(o => o.c === c);
      if (p < 0) continue;
      const [o] = sh[i].splice(p, 1);
      if (o.t) sh.forEach(y => y.forEach(q => { if (q.t === o.t) q.t = 0; }));
      return { id: o.id, c, from: i, at: p, to: j };
    }
    return null;
  }
  // While shelf i's bells are held: the moves the gold bell would finish, [{j, id}] = target shelf and the cup it
  // would take away. For the view's preview; [] on levels without the gold bell.
  function goldTakes(sh, i, R = null) {
    const out = [];
    if (!sh.some(x => x.some(o => o.c === GOLD))) return out;
    sh.forEach((_, j) => {
      const k = legal(sh, i, j, R); if (!k) return;
      const n = JSON.parse(JSON.stringify(sh));
      const moved = n[i].splice(n[i].length - k, k); moved.forEach(o => o.h = 0); n[j].push(...moved);
      const t = takeExtraCup(n, j); if (t) out.push({ j, id: t.id });
    });
    return out;
  }
  // Why shelf j can't take the bells from shelf i, or '' if it can: 'seal', 'hook', 'link' (its bell is tied),
  // or 'no' (any other reason).
  function blocked(sh, i, j, R) {
    if (sealLeft(sh, R, i) || sealLeft(sh, R, j)) return 'seal';
    if (lockAt(sh, R, i) >= 0 || lockAt(sh, R, j) >= 0) return 'lock';
    if (sh[i] && sh[i].length && sh[i][sh[i].length - 1].t) return 'link';
    const a = sh[i], t = onlyAt(R, j);
    if (t >= 0 && a && a.length && a[a.length - 1].c !== t) return 'hook';
    return legal(sh, i, j, R) ? '' : 'no';
  }
  // How many cups move from shelf i to shelf j (0 = not allowed). Served shelves are locked both ways;
  // R (S.rules) adds sealed shelves and hooks.
  function legal(sh, i, j, R = null) {
    const a = sh[i], b = sh[j];
    if (i === j || !a || !b || !a.length || served(a) || b.length >= capOf(R, j) || a[a.length - 1].t) return 0;
    const top = a[a.length - 1].c;
    if (b.length && b[b.length - 1].c !== top && top !== GOLD && b[b.length - 1].c !== GOLD) return 0;
    if (R) {
      if (sealLeft(sh, R, i) || sealLeft(sh, R, j)) return 0;
      if (lockAt(sh, R, i) >= 0 || lockAt(sh, R, j) >= 0) return 0;
      if (top === GOLD && isBox(R, j)) return 0;
      const t = onlyAt(R, j); if (t >= 0 && a[a.length - 1].c !== t) return 0;
    }
    return Math.min(liftLen(a), capOf(R, j) - b.length);
  }
  const hasMoves = (sh, R = null) => sh.some((_, i) => sh.some((_, j) => legal(sh, i, j, R)));
  const won = sh => sh.every(x => !x.length || served(x) || (x.length === 1 && x[0].c === GOLD));
  // Moves the top run from i to j. Moved cups and every shelf's new top cup are uncovered, and red threads with
  // both bells on top come loose (S.loose = their numbers, [] if none). S.taken = the cup a gold-bell cord took
  // away ({id, c, from, at, to}) or null; S.opened = locked shelves that opened ([] if none). Returns the number of
  // cups moved (0 if the move isn't legal; S is then unchanged).
  function move(S, i, j) {
    const k = legal(S.sh, i, j, S.rules); if (!k) return 0;
    S.hist.push(JSON.stringify({ sh: S.sh, moves: S.moves }));
    if (S.hist.length > HIST_MAX) S.hist.shift();
    const locked = S.sh.map((_, q) => q).filter(q => lockAt(S.sh, S.rules, q) >= 0);
    const moved = S.sh[i].splice(S.sh[i].length - k, k);
    moved.forEach(o => o.h = 0); S.sh[j].push(...moved);
    S.taken = takeExtraCup(S.sh, j);
    S.opened = locked.filter(q => lockAt(S.sh, S.rules, q) < 0);
    S.sh.forEach(x => { if (x.length) x[x.length - 1].h = 0; });
    S.loose = loosen(S.sh);
    S.moves++;
    return k;
  }
  // Steps back one move. Returns false if there is nothing to undo.
  function undo(S) {
    if (!S.hist.length) return false;
    const h = JSON.parse(S.hist.pop()); S.sh = h.sh; S.moves = h.moves; S.loose = []; S.taken = null; S.opened = [];
    return true;
  }
  // Adds one empty shelf (once per level). Undo snapshots get it too, so undo never removes it.
  // Booster: one more empty cord, at most MAX_EXTRA a level. S.extras counts them; S.extra = no more can be added.
  const MAX_EXTRA = 2;
  function addShelf(S) {
    const n = S.extras ?? (S.extra ? 1 : 0);              // ?? : a state from before 2 cords were allowed
    if (n >= MAX_EXTRA) { S.extra = true; return false; }
    S.sh.push([]); S.extras = n + 1; S.extra = S.extras >= MAX_EXTRA;
    S.hist = S.hist.map(s => { const o = JSON.parse(s); o.sh.push([]); return JSON.stringify(o); });
    return true;
  }

  return { MAX_EXTRA, CAP, BOX, isBox, capOf, TAG, COV, GOLD, fullKind, runLen, full, solved, movesOf, step, solve, canWin, hintMove, hintRank, stateKey, rng, gen, valid, rulesFor, withLinks, board, layout, level, makeLevel,
    PER_CHAPTER, chapterOf, bellPool, palette, fixProgress, collect, sceneFor, COINS, winCoins, spend, DAILY, dayOf, canPlay, dayLeft, noteWin, ticket,
    JOURNEY, journey, openChest, GOALS, goalsOf, goalEvent, goalsView, claimGoal, openGoalBox, doubleGoalBox, marks,
    served, kindOf, colorsOf, solverBoard, liftLen, loosen, servedCount, sealLeft, lockAt, goldTakes, onlyAt, blocked, legal, hasMoves, won, move, undo, addShelf };
})();
