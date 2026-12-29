// Owner: development. Game state, turn flow, boosters, ads, collection, progress, analytics and input wiring.
// Draws only through View (see CONTRACT.md); puzzle, chapter and progress rules come from Logic;
// storage, ads, analytics and share go through Platform (js/platform.js); the view does vibration itself.
// Never touches the page: input arrives through View.onInput (CONTRACT.md "Input"), so the same file runs in a
// browser and in a WeChat / Douyin mini game (no document there; globals live on GameGlobal).
// Text is Chinese at the source (wind-chime words: 挂绳 cord, 风铃 bell, 礼盒 gift box).
{
const G0 = typeof window !== 'undefined' ? window : typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis;
const Lg = G0.Logic;
const LEVELS = G0.LEVELS;
const CHAPTERS = G0.CHAPTERS || [{ bells: [0, 1, 2, 3, 4, 5, 6, 7] }];
const V = G0.View;
const P = G0.Platform;
const KEY = 'teashop.v1';
const KINDS = (V.TEAS && V.TEAS.length) || 8;          // bell kinds the view can draw
const FREE = { undo: 1, hint: 1 };                     // free uses per level; after that, a rewarded ad
// If an ad fails to load (no fill, network), grant the booster anyway so a player is never stuck behind an ad.
const AD_ERROR_GRANTS = true;
// Interstitials: only when leaving a win, never on levels 1-5, at most every 5th win (the user: a forced video
// after every level makes players quit), with gaps after launch, after the last interstitial and after a rewarded
// video. Gaps cover Douyin's rules (30 s after launch, 60 s between, 60 s after rewarded); TapTap recommends 3 min.
const INTER = { fromLevel: 6, everyWins: 5, afterLaunchMs: 60000, gapMs: 180000, afterRewardedMs: 60000 };

// Time limits for the searches that run on a tap, so big boards never freeze a frame for long on a slow phone.
const LIMIT_MS = { dead: 60, rescue: 80, hint: 120, told: 400 };

const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
let S = null, hintTimer = 0, startedAt = 0;
let prog = Lg.fixProgress(P.load(KEY), LEVELS, CHAPTERS, KINDS, today());
const saveProg = () => P.save(KEY, prog);
const ads = { wins: 0, lastInter: 0, lastRewarded: 0, boot: Date.now() };

/* ---------- state helpers ---------- */
const done = Lg.served;
// S.coins (purse) and S.restartCost are mirrored into S so the view can show them.
const draw = () => { S.coins = prog.coins; S.restartCost = Lg.COINS.restart; S.dayLeft = Lg.dayLeft(prog, today()); V.render(S, { tip: LEVELS[S.L - 1].tip, isDone: done }); marks(); };
// Red dots on the map and goals buttons: how many boxes / goals are ready to claim.
const marks = () => { if (typeof V.marks === 'function') V.marks(Lg.marks(prog, LEVELS, today())); };
const track = (event, data = {}) => P.track(event, S ? { level: S.L, ...data } : data);
// S.ch = chapter (0-based), S.scene = background the view shows (chapter's own, or the one picked in the album).
const setScene = () => { S.ch = Lg.chapterOf(S.L); S.scene = Lg.sceneFor(prog, S.L); };
function unlock(list, id) {
  if (!Lg.collect(prog, list, id)) return;
  saveProg();
  const kind = list === 'bells' ? 'bell' : 'scene';
  track('unlock', kind === 'bell' ? { kind, id, via: 'serve' } : { kind, id });
  if (typeof V.unlock === 'function') V.unlock({ kind, id });
}

/* ---------- flow ---------- */
// how: 'start' | 'next' | 'replay' | 'restart' | 'select' (for analytics)
function newGame(L, how = 'start') {
  clearTimeout(hintTimer);
  const cfg = LEVELS[L - 1];
  const lv = Lg.level(cfg, L, Lg.palette(L, cfg.n, CHAPTERS, KINDS));
  // rules: sealed cords (封条) and hooks (专用挂钩), or null; see Logic.rulesFor
  S = { L, sh: lv.sh, rules: lv.rules, moves: 0, hist: [], undo: FREE.undo, hint: FREE.hint,
    extra: false, extras: 0, usedHint: false, usedExtra: false, sel: -1, hm: null, won: false, dead: null, earned: 0, doubled: false,
    hard: cfg.hard ? 1 : 0 };   // hard level: tight on cords, the add-a-cord video helps (never needed)
  setScene();
  prog.last = L; saveProg();
  unlock('scenes', S.ch);
  startedAt = Date.now();
  track('level_start', { chapter: S.ch + 1, how, hard: S.hard });
  V.resetBoard();
  draw();
  intro();
}
// Bells on this level the player hasn't met yet (covered ones too: the orders show them) go into the album now,
// each introduced by a card with its story (View.meet, optional); then the rule card, if any (teach).
// Without View.meet, bells are collected the old way, when their first cord is served.
function intro() {
  const L = S.L;
  const fresh = typeof V.meet === 'function'
    ? [...new Set(S.sh.flat().map(o => o.c))].filter(c => !prog.got.bells.includes(c)).sort((a, b) => a - b) : [];
  if (!fresh.length) { teach(); return; }
  fresh.forEach(c => { Lg.collect(prog, 'bells', c); track('unlock', { kind: 'bell', id: c, via: 'meet' }); });
  saveProg();                                  // saved now: closing the cards early (Escape) must not lose them
  V.meet(fresh, () => { if (S && S.L === L) teach(); });
}
// The first level with a sealed cord, a hook, a red thread, the small box, a lock or the gold bell explains it once (View.teach, optional). prog.taught
// remembers it, but only once the view says the card really opened (the callback): the view may hold the card while
// the start screen or another dialog is up, and drop it if the player leaves the level; then it comes back next time.
function teach() {
  if (!S.rules || typeof V.teach !== 'function') return;
  const has = { seal: S.rules.seal.some(v => v > 0), hook: S.rules.only.some(v => v >= 0), link: S.sh.some(x => x.some(o => o.t)), box: S.rules.box >= 0,
    lock: !!S.rules.lock && S.rules.lock.some(v => v >= 0), gold: S.rules.gold >= 0 };
  // View.teachKinds lists the cards the view can draw; older views drew only 'seal' and 'hook'.
  const can = Array.isArray(V.teachKinds) ? V.teachKinds : ['seal', 'hook'];
  const L = S.L, kind = ['seal', 'hook', 'link', 'box', 'lock', 'gold'].find(k => has[k] && can.includes(k) && !prog.taught.includes(k));
  if (!kind) return;
  setTimeout(() => {
    if (!S || S.L !== L || S.won || V.isOpen()) return;
    V.teach(kind, () => {
      if (prog.taught.includes(kind)) return;
      prog.taught.push(kind); saveProg();
      track('teach', { what: kind });
    });
  }, 700);
}
function tap(i) {
  if (!S || S.won) return;
  V.wake();
  const x = S.sh[i];
  const left = Lg.sealLeft(S.sh, S.rules, i);
  if (S.sel < 0) {
    if (left) { V.shake(i); V.sfx('no'); sealToast(left); return; }
    const lk = Lg.lockAt(S.sh, S.rules, i);
    if (lk >= 0) { V.shake(i); V.sfx('no'); lockToast(lk); return; }
    if (x.length && x[x.length - 1].t) { V.shake(i); V.sfx('no'); V.toast(LINK_TIP); return; }
    if (!x.length || done(x)) { V.shake(i); return; }
    S.sel = i; V.sfx('pick'); draw(); return;
  }
  if (S.sel === i) { S.sel = -1; draw(); return; }
  if (!Lg.legal(S.sh, S.sel, i, S.rules)) {
    const why = Lg.blocked(S.sh, S.sel, i, S.rules);
    if (why === 'no' && x.length && !done(x) && !x[x.length - 1].t) { S.sel = i; V.sfx('pick'); draw(); return; }
    V.shake(i); V.sfx('no');
    if (why === 'seal') sealToast(left);
    else if (why === 'lock') lockToast(Math.max(Lg.lockAt(S.sh, S.rules, i), Lg.lockAt(S.sh, S.rules, S.sel)));
    else if (why === 'no' && x.length && x[x.length - 1].t) V.toast(LINK_TIP);
    else if (why === 'hook') { const t = Lg.onlyAt(S.rules, i); V.toast(`这个挂钩只挂${V.TEAS[t] ? V.TEAS[t].z : '一种风铃'}`); }
    return;
  }
  const from = S.sel; S.sel = -1; S.hm = null;
  Lg.move(S, from, i);
  draw();
  if (S.loose && S.loose.length) V.toast('红线松开了！');
  if (S.taken) {
    // the view shows the taken bell leaving (S.taken); say why once it has
    const z = bellName(S.taken.c);
    setTimeout(() => V.toast(`金铃顶替了一只${z}，多出来的那只${z}也一起收走了`), 700);
    if (!prog.taught.includes('goldUse')) { prog.taught.push('goldUse'); saveProg(); }
    track('gold_use', { L: S.L });
  }
  if (S.opened && S.opened.length) V.toast(`${bellName(S.rules.lock[S.opened[0]])}装好了，锁打开了！`);
  if (done(S.sh[i])) {
    const c = Lg.kindOf(S.sh[i]); V.sfx('serve'); V.served(c); unlock('bells', c);
    Lg.goalEvent(prog, today(), 'serve'); saveProg(); marks();
    // a seal that just opened: its count reached the served cords
    if (S.rules && S.rules.seal.some((N, k) => N > 0 && N === Lg.servedCount(S.sh))) sealToast(0);
  } else V.sfx('move');
  check();
  goldNudge();
}
// The first time the gold bell can finish a cord (until the player has done it once): point at it like a hint.
function goldNudge() {
  if (!S || S.won || !S.rules || S.rules.gold < 0 || S.nudged || prog.taught.includes('goldUse')) return;
  const g = S.sh.findIndex(x => x.length && x[x.length - 1].c === Lg.GOLD); if (g < 0) return;
  const t = Lg.goldTakes(S.sh, g, S.rules); if (!t.length) return;
  S.nudged = true; S.hm = [g, t[0].j]; draw();
  V.toast('金铃能凑齐发光的那一串：拿起金铃挂过去试试');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => { if (S) { S.hm = null; draw(); } }, 5000);
}
const bellName = c => (V.TEAS && V.TEAS[c] ? V.TEAS[c].z : '风铃');
// A locked cord (风铃锁) opens once a cord of its bell kind is served.
const lockToast = c => V.toast(`锁着：先装好一串${bellName(c)}，这根挂绳才能用`);
// A bell tied by a red thread (连环铃) stays until both ends are on top of their cords.
const LINK_TIP = '被红线牵着：另一头也露到最下面，红线才会松开';
// A sealed cord (封条) opens after more cords are served.
const sealToast = n => V.toast(n ? `贴着封条：再装好 ${n} 串风铃才能揭开` : '封条揭开了');
function check() {
  if (Lg.won(S.sh)) { S.dead = null; return win(); }
  const was = S.dead; deadCheck();
  if (S.dead !== was) draw();                          // the view lights up what helps (S.dead.fix)
  if (!Lg.hasMoves(S.sh, S.rules)) { track('level_stuck', { moves: S.moves, fix: S.dead && S.dead.fix }); setTimeout(V.stuck, 350); return; }
  doomCheck();
}
// Dead end (死局): S.dead = null, or {fix, told}. 'extra' = one more empty cord (video) makes it winnable again;
// 'undo' = take moves back or restart. Shown once no move is left on screen, or once the hint button has told the
// player there is no way (told: kept while they play on, since every move from a lost position stays lost, and
// dropped by undo, a new cord or a restart: deadCheck(false)).
// 'extra' when the cords still allowed (1 or 2) make it winnable again.
function deadFix(b) {
  const left = S.extra ? 0 : Lg.MAX_EXTRA - (S.extras || 0);
  for (let k = 1; k <= left; k++) if (Lg.canWin(b.concat(Array.from({ length: k }, () => [])), S.rules, 20000, LIMIT_MS.rescue) === true) return 'extra';
  return 'undo';
}
function deadCheck(keepTold = true) {
  const told = keepTold && S.dead && S.dead.told;
  S.dead = null;
  if (S.won || (!told && Lg.hasMoves(S.sh, S.rules))) return;
  S.dead = { fix: deadFix(Lg.solverBoard(S.sh)), told: !!told };
}
// Analytics only: the move after which the level could no longer be won, while moves are still left. The player
// is told nothing until no move is left (the game knows what is under the "?" bells; the player doesn't).
function doomCheck() {
  const b = Lg.solverBoard(S.sh), doomed = Lg.canWin(b, S.rules, 20000, LIMIT_MS.dead) === false;
  if (doomed && !S.doomed) {
    const fix = deadFix(b);
    track('level_dead', { moves: S.moves, fix });
  }
  S.doomed = doomed;
}
const DEAD_TIP = { extra: '这样走不通了：加挂绳就能继续，或者撤销几步', undo: '这样走不通了：撤销几步，或者重来这一关' };
function win() {
  S.won = true;
  const stars = S.usedExtra ? 1 : S.usedHint ? 2 : 3, help = S.usedExtra ? 'extra' : S.usedHint ? 'hint' : null;
  S.earned = Lg.winCoins(stars, !prog.stars[S.L]);
  Lg.noteWin(prog, S.L, !prog.stars[S.L], today());
  const best = LEVELS[S.L - 1].best, day = today();
  Lg.goalEvent(prog, day, 'win');
  if (stars === 3) Lg.goalEvent(prog, day, 'three');
  if (!S.usedHint) Lg.goalEvent(prog, day, 'nohint');
  if (best && S.moves <= best + 3) Lg.goalEvent(prog, day, 'tight');
  prog.coins += S.earned;
  prog.stars[S.L] = Math.max(prog.stars[S.L] || 0, stars);
  prog.unlocked = Math.min(LEVELS.length, Math.max(prog.unlocked, S.L + 1));
  saveProg();
  ads.wins++;
  track('level_win', { moves: S.moves, stars, help: help || 'none', secs: Math.round((Date.now() - startedAt) / 1000), hard: S.hard });
  track('coins_earn', { amount: S.earned, why: 'win', total: prog.coins });
  draw();
  setTimeout(() => {
    V.sfx('win');
    // coins = earned this level, total = purse; a [data-act="double"] button can offer a video to double them.
    // best: the level's shortest solution in moves (precomputed in levels.js; missing if the search gave up)
    S.winInfo = { stars, moves: S.moves, best: LEVELS[S.L - 1].best || 0, help, last: S.L >= LEVELS.length, coins: S.earned, total: prog.coins, canDouble: S.earned > 0 };
    V.win(S.winInfo);
  }, 500);
}
// Win dialog: watch a video to get this level's coins again (once per win).
function double() {
  if (!S || !S.won || S.doubled || !S.earned) return;
  const L = S.L;
  ad('双倍铜钱', 'double', () => {
    if (S.doubled) return;
    S.doubled = true; prog.coins += S.earned; saveProg();
    track('coins_earn', { amount: S.earned, why: 'double', total: prog.coins });
    draw();
    if (typeof V.coins === 'function') V.coins({ gained: S.earned, total: prog.coins, why: 'double' });
    else V.toast(`铜钱翻倍 +${S.earned}`);
  }, true, () => {
    // The web placeholder ad replaced the win dialog: bring it back (with the new total, no second double).
    if (S && S.L === L && S.won && S.winInfo && !V.isOpen()) V.win({ ...S.winInfo, total: prog.coins, canDouble: !S.doubled, again: true });
  });
}
// Restarting an unfinished level costs coins; without enough coins, a video pays for it. Free before the first move.
function restart(from) {
  if (!S) return;
  if (S.won || !S.moves) return newGame(S.L, 'restart');
  const go = via => { track('level_restart', { moves: S.moves, from, via }); newGame(S.L, 'restart'); };
  const cost = Lg.COINS.restart;
  if (Lg.spend(prog, cost)) {
    saveProg(); track('coins_spend', { amount: cost, why: 'restart', total: prog.coins });
    go('coins'); V.toast(`花了 ${cost} 铜钱，重新开始`);
  } else ad('重新开始一次', 'restart', () => go('ad'));
}
// Leaving the win dialog: maybe an interstitial first (see INTER), then go on.
function afterWin(go) {
  const now = Date.now();
  const ok = S && S.won && S.L >= INTER.fromLevel && ads.wins >= INTER.everyWins && now - ads.boot >= INTER.afterLaunchMs &&
    now - ads.lastInter >= INTER.gapMs && now - ads.lastRewarded >= INTER.afterRewardedMs && !P.adShowing();
  if (!ok) return go();
  P.interstitialAd('after_win').then(r => {
    if (r === 'shown' || r === 'error') { ads.wins = 0; ads.lastInter = Date.now(); }
    go();
  });
}

/* ---------- boosters ---------- */
// Shows a rewarded ad; grant() runs only if it was watched to the end (or, with AD_ERROR_GRANTS, if it failed).
// With no real ad (Platform.hasRewardedAd() false: no ad unit yet, or the web) the offer is a free claim: 'free'
// grants at once.
// The level is remembered so a reward never lands on a different level than the one that asked for it.
// afterWin: the reward is for the win dialog (double coins), so a won level is fine.
// after(r) runs once the ad is over, whatever happened.
function ad(what, booster, grant, afterWin = false, after = null) {
  if (P.adShowing()) return;
  const L = S.L;
  P.rewardedAd(what).then(r => {
    if (r === 'reward' || r === 'closed') ads.lastRewarded = Date.now();
    try { handle(r); } finally { if (after) after(r); }
  });
  function handle(r) {
    if (!S || S.L !== L || S.won !== afterWin) return;
    if (r === 'reward' || r === 'free') { track('booster_use', { booster, via: r === 'free' ? 'free_claim' : 'ad' }); grant(); }
    else if (r === 'error') {
      if (AD_ERROR_GRANTS) { track('booster_use', { booster, via: 'ad_error' }); grant(); V.toast('暂时没有可播放的视频，这次本店送你。'); }
      else V.toast('暂时没有可播放的视频，请稍后再试。');
    }
  }
}
function closeModal() { V.hide(); P.cancelAd(); P.cancelInterstitial(); }
// Starting a level from level select or "next": a new level past today's free 10 (Logic.DAILY) needs 100 coins or
// a rewarded video first (V.daily). A view without V.daily goes straight to the video.
let dayPending = null;
function play(L, how) {
  if (Lg.canPlay(prog, L, today())) return newGame(L, how);
  const cost = Lg.DAILY.coins;
  dayPending = { L, how };
  track('daily_limit', { level: L, coins: prog.coins });
  if (typeof V.daily === 'function') V.daily({ level: L, limit: Lg.DAILY.free, cost, coins: prog.coins, enough: prog.coins >= cost, free: !P.hasRewardedAd() });
  else dayPay('ad');
}
function dayPay(how) {
  const p = dayPending; dayPending = null;
  if (!p) return;
  const open = via => { Lg.ticket(prog, p.L, today()); saveProg(); track('daily_unlock', { level: p.L, via }); newGame(p.L, p.how); };
  if (how === 'coins') {
    if (!Lg.spend(prog, Lg.DAILY.coins)) { V.toast(P.hasRewardedAd() ? '铜钱不够，可以看视频。' : '铜钱不够，可以免费领取。'); return; }
    track('coins_spend', { amount: Lg.DAILY.coins, why: 'daily', total: prog.coins });
    return open('coins');
  }
  if (P.adShowing()) return;
  P.rewardedAd('多玩一关').then(r => {
    if (r === 'reward' || r === 'closed') ads.lastRewarded = Date.now();
    if (r === 'reward' || r === 'free') open(r === 'free' ? 'free_claim' : 'ad');
    else if (r === 'error') {
      if (AD_ERROR_GRANTS) { open('ad_error'); V.toast('暂时没有可播放的视频，这次本店送你。'); }
      else V.toast('暂时没有可播放的视频，请稍后再试。');
    }
  });
}
// A booster after the free ones: the player picks a video or coins (Logic.COINS.buy) in V.pay. A view without
// V.pay (older UI) goes straight to the video.
let pending = null;
function boost(what, booster, grant) {
  const cost = Lg.COINS.buy[booster];
  if (typeof V.pay !== 'function') return ad(what, booster, grant);
  pending = { what, booster, grant, cost, L: S.L };
  V.pay({ what, booster, cost, coins: prog.coins, enough: prog.coins >= cost, free: !P.hasRewardedAd() });
}
function payWith(how) {
  const p = pending; pending = null;
  if (!p || !S || S.L !== p.L || S.won) return;
  if (how === 'ad') return ad(p.what, p.booster, p.grant);
  if (!Lg.spend(prog, p.cost)) { V.toast(P.hasRewardedAd() ? '铜钱不够，可以看视频。' : '铜钱不够，可以免费领取。'); return; }
  saveProg(); track('booster_use', { booster: p.booster, via: 'coins', cost: p.cost });
  track('coins_spend', { amount: p.cost, why: p.booster, total: prog.coins }); p.grant(); draw();
}
function undo() {
  if (!S.hist.length || S.won) return;
  const go = () => { if (Lg.undo(S)) { S.sel = -1; S.hm = null; deadCheck(false); S.doomed = false; draw(); } };
  if (S.undo > 0) { S.undo--; track('booster_use', { booster: 'undo', via: 'free' }); go(); } else boost('多一次撤销', 'undo', go);
}
// The hint: a move a player would call good, that keeps the level winnable and never leads back to a position
// already played on this level (so pressing hint again and again moves forward).
function hintNow() {
  const key = Lg.stateKey(S.rules), seen = new Set(S.hist.map(h => key(Lg.solverBoard(JSON.parse(h).sh))));
  return Lg.hintMove(Lg.solverBoard(S.sh), S.rules, seen, 10, 5000, LIMIT_MS.hint);
}
function hint() {
  if (S.won) return;
  if (S.dead) { V.toast(DEAD_TIP[S.dead.fix]); return; }
  const p = S.doomed ? null : hintNow();
  if (!p) {
    const b = Lg.solverBoard(S.sh);
    if (S.doomed || Lg.canWin(b, S.rules, 20000, LIMIT_MS.told) === false) {
      S.dead = { fix: deadFix(b), told: true }; draw(); V.toast(DEAD_TIP[S.dead.fix]);   // lights the way out
    } else V.toast('一时找不到好走法，试试撤销几步再看看。');
    return;
  }
  const go = () => {
    const q = hintNow(); if (!q) return;      // board may have changed while the ad played
    // Pick the bells up for the player (as if they tapped that cord) and flash only where they go: with both
    // cords flashing the same, a player could move them the other way, and the next hint would move them back.
    S.usedHint = true; S.sel = q[0]; S.hm = [q[1], q[1]]; V.sfx('pick'); draw();
    clearTimeout(hintTimer); hintTimer = setTimeout(() => { S.hm = null; draw(); }, 4000);
  };
  if (S.hint > 0) { S.hint--; track('booster_use', { booster: 'hint', via: 'free' }); go(); } else boost('一次提示', 'hint', go);
}
function extra() {
  if (S.extra || S.won) return;
  boost('一根空挂绳', 'extra', () => {
    if (!Lg.addShelf(S)) return;
    S.usedExtra = true; deadCheck(false); S.doomed = false; draw(); V.toast(S.extra ? '加了第二根空挂绳，这一关不能再加了' : '加了一根空挂绳，这一关还能再加一根');
  });
}
function levels() { V.levels({ count: LEVELS.length, unlocked: prog.unlocked, stars: prog.stars, current: S && S.L, per: Lg.PER_CHAPTER, dayLeft: Lg.dayLeft(prog, today()) }); }
function share() {
  track('share', { from: S && S.won ? 'win' : 'other' });
  P.share({ query: 'from=share&lv=' + (S ? S.L : 1) }).then(ok => { if (!ok && P.name === 'web') V.toast('这个浏览器不支持分享。'); });
}

/* ---------- collection (album) ----------
   V.album({bells, scenes, scene, auto}) lists every bell kind and background with got = collected;
   scene = the background now in use, auto = true if it follows the chapter. Picking one: [data-scene="N" | "auto"]. */
function album() {
  if (typeof V.album !== 'function') return;
  const allBells = Lg.bellPool(CHAPTERS, CHAPTERS.length - 1, KINDS);
  V.album({
    bells: allBells.map(id => ({ id, got: prog.got.bells.includes(id), chapter: CHAPTERS.findIndex(c => c.bells.includes(id)) })),
    scenes: CHAPTERS.map((_, id) => ({ id, got: prog.got.scenes.includes(id) })),
    scene: S ? S.scene : Lg.sceneFor(prog, prog.last), auto: prog.scene === 'auto'
  });
  track('album_open', { bells: prog.got.bells.length, scenes: prog.got.scenes.length });
}
/* ---------- journey map (游历图卷) and daily goals (每日小目标) ----------
   V.journey({chapters: [{from, to, won, stars, chest: 'lock' | 'ready' | 'open', coins}], current}); a stop sends
   [data-lv="N"], a ready box [data-act="chest"][data-ch="i"]. V.goals({list: [{text, have, need, coins, done, got}],
   box: {coins, ready, got}, canDouble}); [data-act="goal"][data-g="i"], [data-act="goalBox"], [data-act="goalDouble"]. */
function journeyMap(again) {
  if (typeof V.journey !== 'function') return;
  V.journey({ chapters: Lg.journey(prog, LEVELS), current: S ? S.L : prog.last });
  if (!again) track('map_open', { chests: (prog.chests || []).length });
}
function chest(ch) {
  const coins = Lg.openChest(prog, LEVELS, ch);
  if (!coins) return;
  saveProg();
  track('chest_open', { chapter: ch + 1, coins });
  track('coins_earn', { amount: coins, why: 'chest', total: prog.coins });
  if (S) draw(); else marks();
  if (typeof V.chest === 'function') V.chest({ ch, coins, total: prog.coins });
  else if (typeof V.coins === 'function') V.coins({ gained: coins, total: prog.coins, why: 'chest' });
  journeyMap(true);
}
function goals(again) {
  if (typeof V.goals !== 'function') return;
  V.goals(Lg.goalsView(prog, today()));
  if (!again) track('goals_open', { claimed: Lg.goalsOf(prog, today()).got.filter(Boolean).length });
}
// Pays a goal reward, shows it and redraws the goals list.
function goalPaid(coins, why) {
  if (!coins) return;
  saveProg();
  track('coins_earn', { amount: coins, why, total: prog.coins });
  if (S) draw(); else marks();
  if (typeof V.coins === 'function') V.coins({ gained: coins, total: prog.coins, why: 'goal' });
  else V.toast(`铜钱 +${coins}`);
  goals(true);
}
function goalDouble() {
  if (!S || Lg.goalsOf(prog, today()).box !== 1) return;
  ad('礼盒翻倍', 'goalDouble', () => goalPaid(Lg.doubleGoalBox(prog, today()), 'goalDouble'), S.won,
    () => { if (typeof V.goals === 'function' && !V.isOpen()) goals(true); });   // the web placeholder ad closed the list
}
function pickScene(v) {
  const id = v === 'auto' ? 'auto' : +v;
  if (id !== 'auto' && !prog.got.scenes.includes(id)) return;
  prog.scene = id; saveProg();
  track('scene_pick', { scene: id === 'auto' ? 'auto' : id });
  if (S) { setScene(); draw(); }
  album();
}

/* ---------- input ---------- */
// The view finds what was tapped and calls these (CONTRACT.md "Input"); the game never reads the page.
const input = {
  tap: i => tap(i),                                    // cord / box i on the board
  tool(name) {                                         // toolbar and header buttons
    if (name === 'undo') return undo();
    if (name === 'hint') return hint();
    if (name === 'extra') return extra();
    if (name === 'restart') return restart('button');
    if (name === 'levels') return levels();
    if (name === 'album') return album();
    if (name === 'map') return journeyMap();
    if (name === 'goals') return goals();
    if (name === 'sound') { prog.mute = !prog.mute; saveProg(); V.setMuted(prog.mute); V.wake(); }
  },
  level(n) {                                           // a level picked in level select
    closeModal();
    // picking the level in progress again is a restart (so it costs the same)
    if (S && n === S.L && !S.won && S.moves) restart('select'); else play(n, 'select');
  },
  scene: id => pickScene(id),                          // a background in the album: number or 'auto'
  act(a, n) {                                          // a dialog button; n = its number (chest, goal)
    if (a === 'chest') return chest(n);                // these keep their dialog open
    if (a === 'goal') return goalPaid(Lg.claimGoal(prog, today(), n), 'goal');
    if (a === 'goalBox') return goalPaid(Lg.openGoalBox(prog, today()), 'goalBox');
    if (a === 'goalDouble') return goalDouble();
    if (a === 'share') { share(); return; }            // keeps the dialog open
    if (a === 'double') { double(); return; }          // keeps the dialog open
    if (a === 'payCoins' || a === 'payAd') { V.hide(); return payWith(a === 'payAd' ? 'ad' : 'coins'); }
    if (a === 'dayCoins' || a === 'dayAd') { V.hide(); return dayPay(a === 'dayAd' ? 'ad' : 'coins'); }
    closeModal();
    if (a === 'album') return album();
    if (a === 'next') return afterWin(() => play(Math.min(LEVELS.length, S.L + 1), 'next'));
    if (a === 'replay') return afterWin(() => newGame(S.L, 'replay'));
    if (a === 'restart') return restart('stuck');
    if (a === 'extra') return extra();                 // stuck dialog: add a cord (video)
    if (a === 'undo') return undo();
    if (a === 'levels') return S && S.won ? afterWin(levels) : levels();
  },
  close: () => closeModal()                            // backdrop, Escape, a close button
};
V.onInput(input);

/* ---------- boot ---------- */
const hot = G0.claude && G0.claude.hot;               // Claude preview hot reload (web only)
hot?.snapshot?.(() => ({ S: S && { ...S, hm: null, sel: -1 } }));
function start(d) {
  V.setMuted(prog.mute);
  saveProg();                                          // writes the filled-in album for old saves
  track('session_start', { day: today() - prog.first, unlocked: prog.unlocked, bells: prog.got.bells.length, coins: prog.coins, platform: P.name });
  if (d && d.S && Array.isArray(d.S.sh) && d.S.L <= LEVELS.length) { S = d.S; setScene(); draw(); if (S.won) win(); }
  else newGame(prog.last, 'start');
}
P.onHide?.(() => saveProg());                        // mini games: the player may leave and never come back
hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
}
