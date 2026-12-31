// Owner: development. Platform layer: storage, ads (rewarded, interstitial), analytics, share and vibration.
// One API for the game; the implementation is picked at runtime:
//   'wechat' (wx.*), 'douyin' (tt.*), 'taptap' (tap.*, TapTap mini game; same ad API shape as WeChat),
//   'web' (browser: localStorage, placeholder ad via View.ad, navigator.share / navigator.vibrate).
// Loaded after view.js and before game.js. The game only talks to Platform:
//   Platform.name                       'web' | 'wechat' | 'douyin' | 'taptap'
//   Platform.load(key) / save(key, obj) JSON progress storage (never throws; load returns null if missing or broken)
//   Platform.hasRewardedAd()            true only when a real rewarded video can play: a mini game with an ad unit id
//                                       in CONFIG.adUnit. Web: false (add ?ads to the address to test the placeholder).
//   Platform.rewardedAd(what)           Promise -> 'reward' (watched to the end) | 'closed' (closed early) | 'error' (failed / no fill)
//                                       | 'free' (no real ad: hasRewardedAd() false; the offer is a free claim, granted at once)
//   Platform.cancelAd()                 web only: the player closed the placeholder ad dialog (resolves 'closed')
//   Platform.interstitialAd(what)       Promise -> 'shown' | 'error' | 'busy' | 'none' (web: no fake ads unless ?ads)
//   Platform.cancelInterstitial()       web only: the player closed the placeholder interstitial
//   Platform.adShowing()                true while an ad is open
//   Platform.track(event, data)         analytics event (see "analytics" below); Platform.events() = recent events
//   Platform.share({title, query})      Promise -> true if a share sheet was opened
//   Platform.vibrate('light'|'heavy')   short haptic tick, ignored where unsupported
//   Platform.onShow(f) / onHide(f)      f() when the game comes back to the front / goes to the background
//                                       (mini games: wx/tt.onShow / onHide; web: page visibility). E.g. the
//                                       view recreates WebAudio on show (iOS 17.5+ WeChat), the game saves on hide.
//   Platform.windowInfo()               {width, height, pixelRatio, safeArea: {left, top, right, bottom, width, height}}
//                                       in CSS px (mini games: wx.getWindowInfo, else getSystemInfoSync)
// API details checked against the official docs (Dec 2026):
//   developers.weixin.qq.com/minigame/dev/api/ad/wx.createRewardedVideoAd.html, .../guide/open-ability/ad/rewarded-video-ad.html
//   developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/javascript-api/ads/tt-create-rewarded-video-ad
//   developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/ad/rewarded-video-ad/
// Fill CONFIG.adUnit from each platform's ad dashboard before release; an empty id behaves like "no ad" ('error').
(typeof window !== 'undefined' ? window : typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis).Platform = (() => {
  const CONFIG = {
    adUnit: { wechat: '', douyin: '', taptap: '' },  // e.g. 'adunit-xxxxxxxxxxxxxxxx'
    shareTitle: '铃当串串：来帮我把风铃挂整齐！',
    // Optional share image (5:4). WeChat: package path or URL. Douyin: no network URLs since 2024-05; prefer a
    // console-approved template (shareTemplateId). Empty = the platform uses a screenshot / default.
    shareImage: 'assets/img/share-card.jpg',   // 1000x800 (5:4), made by the UI session
    shareTemplateId: '',
    interstitialUnit: { wechat: '', douyin: '', taptap: '' },
    adStuckMs: 120000   // if an ad never reports back (closed, error), stop waiting after this long
  };
  // g: where browser globals live (View, localStorage, navigator). wx / tt / tap are plain globals in mini games.
  const g = (typeof window !== 'undefined' ? window : typeof GameGlobal !== 'undefined' ? GameGlobal : globalThis);
  const has = o => typeof o === 'object' && o && typeof o.createRewardedVideoAd === 'function';
  const WX = typeof wx !== 'undefined' && has(wx) ? wx : null;
  const TT = typeof tt !== 'undefined' && has(tt) ? tt : null;
  const TAP = typeof tap !== 'undefined' && has(tap) ? tap : null;
  const api = WX || TT || TAP;
  const name = WX ? 'wechat' : TT ? 'douyin' : TAP ? 'taptap' : 'web';
  const fn = k => api && typeof api[k] === 'function';

  /* ---------- storage ---------- */
  // Progress is stored as a JSON string under the same key everywhere, so web saves ('teashop.v1') keep loading.
  // Limits: about 10 MB per game and 1 MB per key on WeChat / Douyin; our save is well under 1 KB.
  function load(key) {
    try {
      const raw = api ? api.getStorageSync(key) : g.localStorage.getItem(key);   // missing: '' (wx/tt) or null (web)
      if (!raw) return null;
      const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch (e) { return null; }
  }
  function save(key, obj) {
    try { const s = JSON.stringify(obj); api ? api.setStorageSync(key, s) : g.localStorage.setItem(key, s); return true; }
    catch (e) { return false; }
  }

  /* ---------- analytics ---------- */
  // track(event, data): snake_case event names, flat data of numbers / short strings.
  //   WeChat: wx.reportEvent (each event and its fields must first be set up in the We分析 console, or they are dropped;
  //           ids: letter first, then letters / digits / _). Douyin: tt.reportAnalytics (set up in the console first;
  //           keys must not start with _). TapTap / web: kept locally only (TapTap's own dashboard covers retention).
  //   Retention (D1/D7), DAU and playtime come from each platform's own dashboard; these events add the game funnel.
  // The last 300 events stay in memory on every platform (Platform.events()); on the web, add ?debug to the
  // address to also print them in the console.
  const log = [], LOG_MAX = 300;
  const debug = (() => { try { return /[?&]debug\b/.test(g.location.search); } catch (e) { return false; } })();
  function track(event, data = {}) {
    const d = Object.assign({}, data);
    log.push({ t: Date.now(), event, ...d }); if (log.length > LOG_MAX) log.shift();
    try {
      if (name === 'wechat' && fn('reportEvent')) api.reportEvent(event, d);
      else if (name === 'douyin' && fn('reportAnalytics')) api.reportAnalytics(event, d);
      if (debug && g.console) g.console.debug('[track]', event, d);
    } catch (e) {}
  }
  const events = () => log.slice();

  /* ---------- ads (one at a time) ---------- */
  // No ad unit yet (WeChat 流量主 opens only after launch with 100+ users) or the web: every rewarded offer is a free
  // claim (免费领取): rewardedAd resolves 'free' at once, no placeholder dialog. Filling in an id switches back.
  const webAds = (() => { try { return /[?&]ads\b/.test(g.location.search); } catch (e) { return false; } })();
  const hasRewardedAd = () => api ? !!CONFIG.adUnit[name] && fn('createRewardedVideoAd') : webAds;
  // Ad events tracked here: ad_request, ad_show, ad_complete, ad_skip (closed early), ad_error, with {type, what}.
  let pending = null, pendType = '', since = 0, webTimer = 0;   // resolve function of the ad on screen
  const finish = (r, type) => {
    if (!pending || (type && type !== pendType)) return;          // a late event from the other ad type
    const p = pending; pending = null; clearTimeout(webTimer); p(r);
  };
  const stuck = () => pending && Date.now() - since > CONFIG.adStuckMs;
  const adShowing = () => !!pending && !stuck();
  function begin(type, run) {
    if (stuck()) finish('error');                                   // an ad that never reported back
    if (pending) return Promise.resolve('busy');
    return new Promise(res => { pending = res; pendType = type; since = Date.now(); run(); });
  }

  // Did the player earn the reward? Douyin: count (videos watched) when present, else isEnded.
  // WeChat base library < 2.1.0 calls onClose with no argument, and only after a full view.
  const earned = res => !res || (typeof res.count === 'number' ? res.count > 0 : !!res.isEnded);

  // Mini games: one ad object per type, created on first use and reused (WeChat returns the same object per
  // ad unit; Douyin allows a single rewarded instance). They reload themselves after each close.
  const made = {};
  function nativeAdObject(type) {
    if (made[type]) return made[type];
    const units = type === 'rewarded' ? CONFIG.adUnit : CONFIG.interstitialUnit, id = units[name];
    const create = type === 'rewarded' ? 'createRewardedVideoAd' : 'createInterstitialAd';
    if (!id || !fn(create)) return null;
    const o = { adUnitId: id };
    if (type === 'rewarded' && name === 'wechat') o.disableFallbackSharePage = true;   // no-fill must reach onError
    const ad = api[create](o);
    ad.onClose(res => {
      // Douyin: an interstitial can be shown only once; destroy it and make a new one next time.
      if (type === 'interstitial' && name === 'douyin') { made[type] = null; try { ad.destroy(); } catch (e) {} }
      finish(type === 'rewarded' ? (earned(res) ? 'reward' : 'closed') : 'shown', type);
    });
    ad.onError(() => finish('error', type));                     // e.g. WeChat 1004 = no fill; ignored if not on screen
    return (made[type] = ad);
  }
  function nativeShow(type) {
    let ad; try { ad = nativeAdObject(type); } catch (e) { ad = null; }
    if (!ad) { finish('error'); return; }
    // show() rejects if the ad isn't loaded yet: load once, show again; then give up with 'error'.
    ad.show().catch(() => ad.load().then(() => ad.show())).then(() => track('ad_show', { type: pendType }), () => finish('error', type));
  }

  // Rewarded video. Resolves 'reward' (watched to the end) | 'closed' (closed early) | 'error' | 'busy'.
  // web: placeholder dialog from the view; reward after it runs to the end, nothing if closed early.
  function rewardedAd(what) {
    if (!hasRewardedAd()) { track('reward_free', { what }); return Promise.resolve('free'); }
    track('ad_request', { type: 'rewarded', what });
    return begin('rewarded', () => {
      if (api) return nativeShow('rewarded');
      const V = g.View, ms = V && V.reduce ? 600 : 3000;
      if (!V || typeof V.ad !== 'function') return finish('error');
      V.ad(what, ms); track('ad_show', { type: 'rewarded', what });
      webTimer = setTimeout(() => { V.hide(); finish('reward'); }, ms);
    }).then(r => { report('rewarded', what, r); return r; });
  }
  function cancelAd() { if (!api && pendType === 'rewarded') finish('closed'); }

  // Interstitial (full-screen, skippable, no reward). Resolves 'shown' | 'error' | 'busy' | 'none' (web without a placeholder).
  // The game decides when it is allowed (see game.js); this only shows it. Platform limits (Dec 2026 docs):
  //   WeChat: show() rejects 2001 (too soon after launch), 2002 (too soon after another ad), 2003 (an ad is on screen);
  //   Douyin: not in the first 30 s, 60 s between interstitials, 60 s after a rewarded video; one show per instance;
  //   TapTap: no hard rule, recommends at most one every 3 minutes.
  function interstitialAd(what = 'interstitial') {
    if (!api && !(webAds && g.View && typeof g.View.interstitial === 'function')) return Promise.resolve('none');   // web: only with ?ads
    track('ad_request', { type: 'interstitial', what });
    return begin('interstitial', () => {
      if (api) return nativeShow('interstitial');
      const V = g.View, ms = V.reduce ? 600 : 2000;
      V.interstitial(ms); track('ad_show', { type: 'interstitial', what });
      webTimer = setTimeout(() => { V.hide(); finish('shown'); }, ms);
    }).then(r => { report('interstitial', what, r); return r; });
  }
  function report(type, what, r) {
    if (r === 'reward' || r === 'shown') track('ad_complete', { type, what });
    else if (r === 'closed') track('ad_skip', { type, what });
    else if (r === 'error') track('ad_error', { type, what });
  }
  // web only: the player closed the placeholder dialog
  function cancelInterstitial() { if (!api && pendType === 'interstitial') finish('shown'); }

  /* ---------- share ---------- */
  function shareParams(title, query) {
    const p = { title };
    if (query) p.query = query;
    if (CONFIG.shareImage) p.imageUrl = CONFIG.shareImage;
    if (name === 'douyin' && CONFIG.shareTemplateId) p.templateId = CONFIG.shareTemplateId;
    return p;
  }
  function share(o = {}) {
    const title = o.title || CONFIG.shareTitle, query = o.query || '';
    try {
      if (api) {
        if (!fn('shareAppMessage')) return Promise.resolve(false);
        api.shareAppMessage(shareParams(title, query)); return Promise.resolve(true);
      }
      const nav = g.navigator;
      if (nav && nav.share) {
        const url = g.location.href.split(/[?#]/)[0] + (query ? '?' + query : '');
        return nav.share({ title, url }).then(() => true, () => false);
      }
    } catch (e) {}
    return Promise.resolve(false);
  }
  // Mini games: turn on the "..." menu share entries (WeChat: chat + Moments) and give them our title.
  if (api) {
    try { if (fn('showShareMenu')) api.showShareMenu(name === 'wechat' ? { withShareTicket: false, menus: ['shareAppMessage', 'shareTimeline'] } : {}); } catch (e) {}
    try { if (fn('onShareAppMessage')) api.onShareAppMessage(() => shareParams(CONFIG.shareTitle, '')); } catch (e) {}
  }

  /* ---------- vibration ---------- */
  // WeChat requires `type` on vibrateShort; Douyin has no type (fixed 15-30 ms) and ignores it.
  // vibrateLong (400 ms) is too long for a game tick, so it isn't used.
  function vibrate(kind = 'light') {
    try {
      if (api) { if (fn('vibrateShort')) api.vibrateShort({ type: kind === 'heavy' ? 'heavy' : 'light' }); return; }
      const nav = g.navigator, act = nav && nav.userActivation;     // Chrome logs an error if called before a real tap
      if (nav && typeof nav.vibrate === 'function' && (!act || act.hasBeenActive)) nav.vibrate(kind === 'heavy' ? 40 : 12);
    } catch (e) {}
  }

  /* ---------- front / background ---------- */
  // Several listeners may register; each runs in its own try so one failure doesn't stop the others.
  const shows = [], hides = [];
  const run = list => list.forEach(f => { try { f(); } catch (e) {} });
  if (api) {
    try { if (fn('onShow')) api.onShow(() => run(shows)); } catch (e) {}
    try { if (fn('onHide')) api.onHide(() => run(hides)); } catch (e) {}
  } else if (g.document && typeof g.document.addEventListener === 'function') {
    g.document.addEventListener('visibilitychange', () => run(g.document.hidden ? hides : shows));
    if (typeof g.addEventListener === 'function') g.addEventListener('pagehide', () => run(hides));
  }
  const onShow = f => { if (typeof f === 'function') shows.push(f); };
  const onHide = f => { if (typeof f === 'function') hides.push(f); };

  /* ---------- screen size ---------- */
  // wx.getWindowInfo (base library 2.20.1+) replaces getSystemInfoSync; Douyin / TapTap still have getSystemInfoSync.
  function windowInfo() {
    let w, h, r = 1, sa = null;
    try {
      if (api) {
        const i = fn('getWindowInfo') ? api.getWindowInfo() : fn('getSystemInfoSync') ? api.getSystemInfoSync() : {};
        w = i.windowWidth || i.screenWidth; h = i.windowHeight || i.screenHeight; r = i.pixelRatio || 1; sa = i.safeArea || null;
      } else { w = g.innerWidth; h = g.innerHeight; r = g.devicePixelRatio || 1; }
    } catch (e) {}
    w = w || 375; h = h || 667;
    const s = sa && sa.width ? sa : { left: 0, top: 0, right: w, bottom: h, width: w, height: h };
    return { width: w, height: h, pixelRatio: r, safeArea: { left: s.left, top: s.top, right: s.right, bottom: s.bottom, width: s.width, height: s.height } };
  }

  return { name, CONFIG, load, save, rewardedAd, cancelAd, interstitialAd, cancelInterstitial, adShowing, track, events, share, vibrate, onShow, onHide, windowInfo, hasRewardedAd };
})();
