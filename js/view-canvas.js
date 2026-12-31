// Owner: UI. The WeChat mini game view: the same window.View contract as js/view.js (see CONTRACT.md), drawn with
// Canvas 2D only. No document, CSS, SVG, innerHTML or @font-face: everything the player sees is painted here each
// frame, and taps are hit-tested here and handed to the game through View.onInput.
// Runs in the WeChat mini game runtime (wx.*) and, for testing, in a browser page with no other markup (canvas.html).
// Shared data (bell kinds, scenes, texts, the bell synth) comes from js/view-shared.js.
window.View = (() => {
  const VS = window.ViewShared;
  const { TEAS, SCENES, CHN, PETALS, JPOS, tr, nm, isGold } = VS;
  const WX = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';
  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const reduce = !WX && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ======================================================================================================
     Runtime: the screen canvas, its size and safe area, images, fonts, touch
     ====================================================================================================== */
  let canvas, g, W = 0, H = 0, DPR = 1;
  const SAFE = { t: 0, b: 0, cap: null };   // cap: WeChat's menu capsule {left, top, right, bottom} in px
  function measure() {
    if (WX) {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
      W = info.windowWidth; H = info.windowHeight; DPR = Math.min(3, info.pixelRatio || 2);
      const sa = info.safeArea;
      SAFE.t = sa ? sa.top : (info.statusBarHeight || 20);
      SAFE.b = sa ? Math.max(0, H - sa.bottom) : 0;
      try { SAFE.cap = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null; } catch (e) { SAFE.cap = null; }
    } else {
      W = innerWidth; H = innerHeight; DPR = Math.min(3, devicePixelRatio || 1);
      const dq = /[?&]dpr=([\d.]+)/.exec(location.search); if (dq) DPR = +dq[1];   // the test page's screenshots need ?dpr=1
      // the browser test page can pretend to be a phone with a capsule: canvas.html?cap=1
      SAFE.t = 0; SAFE.b = 0; SAFE.cap = null;
      if (/[?&]cap=1/.test(location.search)) { SAFE.t = 44; SAFE.b = 20; SAFE.cap = { left: W - 95, right: W - 7, top: 48, bottom: 80, width: 88, height: 32 }; }
    }
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  }
  if (WX) {
    canvas = (typeof GameGlobal !== 'undefined' && GameGlobal.canvas) || wx.createCanvas();
  } else {
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;height:100dvh;touch-action:none;display:block';
    document.body.style.margin = '0'; document.body.style.background = '#8f86c8'; document.body.style.overflow = 'hidden';
    document.body.appendChild(canvas);
  }
  g = canvas.getContext('2d');
  measure();
  if (!WX) addEventListener('resize', () => { measure(); relayout(); });
  else if (wx.onWindowResize) wx.onWindowResize(() => { measure(); relayout(); });
  // an offscreen canvas for pre-rendered sprites
  function offscreen(w, h) {
    const c = WX ? (wx.createOffscreenCanvas ? wx.createOffscreenCanvas({ type: '2d', width: w, height: h }) : wx.createCanvas()) : document.createElement('canvas');
    c.width = w; c.height = h; return c;
  }

  // ---- images: keys are paths without extension, e.g. 'assets/img/ui/lock' ----
  const IMGS = new Map();
  const SUB = { loaded: {}, waiting: {} };
  function subpackageOf(key) {
    const m = WX && window.ASSET_SUBPACKAGE;
    if (!m) return null;
    for (const name in m) if (m[name].indexOf(key) >= 0) return name;
    return null;
  }
  function fileOf(key) { return (window.ASSETS && window.ASSETS[key]) || key + (WX ? '.png' : '.webp'); }
  function loadImg(key, o) {
    const im = WX ? wx.createImage() : new Image();
    im.onload = () => { o.ok = true; dirty(); };
    im.onerror = () => { if (!o.retry) { o.retry = 1; setTimeout(() => loadImg(key, o), 400); } };
    im.src = fileOf(key); o.im = im;
  }
  // img(key): the loaded picture, or null while it is still loading (the caller just skips it this frame)
  function img(key) {
    let o = IMGS.get(key);
    if (!o) {
      o = { ok: false, im: null }; IMGS.set(key, o);
      const sp = subpackageOf(key);
      if (sp && !SUB.loaded[sp]) {
        (SUB.waiting[sp] = SUB.waiting[sp] || []).push(() => loadImg(key, o));
        if (SUB.waiting[sp].length === 1) wx.loadSubpackage({ name: sp, success: () => { SUB.loaded[sp] = true; SUB.waiting[sp].forEach(f => f()); SUB.waiting[sp] = []; }, fail: () => {} });
      } else loadImg(key, o);
    }
    return o.ok ? o.im : null;
  }
  const UI = 'assets/img/ui/', CH = 'assets/img/chime/', SCN = 'assets/img/scene/';
  const bellKey = (c, h) => CH + 'bell-' + (h ? 'cover' : isGold(c) ? 'gold' : c);
  // warm the art every screen needs
  ['rod', 'knot', 'hook', 'tassel', 'round', 'plaque', 'tile', 'order', 'btn-l1', 'btn-s2', 'panel', 'ribbon', 'box', 'lock'].forEach(k => img(UI + k));
  ['bg-base', 'bg-wisteria', 'bg-maple', 'gift-open', 'gift-lid', 'gift-closed', 'tag', 'bell-cover'].forEach(k => img(CH + k));

  // ---- fonts ----
  // CUTE: ZCOOL KuaiLe, a subset holding only the label characters (assets/fonts/build_fonts.py); body text uses the
  // system font. NUM: Fredoka for digits and latin.
  const SYS = '"PingFang SC","Microsoft YaHei","Hiragino Sans GB",sans-serif';
  let CUTE = SYS, NUM = SYS;
  function loadFonts() {
    if (WX) {
      try { const f = wx.loadFont(fileOf('assets/fonts/kuaile-sub').replace(/\.(png|webp)$/, '.ttf')); if (f) CUTE = `"${f}",${SYS}`; } catch (e) {}
      try { const f = wx.loadFont(fileOf('assets/fonts/fredoka-600').replace(/\.(png|webp)$/, '.ttf')); if (f) NUM = `"${f}",${SYS}`; } catch (e) {}
      return;
    }
    if (typeof FontFace !== 'function' || !document.fonts) return;
    const add = (fam, url, w, set) => new FontFace(fam, `url(${url})`, { weight: w }).load().then(f => { document.fonts.add(f); set(); spriteCache.clear(); dirty(); }).catch(() => {});
    add('ZCOOL KuaiLe', 'assets/fonts/kuaile-sub.woff2', '400', () => { CUTE = `"ZCOOL KuaiLe",${SYS}`; });
    add('Fredoka', 'assets/fonts/fredoka-600.woff2', '600', () => { NUM = `Fredoka,${SYS}`; });
  }
  loadFonts();
  const font = (size, fam = CUTE, w = 400) => `${w} ${Math.round(size * 10) / 10}px ${fam}`;

  /* ======================================================================================================
     Small helpers: easing, timers, text
     ====================================================================================================== */
  function bezierEase(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => { if (x <= 0) return 0; if (x >= 1) return 1; let t = x; for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - x) / d; } return Y(clamp(t, 0, 1)); };
  }
  const E = {
    lin: t => t, out: t => 1 - Math.pow(1 - t, 3), in: t => t * t * t, inOut: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
    swing: bezierEase(.45, 0, .3, 1), back: bezierEase(.3, 1.4, .5, 1), pop: bezierEase(.3, 1.6, .5, 1), glide: bezierEase(.3, .7, .3, 1),
    sine: t => .5 - Math.cos(t * Math.PI) / 2
  };
  // keyframes: [[offset, value], ...] sampled at t (0..1), linear between, eased overall by the caller
  function kf(frames, t) {
    if (t <= frames[0][0]) return frames[0][1];
    for (let i = 1; i < frames.length; i++) if (t <= frames[i][0]) { const [a, va] = frames[i - 1], [b, vb] = frames[i]; return lerp(va, vb, (t - a) / (b - a || 1)); }
    return frames[frames.length - 1][1];
  }
  const bz = (p0, p1, p2, p3, t) => { const u = 1 - t; return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3; };
  // level timers: cleared when a new board starts
  let timers = [];
  const later = (f, ms) => { const t = setTimeout(() => { timers = timers.filter(x => x !== t); f(); dirty(); }, ms); timers.push(t); return t; };

  // text: shrink to fit maxW; ls = letter spacing in em
  function txt(s, x, y, o = {}) {
    s = String(s);
    let size = o.size || 14; const fam = o.font || CUTE, w = o.weight || 400;
    g.font = font(size, fam, w);
    const ls = (o.ls || 0) * size;
    const width = () => g.measureText(s).width + ls * Math.max(0, s.length - 1);
    if (o.maxW) { let tw = width(); if (tw > o.maxW) { size = Math.max(6, size * o.maxW / tw); g.font = font(size, fam, w); } }
    g.textBaseline = o.base || 'middle';
    const tw = width(), align = o.align || 'center';
    let x0 = align === 'center' ? x - tw / 2 : align === 'right' ? x - tw : x;
    if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = o.strokeW || 3; g.strokeStyle = o.stroke; }
    if (o.shadow) { g.shadowColor = o.shadow; g.shadowBlur = o.shadowBlur || 0; g.shadowOffsetY = o.shadowY || 1; }
    g.fillStyle = o.color || '#4a2a3a'; g.textAlign = 'left';
    if (!ls) { if (o.stroke) g.strokeText(s, x0, y); g.fillText(s, x0, y); }
    else for (const ch of s) { if (o.stroke) g.strokeText(ch, x0, y); g.fillText(ch, x0, y); x0 += g.measureText(ch).width + ls; }
    if (o.shadow) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; }
    return tw;
  }
  // wrap text into lines no wider than maxW (Chinese: any character may break; latin words are kept whole)
  function wrap(s, maxW, size, fam = SYS, w = 400) {
    g.font = font(size, fam, w);
    const out = [];
    String(s).replace(/<br\s*\/?>/g, '\n').split('\n').forEach(par => {
      const tokens = par.match(/[A-Za-z0-9.,'’%+\-×]+|\s+|./gu) || [''];
      let line = '';
      tokens.forEach(tk => {
        const test = line + tk;
        if (g.measureText(test).width > maxW && line) {
          // keep closing punctuation on the line before
          if (/^[，。、！？：；”’）》」』…]/.test(tk)) { out.push(test); line = ''; return; }
          out.push(line.replace(/\s+$/, '')); line = tk.replace(/^\s+/, '');
        } else line = test;
      });
      out.push(line);
    });
    return out;
  }
  const strip = s => String(s || '').replace(/<[^>]+>/g, '');

  // rounded rectangle path
  function rr(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // draw an image keeping its own proportions inside (x, y, w, h); fit 'w' = by width from the top, 'h' = by height
  function pic(key, x, y, w, h, a = 1) {
    const im = typeof key === 'string' ? img(key) : key; if (!im) return false;
    if (a !== 1) { const pa = g.globalAlpha; g.globalAlpha = pa * a; g.drawImage(im, x, y, w, h); g.globalAlpha = pa; }
    else g.drawImage(im, x, y, w, h);
    return true;
  }
  // three-slice horizontal (the rod: plain middle stretched, the two caps at their own width)
  function slice3(key, x, y, w, h, capL, capR) {
    const im = img(key); if (!im) return;
    const iw = im.width, ih = im.height, l = h * capL / ih, r = h * capR / ih;
    g.drawImage(im, 0, 0, capL, ih, x, y, l, h);
    g.drawImage(im, capL, 0, iw - capL - capR, ih, x + l, y, Math.max(0, w - l - r), h);
    g.drawImage(im, iw - capR, 0, capR, ih, x + w - r, y, r, h);
  }
  // a soft round glow (used for selection halos, lit bells, buttons that want a tap)
  function glow(x, y, r, col, a = 1) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, col + 'aa'); gr.addColorStop(.45, col + '55'); gr.addColorStop(1, col + '00');
    const pa = g.globalAlpha; g.globalAlpha = pa * a; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); g.globalAlpha = pa;
  }

  /* ======================================================================================================
     Sprites: each bell is pre-rendered once per size with its drop shadow (shadows are slow to draw live)
     ====================================================================================================== */
  const spriteCache = new Map();
  // v: '' plain, 'lift' white-gold outline, 'lit' warm glow (served), 'seal' dimmed (on a sealed cord)
  function bellSprite(c, h, size, v = '') {
    const key = c + '|' + h + '|' + v + '|' + Math.round(size * DPR);
    let s = spriteCache.get(key); if (s) return s;
    const im = img(bellKey(c, h)); if (!im) return null;
    const pad = Math.ceil(size * .35), px = Math.round((size + pad * 2) * DPR);
    const cv = offscreen(px, px), x = cv.getContext('2d');
    x.scale(DPR, DPR);
    const d = size * .96, o = pad + size * .02;
    const draw = () => x.drawImage(im, o, o, d, d);
    if (v === 'lift') {
      x.shadowColor = '#ffd24a'; x.shadowBlur = 6; draw(); x.shadowColor = '#fff6d8'; x.shadowBlur = 3; draw(); x.shadowBlur = 0; x.shadowColor = 'transparent'; draw();
    } else if (v === 'lit') {
      x.shadowColor = '#fff0b8'; x.shadowBlur = size * .3; draw(); x.shadowBlur = 0; x.shadowColor = 'transparent'; draw();
    } else {
      x.shadowColor = '#2a183088'; x.shadowBlur = 5; x.shadowOffsetY = 3; draw();
      x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
      if (v === 'seal') { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(40,30,50,.16)'; x.fillRect(0, 0, size + pad * 2, size + pad * 2); x.globalCompositeOperation = 'source-over'; }
    }
    s = { cv, pad, size }; spriteCache.set(key, s); return s;
  }
  // tinted copies of small UI pieces (the jade hook of a 专用挂钩, the sepia hook of a locked cord)
  function tinted(key, col) {
    const ck = key + '#' + col; let s = spriteCache.get(ck); if (s) return s;
    const im = img(key); if (!im) return null;
    const cv = offscreen(im.width, im.height), x = cv.getContext('2d');
    x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = col; x.fillRect(0, 0, im.width, im.height);
    spriteCache.set(ck, cv); return cv;
  }
  // the red braided cord, as a pattern
  let cordPat = null;
  function cordPattern() {
    if (cordPat) return cordPat;
    const c = offscreen(8, 8), x = c.getContext('2d');
    x.fillStyle = '#e65a4a'; x.fillRect(0, 0, 8, 8);
    x.strokeStyle = '#b8352b'; x.lineWidth = 1.4;
    for (let k = -8; k <= 16; k += 4) { x.beginPath(); x.moveTo(k, 8); x.lineTo(k + 5, 0); x.stroke(); }
    cordPat = g.createPattern(c, 'repeat'); return cordPat;
  }

  /* ======================================================================================================
     Sound (shared synth) and haptics
     ====================================================================================================== */
  const SY = VS.Synth(() => WX ? wx.createWebAudioContext() : new (window.AudioContext || window.webkitAudioContext)());
  const { tone, noise, voice, cloth, PENTA } = SY;
  let muted = false;
  function wake() { SY.wake(); }
  if (WX && wx.onShow) wx.onShow(() => { SY.reset(); if (!muted) wake(); dirty(); });
  if (!WX) document.addEventListener('visibilitychange', () => { if (!document.hidden && SY.ready) wake(); });
  function buzz(kind, ms) {
    try {
      if (window.Platform && typeof Platform.vibrate === 'function') Platform.vibrate(kind);
      else if (!WX && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms);
    } catch (e) {}
  }
  function harpF(i) {
    const sl = G && G.slots[i]; if (!sl) return PENTA[0];
    return SY.harpNote(2 + (i - sl.r * G.cols) + sl.r);
  }
  function pluck(i, c, w = 0, v = 1) { SY.pluckF(harpF(i), c, w, v); }
  function setMuted(m) { muted = !!m; SY.setMuted(muted); dirty(); }
  let shookAt = 0;
  function sfx(k) {
    if (k === 'pick') {
      const x = lastS && lastS.sh[lastS.sel], o = x && x[x.length - 1];
      if (o) o.h ? cloth() : pluck(lastS.sel, o.c, 0, .5);
      buzz('light', 8);
    }
    if (k === 'move') buzz('light', 12);
    if (k === 'no') { if (now() - shookAt > 120) { tone(220, .3, .05, [[1, 1], [2.1, .2]], 'triangle'); noise(.06, .03, 0, 700); } buzz('light', [15, 40, 15]); }
    if (k === 'serve') buzz('heavy', [20, 50, 30]);
  }

  /* ======================================================================================================
     Layout: header, orders, tip, board, toolbar (all in CSS pixels)
     ====================================================================================================== */
  const L = {};
  function relayout() {
    const appW = Math.min(W, 720), ax = (W - appW) / 2, pad = 12;
    L.ax = ax; L.aw = appW;
    // header row: below WeChat's capsule (its buttons would sit under it otherwise)
    const top = SAFE.cap ? SAFE.cap.bottom + 6 : SAFE.t + 10;
    const btn = clamp(appW * .116, 36, 44), plW = clamp(appW * .32, 96, 128), plH = plW * 256 / 520;
    const rowH = Math.max(btn, plH);
    L.btn = btn;
    L.hdr = { y: top, h: rowH };
    const by = top + (rowH - btn) / 2 - (plH > btn ? (plH - btn) * .25 : 0);
    L.bHome = { x: ax + pad, y: by, w: btn, h: btn };
    L.bAlbum = { x: ax + pad + btn + 8, y: by, w: btn, h: btn };
    L.bSound = { x: ax + appW - pad - btn, y: by, w: btn, h: btn };
    L.bLevels = { x: ax + appW - pad - btn * 2 - 8, y: by, w: btn, h: btn };
    L.plaque = { x: ax + (appW - plW) / 2, y: top, w: plW, h: plH };
    const pillY = by + btn + 3;
    L.purse = { x: ax + pad, y: pillY, w: 0, h: 22 };
    L.bGoals = { x: ax + appW - pad - 62, y: pillY, w: 62, h: 22 };
    // orders: three cards (and the "+N" tag) under the header
    const oy = Math.max(top + rowH, pillY + 22) + 10;
    const ow = Math.min(116, (appW - pad * 2 - 38 - 15) / 3), oh = ow * 166 / 360;
    L.orders = { y: oy, w: ow, h: oh, more: 38 };
    // tip line
    L.tipY = oy + oh + 6;
    // toolbar: four tiles at the bottom
    const tw = (appW - 24 - 3 * 8) / 4, th = tw * 163 / 240;
    const tby = H - SAFE.b - 12 - th;
    L.tools = ['tUndo', 'tHint', 'tShelf', 'tRestart'].map((id, k) => ({ id, x: ax + 12 + k * (tw + 8), y: tby, w: tw, h: th }));
    L.toolsY = tby - 10;
    layoutBoard();
  }
  function layoutBoard() {
    const tipH = tipText ? 30 : 0;
    const y = L.tipY + tipH + 4;
    L.board = { x: L.ax + 6, y, w: L.aw - 12, h: Math.max(80, L.toolsY - y) };
    if (lastS) { G = geom(lastS.sh.length, boxIndex(lastS)); placeAll(); }
  }

  /* ---------- board geometry: rows of cords hanging from rods (same numbers as js/view.js) ---------- */
  const PADX = 12, GAPX = 10, PADY = 4, GAPY = 12, BOXW = 1.15, BOXH = 5.48, MAXC = 64, MINC = 22, BOXB = 1.54;
  const HOOK0 = .40, PITCH = 1.16;
  function geom(n, box = -1) {
    const Wb = L.board.w, Hb = L.board.h, wide = box >= 0 ? BOXB - BOXW : 0;
    let best = null;
    for (let rows = 1; rows <= 3; rows++) {
      const cols = Math.ceil(n / rows);
      const cw = Math.min((Wb - 2 * PADX - (cols - 1) * GAPX) / (cols * BOXW + wide), (Hb - 2 * PADY - (rows - 1) * GAPY) / rows / BOXH, MAXC);
      if (!best || cw > best.cw * 1.04) best = { cw, rows, cols };
    }
    const cw = Math.max(MINC, Math.floor(best.cw)), { rows, cols } = best, bh = cw * BOXH;
    const wOf = i => cw * (i === box ? BOXB : BOXW);
    const y0 = Math.max(PADY, (Hb - rows * bh - (rows - 1) * GAPY) / 2), slots = [];
    for (let r = 0; r * cols < n; r++) {
      const ids = []; for (let i = r * cols; i < Math.min(n, (r + 1) * cols); i++) ids.push(i);
      let x = (Wb - ids.reduce((t, i) => t + wOf(i), 0) - (ids.length - 1) * GAPX) / 2;
      ids.forEach(i => { slots.push({ x, y: y0 + r * (bh + GAPY), w: wOf(i), h: bh, r }); x += wOf(i) + GAPX; });
    }
    return { cw, slots, n, cols, rows, box };
  }
  // centre of the k-th bell on a cord (k = 0 hangs at the rod; the lowest bell is the one you can take)
  const at = (s, k, cw, box) => ({ x: s.x + s.w / 2, y: s.y + cw * (box ? 1.64 + k * 1.31 : HOOK0 + .684 + k * PITCH) });
  const boxIndex = S => (S.rules && S.rules.box >= 0 ? S.rules.box : -1);

  /* ======================================================================================================
     State kept by the view
     ====================================================================================================== */
  let lastS = null, isDone = () => false, G = null, tipText = '';
  const bells = new Map();     // cup id -> bell {id, c, h, t, i, k, x, y, fx: [...], ...}
  let flightEnd = 0, busyUntil = 0;
  let queue = [], packed = new Set(), sent = new Set(), holding = new Set();
  const deliveries = new Map();  // kind -> {timers, gift} while a box is being packed or flying
  const shelfFx = new Map();     // shelf index -> effects on the whole cord (packing, serve glow, shake)
  const gifts = [];              // gift boxes on screen
  let orders = [];               // order cards on show: {c, born, got, out}
  let moreN = 0;

  // ---- effects on a bell: each is {k, t0, dur, ...}; values are sampled at draw time ----
  function addFx(b, f) { f.t0 = (f.t0 || now()) + (f.delay || 0); b.fx.push(f); dirty(); return f; }
  // A pendulum swing between cords: dip below, glide across, rise into place, settle with a small tilt.
  function swingPath(a, b, cw) {
    const low = Math.max(a.y, b.y) + cw * 1.1, dx = b.x - a.x, sg = Math.sign(dx || 1), pts = [];
    for (let s = 0; s <= 14; s++) {
      const t = s / 14, x = bz(a.x, a.x + dx * .15, b.x - dx * .15, b.x, t), y = bz(a.y, low, low, b.y, t);
      const tilt = -Math.sin(t * Math.PI) * sg * 14 + (t > .85 ? sg * 6 * (1 - t) / .15 : 0);
      pts.push([x - b.x, y - b.y, tilt]);
    }
    return pts;
  }
  const DUR = 820, STAG = 125;
  function samplePath(pts, t) {
    const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i, p = pts[i], q = pts[i + 1];
    return [lerp(p[0], q[0], u), lerp(p[1], q[1], u), lerp(p[2], q[2], u)];
  }
  // the current offset/rotation/scale/alpha of a bell from its running effects
  function fxState(b, t) {
    let dx = 0, dy = 0, rot = 0, sc = 1, a = 1, fly = false, glowA = 0;
    b.fx = b.fx.filter(f => t < f.t0 + f.dur || f.keep);
    for (const f of b.fx) {
      const p = clamp((t - f.t0) / f.dur, 0, 1);
      if (t < f.t0 && !f.back) continue;           // not started and no "fill backwards"
      if (f.k === 'fly') { const e = E.swing(p), v = samplePath(f.pts, e); dx += v[0]; dy += v[1]; rot += v[2]; if (p < 1) fly = true; }
      else if (f.k === 'glide') { const e = E.glide(p); dx += f.dx * (1 - e); dy += f.dy * (1 - e); }
      else if (f.k === 'drop') { const e = E.back(p); dy += -34 * (1 - e); a *= clamp(p * 1.6, 0, 1); }
      else if (f.k === 'ring') { if (t >= f.t0) rot += kf([[0, 0], [.25, f.amp], [.5, -f.amp * .6], [.75, f.amp * .3], [1, 0]], E.out(p)); }
      else if (f.k === 'pop') { sc *= kf([[0, .6], [.6, 1.12], [1, 1]], p); a *= kf([[0, .3], [.6, 1], [1, 1]], p); }
      else if (f.k === 'born') { sc *= lerp(.6, 1, E.out(p)); a *= p; }
      else if (f.k === 'fadein') { a *= p; }
      else if (f.k === 'fade') { a *= 1 - p; if (f.keep && p >= 1) a = 0; }
      else if (f.k === 'glowpulse') { glowA = Math.max(glowA, kf([[0, 0], [.35, 1], [1, 0]], p)); }
      else if (f.k === 'path') { const v = f.fn(p); dx += v[0]; dy += v[1]; rot += v[2] || 0; sc *= v[3] == null ? 1 : v[3]; a *= v[4] == null ? 1 : v[4]; }
    }
    return { dx, dy, rot, sc, a, fly, glowA };
  }

  /* ======================================================================================================
     render(S, {tip, isDone}): sync the view's bells with the game state and start the motion
     ====================================================================================================== */
  let renderMv = 0;
  function render(S, opts) {
    const undoing = lastS === S && S.moves < renderMv;
    lastS = S; isDone = opts.isDone || isDone; renderMv = S.moves;
    const newTip = tr(opts.tip || '');
    if (newTip !== tipText) { tipText = newTip; layoutBoard(); }
    const n = S.sh.length, boxI = boxIndex(S), fresh = !bells.size;
    const t = now();
    // where every bell is drawn right now (with its running motion), before anything moves
    const old = new Map();
    if (!fresh) bells.forEach((b, id) => { const st = fxState(b, t); old.set(id, { x: b.x + st.dx, y: b.y + st.dy }); });
    if (!G || G.n !== n || G.box !== boxI || fresh) G = geom(n, boxI);
    const nw = new Map(); S.sh.forEach((x, i) => x.forEach((o, k) => nw.set(o.id, { i, k, o })));

    // bells that changed cord; within one move they are all one kind, so the first to leave goes deepest
    const groups = {};
    if (!fresh) nw.forEach((v, id) => { const b = bells.get(id); if (b && b.i !== v.i) (groups[b.i + '>' + v.i] = groups[b.i + '>' + v.i] || []).push({ id, from: { i: b.i, k: b.k }, to: v }); });
    const flying = [];
    Object.values(groups).forEach(gr => {
      const leave = gr.slice().sort((p, q) => q.from.k - p.from.k), land = gr.slice().sort((p, q) => p.to.k - q.to.k);
      const bs = leave.map(p => bells.get(p.id)), ps = leave.map(p => old.get(p.id));
      land.forEach((p, k) => { bs[k].id = p.id; bells.set(p.id, bs[k]); old.set(p.id, ps[k]); flying.push({ id: p.id, n: k, to: p.to }); });
    });
    const born = [];
    nw.forEach((v, id) => { if (!bells.has(id)) { bells.set(id, newBell(v.o)); if (!fresh) born.push(id); } });
    // the bell a gold-bell cord took away (S.taken) leaves in two steps (takeAway), not at once
    const tk = S.taken && !undoing && bells.has(S.taken.id) && !nw.has(S.taken.id) ? S.taken : null;
    if (tk) { const tb = bells.get(tk.id); bells.delete(tk.id); takeAway(tb, tk); }
    bells.forEach((b, id) => { if (!nw.has(id)) bells.delete(id); });

    // served kinds; a box packed for a cord that is no longer served (undo) goes back
    const doneKinds = new Set(S.sh.filter(isDone).map(x => Logic.kindOf(x)));
    if (fresh) { buildQueue(S); doneKinds.forEach(c => { packed.add(c); sent.add(c); }); }
    new Set([...packed, ...deliveries.keys()]).forEach(c => { if (!doneKinds.has(c)) { cancelDelivery(c); packed.delete(c); sent.delete(c); } });
    holding.forEach(c => { if (!doneKinds.has(c)) holding.delete(c); });

    // update each bell's place and flags
    nw.forEach((v, id) => {
      const b = bells.get(id), o = v.o;
      b.i = v.i; b.k = v.k; b.c = o.c;
      if (b.h !== o.h) { const was = b.h; b.h = o.h; if (!fresh && was) addFx(b, { k: 'pop', dur: reduce ? 300 : 380 }); }
      b.t = o.t || 0;
    });
    placeAll();
    // locks that just opened drop off
    if (!fresh && S.opened) S.opened.forEach(i => { if (Logic.lockAt(S.sh, S.rules, i) < 0) dropLock(i); });
    born.forEach(id => addFx(bells.get(id), { k: 'born', dur: 320 }));

    // ---- motion ----
    if (fresh) {
      bells.forEach(b => addFx(b, reduce ? { k: 'fadein', dur: 300, delay: b.i * 30, back: true } : { k: 'drop', dur: 520, delay: b.i * 40 + b.k * 70, back: true }));
    } else if (reduce) {
      flying.forEach(({ id, n: k, to }) => {
        const b = bells.get(id); if (!b) return;
        b.fx = []; addFx(b, { k: 'fadein', dur: 220, delay: k * 70, back: true });
        later(() => { ringBell(b); pluck(to.i, to.o.c, 0, (undoing ? .4 : .7) + to.k * .08); }, k * 70 + 120);
        flightEnd = Math.max(flightEnd, t + 240 + k * 70);
      });
    } else {
      const fl = new Set(flying.map(f => f.id));
      flying.forEach(({ id, n: k, to }) => {
        const b = bells.get(id), a = old.get(id);
        b.fx = b.fx.filter(f => f.k === 'ring');
        const f = addFx(b, { k: 'fly', pts: swingPath(a, { x: b.x, y: b.y }, G.cw), dur: DUR, delay: k * STAG, back: true });
        later(() => { ringBell(b, 12); pluck(to.i, to.o.c, 0, (undoing ? .4 : .7) + to.k * .08); }, f.t0 - t + DUR);
        flightEnd = Math.max(flightEnd, t + DUR + k * STAG);
      });
      // anything else that moved (an extra cord, a new layout, an interrupted flight) glides to its new place
      bells.forEach((b, id) => {
        if (fl.has(id) || b.packing) return;
        const a = old.get(id); if (!a) return;
        const dx = a.x - b.x, dy = a.y - b.y;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        b.fx = b.fx.filter(f => f.k === 'ring' || f.k === 'pop');
        const wait = tk && b.i === tk.from ? TAKE_WAIT + 250 : 0;
        addFx(b, { k: 'glide', dx, dy, dur: 380, delay: wait, back: true });
      });
    }
    syncSeals(S, fresh);
    syncThreads(S, fresh);
    if (S.scene !== undefined) setScene(S.scene);
    drawOrdersSync();
    purse(S.coins);
    dirty();
  }
  function newBell(o) { return { id: o.id, c: o.c, h: o.h, t: o.t || 0, i: 0, k: 0, x: 0, y: 0, fx: [], ph: Math.random() * 6.28 }; }
  // put every bell at its resting place for the current geometry
  function placeAll() {
    if (!lastS || !G) return;
    const bi = boxIndex(lastS);
    lastS.sh.forEach((x, i) => x.forEach((o, k) => { const b = bells.get(o.id); if (!b) return; const p = at(G.slots[i], k, G.cw, i === bi); b.x = p.x; b.y = p.y; b.inbox = i === bi; }));
  }
  function ringBell(b, amp = 12) {
    if (!b) return;
    if (reduce) { addFx(b, { k: 'glowpulse', dur: 650 }); return; }
    addFx(b, { k: 'ring', amp, dur: 1100 });
  }

  function resetBoard() {
    timers.forEach(clearTimeout); timers = [];
    deliveries.clear(); bells.clear(); shelfFx.clear(); gifts.length = 0; locks.length = 0;
    seals.clear(); threads.clear();
    queue = []; packed = new Set(); sent = new Set(); holding = new Set(); orders = []; moreN = 0;
    flightEnd = 0; busyUntil = 0; G = null; renderMv = 0; takes.length = 0;
    dirty();
  }
  function shake(i) {
    shookAt = now();
    shelfFx.set(i, Object.assign(shelfFx.get(i) || {}, { shake: now() }));
    const x = lastS && lastS.sh[i], o = x && x[x.length - 1];
    if (o) { if (o.h) cloth(); else pluck(i, o.c, 0, .35); }
    tone(196, .25, .04, [[1, 1], [2.2, .25]], 'triangle', .05);
    dirty();
  }

  /* ======================================================================================================
     Orders: three pre-ordered bell strings at a time; gift boxes
     ====================================================================================================== */
  function buildQueue(S) {
    const kinds = [...new Set(S.sh.flat().map(o => o.c))].filter(c => TEAS[c]).sort((a, b) => a - b);
    const r = Logic.rng(S.L * 977 + 31);
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    queue = kinds;
  }
  const openOrders = () => queue.filter(c => !sent.has(c));
  const onShow = c => openOrders().slice(0, 3).includes(c);
  function drawOrdersSync() {
    const list = openOrders(), show = list.slice(0, 3);
    moreN = list.length - show.length;
    const t = now();
    orders = orders.filter(o => show.includes(o.c) || o.out);
    show.forEach(c => {
      let o = orders.find(x => x.c === c && !x.out);
      if (!o) orders.push(o = { c, born: t });
      else if (!deliveries.has(c)) { o.got = 0; o.out = 0; }
    });
    // keep the on-show order of the queue
    orders.sort((a, b) => (a.out ? 1e9 : show.indexOf(a.c)) - (b.out ? 1e9 : show.indexOf(b.c)));
  }
  function orderRect(c) {
    const live = orders.filter(o => !o.outDone), k = live.findIndex(o => o.c === c);
    const n = live.length, gap = 5, w = L.orders.w, h = L.orders.h, total = n * w + (n - 1) * gap + (moreN > 0 ? gap + L.orders.more : 0);
    const x0 = L.ax + (L.aw - total) / 2;
    if (k < 0) return moreN > 0 ? { x: x0 + n * (w + gap), y: L.orders.y, w: L.orders.more, h } : { x: L.ax + L.aw / 2 - w / 2, y: L.orders.y, w, h };
    return { x: x0 + k * (w + gap), y: L.orders.y, w, h };
  }

  function cancelDelivery(c) {
    const d = deliveries.get(c); if (!d) return;
    d.timers.forEach(clearTimeout);
    const gi = gifts.indexOf(d.gift); if (gi >= 0) gifts.splice(gi, 1);
    bells.forEach(b => { if (b.pk === c) { b.packing = false; b.pk = undefined; b.fx = b.fx.filter(f => f.k !== 'pack'); } });
    if (d.shelf != null) shelfFx.delete(d.shelf);
    deliveries.delete(c);
  }
  // A cord was just finished. Its order card on show: pack it now. Otherwise it rings, then waits on its cord.
  function served(c) {
    const S = lastS; if (!S) return;
    const i = S.sh.findIndex(x => isDone(x) && Logic.kindOf(x) === c); if (i < 0 || deliveries.has(c) || packed.has(c)) return;
    if (S.won) { holding.add(c); return rushAll(); }
    if (onShow(c)) return deliver(c, false);
    holding.add(c);
    const t0 = Math.max(0, flightEnd - now()) + 60;
    later(() => { if (holding.has(c)) chime(S, i, c); }, t0);
  }
  function chime(S, i, c) {
    S.sh[i].map(o => bells.get(o.id)).filter(Boolean).forEach((b, k) => later(() => ringBell(b, 16 - k * 2), k * 110));
    [1, 1.5, 2, 3].forEach((r, k) => voice(c, .1 + k * .14, .8, r / (r > 2 ? 2 : 1)));
    shelfFx.set(i, Object.assign(shelfFx.get(i) || {}, { serve: now() }));
    petalsAt(i);
  }
  function packHeld() {
    const S = lastS; if (!S || !holding.size) return;
    [...holding].forEach(c => {
      if (!onShow(c)) return;
      holding.delete(c);
      if (S.sh.some(x => isDone(x) && Logic.kindOf(x) === c)) deliver(c, true);
    });
  }
  function rushAll() {
    const S = lastS; if (!S || !holding.size) return;
    let k = 0;
    [...holding].forEach(c => {
      holding.delete(c);
      if (S.sh.some(x => isDone(x) && Logic.kindOf(x) === c) && !deliveries.has(c) && !packed.has(c)) deliver(c, false, k++ * 100);
    });
  }
  // the whole delivery: ring, an open box pops up, the string is drawn into it, lid, bow, the box flies to its card
  function deliver(c, rang, rush) {
    const S = lastS; if (!S) return;
    const i = S.sh.findIndex(x => isDone(x) && Logic.kindOf(x) === c); if (i < 0) return;
    const d = { timers: [], gift: null, shelf: i }; deliveries.set(c, d);
    const T = (f, ms) => { const t = setTimeout(() => { f(); dirty(); }, ms); d.timers.push(t); timers.push(t); };
    const fast = rush !== undefined, K = fast ? .5 : 1, t = now();
    const t0 = (rang ? 350 : Math.max(0, flightEnd - t) + 60) + (rush || 0);
    const ofCord = () => S.sh[i].map(o => bells.get(o.id)).filter(Boolean);
    T(() => {
      if (!rang) chime(S, i, c);
      else { ofCord().forEach((b, k) => later(() => ringBell(b, 10 - k * 2), k * 90)); voice(c, 0, .6, 1); }
    }, t0);
    if (!fast) busyUntil = Math.max(busyUntil, t + t0 + 4000);
    const s = G.slots[i], cw = G.cw, bw = cw * 1.3, bh = bw * 230 / 256;
    const bx = s.x + s.w / 2, by = at(s, 3, cw).y + cw * .15;
    if (reduce) {
      const P = t0 + (fast ? 300 : 750);
      T(() => { packed.add(c); sent.add(c); deliveries.delete(c); stampOrder(c); }, P);
      busyUntil = Math.max(busyUntil, t + P + 450);
      return;
    }
    const P = (fast ? 150 : rang ? 200 : 700) + t0;
    const gift = { c, x: bx, y: by, w: bw, h: bh, stage: 'open', t0: 0, board: true };
    d.gift = gift;
    T(() => { gift.t0 = now(); gifts.push(gift); tone(392, .25, .05, [[1, 1], [2, .3]], 'triangle'); }, P);
    const U = 380 * K, D = 760 * K;
    T(() => {
      // the finished string is unhooked as ONE piece and drawn into the box opening
      const ax = bx, ay = by - bh * .3, lift = cw * .16, t1 = now();
      const pack = p => {
        const e = p < .22 ? E.out(p / .22) : 1;
        const ty = p < .22 ? -lift * e : p < .6 ? lerp(-lift, -lift * .4, (p - .22) / .38) : lerp(-lift * .4, 0, (p - .6) / .4);
        const sc = p < .22 ? 1 : p < .6 ? lerp(1, .62, (p - .22) / .38) : p < .92 ? lerp(.62, .12, (p - .6) / .32) : lerp(.12, .08, (p - .92) / .08);
        const a = p < .6 ? 1 : p < .92 ? lerp(1, .9, (p - .6) / .32) : lerp(.9, 0, (p - .92) / .08);
        return { ox: ax, oy: ay, ty, sc, a };
      };
      shelfFx.set(i, Object.assign(shelfFx.get(i) || {}, { pack: { t0: t1, dur: D, fn: pack } }));
      ofCord().forEach(b => { b.pk = c; b.packing = true; });
      noise(.06, .02, 0, 3200); tone(PENTA[c] * 1.5, .15, .03, [[1, 1]], 'sine');
      T(() => { noise(.03, .03, 0, 2600); tone(PENTA[c], .2, .04, [[1, 1], [2, .3]], 'sine'); gift.squash = now(); }, D - 60 * K);
    }, P + U);
    const Lt = P + U + D + 80 * K;
    T(() => { gift.stage = 'lid'; gift.lidT = now(); noise(.05, .04, 0, 1400); tone(330, .12, .05, [[1, 1]], 'triangle'); }, Lt);
    T(() => {
      gift.stage = 'tied'; gift.tieT = now();
      [1, 1.25, 1.5].forEach((r, k) => tone(PENTA[c] * 2 * r, .35, .035, [[1, 1], [2.7, .2]], 'sine', k * .07));
      packed.add(c);
    }, Lt + 220 * K);
    const F = Lt + (220 + 340) * K;
    T(() => {
      // fly from the board to the card (screen coordinates)
      const r1 = orderRect(c), ax = L.board.x + gift.x, ay = L.board.y + gift.y, tx = r1.x + r1.w / 2, ty = r1.y + r1.h / 2;
      gift.board = false; gift.x = ax; gift.y = ay;
      gift.fly = { t0: now(), dur: 700 * K, ax, ay, tx, ty, up: Math.min(ay, ty) - 70, k: Math.min(1, 40 / gift.w) };
      tone(700, .5, .02, [[1, 1]], 'sine'); noise(.4, .015, 0, 3000);
    }, F);
    T(() => {
      const gi = gifts.indexOf(gift); if (gi >= 0) gifts.splice(gi, 1);
      voice(c, 0, .8, 2); buzz('light', 15);
      stampOrder(c, K, () => { sent.add(c); deliveries.delete(c); shelfFx.delete(i); drawOrdersSync(); packHeld(); });
    }, F + 720 * K);
    busyUntil = Math.max(busyUntil, t + F + 720 * K + (fast ? 0 : 450));
  }
  // the order card gets its red "已送出" stamp, then slides away
  function stampOrder(c, K = 1, done) {
    const o = orders.find(x => x.c === c && !x.out);
    if (o) { o.got = now(); later(() => { o.out = now(); }, 650 * K); later(() => { o.outDone = true; orders = orders.filter(x => x !== o); done && done(); }, 1000 * K); }
    else { moreBump = now(); later(() => done && done(), 10); }
    if (!done) later(() => { drawOrdersSync(); packHeld(); }, 1000 * K);
  }
  let moreBump = 0;

  /* ======================================================================================================
     Seals (封条), red threads (连环铃), locks (风铃锁), the gold bell's take (金铃)
     ====================================================================================================== */
  const seals = new Map();    // shelf -> {n, born, open (time it tears)}
  function syncSeals(S, fresh) {
    const t = now();
    S.sh.forEach((x, i) => {
      const n = Logic.sealLeft(S.sh, S.rules, i), s = seals.get(i);
      if (n > 0) { if (!s || s.open) seals.set(i, { n, born: fresh ? 0 : t + Math.max(0, flightEnd - t) }); else if (s.n !== n) { s.n = n; s.bump = t + Math.max(0, flightEnd - t); } }
      else if (s && !s.open) { s.open = t + Math.max(0, flightEnd - t) + 200; later(() => { tone(880, .2, .03, [[1, 1], [2, .3]], 'sine'); noise(.12, .04, 0, 2600); }, s.open - t); later(() => seals.delete(i), s.open - t + 900); }
    });
    seals.forEach((s, i) => { if (i >= S.sh.length) seals.delete(i); });
  }
  const threads = new Map();  // thread number -> {a: id, b: id, snap: time}
  function syncThreads(S, fresh) {
    const ends = {};
    S.sh.forEach(x => x.forEach(o => { if (o.t) (ends[o.t] = ends[o.t] || []).push(o.id); }));
    const t = now(), land = Math.max(0, flightEnd - t);
    Object.keys(ends).forEach(k => { const e = ends[k]; if (e.length === 2) { const th = threads.get(+k); if (!th || th.snap) threads.set(+k, { a: e[0], b: e[1] }); } });
    threads.forEach((th, k) => {
      if (ends[k] || th.snap) return;
      if (fresh) { threads.delete(k); return; }
      th.snap = t + land + 120;
      later(() => { tone(1318.5, .25, .04, [[1, 1], [2.7, .15]], 'sine'); noise(.05, .04, 0, 4200); }, land + 120);
      later(() => threads.delete(k), land + 120 + 700);
    });
  }
  const locks = [];           // falling locks {i, c, t0}
  function dropLock(i) {
    const S = lastS, s = G && G.slots[i]; if (!s) return;
    const c = S.rules && S.rules.lock ? S.rules.lock[i] : -1;
    const t0 = Math.max(now(), flightEnd) + 380;
    locks.push({ i, c, t0 });
    later(() => { tone(1046.5, .12, .05, [[1, 1], [2.4, .3]], 'triangle'); noise(.04, .05, 0, 3000); }, t0 - now());
    later(() => { const k = locks.findIndex(l => l.t0 === t0 && l.i === i); if (k >= 0) locks.splice(k, 1); }, t0 - now() + 1200);
  }
  const TAKE_WAIT = 700;
  const takes = [];           // bells taken by a gold-bell cord {b, t, t0}
  function takeAway(b, tk) {
    const t0 = now();
    b.fx = [];
    const tk0 = { b, tk, t0, x: b.x, y: b.y };
    takes.push(tk0);
    flightEnd = Math.max(flightEnd, t0 + TAKE_WAIT + 900);
    busyUntil = Math.max(busyUntil, t0 + TAKE_WAIT + 1000);
    later(() => { if (G && G.slots[tk.to]) pluck(tk.to, b.c, 0, .7); petalsAt(tk.to); }, TAKE_WAIT + 700);
    later(() => { const k = takes.indexOf(tk0); if (k >= 0) takes.splice(k, 1); }, TAKE_WAIT + 1000);
  }

  /* ======================================================================================================
     Backgrounds: scene 0 is the layered dusk garden (base, wisteria and maple sway, clouds, lake glints, moon);
     scenes 1-10 are one painted picture each. Every scene has its own drifting particles.
     ====================================================================================================== */
  let sceneNow = 0, sceneFade = 0, scenePrev = 0;
  function setScene(n) {
    n = SCENES[n] ? +n : 0; if (n === sceneNow) return;
    scenePrev = sceneNow; sceneNow = n; sceneFade = now(); FX = SCENES[n].fx; respawn();
    if (n) img(SCN + 'scene-' + n);
  }
  // the picture covers the screen at 2:3, centred
  function skyRect() { const w = Math.max(W, H * 2 / 3), h = w * 1.5; return { x: (W - w) / 2, y: (H - h) / 2, w, h }; }
  function drawSky(t) {
    const r = skyRect(), sec = t / 1000;
    const drawScene = (n, a) => {
      if (n === 0) {
        if (!pic(CH + 'bg-base', r.x, r.y, r.w, r.h, a)) { g.fillStyle = '#8f86c8'; g.fillRect(0, 0, W, H); }
        if (reduce) { pic(CH + 'bg-wisteria', r.x, r.y + r.h * .075, r.w * .411, r.w * .411 * 353 / 296, a); pic(CH + 'bg-maple', r.x + r.w * .732, r.y + r.h * .144, r.w * .268, r.w * .268 * 520 / 193, a); return; }
        // moon glow
        const mx = r.x + r.w * .782, my = r.y + r.h * .141, mr = r.w * .09 * (1 + .25 * E.sine((sec / 5) % 2 > 1 ? 2 - (sec / 5) % 2 : (sec / 5) % 2));
        glow(mx, my, mr * 1.2, '#fff6dc', .5 * a);
        // clouds drift
        [[.21, .42, .042, 110, -40, .75], [.38, .30, .042, 140, -100, .55], [.53, .50, .034, 95, -10, .6]].forEach(([ty, w, h, dur, del, op]) => {
          const p = (((sec - del) / dur) % 1 + 1) % 1, cx = r.x + r.w * (-.45 + p * 3.6 * .42 / w * w) + r.w * w / 2, cy = r.y + r.h * ty + r.h * h / 2;
          const x0 = r.x - r.w * .45 + p * (r.w * 1.9);
          const gr = g.createRadialGradient(x0 + r.w * w / 2, cy, 0, x0 + r.w * w / 2, cy, r.w * w / 2);
          gr.addColorStop(0, '#ffe9f4c0'); gr.addColorStop(.55, '#ffd6e866'); gr.addColorStop(1, '#ffd6e800');
          g.save(); g.globalAlpha = op * a; g.translate(x0 + r.w * w / 2, cy); g.scale(1, (r.h * h) / (r.w * w)); g.translate(-(x0 + r.w * w / 2), -cy);
          g.fillStyle = gr; g.beginPath(); g.arc(x0 + r.w * w / 2, cy, r.w * w / 2, 0, 6.2832); g.fill(); g.restore();
          void cx;
        });
        // lake glints
        const ly = r.y + r.h * .738, lh = r.h * .062, sh = (sec / 7) % 1, br = .35 + .5 * E.sine(((sec / 3.2) % 2 > 1 ? 2 - (sec / 3.2) % 2 : (sec / 3.2) % 2));
        g.save(); g.globalAlpha = .7 * br * a; g.globalCompositeOperation = 'lighter'; g.fillStyle = '#fff6e6';
        for (let row = 0; row < 3; row++) for (let x = -46; x < r.w + 46; x += 46) {
          const gx = r.x + x + (row % 2 ? -sh * 49 : sh * 46) + row * 21, gy = ly + lh * (.3 + row * .2);
          g.globalAlpha = (.25 + .25 * Math.sin(gx * .05 + row)) * br * a; g.fillRect(gx, gy, 7, 1.2);
        }
        g.restore();
        // foliage sways from where its branch enters the picture
        const sw = (period, delay) => { const u = (((sec + delay) / period) % 2 + 2) % 2; return E.sine(u > 1 ? 2 - u : u); };
        g.save(); const wx0 = r.x, wy0 = r.y + r.h * .075, ww = r.w * .411, wh = ww * 353 / 296;
        g.translate(wx0, wy0 + wh * .15); g.rotate((lerp(-1.1, 1.5, sw(6.5, 0))) * Math.PI / 180); g.translate(-wx0, -(wy0 + wh * .15));
        pic(CH + 'bg-wisteria', wx0, wy0, ww, wh, a); g.restore();
        g.save(); const mw = r.w * .268, mh = mw * 520 / 193, mx0 = r.x + r.w * .732, my0 = r.y + r.h * .144;
        g.translate(mx0 + mw, my0 + mh * .45); g.rotate((lerp(1.2, -1.4, sw(7.8, 3))) * Math.PI / 180); g.translate(-(mx0 + mw), -(my0 + mh * .45));
        pic(CH + 'bg-maple', mx0, my0, mw, mh, a); g.restore();
      } else if (!pic(SCN + 'scene-' + n, r.x, r.y, r.w, r.h, a)) drawScene(0, a);
    };
    const fp = sceneFade ? clamp((t - sceneFade) / 900, 0, 1) : 1;
    if (fp < 1) drawScene(scenePrev, 1);
    drawScene(sceneNow, fp < 1 ? fp : 1);
    // the dusk wash at the top and bottom
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1b1430b0'); gr.addColorStop(.17, '#1b143000'); gr.addColorStop(.74, '#00000000'); gr.addColorStop(1, '#24162ca0');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  // ---- drifting particles (petals, fireflies, leaves, snow, fluff, sparks, embers) ----
  let FX = 'dusk';
  const P = [], R = Math.random;
  const COUNT = { dusk: 16, peach: 20, firefly: 22, maple: 14, snow: 46, lantern: 26, gold: 20, peony: 16, ginkgo: 14, catkin: 26, ember: 22 };
  function spawn(p, first) {
    const y0 = first ? R() * H : -20 - R() * 60;
    if (FX === 'firefly') return Object.assign(p, { k: 'glow', x: R() * W, y: H * (.3 + R() * .7), vx: (R() - .5) * 14, vy: (R() - .5) * 10, ph: R() * 6.3, sp: .6 + R() * 1.4, s: 1.6 + R() * 1.6, col: R() < .7 ? '#e8ff8a' : '#fff2a0', a: 1, life: 6 + R() * 8 });
    if (FX === 'lantern') return Object.assign(p, { k: 'glow', x: R() * W, y: first ? R() * H : H + 20 + R() * 40, vx: 0, vy: -(10 + R() * 18), ph: R() * 6.3, sp: .5 + R(), s: 1.3 + R() * 2, col: R() < .6 ? '#ffc56a' : '#ff8a4a', a: 1, life: 99 });
    if (FX === 'ember') return Object.assign(p, { k: 'glow', x: W * (.1 + R() * .9), y: first ? R() * H : H + 20 + R() * 40, vx: (R() - .3) * 8, vy: -(14 + R() * 22), ph: R() * 6.3, sp: .8 + R() * 1.4, s: .8 + R() * 1.3, col: ['#ffb04a', '#ff7a3a', '#ffd27a'][R() * 3 | 0], a: 1, life: 99 });
    if (FX === 'gold') return Object.assign(p, { k: 'glow', x: R() * W, y: first ? R() * H : H + 20, vx: (R() - .5) * 6, vy: -(3 + R() * 6), ph: R() * 6.3, sp: .3 + R() * .6, s: 1 + R() * 1.6, col: R() < .6 ? '#ffe6a0' : '#fff6d8', a: 1, life: 99 });
    if (FX === 'catkin') return Object.assign(p, { k: 'flake', x: R() * W, y: y0, vy: 5 + R() * 9, ph: R() * 6.3, sp: .3 + R() * .6, s: 1.4 + R() * 1.6, col: '#fffaf0', a: .45 + R() * .4, w: 1.6 });
    if (FX === 'snow') return Object.assign(p, { k: 'flake', x: R() * W, y: y0, vy: 12 + R() * 22, ph: R() * 6.3, sp: .4 + R() * .8, s: 1.2 + R() * 2.4, col: '#ffffff', a: .5 + R() * .45 });
    if (FX === 'ginkgo') return Object.assign(p, { k: 'fan', x: W * (R() * 1.1 - .05), y: y0, vy: 16 + R() * 18, ph: R() * 6.3, sp: .8 + R() * 1.2, rot: R() * 6.3, vr: (R() - .5) * 2.4, s: 5 + R() * 2.6, col: ['#f4c542', '#f7d863', '#e8a92c'][R() * 3 | 0], a: .65 + R() * .3 });
    const maple = FX === 'maple' || (FX === 'dusk' && R() < .35);
    const col = FX === 'peach' ? ['#ffc4d6', '#ffb0c8', '#fff0f4'][R() * 3 | 0]
      : FX === 'peony' ? ['#ff9fbd', '#ffc2d4', '#fff4f7', '#f784a8'][R() * 4 | 0]
      : FX === 'maple' ? ['#e8502e', '#f08a3a', '#f2b33c', '#c8372a'][R() * 4 | 0]
      : maple ? PETALS[2 + (R() * 2 | 0)] : PETALS[R() < .5 ? 0 : 1];
    return Object.assign(p, { k: maple ? 'leaf' : 'petal', x: FX === 'dusk' ? (maple ? W * (.7 + R() * .35) : W * (R() * .45 - .05)) : W * (R() * 1.1 - .05), y: y0, vy: 14 + R() * 20, ph: R() * 6.3, sp: .8 + R() * 1.2, rot: R() * 6.3, vr: (R() - .5) * 2, s: (maple ? 5 : 3.2) + R() * 2.4, col, a: .55 + R() * .35 });
  }
  function respawn() { P.length = 0; if (!reduce) for (let k = 0; k < COUNT[FX]; k++) P.push(spawn({}, true)); }
  respawn();
  const burst = [];   // petals from a finished cord
  function petalsAt(i) {
    if (reduce || !G || !G.slots[i]) return;
    const s = G.slots[i], x = L.board.x + s.x + s.w / 2, y = L.board.y + s.y + s.h * .5;
    for (let k = 0; k < 10; k++) burst.push({ x: x + (R() - .5) * s.w, y: y + (R() - .5) * s.h * .6, vx: (R() - .5) * 60, vy: -40 - R() * 60, rot: R() * 6.3, vr: (R() - .5) * 6, s: 2.5 + R() * 2.5, col: PETALS[R() * 5 | 0], life: 1.4 + R() * .6, a: 1 });
  }
  function drawParticles(dt, sec) {
    const wind = Math.sin(sec * .23) * 14 + Math.sin(sec * .71) * 8;
    const leaf = s => { g.beginPath(); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 5; g.lineTo(Math.cos(a) * s, Math.sin(a) * s); g.lineTo(Math.cos(a + .63) * s * .45, Math.sin(a + .63) * s * .45); } g.closePath(); g.fill(); };
    for (const p of P) {
      if (p.k === 'glow') {
        p.x += (p.vx + Math.sin(p.ph + sec * p.sp) * 12) * dt; p.y += (p.vy + Math.cos(p.ph + sec * p.sp * .8) * 6) * dt; p.life -= dt;
        if (p.life < 0 || p.y < -30 || p.y > H + 60 || p.x < -30 || p.x > W + 30) spawn(p);
        const blink = FX === 'firefly' ? Math.max(0, Math.sin(p.ph + sec * p.sp * 2.2)) : FX === 'gold' ? .4 + .35 * Math.sin(p.ph + sec * p.sp * 2) : .65 + .35 * Math.sin(p.ph + sec * 7);
        g.globalCompositeOperation = 'lighter';
        const r = p.s * 5, gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        gr.addColorStop(0, p.col); gr.addColorStop(.25, p.col + '88'); gr.addColorStop(1, p.col + '00');
        g.globalAlpha = blink; g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 6.2832); g.fill();
        g.globalCompositeOperation = 'source-over'; continue;
      }
      if (p.k === 'flake') {
        p.x += (wind * (p.w || .6) + Math.sin(p.ph + sec * p.sp) * 10) * dt; p.y += p.vy * dt;
        if (p.y > H + 10 || p.x < -20 || p.x > W + 20) spawn(p);
        g.globalAlpha = p.a; g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 6.2832); g.fill(); continue;
      }
      p.x += (wind + Math.sin(p.ph + sec * p.sp) * 16) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > H + 20 || p.x < -40 || p.x > W + 40) spawn(p);
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = p.a; g.fillStyle = p.col;
      if (p.k === 'leaf') leaf(p.s);
      else if (p.k === 'fan') { g.beginPath(); g.moveTo(0, p.s * .7); g.arc(0, p.s * .7, p.s * 1.25, -2.4, -.74); g.closePath(); g.fill(); }
      else { g.beginPath(); g.ellipse(0, 0, p.s, p.s * .62, 0, 0, 6.2832); g.fill(); }
      g.restore();
    }
    g.globalAlpha = 1;
  }
  function drawBurst(dt) {
    for (let k = burst.length - 1; k >= 0; k--) {
      const p = burst[k]; p.life -= dt; if (p.life <= 0) { burst.splice(k, 1); continue; }
      p.vy += 90 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.globalAlpha = Math.min(1, p.life); g.fillStyle = p.col;
      g.beginPath(); g.ellipse(0, 0, p.s, p.s * .62, 0, 0, 6.2832); g.fill(); g.restore();
    }
  }

  /* ======================================================================================================
     Drawing: the board
     ====================================================================================================== */
  const HIT = [];   // this frame's tap targets, top-most last: {x, y, w, h, fn, modal}
  let clipR = null;   // while drawing inside a scrolling area, tap targets are cut to it
  const hit = (r, fn, extra) => {
    let x = r.x, y = r.y, w = r.w, h = r.h;
    if (clipR) { const x2 = Math.min(x + w, clipR.x + clipR.w), y2 = Math.min(y + h, clipR.y + clipR.h); x = Math.max(x, clipR.x); y = Math.max(y, clipR.y); w = x2 - x; h = y2 - y; if (w <= 0 || h <= 0) return; }
    HIT.push(Object.assign({ x, y, w, h, fn }, extra || {}));
  };
  let pressed = null;   // the target under the finger (drawn pressed)
  const isPressed = id => pressed && pressed.id === id;

  function drawBoard(t) {
    const S = lastS; if (!S || !G) return;
    const B = L.board, cw = G.cw, sec = t / 1000, bi = boxIndex(S);
    g.save(); g.translate(B.x, B.y);
    // rods: one per row, plain middle stretched, caps at their own width (rod.webp 192x64, caps 91 and 94)
    const rows = {};
    G.slots.forEach((s, i) => { if (i === bi) return; const r = rows[s.r] || (rows[s.r] = { l: 1e9, r: -1e9, y: s.y }); r.l = Math.min(r.l, s.x); r.r = Math.max(r.r, s.x + s.w); });
    Object.values(rows).forEach(r => {
      g.save(); g.shadowColor = '#1b143088'; g.shadowBlur = 5; g.shadowOffsetY = 4;
      slice3(UI + 'rod', r.l - cw * .25, r.y - cw * .236, r.r - r.l + cw * .5, cw * .42, 91, 94);
      g.restore();
    });
    const lift = S.sel >= 0 && S.sh[S.sel] && S.sh[S.sel].length ? Logic.liftLen(S.sh[S.sel]) : 0;
    const gt = S.sel >= 0 && !S.won && Logic.goldTakes ? Logic.goldTakes(S.sh, S.sel, S.rules) : [];
    const gtJ = new Set(gt.map(x => x.j)), gtId = new Set(gt.map(x => x.id));
    const busy = S.sh.reduce((n, x) => n + x.length, 0) > 36;
    const onTop = [];   // bells drawn on top (flying, held, taken)
    S.sh.forEach((x, i) => {
      const s = G.slots[i]; if (!s) return;
      const d = isDone(x), c = d ? Logic.kindOf(x) : -1, gone = d && packed.has(c) && !deliveries.has(c);
      const only = Logic.onlyAt(S.rules, i), sl = Logic.sealLeft(S.sh, S.rules, i), bx = i === bi;
      const lk = Logic.lockAt ? Logic.lockAt(S.sh, S.rules, i) : -1;
      const sf = shelfFx.get(i) || {};
      g.save();
      // shake: a quick sideways wobble
      if (sf.shake && t - sf.shake < 400) { const p = (t - sf.shake) / 400; g.translate(Math.sin(p * Math.PI * 6) * (1 - p) * cw * .12, 0); }
      // packing: the cord shrinks into the gift box opening
      let packA = 1;
      if (sf.pack) {
        const p = clamp((t - sf.pack.t0) / sf.pack.dur, 0, 1), v = sf.pack.fn(p);
        g.translate(v.ox, v.oy + v.ty); g.scale(v.sc, v.sc); g.translate(-v.ox, -v.oy); packA = v.a;
        if (p >= 1) packA = 0;
      }
      g.globalAlpha = packA;
      const hintOn = S.hm && (S.hm[0] === i || S.hm[1] === i) || gtJ.has(i);
      if (hintOn) {
        const p = (sec % 1), a = Math.sin(p * Math.PI);
        rr(s.x, s.y - cw * .15, s.w, s.h + cw * .2, 10); g.fillStyle = `rgba(255,217,138,${.18 * a})`; g.fill();
        g.lineWidth = 2; g.strokeStyle = `rgba(255,217,138,${.67 * a})`; g.stroke();
      } else if (i === S.sel) { rr(s.x, s.y - cw * .15, s.w, s.h + cw * .2, 10); g.fillStyle = 'rgba(255,246,216,.07)'; g.fill(); }
      if (isPressed('shelf' + i)) { rr(s.x, s.y - cw * .15, s.w, s.h + cw * .2, 10); g.fillStyle = 'rgba(255,255,255,.06)'; g.fill(); }
      const cx = s.x + s.w / 2;
      if (bx) {
        // the small box (box.webp) hangs on its own, swaying a little
        const bw = cw * 1.5375, bh = bw * 728 / 246, rot = Math.sin(sec / 6 * Math.PI) * .6 * Math.PI / 180;
        g.save(); g.translate(cx, s.y - cw * .12); g.rotate(rot);
        if (i === S.sel) { g.shadowColor = '#ffd24a'; g.shadowBlur = 8; }
        else { g.shadowColor = '#1b143066'; g.shadowBlur = 4; g.shadowOffsetY = 3; }
        pic(UI + 'box', -bw / 2, 0, bw, bh); g.restore();
      } else if (!gone) {
        // the cord
        const lit = d || i === S.sel, cwid = Math.max(2, cw * .055), serveA = sf.serve ? Math.max(0, 1 - (t - sf.serve) / 1200) : 0;
        if (lit || serveA) { g.save(); g.shadowColor = d ? '#ffd27a' : '#ffe7a8'; g.shadowBlur = d ? 12 + serveA * 14 : 8; }
        g.fillStyle = cordPattern(); g.fillRect(cx - cwid / 2, s.y + cw * .3, cwid, s.h - cw * .7);
        if (lit || serveA) { if (lit) { g.globalAlpha = packA * .25; g.fillStyle = '#fff6d8'; g.fillRect(cx - cwid / 2, s.y + cw * .3, cwid, s.h - cw * .7); g.globalAlpha = packA; } g.restore(); }
        // the knot at the rod
        const kh = cw * .5, kw = kh * 76 / 160;
        g.save(); g.shadowColor = d ? '#ffd27a' : '#1b143066'; g.shadowBlur = d ? 4 : 2; g.shadowOffsetY = d ? 0 : 2;
        pic(UI + 'knot', cx - kw / 2, s.y - cw * .12, kw, kh); g.restore();
        // hooks, one per place on the cord
        const hh = cw * .26, hw = hh * 45 / 80;
        const hk = only >= 0 ? tinted(UI + 'hook', 'rgba(110,210,160,.55)') : lk >= 0 ? tinted(UI + 'hook', 'rgba(150,110,50,.35)') : UI + 'hook';
        for (let k = 0; k < Logic.CAP; k++) {
          const hy = s.y + cw * (HOOK0 + k * PITCH);
          g.save(); if (d || i === S.sel) { g.shadowColor = d ? '#ffd27a' : '#fff2c0'; g.shadowBlur = 3; } else { g.shadowColor = '#1b143088'; g.shadowBlur = 1.5; g.shadowOffsetY = 1; }
          pic(hk, cx - hw / 2, hy, hw, hh); g.restore();
        }
        // the tassel at the foot (hidden under a hook's tag or a lock)
        if (only < 0 && lk < 0) {
          const th = cw * .42, tw = th * 83 / 150, rot = busy ? 0 : Math.sin((sec / 3 + i * .133) * Math.PI) * 6 * Math.PI / 180;
          g.save(); g.translate(cx, s.y + s.h - cw * .02 - th); g.rotate(rot); g.shadowColor = d ? '#ffd27a' : '#1b143066'; g.shadowBlur = d ? 5 : 2; g.shadowOffsetY = d ? 0 : 2;
          pic(UI + 'tassel', -tw / 2, 0, tw, th); g.restore();
        }
        // 专用挂钩: a little jade tag with the one bell kind it takes
        if (only >= 0) {
          const tw = cw * .72, ty = s.y + s.h + cw * .14 - tw, rot = busy ? 0 : Math.sin((sec / 3.4 + i * .2) * Math.PI) * 5 * Math.PI / 180;
          g.save(); g.translate(cx, ty - cw * .12); g.rotate(rot);
          g.fillStyle = '#7cc9a2'; g.fillRect(-Math.max(.75, cw * .02), 0, Math.max(1.5, cw * .04), cw * .12);
          g.beginPath(); g.arc(0, cw * .12 + tw / 2, tw / 2, 0, 6.2832); g.fillStyle = '#f2fbf5'; g.fill(); g.lineWidth = Math.max(1.5, cw * .05); g.strokeStyle = '#7cc9a2'; g.stroke();
          pic(bellKey(only, 0), -tw * .42, cw * .12 + tw * .08, tw * .84, tw * .84); g.restore();
        }
      }
      // the paper tag of a string that was sent
      if (gone && !bx) {
        const tw = cw * .7, th = tw * 256 / 122, rot = busy ? 0 : Math.sin((sec / 3.4 + i * .3) * Math.PI) * 6 * Math.PI / 180;
        g.save(); g.translate(cx, s.y - cw * .08); g.rotate(rot); pic(CH + 'tag', -tw / 2, 0, tw, th);
        g.strokeStyle = '#c8372a'; g.lineWidth = Math.max(1.5, tw * .1); g.lineCap = 'round'; g.lineJoin = 'round';
        const q = tw * .56, ox = -q / 2, oy = th * .46;
        g.beginPath(); g.moveTo(ox + q * .18, oy + q * .52); g.lineTo(ox + q * .42, oy + q * .75); g.lineTo(ox + q * .82, oy + q * .25); g.stroke();
        g.restore();
      }
      // bells of this cord (a string that was sent is in its gift box: only the paper tag stays)
      const n = x.length;
      if (!gone) x.forEach((o, k) => {
        const b = bells.get(o.id); if (!b) return;
        const st = fxState(b, t);
        const held = i === S.sel && k >= n - lift;
        const item = { b, st, held, lit: d, sealed: !!sl, take: gtId.has(o.id), still: busy && k < n - 1, k, packA };
        if (st.fly || held) onTop.push(item); else drawBell(item, sec);
      });
      // 风铃锁: a brass lock at the foot of the cord showing the bell kind that opens it
      if (lk >= 0 && !gone) drawLock(cx, s.y + s.h - cw * .63, cw, lk, sec, i);
      // the hinted landing place
      const to = S.hm && S.hm[0] === i && S.hm[1] === i && S.sel >= 0 && S.sel !== i && n < Logic.capOf(S.rules, i);
      if (to) {
        const p = at(s, n, cw, bx), r = cw * (bx ? .35 : .43) * (1 + .08 * Math.sin(sec * 2 * Math.PI));
        g.save(); g.setLineDash([cw * .12, cw * .08]); g.lineDashOffset = -sec * cw * .4; g.lineWidth = Math.max(1.5, cw * .05); g.strokeStyle = '#ffd24a';
        g.beginPath(); g.arc(p.x, p.y, r, 0, 6.2832); g.stroke(); g.setLineDash([]); glow(p.x, p.y, r * 1.2, '#ffd24a', .35); g.restore();
      }
      // 封条
      const se = seals.get(i); if (se) drawSeal(s, cw, se, t);
      g.restore();
      // hit target: the whole cord
      hit({ x: B.x + s.x, y: B.y + s.y - cw * .2, w: s.w, h: s.h + cw * .3 }, () => { if (IN && IN.tap) IN.tap(i); }, { id: 'shelf' + i });
    });
    // red threads between tied bells
    drawThreads(t);
    // locks falling off
    locks.forEach(l => {
      const s = G.slots[l.i]; if (!s) return;
      const p = clamp((t - l.t0) / 1100, 0, 1); if (t < l.t0) { drawLock(s.x + s.w / 2, s.y + s.h - cw * .63, cw, l.c, sec, l.i); return; }
      const jig = p < .15 ? Math.sin(p / .15 * Math.PI * 3) * 8 : 0;
      g.save(); g.globalAlpha = 1 - E.in(p);
      g.translate(0, E.in(Math.max(0, p - .15) / .85) * cw * 3); drawLock(s.x + s.w / 2, s.y + s.h - cw * .63, cw, l.c, sec, l.i, jig + p * 25); g.restore();
    });
    // bells on top: held and flying
    onTop.sort((a, b) => (a.st.fly ? 1 : 0) - (b.st.fly ? 1 : 0));
    onTop.forEach(it => drawBell(it, sec));
    // the bell a gold-bell cord takes away: it stays lit, then flies into its cord and fades
    takes.forEach(tk => {
      const p = (t - tk.t0 - TAKE_WAIT) / 900, s = G.slots[tk.tk.to];
      let x = tk.x, y = tk.y, a = 1, sc = 1, rot = 0;
      if (p > 0 && s) {
        const e = E.swing(clamp(p, 0, 1)), dst = at(s, 1.5, cw, false), pts = tk.pts || (tk.pts = swingPath({ x: tk.x, y: tk.y }, dst, cw));
        const v = samplePath(pts, e); x = dst.x + v[0]; y = dst.y + v[1]; rot = v[2];
        if (p > .75) { a = 1 - (p - .75) / .25; sc = 1 - (p - .75) * .8; }
      }
      drawBell({ b: tk.tk && { c: tk.b.c, h: 0, t: 0, x, y, inbox: false, ph: tk.b.ph }, st: { dx: 0, dy: 0, rot, sc, a: clamp(a, 0, 1), fly: true, glowA: 0 }, held: false, lit: true, take: true, taken: p <= 0, k: 0, packA: 1 }, sec);
    });
    // gift boxes on the board
    gifts.forEach(gf => { if (gf.board) drawGift(gf, t); });
    g.restore();
  }
  function drawBell(it, sec) {
    const { b, st } = it, cw = G.cw;
    let size = cw * (b.inbox ? .8 : 1);
    const x = b.x + st.dx, y = b.y + st.dy;
    const v = it.held || it.taken ? 'lift' : it.lit ? 'lit' : it.sealed ? 'seal' : '';
    const sp = bellSprite(b.c, b.h, size, v); if (!sp) return;
    // sway around the ring at the top
    const sway = it.held || it.still || st.fly || reduce ? 0 : Math.sin(sec / 3.6 * Math.PI + (it.k || 0) * -.45 * Math.PI / 1.8 + (b.ph || 0) * 0) * 2.2;
    const rot = (sway + st.rot) * Math.PI / 180;
    const a = st.a * (it.packA == null ? 1 : it.packA);
    if (a <= 0) return;
    g.save(); g.globalAlpha = a;
    const oy = y - size / 2 + size * .04;   // pivot: 4% from the top
    g.translate(x, oy); g.rotate(rot); if (st.sc !== 1) g.scale(st.sc, st.sc);
    if (it.held || it.taken) glow(0, size / 2 - size * .04, size * .72, '#ffd24a', .9);
    if (st.glowA) glow(0, size / 2, size * .8, '#ffe6a0', st.glowA);
    g.drawImage(sp.cv, -size / 2 - sp.pad, -size * .04 - sp.pad, size + sp.pad * 2, size + sp.pad * 2);
    // a red knot where a thread is tied
    if (b.t) {
      const r = cw * .12, ky = size * .44 - size * .04;
      g.fillStyle = '#c8261c'; g.beginPath(); g.arc(0, ky, r, 0, 6.2832); g.fill();
      g.strokeStyle = '#c8261c'; g.lineWidth = Math.max(1.2, r * .5); g.lineCap = 'round';
      g.beginPath(); g.moveTo(-r * .3, ky + r * .6); g.lineTo(-r * .7, ky + r * 1.8); g.moveTo(r * .3, ky + r * .6); g.lineTo(r * .7, ky + r * 1.8); g.stroke();
    }
    // the gold bell's 百搭 badge
    if (isGold(b.c)) {
      const fs = Math.max(8, cw * .24), bw2 = fs * 2.3, bh2 = fs * 1.3, bxp = size * .5 - bw2 * .85, byp = size * .96 - bh2;
      rr(bxp, byp - size * .04, bw2, bh2, bh2 / 2); g.fillStyle = '#d6402f'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#fff3dc'; g.stroke();
      txt('百搭', bxp + bw2 / 2, byp - size * .04 + bh2 / 2 + .5, { size: fs * .85, color: '#fff8e8' });
    }
    // 收: this bell would be (or is being) taken away with the gold bell
    if (it.take) {
      const r = cw * .22 * (1 + .08 * Math.sin(sec * 2 * Math.PI)), px = size * .5 + size * .02, py = -size * .04 + r * .6;
      g.beginPath(); g.arc(px, py, r, 0, 6.2832); g.fillStyle = '#d6402f'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#fff3dc'; g.stroke();
      txt('收', px, py + .5, { size: r * 1.15, color: '#fff8e8' });
    }
    g.restore();
  }
  function drawLock(cx, top, cw, c, sec, i, extraRot = 0) {
    const w = cw * 1.12, h = w * 176 / 240, rot = (Math.sin((sec / 3 + i * .133) * Math.PI) * 4 + extraRot) * Math.PI / 180;
    g.save(); g.translate(cx, top - cw * .14); g.rotate(rot);
    g.fillStyle = '#b58a2a'; g.fillRect(-Math.max(.75, cw * .025), 0, Math.max(1.5, cw * .05), cw * .14);
    g.translate(0, cw * .14);
    g.shadowColor = '#1b143066'; g.shadowBlur = 3; g.shadowOffsetY = 2; pic(UI + 'lock', -w / 2, 0, w, h);
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
    // the round window shows the bell kind that opens it
    const wx = w * (.4975 - .5), wy = h * .659, wr = w * .17;
    g.beginPath(); g.arc(wx, wy, wr, 0, 6.2832); g.fillStyle = '#fff6e4'; g.fill(); g.lineWidth = Math.max(1, cw * .03); g.strokeStyle = '#c9952e'; g.stroke();
    if (c >= 0) pic(bellKey(c, 0), wx - wr * .82, wy - wr * .82, wr * 1.64, wr * 1.64);
    g.restore();
  }
  function drawSeal(s, cw, se, t) {
    const cx = s.x + s.w / 2, top = s.y + cw * .35, h = s.h - cw * .9;
    let a = se.born && t < se.born ? 0 : se.born ? clamp((t - se.born) / 300, 0, 1) : 1;
    let tear = 0; if (se.open) { tear = clamp((t - se.open) / 700, 0, 1); a *= 1 - tear; }
    if (a <= 0) return;
    g.save(); g.globalAlpha *= a;
    // two crossed strips of rice paper
    const sw = s.w * .5, len = Math.hypot(s.w * .9, h * .55);
    [[-1, 0], [1, 1]].forEach(([dir, k]) => {
      g.save(); g.translate(cx + (tear ? dir * tear * s.w * .4 : 0), top + h * .5 + (tear ? tear * cw : 0)); g.rotate(dir * Math.atan2(h * .55, s.w * .9) * .9 + (tear ? dir * tear * .4 : 0));
      g.fillStyle = '#f6ecd6ee'; g.shadowColor = '#1b143044'; g.shadowBlur = 2; g.fillRect(-len / 2, -sw * .18, len, sw * .36);
      g.shadowBlur = 0; g.strokeStyle = '#d9c29a'; g.lineWidth = .8; g.strokeRect(-len / 2, -sw * .18, len, sw * .36);
      g.restore(); void k;
    });
    // the red stamp: how many cords are still to serve
    const bump = se.bump && t > se.bump ? Math.max(0, 1 - (t - se.bump) / 400) : 0;
    const r = Math.min(s.w * .42, cw * .5) * (1 + bump * .25);
    g.translate(cx, top + h * .5);
    g.rotate(-.12); rr(-r, -r, r * 2, r * 2, r * .25); g.fillStyle = '#c8372a'; g.fill(); g.lineWidth = Math.max(1, r * .08); g.strokeStyle = '#fff3dc'; g.stroke();
    txt(String(se.n), 0, 1, { size: r * 1.3, font: NUM, weight: 600, color: '#fff3dc' });
    g.restore();
  }
  function drawThreads(t) {
    if (!threads.size) return;
    const cw = G.cw;
    threads.forEach(th => {
      const A = bells.get(th.a), B2 = bells.get(th.b); if (!A || !B2) return;
      const sa = fxState(A, t), sb = fxState(B2, t);
      const p = { x: A.x + sa.dx, y: A.y + sa.dy + cw * .4 }, q = { x: B2.x + sb.dx, y: B2.y + sb.dy + cw * .4 };
      let a = 1, cut = 0; if (th.snap && t > th.snap) { cut = clamp((t - th.snap) / 700, 0, 1); a = 1 - cut; }
      g.save(); g.globalAlpha = a * .95; g.strokeStyle = '#c8261c'; g.lineWidth = Math.max(1.5, cw * .055); g.lineCap = 'round';
      const sag = Math.min(cw * 2.2, Math.abs(q.x - p.x) * .25 + cw * .6), my = Math.max(p.y, q.y) + sag;
      if (!cut) { g.beginPath(); g.moveTo(p.x, p.y); g.bezierCurveTo(p.x, my, q.x, my, q.x, q.y); g.stroke(); }
      else {
        // the thread snaps in the middle and both halves drop
        const mx = (p.x + q.x) / 2, dy = cut * cw * 1.5;
        g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo(p.x, my + dy, lerp(p.x, mx, .8), my + dy); g.stroke();
        g.beginPath(); g.moveTo(q.x, q.y); g.quadraticCurveTo(q.x, my + dy, lerp(q.x, mx, .8), my + dy); g.stroke();
      }
      g.restore();
    });
  }
  // gift box: open box, then the lid drops on, then the bow; on the board or flying to its card (screen coords)
  function drawGift(gf, t) {
    let x = gf.x, y = gf.y, w = gf.w, h = gf.h, rot = 0, sc = 1, a = 1;
    const pop = gf.t0 ? clamp((t - gf.t0) / 360, 0, 1) : 0;
    if (pop < 1) { sc = kf([[0, .2], [.7, 1.08], [1, 1]], pop); a = kf([[0, 0], [.7, 1], [1, 1]], pop); }
    let sx = 1, sy = 1;
    if (gf.squash && t - gf.squash < 180) { const p = (t - gf.squash) / 180; sx = kf([[0, 1], [.5, 1.06], [1, 1]], p); sy = kf([[0, 1], [.5, .93], [1, 1]], p); }
    if (gf.tieT && t - gf.tieT < 320) { sc *= kf([[0, 1], [.5, 1.15], [1, 1]], (t - gf.tieT) / 320); }
    if (gf.fly) {
      const f = gf.fly, p = clamp((t - f.t0) / f.dur, 0, 1), e = bezierEase(.4, 0, .3, 1)(p);
      x = bz(f.ax, f.ax + (f.tx - f.ax) * .1, f.tx - (f.tx - f.ax) * .05, f.tx, e); y = bz(f.ay, f.up, f.up, f.ty, e);
      sc *= 1 + (f.k - 1) * e; rot = Math.sin(e * Math.PI) * -10 * Math.PI / 180;
    }
    g.save(); g.globalAlpha *= a; g.translate(x, y); g.rotate(rot); g.scale(sc * sx, sc * sy);
    g.shadowColor = '#1b143066'; g.shadowBlur = 6; g.shadowOffsetY = 3;
    if (gf.stage === 'open') pic(CH + 'gift-open', -w / 2, -h / 2, w, h);
    else if (gf.stage === 'lid') {
      pic(CH + 'gift-open', -w / 2, -h / 2, w, h);
      const p = clamp((t - gf.lidT) / 220, 0, 1), lh = w * 152 / 256;
      pic(CH + 'gift-lid', -w / 2, -h / 2 - lh * .55 - (1 - E.in(p)) * h * .8, w, lh, p);
    } else pic(CH + 'gift-closed', -w / 2, -h / 2 - w * 249 / 256 + h, w, w * 249 / 256);
    g.restore();
  }

  /* ======================================================================================================
     Drawing: header, orders, tip, toolbar, purse
     ====================================================================================================== */
  // the purse counts up (or down) to the new amount
  let purseN = null, purseFrom = 0, purseTo = 0, purseT = 0, purseDur = 0, purseShow = false;
  function purse(n, slow) {
    if (n === undefined) { purseShow = false; return; }
    purseShow = true;
    if (purseN === null || reduce || n === purseTo) { purseN = purseTo = purseFrom = n; return; }
    purseFrom = purseVal(now()); purseTo = n; purseT = now(); purseDur = slow ? 900 : Math.min(700, 120 + Math.abs(n - purseFrom) * 12); purseN = n;
    dirty();
  }
  const purseVal = t => { if (!purseDur) return purseTo; const k = clamp((t - purseT) / purseDur, 0, 1); return Math.round(purseFrom + (purseTo - purseFrom) * (1 - Math.pow(1 - k, 3))); };
  function coinIcon(x, y, r) {
    const gr = g.createRadialGradient(x - r * .24, y - r * .36, 0, x, y, r * 1.5);
    gr.addColorStop(0, '#ffe7a0'); gr.addColorStop(.55, '#e2a13a'); gr.addColorStop(1, '#a8621e');
    g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fillStyle = gr; g.fill(); g.lineWidth = r * .11; g.strokeStyle = '#8a4a16'; g.stroke();
    g.beginPath(); g.arc(x, y, r * .72, 0, 6.2832); g.lineWidth = r * .08; g.strokeStyle = 'rgba(184,106,34,.7)'; g.stroke();
    const q = r * .57; g.fillStyle = '#6a3410'; rr(x - q / 2, y - q / 2, q, q, q * .14); g.fill();
  }
  // icons drawn as paths (the web view used inline SVG)
  const ICON = {
    home: (x, y, s, c) => { g.fillStyle = c; g.beginPath(); const k = s / 24, o = (px, py) => [x - s / 2 + px * k, y - s / 2 + py * k];
      [[12, 3], [2.5, 11], [5.2, 11], [5.2, 20], [10.5, 20], [10.5, 14], [13.5, 14], [13.5, 20], [18.8, 20], [18.8, 11], [21.5, 11]].forEach((p, i) => { const q = o(...p); i ? g.lineTo(...q) : g.moveTo(...q); }); g.closePath(); g.fill(); },
    album: (x, y, s, c) => { const k = s / 24, X = v => x - s / 2 + v * k, Y = v => y - s / 2 + v * k; g.strokeStyle = c; g.lineWidth = 2.3 * k; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(X(4), Y(20.5)); g.lineTo(X(4), Y(5.5)); g.quadraticCurveTo(X(4), Y(3), X(6.5), Y(3)); g.lineTo(X(20), Y(3)); g.lineTo(X(20), Y(18)); g.lineTo(X(6.5), Y(18)); g.quadraticCurveTo(X(4), Y(18), X(4), Y(20.5)); g.quadraticCurveTo(X(4), Y(23), X(6.5), Y(23)); g.lineTo(X(20), Y(23)); g.lineTo(X(20), Y(18)); g.stroke();
      g.beginPath(); g.moveTo(X(9), Y(8)); g.lineTo(X(16), Y(8)); g.moveTo(X(9), Y(11.5)); g.lineTo(X(14), Y(11.5)); g.stroke(); },
    grid: (x, y, s, c) => { const k = s / 24; g.fillStyle = c; [[3, 3], [13.5, 3], [3, 13.5], [13.5, 13.5]].forEach(([a, b]) => { rr(x - s / 2 + a * k, y - s / 2 + b * k, 7.5 * k, 7.5 * k, 2 * k); g.fill(); }); },
    sound: (x, y, s, c, on) => { const k = s / 24, X = v => x - s / 2 + v * k, Y = v => y - s / 2 + v * k; g.fillStyle = c; g.beginPath(); g.moveTo(X(4), Y(9)); g.lineTo(X(8), Y(9)); g.lineTo(X(13), Y(5)); g.lineTo(X(13), Y(19)); g.lineTo(X(8), Y(15)); g.lineTo(X(4), Y(15)); g.closePath(); g.fill();
      g.strokeStyle = c; g.lineWidth = 2 * k; g.lineCap = 'round';
      if (on) { g.beginPath(); g.arc(X(14.5), Y(12), 4 * k, -.9, .9); g.stroke(); g.beginPath(); g.arc(X(14.5), Y(12), 7.6 * k, -.9, .9); g.stroke(); }
      else { g.beginPath(); g.moveTo(X(16), Y(9)); g.lineTo(X(21), Y(15)); g.moveTo(X(21), Y(9)); g.lineTo(X(16), Y(15)); g.stroke(); } },
    check: (x, y, s, c) => { const k = s / 24, X = v => x - s / 2 + v * k, Y = v => y - s / 2 + v * k; g.strokeStyle = c; g.lineWidth = 2.4 * k; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.arc(x, y, 9 * k, 0, 6.2832); g.stroke(); g.beginPath(); g.moveTo(X(7.8), Y(12.3)); g.lineTo(X(10.7), Y(15.2)); g.lineTo(X(16.3), Y(9.2)); g.stroke(); },
    undo: (x, y, s, c) => { const k = s / 24, X = v => x - s / 2 + v * k, Y = v => y - s / 2 + v * k; g.strokeStyle = c; g.lineWidth = 2.4 * k; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(X(9), Y(14)); g.lineTo(X(4), Y(9)); g.lineTo(X(9), Y(4)); g.stroke(); g.beginPath(); g.moveTo(X(4), Y(9)); g.lineTo(X(14), Y(9)); g.arc(X(14), Y(15), 6 * k, -Math.PI / 2, Math.PI / 2); g.lineTo(X(11), Y(21)); g.stroke(); },
    hint: (x, y, s, c) => { const k = s / 24, X = v => x - s / 2 + v * k, Y = v => y - s / 2 + v * k; g.strokeStyle = c; g.lineWidth = 2.4 * k; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(X(9), Y(18)); g.lineTo(X(15), Y(18)); g.moveTo(X(10), Y(21)); g.lineTo(X(14), Y(21)); g.stroke();
      g.beginPath(); g.moveTo(X(9.5), Y(16)); g.bezierCurveTo(X(9.5), Y(14.6), X(8.5), Y(14.2), X(7.6), Y(13)); g.arc(X(12), Y(9), 6 * k, Math.PI * .8, Math.PI * .2); g.bezierCurveTo(X(15.5), Y(14.2), X(14.5), Y(14.6), X(14.5), Y(16)); g.closePath(); g.stroke(); },
    shelf: (x, y, s, c) => { const k = s / 24, X = v => x - s / 2 + v * k, Y = v => y - s / 2 + v * k; g.strokeStyle = c; g.lineWidth = 2.4 * k; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.moveTo(X(4), Y(4)); g.lineTo(X(20), Y(4)); g.moveTo(X(12), Y(4)); g.lineTo(X(12), Y(13)); g.moveTo(X(9.5), Y(13)); g.lineTo(X(14.5), Y(13)); g.lineTo(X(15.5), Y(16.5)); g.lineTo(X(8.5), Y(16.5)); g.closePath(); g.moveTo(X(18), Y(15)); g.lineTo(X(18), Y(21)); g.moveTo(X(15), Y(18)); g.lineTo(X(21), Y(18)); g.stroke(); },
    restart: (x, y, s, c) => { const k = s / 24, X = v => x - s / 2 + v * k, Y = v => y - s / 2 + v * k; g.strokeStyle = c; g.lineWidth = 2.4 * k; g.lineCap = g.lineJoin = 'round';
      g.beginPath(); g.arc(x, y, 9 * k, Math.PI * 1.25, Math.PI * 1.25 + Math.PI * 1.75, false); g.stroke(); g.beginPath(); g.moveTo(X(3), Y(4)); g.lineTo(X(3), Y(9)); g.lineTo(X(8), Y(9)); g.stroke(); },
    play: (x, y, s, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - s * .3, y - s * .4); g.lineTo(x + s * .4, y); g.lineTo(x - s * .3, y + s * .4); g.closePath(); g.fill(); },
    close: (x, y, s, c) => { g.strokeStyle = c; g.lineWidth = s * .14; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - s * .3, y - s * .3); g.lineTo(x + s * .3, y + s * .3); g.moveTo(x + s * .3, y - s * .3); g.lineTo(x - s * .3, y + s * .3); g.stroke(); }
  };
  // a red dot (things to claim)
  function dot(x, y, r = 5.5) { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fillStyle = '#e0412f'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff6e4'; g.stroke(); }
  // the round header button (round.webp) with an icon
  function roundBtn(r, id, icon, fn, opts = {}) {
    const pr = isPressed(id), s = pr ? .92 : 1, cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    g.save(); g.translate(cx, cy); g.scale(s, s); g.shadowColor = '#1b143077'; g.shadowBlur = 5; g.shadowOffsetY = 3;
    pic(UI + 'round', -r.w / 2, -r.h / 2, r.w, r.h); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
    g.save(); g.shadowColor = '#a0302499'; g.shadowOffsetY = 1; icon(0, 0, r.w * .48, '#fff8ee', opts.on); g.restore();
    if (opts.dot) dot(r.w * .36, -r.h * .36);
    g.restore();
    hit(r, fn, { id });
  }
  function drawHeader(t) {
    const S = lastS;
    roundBtn(L.bHome, 'bHome', ICON.home, () => openStart());
    if (albumPulse && t - albumPulse < 520) { const k = kf([[0, 1], [.35, 1.3], [1, 1]], (t - albumPulse) / 520), r = L.bAlbum; g.save(); g.translate(r.x + r.w / 2, r.y + r.h / 2); g.scale(k, k); g.translate(-(r.x + r.w / 2), -(r.y + r.h / 2)); roundBtn(r, 'bAlbum', ICON.album, () => btn('bAlbum')); g.restore(); }
    else roundBtn(L.bAlbum, 'bAlbum', ICON.album, () => btn('bAlbum'));
    roundBtn(L.bLevels, 'bLevels', ICON.grid, () => btn('bLevels'));
    roundBtn(L.bSound, 'bSound', ICON.sound, () => btn('bSound'), { on: !muted });
    // the plaque: level and moves
    const p = L.plaque;
    g.save(); g.shadowColor = '#1b143066'; g.shadowBlur = 6; g.shadowOffsetY = 4; pic(UI + 'plaque', p.x, p.y, p.w, p.h); g.restore();
    if (S) {
      const fx = p.x + p.w * .225, fw = p.w * .55, fy = p.y + p.h * .175, fh = p.h * .47, fs = p.h * .28;
      txt(`第 ${S.L} 关`, fx + fw / 2, fy + fh * .36, { size: fs, color: '#c8372a', ls: .04, maxW: fw });
      txt(`${S.moves} 步`, fx + fw / 2, fy + fh * .82, { size: fs * .6, color: '#8a5a4a', ls: .06, maxW: fw });
      if (S.hard) {
        g.save(); g.translate(p.x + p.w * .87, p.y + p.h * .12); g.rotate(-10 * Math.PI / 180);
        rr(-9.5, -9.5, 19, 19, 5); g.fillStyle = '#c8372a'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff3dc'; g.stroke();
        txt('难', 0, .5, { size: 12, color: '#fff3dc' }); g.restore();
      }
    }
    // the purse
    if (purseShow) {
      const v = purseVal(t), s = String(v); g.font = font(14, CUTE);
      const w = 3 + 18 + 4 + Math.max(g.measureText(s).width, 14 * 1.4) + 9, r = L.purse;
      let sc = 1; if (purseDur && t - purseT < 600 && purseTo > purseFrom) sc = kf([[0, 1], [.4, 1.12], [1, 1]], (t - purseT) / 600);
      g.save(); g.translate(r.x + w / 2, r.y + r.h / 2); g.scale(sc, sc); g.translate(-(r.x + w / 2), -(r.y + r.h / 2));
      rr(r.x, r.y, w, r.h, r.h / 2); g.fillStyle = '#fff6e4ee'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#d9a052'; g.stroke();
      coinIcon(r.x + 3 + 9, r.y + r.h / 2, 8.5);
      txt(s, r.x + 3 + 18 + 4, r.y + r.h / 2 + .5, { size: 14, align: 'left', color: '#8a4a16' });
      g.restore();
    }
    // the daily goals pill
    const gr = L.bGoals;
    g.save(); if (isPressed('bGoals')) { g.translate(gr.x + gr.w / 2, gr.y + gr.h / 2); g.scale(.95, .95); g.translate(-(gr.x + gr.w / 2), -(gr.y + gr.h / 2)); }
    rr(gr.x, gr.y, gr.w, gr.h, gr.h / 2); g.fillStyle = '#fff6e4ee'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#d9a052'; g.stroke();
    ICON.check(gr.x + 6 + 7.5, gr.y + gr.h / 2, 15, '#8a4a16');
    txt('目标', gr.x + 6 + 15 + 3, gr.y + gr.h / 2 + .5, { size: 14, align: 'left', color: '#8a4a16' });
    if (markN.goals) dot(gr.x + gr.w - 3, gr.y + 2, 4.5);
    g.restore();
    hit(gr, () => btn('bGoals'), { id: 'bGoals' });
  }
  function drawOrders(t) {
    if (!lastS) return;
    const live = orders;
    if (!live.length && !moreN) return;
    live.forEach(o => {
      const r = orderRect(o.c);
      let a = 1, dy = 0, rot = 0, sc = 1;
      const pin = clamp((t - o.born) / 500, 0, 1);
      if (pin < 1) { const e = E.pop(pin); a = clamp(pin * 2, 0, 1); dy = -16 * (1 - e); rot = -6 * (1 - e); }
      if (o.got && !o.out) { const p = clamp((t - o.got) / 450, 0, 1); sc = kf([[0, 1], [.4, 1.12], [1, 1]], p); }
      if (o.out) { const p = clamp((t - o.out) / 350, 0, 1); a = 1 - p; dy = -18 * p; sc = 1 - .2 * p; }
      g.save(); g.globalAlpha = a; g.translate(r.x + r.w / 2, r.y + r.h / 2 + dy); g.rotate(rot * Math.PI / 180); g.scale(sc, sc); g.translate(-r.w / 2, -r.h / 2 - 8);
      g.shadowColor = '#1b143055'; g.shadowBlur = 5; g.shadowOffsetY = 3; pic(UI + 'order', 0, 0, r.w, r.h); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
      pic(bellKey(o.c, 0), r.w * .09, r.h * .43, r.w * .21, r.w * .21);
      const tx = r.w * .34, tw = r.w * .58, ty = r.h * .43, th = r.h * .48;
      txt(TEAS[o.c].z, tx + tw / 2, ty + th * .34, { size: Math.min(11.5, r.w * .11), font: SYS, weight: 600, color: '#4a2a3a', maxW: tw });
      txt('一串 × 4', tx + tw / 2, ty + th * .76, { size: Math.min(9, r.w * .086), font: SYS, color: '#8a6a55', maxW: tw });
      if (o.got) {
        const p = clamp((t - o.got) / 350, 0, 1), s2 = lerp(2.2, 1, E.pop(p));
        g.save(); g.globalAlpha *= p; g.translate(r.w * .78, r.h * .55); g.rotate(12 * Math.PI / 180); g.scale(s2, s2);
        g.font = font(11, SYS, 700); const sw = g.measureText('已送出').width + 10;
        rr(-sw / 2, -9, sw, 18, 6); g.fillStyle = '#fff8ecee'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#d6493a'; g.stroke();
        txt('已送出', 0, .5, { size: 11, font: SYS, weight: 700, color: '#d6493a' }); g.restore();
      }
      g.restore();
    });
    if (moreN > 0) {
      const r = orderRect(-1), bump = moreBump && t - moreBump < 300 ? kf([[0, 1], [.5, 1.2], [1, 1]], (t - moreBump) / 300) : 1;
      const th = r.w * 256 / 122;
      g.save(); g.translate(r.x + r.w / 2, r.y - 8); g.scale(bump, bump);
      pic(CH + 'tag', -r.w / 2, 0, r.w, th);
      txt('+' + moreN, 0, th * .5, { size: 14, font: NUM, weight: 700, color: '#7a4a2a' });
      txt('单', 0, th * .5 + 14, { size: 11, color: '#7a4a2a' });
      g.restore();
    }
  }
  function drawTip() {
    if (!tipText) return;
    const maxW = L.aw * .94 - 24, lines = wrap(tipText, maxW, 13, SYS).slice(0, 2);
    g.font = font(13, SYS); const w = Math.min(maxW, Math.max(...lines.map(l => g.measureText(l).width))) + 24, h = lines.length * 18 + 10;
    const x = L.ax + (L.aw - w) / 2, y = L.tipY;
    g.save(); g.shadowColor = '#1b143044'; g.shadowBlur = 8; g.shadowOffsetY = 3;
    rr(x, y, w, h, 10); g.fillStyle = 'rgba(250,240,222,.6)'; g.fill(); g.restore();
    rr(x, y, w, h, 10); g.lineWidth = 1.5; g.strokeStyle = '#d9b878'; g.stroke();
    lines.forEach((l, k) => txt(l, x + w / 2, y + 5 + 9 + k * 18, { size: 13, font: SYS, color: '#4a2a3a' }));
  }
  // badge on a tool: a red number, a blue video mark (with cords left), or a coin price
  // No rewarded-ad unit yet: every video offer becomes a free claim, with no video icon or badge.
  const freeAd = () => !(typeof Platform !== 'undefined' && typeof Platform.hasRewardedAd === 'function' && Platform.hasRewardedAd());
  function badge(x, y, kind, val) {
    if (kind === 'ad' && freeAd()) { if (!val) return; kind = 'n'; }
    if (kind === 'n') {
      const s = String(val); g.font = font(12, NUM, 600); const w = Math.max(22, g.measureText(s).width + 12);
      g.save(); g.shadowColor = '#0003'; g.shadowOffsetY = 2; rr(x - w / 2, y - 11, w, 22, 11); g.fillStyle = '#d6493a'; g.fill(); g.restore();
      txt(s, x, y + .5, { size: 12, font: NUM, weight: 600, color: '#fff' });
    } else if (kind === 'ad') {
      const w = val ? 33 : 22;
      g.save(); g.shadowColor = '#0003'; g.shadowOffsetY = 2; rr(x - w / 2, y - 11, w, 22, 11); g.fillStyle = '#2a6fd6'; g.fill(); g.restore();
      ICON.play(x - (val ? 5 : 0), y, 10, '#fff');
      if (val) txt(String(val), x + 7, y + .5, { size: 12, color: '#fff' });
    } else if (kind === 'coin') {
      const s = String(val); g.font = font(13, CUTE); const w = g.measureText(s).width + 26;
      rr(x - w / 2, y - 11, w, 22, 11); g.fillStyle = '#fff6e4'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#d9a052'; g.stroke();
      coinIcon(x - w / 2 + 2 + 7.5, y, 7);
      txt(s, x - w / 2 + 19, y + .5, { size: 13, align: 'left', color: '#8a4a16' });
    }
  }
  function drawTools(t) {
    const S = lastS; if (!S) return;
    const fix = S.dead && !S.won ? S.dead.fix : '';
    const help = fix === 'extra' && !S.extra ? 'tShelf' : fix ? (S.hist.length ? 'tUndo' : 'tRestart') : '';
    const maxX = Logic.MAX_EXTRA || 1, leftX = S.extra ? 0 : Math.max(0, maxX - (S.extras || 0));
    const cost = S.restartCost, paid = cost > 0 && S.coins !== undefined && S.moves > 0 && !S.won;
    const spec = {
      tUndo: { label: '撤销', icon: ICON.undo, off: !S.hist.length || S.won, badge: S.undo > 0 ? ['n', S.undo] : ['ad', 0] },
      tHint: { label: '提示', icon: ICON.hint, off: S.won, badge: S.hint > 0 ? ['n', S.hint] : ['ad', 0] },
      tShelf: { label: '加挂绳', icon: ICON.shelf, off: S.extra || S.won, badge: S.extra ? null : ['ad', maxX > 1 ? leftX : 0] },
      tRestart: { label: '重来', icon: ICON.restart, off: false, badge: paid ? (S.coins >= cost ? ['coin', cost] : ['ad', 0]) : null }
    };
    L.tools.forEach(r => {
      const o = spec[r.id], pr = isPressed(r.id) && !o.off, need = help === r.id, sec = t / 1000;
      let sc = pr ? .97 : 1, dy = pr ? 2 : 0;
      if (need && !reduce) { const p = (sec / 1.5) % 1; sc *= 1 + .08 * Math.sin(p * Math.PI); if (t - stuckT < 700) dy += kf([[0, 0], [.3, -9], [.6, 0], [.8, -4], [1, 0]], (t - stuckT) / 700); }
      g.save(); g.globalAlpha = o.off ? .55 : 1; g.translate(r.x + r.w / 2, r.y + r.h / 2 + dy); g.scale(sc, sc); g.translate(-r.w / 2, -r.h / 2);
      if (need) { const p = (sec / 1.5) % 1; glow(r.w / 2, r.h / 2, r.w * .75, '#ffc93a', .5 + .4 * Math.sin(p * Math.PI)); }
      g.shadowColor = '#1b143066'; g.shadowBlur = 6; g.shadowOffsetY = 4; pic(UI + 'tile', 0, 0, r.w, r.h); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
      const ic = Math.min(24, r.h * .3);
      o.icon(r.w / 2, r.h * .46, ic, '#c4574a');
      txt(o.label, r.w / 2, r.h * .46 + ic / 2 + 10, { size: Math.min(15, r.w * .17), color: '#4a2a3a', maxW: r.w * .8 });
      if (o.badge) badge(r.w - 4 - 11, -6 + 11, o.badge[0], o.badge[1]);
      g.restore();
      hit(r, () => { if (!o.off) btn(r.id); }, { id: r.id });
    });
  }
  // a toolbar or header button goes to the game
  const TOOL = { tUndo: 'undo', tHint: 'hint', tShelf: 'extra', tRestart: 'restart', bLevels: 'levels', bAlbum: 'album', bMap: 'map', bGoals: 'goals', bSound: 'sound' };
  function btn(id) { wake(); if (IN && IN.tool) IN.tool(TOOL[id] || id); }
  // a dialog button: d = {act, n} | {lv} | {scene}
  function act(d) {
    wake(); if (!IN) return;
    if (d.lv != null) return IN.level(+d.lv);
    if (d.scene != null) return IN.scene(d.scene);
    if (d.act === 'close' && !d.game) return IN.close();
    IN.act(d.act, d.n);
  }

  /* ======================================================================================================
     Toast and the screen-reader stand-in
     ====================================================================================================== */
  let toastMsg = '', toastT = 0;
  function toast(m) { toastMsg = tr(m); toastT = now(); dirty(); }
  function drawToast(t) {
    if (!toastMsg) return;
    const age = t - toastT; if (age > 2600) { toastMsg = ''; return; }
    const a = age < 200 ? age / 200 : age > 2400 ? (2600 - age) / 200 : 1;
    const maxW = Math.min(W - 32, 420) - 32, lines = wrap(toastMsg, maxW, 15, SYS);
    g.font = font(15, SYS, 500); const w = Math.max(...lines.map(l => g.measureText(l).width)) + 32, h = lines.length * 21 + 20;
    const x = (W - w) / 2, y = H - SAFE.b - 104 - h;
    g.save(); g.globalAlpha = a; g.shadowColor = '#1b143055'; g.shadowBlur = 10; g.shadowOffsetY = 4;
    rr(x, y, w, h, 14); g.fillStyle = '#fff8ec'; g.fill(); g.shadowColor = 'transparent'; g.lineWidth = 2; g.strokeStyle = '#d9b878'; g.stroke();
    lines.forEach((l, k) => txt(l, W / 2, y + 10 + 10.5 + k * 21, { size: 15, font: SYS, weight: 500, color: '#4a2a3a' }));
    g.restore();
  }

  /* ======================================================================================================
     Input: touch or pointer, hit-tested against this frame's targets
     ====================================================================================================== */
  let IN = null;   // the game's handlers (CONTRACT.md "Input"): {tap(i), tool(name), level(n), scene(id), act(a, n), close()}
  function onInput(h) { IN = h; }
  let down = null;
  function findHit(x, y) {
    for (let k = HIT.length - 1; k >= 0; k--) { const h = HIT[k]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; }
    return null;
  }
  function pDown(x, y) {
    wake();
    if (scroller && scroller.r && x >= scroller.r.x && x <= scroller.r.x + scroller.r.w && y >= scroller.r.y && y <= scroller.r.y + scroller.r.h) scroller.drag = { y0: y, s0: scroller.y, moved: false, t: now() };
    down = { x, y, h: findHit(x, y), t: now() }; pressed = down.h; dirty();
  }
  function pMove(x, y) {
    if (!down) return;
    if (scroller && scroller.drag) {
      const d = y - scroller.drag.y0;
      if (Math.abs(d) > 6) { scroller.drag.moved = true; pressed = null; }
      if (scroller.drag.moved) {
        const t = now(), ny = clamp(scroller.drag.s0 - d, 0, scroller.max);
        scroller.v = (ny - scroller.y) / Math.max(8, t - (scroller.drag.lt || scroller.drag.t)); scroller.drag.lt = t;
        scroller.y = ny; dirty();
      }
    }
    if (pressed && Math.hypot(x - down.x, y - down.y) > 12) { pressed = null; dirty(); }
  }
  function pUp(x, y) {
    const d = down; down = null; pressed = null; dirty();
    if (!d) return;
    if (scroller && scroller.drag) { const moved = scroller.drag.moved; scroller.drag = null; if (moved) return; scroller.v = 0; }
    if (Math.hypot(x - d.x, y - d.y) > 12) return;
    const h = findHit(x, y);
    if (h && h === d.h) h.fn();
    else if (h && d.h && h.id && h.id === d.h.id) h.fn();
  }
  if (WX) {
    wx.onTouchStart(e => { const p = e.touches[0] || e.changedTouches[0]; if (p) pDown(p.clientX, p.clientY); });
    wx.onTouchMove(e => { const p = e.touches[0]; if (p) pMove(p.clientX, p.clientY); });
    wx.onTouchEnd(e => { const p = e.changedTouches[0]; if (p) pUp(p.clientX, p.clientY); });
    wx.onTouchCancel(() => { down = null; pressed = null; });
  } else {
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); pDown(e.clientX, e.clientY); });
    canvas.addEventListener('pointermove', e => pMove(e.clientX, e.clientY));
    canvas.addEventListener('pointerup', e => pUp(e.clientX, e.clientY));
    canvas.addEventListener('pointercancel', () => { down = null; pressed = null; });
    canvas.addEventListener('wheel', e => { if (scroller) { scroller.y = clamp(scroller.y + e.deltaY, 0, scroller.max); dirty(); } }, { passive: true });
    addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen() && IN && IN.close) IN.close(); });
  }

  /* ======================================================================================================
     Dialogs (filled in below) and the start screen
     ====================================================================================================== */
  let modal = null;          // {draw(t, area), backdrop: fn, opened}
  let scroller = null;       // a scrolling area inside the open dialog
  const isOpen = () => !!modal;
  function hide() { modal = null; scroller = null; flushWaiting(); dirty(); }

  let startOpen = true, startOut = 0;
  function openStart() { startOpen = true; startOut = 0; dirty(); }
  function closeStart() { if (!startOpen || startOut) return; wake(); startOut = now(); later(() => { startOpen = false; startOut = 0; flushWaiting(); }, 340); }

  /* ======================================================================================================
     The frame loop
     ====================================================================================================== */
  let needs = true, lastFrame = 0;
  function dirty() { needs = true; }
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : f => setTimeout(() => f(now()), 16);
  function frame() {
    raf(frame);
    const t = now(), dt = Math.min(.1, (t - lastFrame) / 1000 || .016); lastFrame = t;
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    HIT.length = 0;
    drawSky(t);
    drawParticles(dt, t / 1000);
    if (startOpen) drawStart(t);
    if (!startOpen || startOut) {
      g.save();
      if (startOut) g.globalAlpha = clamp((t - startOut) / 340, 0, 1);
      if (startOut) HIT.length = 0;
      drawOrders(t); drawTip(); drawBoard(t); drawTools(t); drawHeader(t); drawBurst(dt);
      gifts.forEach(gf => { if (!gf.board) drawGift(gf, t); });
      g.restore();
      if (startOut) { HIT.length = 0; }
    }
    if (scroller && !scroller.drag && Math.abs(scroller.v || 0) > .01) { scroller.y = clamp(scroller.y + scroller.v * dt * 1000, 0, scroller.max); scroller.v *= Math.pow(.9, dt * 60); }
    drawBanner(t);
    if (modal) drawModal(t);
    drawFlyers(t, dt);
    drawToast(t);
    needs = false;
  }
  relayout();
  raf(frame);

  // the start screen: plaque sign, tagline, five chime strings to tap, the big start button and four small ones
  const START_BELLS = [[0, 6], [5, 2], [3, 7], [4, 0], [1, 5]];
  const startRing = [0, 0, 0, 0, 0];
  function drawStart(t) {
    const out = startOut ? clamp((t - startOut) / 340, 0, 1) : 0, sec = t / 1000;
    g.save(); g.globalAlpha = 1 - out;
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1b143055'); gr.addColorStop(.3, '#1b143000'); gr.addColorStop(.55, '#1b143000'); gr.addColorStop(1, '#1b1430cc');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const top = (SAFE.cap ? SAFE.cap.bottom : SAFE.t) + Math.min(80, H * .09);
    // the sign hangs on two cords and sways
    const sw = Math.min(W * .82, 300), sh = sw * 256 / 520, sx = (W - sw) / 2, rot = reduce ? 0 : Math.sin(sec / 5 * Math.PI) * 1.2 * Math.PI / 180;
    g.save(); g.translate(W / 2, top - 40); g.rotate(rot); g.translate(-W / 2, -(top - 40));
    g.fillStyle = cordPattern(); g.fillRect(sx + sw * .24 - 2, top - 40, 4, 46); g.fillRect(sx + sw * .76 - 2, top - 40, 4, 46);
    g.save(); g.shadowColor = '#0006'; g.shadowBlur = 16; g.shadowOffsetY = 14; pic(UI + 'plaque', sx, top, sw, sh); g.restore();
    txt('铃当串串', W / 2, top + sh * .175 + sh * .47 / 2 + 2, { size: sh * .32, color: '#c8372a', ls: .08, shadow: '#fff3e2', shadowY: 2, maxW: sw * .55 });
    g.restore();
    // tagline
    let y = top + sh + 18;
    g.font = font(15, SYS); const tl = '风一吹，叮叮当当', tw = g.measureText(tl).width + 15 * .2 * 7 + 26;
    rr((W - tw) / 2, y, tw, 30, 10); g.fillStyle = 'rgba(250,240,222,.6)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#d9b878'; g.stroke();
    txt(tl, W / 2, y + 15, { size: 15, font: SYS, color: '#4a2a3a', ls: .2 });
    y += 30 + 22;
    // buttons from the bottom up
    const bw = Math.min(W - 40, 280), lh = bw * 147 / 600, shh = (bw - 10) / 2 * 95 / 300;
    const noteY = H - SAFE.b - 18 - 22, rowB = noteY - 14 - shh, rowA = rowB - 10 - shh, goY = rowA - 10 - lh;
    // five chime strings on a rod between the tagline and the buttons
    const areaH = Math.min(260, goY - 10 - y), cw = 46, rw = Math.min(W, 320), rx = (W - rw) / 2;
    if (areaH > cw * 2.5) {
      slice3(UI + 'rod', rx - 10, y - cw * .236, rw + 20, cw * .42, 91, 94);
      START_BELLS.forEach((pair, k) => {
        const x = rx + 14 + (rw - 28) * (k + .5) / 5, odd = k % 2 ? 18 : 0;
        const rr0 = startRing[k] ? Math.max(0, 1 - (t - startRing[k]) / 900) : 0;
        const rot2 = (reduce ? 0 : Math.sin((sec / 3.2 + k * .22) * Math.PI) * 2.2) + (rr0 ? Math.sin((1 - rr0) * Math.PI * 3) * 12 * rr0 : 0);
        const len = cw * .36 + odd + 2 * (cw * .96 + cw * .2) + cw * .42;
        if (y + len > goY - 6) return;
        g.save(); g.translate(x, y); g.rotate(rot2 * Math.PI / 180);
        g.fillStyle = cordPattern(); g.fillRect(-1.5, cw * .3, 3, len - cw * .7);
        const kh = cw * .5, kw = kh * 76 / 160; pic(UI + 'knot', -kw / 2, -cw * .12, kw, kh);
        let by = cw * .36 + odd;
        pair.forEach(c => {
          const hh = cw * .26, hw = hh * 45 / 80; pic(UI + 'hook', -hw / 2, by, hw, hh);
          const sp = bellSprite(c, 0, cw * .96); if (sp) g.drawImage(sp.cv, -cw * .48 - sp.pad, by + cw * .2 - sp.pad, cw * .96 + sp.pad * 2, cw * .96 + sp.pad * 2);
          by += cw * .96 + cw * .2 + cw * .04;
        });
        const th = cw * .42, tw2 = th * 83 / 150; pic(UI + 'tassel', -tw2 / 2, len - th, tw2, th);
        g.restore();
        hit({ x: x - cw / 2, y, w: cw, h: len }, () => { voice(pair[0]); startRing[k] = now(); });
      });
    }
    // the big start button
    const bx = (W - bw) / 2, pr = isPressed('sPlay'), br = reduce ? 1 : 1 + .02 * Math.sin(sec / 2.4 * Math.PI * 2);
    g.save(); g.translate(W / 2, goY + lh / 2 + (pr ? 3 : 0)); g.scale(br * (pr ? .98 : 1), br * (pr ? .98 : 1)); g.translate(-W / 2, -(goY + lh / 2));
    g.shadowColor = '#1b143066'; g.shadowBlur = 12; g.shadowOffsetY = 8; pic(UI + 'btn-l1', bx, goY, bw, lh); g.shadowColor = 'transparent';
    const S = lastS, sub = S ? (S.moves || S.L > 1 ? `继续 · 第 ${S.L} 关` : `第 ${S.L} 关`) : '';
    const fh = lh * (1 - .095 - .235), fy = goY + lh * .095;
    txt('开始', W / 2, fy + fh * .36, { size: lh * .33, color: '#fff', ls: .2, shadow: '#b83a2c', shadowY: 1, shadowBlur: 2 });
    if (sub) txt(sub, W / 2, fy + fh * .82, { size: lh * .33 * .56, color: 'rgba(255,255,255,.92)', ls: .04, shadow: '#b83a2c', shadowY: 1 });
    g.restore();
    hit({ x: bx, y: goY, w: bw, h: lh }, closeStart, { id: 'sPlay' });
    // four small buttons
    const small = [['sLevels', '选关', 'bLevels'], ['sMap', '游历', 'bMap'], ['sGoals', '目标', 'bGoals'], ['sAlbum', '图鉴', 'bAlbum']];
    small.forEach(([id, label, to], k) => {
      const w = (bw - 10) / 2, x = bx + (k % 2) * (w + 10), yy = k < 2 ? rowA : rowB, p2 = isPressed(id);
      g.save(); g.translate(x + w / 2, yy + shh / 2 + (p2 ? 2 : 0)); if (p2) g.scale(.98, .98); g.translate(-w / 2, -shh / 2);
      g.shadowColor = '#1b143055'; g.shadowBlur = 10; g.shadowOffsetY = 6; pic(UI + 'btn-s2', 0, 0, w, shh); g.shadowColor = 'transparent';
      txt(label, w / 2, shh * (.145 + (1 - .145 - .22) / 2), { size: shh * .4, color: '#8a3a3a', ls: .2 });
      if ((to === 'bMap' && markN.map) || (to === 'bGoals' && markN.goals)) dot(w * .91, shh * .1);
      g.restore();
      hit({ x, y: yy, w, h: shh }, () => { closeStart(); btn(to); }, { id });
    });
    // the note
    g.font = font(12, SYS); const nt = freeAd() ? '试玩版：进度只保存在本机。' : '试玩版：广告为占位演示，进度只保存在本机。', nw = Math.min(W - 40, g.measureText(nt).width + 20);
    rr((W - nw) / 2, noteY, nw, 22, 8); g.fillStyle = 'rgba(250,240,222,.55)'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#d9b878'; g.stroke();
    txt(nt, W / 2, noteY + 11, { size: 12, font: SYS, color: '#4a2a3a', maxW: nw - 16 });
    g.restore();
  }

  let markN = { map: 0, goals: 0 };
  function marks(o) { markN = { map: o.map || 0, goals: o.goals || 0 }; dirty(); }
  // Cards the game asks for at level start (meet, teach) wait while the start screen or another dialog is up,
  // and show once it is gone; a card meant for a level the player has already left is dropped.
  let waiting = [];
  function whenFree(f) { if (startOpen || modal) waiting.push({ f, S: lastS }); else f(); }
  function flushWaiting() {
    later(() => {
      if (startOpen || modal || !waiting.length) return;
      const w = waiting.shift(); waiting = waiting.filter(x => x.S === lastS);
      if (w.S === lastS) w.f(); else flushWaiting();
    }, 60);
  }

  /* ======================================================================================================
     The dialog card: a list of blocks laid out top to bottom on the paper panel, its title on the ribbon.
     A block is {h(w) -> height, draw(x, y, w, t)}; a block with flex: true is a scrolling list that takes
     whatever height is left on screen.
     ====================================================================================================== */
  const panelCache = new Map();
  function nine(im, x, y, w, h, s, d, ctx = g) {
    const [st, sr, sb, sl] = s, [dt, dr, db, dl] = d, iw = im.width, ih = im.height;
    const sx = [0, sl, iw - sr, iw], sy = [0, st, ih - sb, ih], dx = [x, x + dl, x + w - dr, x + w], dy = [y, y + dt, y + h - db, y + h];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const sw = sx[c + 1] - sx[c], sh = sy[r + 1] - sy[r], ww = dx[c + 1] - dx[c], hh = dy[r + 1] - dy[r];
      if (sw > 0 && sh > 0 && ww > 0 && hh > 0) ctx.drawImage(im, sx[c], sy[r], sw, sh, dx[c], dy[r], ww, hh);
    }
  }
  // the journey scroll (transparent around it) with a shadow that follows its shape, drawn once per size
  let mapCache = null;
  function drawMap(x, y, w, h) {
    const k = Math.round(w) + 'x' + Math.round(h) + '@' + DPR;
    if (!mapCache || mapCache.k !== k) {
      const im = img(UI + 'map'); if (!im) return;
      const pad = 40, cv = offscreen(Math.round((w + pad * 2) * DPR), Math.round((h + pad * 2) * DPR)), x2 = cv.getContext('2d');
      x2.shadowColor = '#1b143099'; x2.shadowBlur = 24 * DPR; x2.shadowOffsetY = 16 * DPR;
      x2.drawImage(im, pad * DPR, pad * DPR, w * DPR, h * DPR);
      mapCache = { k, cv, pad };
    }
    g.drawImage(mapCache.cv, x - mapCache.pad, y - mapCache.pad, w + mapCache.pad * 2, h + mapCache.pad * 2);
  }
  // the paper panel at one size, with its soft shadow, drawn once
  function panel(x, y, w, h) {
    const k = Math.round(w) + 'x' + Math.round(h) + '@' + DPR;
    let c = panelCache.get(k);
    if (!c) {
      const im = img(UI + 'panel'); if (!im) { rr(x, y, w, h, 18); g.fillStyle = '#fff8ec'; g.fill(); return; }
      // the nine pieces go on a flat sheet first: drawn with the shadow on, each piece would shade its neighbours
      const pad = 40, flat = offscreen(Math.round(w * DPR), Math.round(h * DPR)), f2 = flat.getContext('2d');
      f2.scale(DPR, DPR); nine(im, 0, 0, w, h, [72, 108, 90, 108], [36, 54, 45, 54], f2);
      const cv = offscreen(Math.round((w + pad * 2) * DPR), Math.round((h + pad * 2) * DPR)), x2 = cv.getContext('2d');
      x2.shadowColor = '#1b143077'; x2.shadowBlur = 26 * DPR; x2.shadowOffsetY = 16 * DPR;
      x2.drawImage(flat, pad * DPR, pad * DPR);
      c = { cv, pad }; if (panelCache.size > 12) panelCache.clear(); panelCache.set(k, c);
    }
    g.drawImage(c.cv, x - c.pad, y - c.pad, w + c.pad * 2, h + c.pad * 2);
  }
  // the ribbon title (ribbon.webp, its plain face 33% 18% 25% 18%)
  function ribbon(cx, top, w, label) {
    const h = w * 138 / 440;
    g.save(); g.shadowColor = '#4a2a3a44'; g.shadowBlur = 6; g.shadowOffsetY = 3; pic(UI + 'ribbon', cx - w / 2, top, w, h); g.restore();
    const fy = top + h * .33, fh = h * (1 - .33 - .25);
    txt(label, cx, fy + fh / 2 + 1, { size: h * .3, color: '#c8372a', ls: .06, maxW: w * .64 });
    return h;
  }
  // a dialog button (btn-s1 red / btn-s2 cream), its label in the plain face 14.5% 23.5% 22% 23.5%
  let bid = 0;
  function pbtn(x, y, w, label, o) {
    const h = w * 95 / 300, id = o.id || 'pb' + label + (o.act || '') + (o.lv || ''), pr = isPressed(id) && !o.disabled;
    g.save(); if (o.disabled) g.globalAlpha *= .55;
    g.translate(x + w / 2, y + h / 2 + (pr ? 2 : 0)); if (pr) g.scale(.98, .98); g.translate(-w / 2, -h / 2);
    g.shadowColor = '#4a2a3a33'; g.shadowBlur = 4; g.shadowOffsetY = 3; pic(UI + (o.alt ? 'btn-s2' : 'btn-s1'), 0, 0, w, h); g.shadowColor = 'transparent';
    const fy = h * .145, fh = h * (1 - .145 - .22);
    txt(label, w / 2, fy + fh / 2 + 1, o.alt ? { size: h * .38, color: '#8a3a3a', ls: .04, maxW: w * .56 } : { size: h * .38, color: '#fff', ls: .04, maxW: w * .56, shadow: '#b83a2c', shadowY: 1, shadowBlur: 2 });
    if (o.badge) badge(w - 6 + 4, -8 + 11 - 3, o.badge[0], o.badge[1]);
    g.restore();
    if (!o.disabled) hit({ x, y, w, h }, o.fn || (() => act(o)), { id });
    return h;
  }
  // a text link
  function lnk(cx, y, label, fn, icon) {
    g.font = font(14, CUTE); const tw = g.measureText(label).width + (icon ? 22 : 0), x = cx - tw / 2, id = 'lk' + label;
    const pr = isPressed(id);
    if (pr) { rr(x - 10, y - 2, tw + 20, 26, 8); g.fillStyle = '#0000000d'; g.fill(); }
    if (icon) icon(x + 8, y + 11, 16, '#8a6a55');
    txt(label, x + (icon ? 22 : 0), y + 11, { size: 14, align: 'left', color: '#8a6a55' });
    g.fillStyle = '#8a6a5599'; g.fillRect(x + (icon ? 22 : 0), y + 20, tw - (icon ? 22 : 0), 1);
    hit({ x: x - 10, y: y - 4, w: tw + 20, h: 30 }, fn, { id });
    return 26;
  }
  // block makers
  const B = {
    gap: h => ({ h: () => h, draw() {} }),
    p(text, o = {}) {
      const size = o.size || 15, lh = size * (o.lh || 1.55), mb = o.mb == null ? 12 : o.mb, mt = o.mt || 0, fam = o.font || SYS;
      let lines = [];
      return {
        h(w) { lines = wrap(text, w - (o.indent ? size * 2 : 0), size, fam, o.weight || 400); return mt + lines.length * lh + mb; },
        draw(x, y, w) {
          lines.forEach((l, k) => {
            const al = o.align || 'center', ind = o.indent && (k === 0 || o.indentAll) ? size * 2 : 0;
            txt(l, al === 'left' ? x + ind : x + w / 2, y + mt + k * lh + lh / 2, { size, font: fam, weight: o.weight || 400, color: o.color || '#4a2a3a', align: al, ls: o.ls });
          });
        }
      };
    },
    small: (text, o = {}) => B.p(text, Object.assign({ size: 13, color: '#7a6650', mb: 12, lh: 1.45 }, o)),
    row(btns, o = {}) {
      let bw = 132;
      return {
        h(w) { bw = Math.min(132, (w - 10 * (btns.length - 1)) / btns.length); return bw * 95 / 300 + (o.mb || 0) + 4; },
        draw(x, y, w) { const tot = btns.length * bw + (btns.length - 1) * 10; let bx = x + (w - tot) / 2; btns.forEach(b => { pbtn(bx, y + 2, bw, b.label, b); bx += bw + 10; }); }
      };
    },
    lnks(list, mt = 8) {
      return { h: () => mt + 26, draw(x, y, w) {
        g.font = font(14, CUTE); const ws = list.map(l => g.measureText(l.label).width + (l.icon ? 22 : 0) + 20), tot = ws.reduce((a, b) => a + b, 0);
        let cx = x + (w - tot) / 2; list.forEach((l, k) => { lnk(cx + ws[k] / 2, y + mt, l.label, l.fn || (() => act(l)), l.icon); cx += ws[k]; });
      } };
    },
    custom: (h, draw) => ({ h: typeof h === 'function' ? h : () => h, draw })
  };
  // open a card: o = {cls, title, blocks, w, top (padding), onBack}
  function openCard(o) {
    if (!o.blocks) o.blocks = [o.body ? B.p(o.body) : B.gap(0), B.row((o.buttons || []).map(b => Object.assign({ act: 'close' }, b)))];
    const same = modal && modal.o.cls === o.cls && o.cls;
    modal = { o, t0: same ? modal.t0 : now(), keep: same };
    if (!same || !scroller) scroller = null;
    dirty();
  }
  function drawModal(t) {
    const m = modal, o = m.o;
    HIT.length = 0;
    const fade = clamp((t - m.t0) / 250, 0, 1);
    g.save(); g.globalAlpha = fade; g.fillStyle = '#1b143099'; g.fillRect(0, 0, W, H); g.restore();
    hit({ x: 0, y: 0, w: W, h: H }, () => { if (o.onBack) o.onBack(); else if (IN && IN.close) IN.close(); });
    if (o.draw) return o.draw(t, fade);
    const top = SAFE.cap ? SAFE.cap.bottom + 4 : SAFE.t + 8, bottom = H - SAFE.b - 12;
    const cw = Math.min(W - 32, o.w || 350), padX = 26, padT = o.top || 34, padB = 30, inner = cw - padX * 2;
    const titleH = o.title ? (o.inTitle ? 216 * 138 / 440 + 8 : 216 * 138 / 440 - 62 + 8) : 0;
    // measure
    const hs = o.blocks.map(b => b.flex ? 0 : b.h(inner)), fixed = hs.reduce((a, b) => a + b, 0) + titleH + padT + padB;
    const flexI = o.blocks.findIndex(b => b.flex);
    const avail = bottom - top - (o.title && !o.inTitle ? 34 : 0) - (o.above || 0);
    if (flexI >= 0) { const b = o.blocks[flexI], nat = b.h(inner); hs[flexI] = Math.max(80, Math.min(nat, avail - fixed)); b.nat = nat; }
    const chh = hs.reduce((a, b) => a + b, 0) + titleH + padT + padB;
    let cy = (H - chh) / 2 + (o.above ? o.above / 2 : 0) + (o.title && !o.inTitle ? 14 : 0);
    cy = clamp(cy, top + (o.title && !o.inTitle ? 30 : 0) + (o.above || 0), Math.max(top, bottom - chh));
    const cx = (W - cw) / 2;
    m.rect = { x: cx, y: cy, w: cw, h: chh };
    // pop in
    const pop = m.keep ? 1 : clamp((t - m.t0) / 280, 0, 1), sc = m.keep ? 1 : lerp(.92, 1, E.back(pop));
    g.save(); g.globalAlpha = Math.min(1, pop * 1.6);
    g.translate(W / 2, cy + chh / 2); g.scale(sc, sc); g.translate(-W / 2, -(cy + chh / 2));
    // the card swallows taps on its paper
    hit(m.rect, () => {});
    if (o.behind) o.behind(cx, cy, cw, t);
    panel(cx, cy, cw, chh);
    let y = cy + padT;
    if (o.title) {
      if (o.inTitle) { ribbon(W / 2, y, 216, o.title); y += titleH; }
      else { ribbon(W / 2, cy + padT - 62, 216, o.title); y += titleH; }
    }
    o.blocks.forEach((b, k) => {
      if (b.flex) {
        const r = { x: cx + 12, y, w: cw - 24, h: hs[k] };
        if (!scroller) scroller = { y: b.start ? b.start(inner) : 0, v: 0 };
        scroller.r = r; scroller.max = Math.max(0, b.nat - hs[k]); scroller.y = clamp(scroller.y, 0, scroller.max);
        g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
        clipR = r; b.draw(cx + padX, y - scroller.y, inner, t); clipR = null;
        g.restore();
        // fade the edges so it reads as a scrolling list
        if (scroller.max > 0) {
          if (scroller.y > 2) { const gr = g.createLinearGradient(0, r.y, 0, r.y + 14); gr.addColorStop(0, 'rgba(250,236,214,.95)'); gr.addColorStop(1, 'rgba(250,236,214,0)'); g.fillStyle = gr; g.fillRect(r.x, r.y, r.w, 14); }
          if (scroller.y < scroller.max - 2) { const gr = g.createLinearGradient(0, r.y + r.h - 14, 0, r.y + r.h); gr.addColorStop(0, 'rgba(250,236,214,0)'); gr.addColorStop(1, 'rgba(250,236,214,.95)'); g.fillStyle = gr; g.fillRect(r.x, r.y + r.h - 14, r.w, 14); }
          const th = Math.max(24, r.h * r.h / b.nat), ty = r.y + (r.h - th) * (scroller.y / scroller.max);
          rr(r.x + r.w - 3, ty, 3, th, 1.5); g.fillStyle = '#c9a98266'; g.fill();
        }
      } else b.draw(cx + padX, y, inner, t);
      y += hs[k];
    });
    if (o.front) o.front(cx, cy, cw, t);
    g.restore();
  }
  function show(html) { openCard({ cls: 'show', blocks: [B.p(strip(html)), B.row([{ label: '好', act: 'close' }])] }); }

  /* ---------- flyers drawn above everything: coins bursting out, met bells flying to the album ---------- */
  const flyers = [];
  function drawFlyers(t) {
    for (let k = flyers.length - 1; k >= 0; k--) { const f = flyers[k]; if (t > f.t0 + f.dur) { flyers.splice(k, 1); f.end && f.end(); continue; } if (t >= f.t0) f.draw(clamp((t - f.t0) / f.dur, 0, 1), t); }
  }
  function coinBurst(x, y, n) {
    const t0 = now();
    flyers.push({ t0, dur: 1400, draw(p) {
      const a = p < .15 ? p / .15 : p > .7 ? 1 - (p - .7) / .3 : 1;
      g.save(); g.globalAlpha = a; const yy = y - 10 - p * 40;
      g.font = font(22, CUTE); const s = '+' + n, w = g.measureText(s).width + 23;
      coinIcon(x - w / 2 + 10, yy, 10);
      txt(s, x - w / 2 + 23, yy + 1, { size: 22, align: 'left', color: '#c25a12', stroke: '#fff', strokeW: 3 });
      g.restore();
    } });
    if (reduce) return;
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * .32, d = 46 + Math.random() * 30;
      flyers.push({ t0, dur: 900 + k * 25, draw(p) {
        const e = bezierEase(.2, .7, .4, 1)(p), q = Math.min(1, e / .55);
        const px = x + Math.cos(a) * d * (e < .55 ? q : lerp(1, 1.1, (e - .55) / .45)), py = y + Math.sin(a) * d * (e < .55 ? q : 1) + (e > .55 ? (e - .55) / .45 * 40 : 0);
        g.save(); g.globalAlpha = e < .55 ? 1 : 1 - (e - .55) / .45; coinIcon(px, py, 9 * (e < .55 ? lerp(.4, 1, q) : lerp(1, .8, (e - .55) / .45))); g.restore();
      } });
    }
  }

  /* ======================================================================================================
     win(info): waits until the last gift box has reached its order, then plays every bell once and shows the result.
     info: {stars, moves, best, help, last, coins, total, canDouble, again}
     ====================================================================================================== */
  let winT = 0, coinGain = null, albumPulse = 0, stuckT = 0;
  function win(info) {
    const S = lastS;
    clearTimeout(winT);
    // a gold bell left unused fades away before the result card
    bells.forEach(b => {
      if (!isGold(b.c) || b.vanish) return;
      b.vanish = true;
      const w = Math.max(0, flightEnd - now()) + 200;
      addFx(b, { k: 'path', delay: w, dur: reduce ? 400 : 900, keep: true, fn: p => [0, -G.cw * .9 * E.in(p), 0, lerp(1, .6, p), p < .3 ? 1 : 1 - (p - .3) / .7] });
      busyUntil = Math.max(busyUntil, now() + w + 950);
    });
    const check = () => {
      if (lastS !== S || !S.won) return;
      if (holding.size) rushAll();
      if (deliveries.size) { winT = setTimeout(check, 100); return; }
      const left = busyUntil - now();
      if (left > 0) { winT = setTimeout(check, left + 150); return; }
      showWin(info); dirty();
    };
    if (holding.size && S && S.won) rushAll();
    winT = setTimeout(check, 100);
  }
  const STAR_PTS = [[24, 4], [29.9, 16.5], [43.5, 18.2], [33.5, 27.6], [36.1, 41.1], [24, 34.4], [11.9, 41.1], [14.5, 27.6], [4.5, 18.2], [18.1, 16.5]];
  function star(cx, cy, s, on) {
    g.beginPath(); STAR_PTS.forEach(([x, y], k) => { const px = cx + (x - 24) * s / 48, py = cy + (y - 24) * s / 48; k ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath();
    g.fillStyle = on ? '#f7b520' : '#e2d6c2'; g.fill(); g.lineJoin = 'round'; g.lineWidth = 1.5 * s / 48; g.strokeStyle = on ? '#c97f0a' : '#c9b596'; g.stroke();
  }
  function showWin(info) {
    const st = info.stars, help = info.help === 'extra' ? '加了挂绳' : info.help === 'hint' ? '用了提示' : '', again = !!info.again;
    const best = info.best > 0 ? info.best : 0;
    const steps = (best ? `${info.moves} 步，最少步数：${best}` : `${info.moves} 步`) + (help ? ` · ${help}` : '');
    const gain = again && coinGain && now() - coinGain.t < 20000 ? coinGain : null; coinGain = null;
    const earned = info.coins || 0;
    const W2 = { doubled: again && !info.canDouble && earned > 0, from: gain ? info.total - gain.gained : info.total, to: info.total, t: gain ? now() : 0, dbl: !!info.canDouble };
    const T0 = again ? -1e5 : 0;   // back from the video: no intro
    const blocks = [];
    // stars, popping in one by one
    blocks.push(B.custom(70, (x, y, w, t) => {
      const age = t - modal.t0 - T0;
      [0, 1, 2].forEach(i => {
        const s = i === 1 ? 60 : 48, cx = x + w / 2 + (i - 1) * 58, cy = y + 36 - (i === 1 ? 6 : 0);
        star(cx, cy, s, false);
        if (i < st) {
          const p = clamp((age - 1200 - i * 320) / 500, 0, 1); if (p <= 0) return;
          g.save(); g.translate(cx, cy); const k = E.pop(p); g.scale(k, k); star(0, 0, s, true); g.restore();
          const r = clamp((age - 1270 - i * 320) / 600, 0, 1);
          if (r > 0 && r < 1) { g.beginPath(); g.arc(cx, cy, s / 2 + 4 + r * 10, 0, 6.2832); g.lineWidth = 3; g.strokeStyle = `rgba(255,215,106,${1 - r})`; g.stroke(); }
        }
      });
    }));
    blocks.push(B.p(steps, { size: 15, mb: 8 }));
    if (st < 3) blocks.push(B.small('不用提示、不加挂绳，就能拿满 3 颗星'));
    if (info.last) blocks.push(B.p('试玩版的关卡全部完成了，谢谢光临！'));
    if (info.coins !== undefined) {
      blocks.push(B.custom(() => 30 + (W2.dbl ? 40 : 0), (x, y, w, t) => {
        const age = t - modal.t0 - T0, p = clamp((age - 2200) / 450, 0, 1); if (p <= 0) return;
        g.save(); g.globalAlpha = Math.min(1, p * 2); const sc = E.pop(p); g.translate(x + w / 2, y + 15); g.scale(sc, sc);
        const show2 = W2.doubled ? earned * 2 : earned, s1 = '+' + show2;
        let tot = W2.to; if (W2.t) { const k = clamp((t - W2.t) / 900, 0, 1); tot = Math.round(W2.from + (W2.to - W2.from) * (1 - Math.pow(1 - k, 3))); }
        g.font = font(15, CUTE); const w1 = 22 + g.measureText(s1).width + (W2.doubled ? 34 : 0), s2 = '钱袋 ', w2 = g.measureText(s2).width + g.measureText(String(tot)).width * 1.1;
        const X0 = -(w1 + 12 + w2) / 2;
        if (W2.doubled) glow(X0 + w1 / 2, 0, w1, '#ffd27a', .6);
        coinIcon(X0 + 9, 0, 9); txt(s1, X0 + 22, 1, { size: 17, align: 'left', color: '#c25a12' });
        if (W2.doubled) { g.font = font(17, CUTE); const xx = X0 + 22 + g.measureText(s1).width + 4; rr(xx, -9, 30, 18, 9); g.fillStyle = '#e0412f'; g.fill(); txt('翻倍', xx + 15, .5, { size: 11, color: '#fff' }); }
        const x2 = X0 + w1 + 12; const tw = txt(s2, x2, 1, { size: 14, align: 'left', color: '#9a7a64' }); txt(String(tot), x2 + tw, 1, { size: 16, align: 'left', color: '#8a4a16' });
        g.restore();
        if (W2.dbl) {
          const q = clamp((age - 2450) / 450, 0, 1); if (q <= 0) return;
          const fr = freeAd(); g.font = font(15, CUTE); const lab = fr ? '免费领取双倍铜钱' : '看视频，铜钱翻倍', bw = g.measureText(lab).width + (fr ? 32 : 46), bx = x + (w - bw) / 2, by = y + 34, pr = isPressed('dbl');
          g.save(); g.globalAlpha = Math.min(1, q * 2); g.translate(bx + bw / 2, by + 16 + (pr ? 2 : 0)); g.scale(E.pop(q), E.pop(q)); g.translate(-bw / 2, -16);
          g.shadowColor = fr ? '#a8352a' : '#1d4f9e'; g.shadowOffsetY = pr ? 1 : 3; rr(0, 0, bw, 32, 16); const gr = g.createLinearGradient(0, 0, 0, 32); gr.addColorStop(0, fr ? '#f37a5c' : '#4a8ff0'); gr.addColorStop(1, fr ? '#d9473a' : '#2a6fd6'); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
          if (fr) txt(lab, bw / 2, 17, { size: 15, color: '#fff' }); else { ICON.play(18, 16, 12, '#fff'); txt(lab, 30, 17, { size: 15, align: 'left', color: '#fff' }); }
          g.restore();
          hit({ x: bx, y: by, w: bw, h: 32 }, () => act({ act: 'double' }), { id: 'dbl' });
        }
      }));
    }
    blocks.push(B.gap(6));
    blocks.push(B.row([{ label: '再玩一次', alt: true, act: 'replay' }, info.last ? { label: '全部关卡', act: 'levels' } : { label: '下一关', act: 'next' }]));
    blocks.push(B.lnks([{ label: '图鉴', act: 'album', icon: ICON.album }, { label: '分享给好友', act: 'share', icon: (x, y, s, c) => { const k = s / 24; g.strokeStyle = c; g.lineWidth = 2.2 * k; g.lineCap = 'round'; g.beginPath(); g.arc(x - 6 * k, y, 2.6 * k, 0, 6.3); g.moveTo(x + 8.6 * k, y - 6 * k); g.arc(x + 6 * k, y - 6 * k, 2.6 * k, 0, 6.3); g.moveTo(x + 8.6 * k, y + 6 * k); g.arc(x + 6 * k, y + 6 * k, 2.6 * k, 0, 6.3); g.stroke(); g.beginPath(); g.moveTo(x - 3.6 * k, y - 1.3 * k); g.lineTo(x + 3.6 * k, y - 4.7 * k); g.moveTo(x - 3.6 * k, y + 1.3 * k); g.lineTo(x + 3.6 * k, y + 4.7 * k); g.stroke(); } }]));
    // petals drifting down inside the card, the closed gift box above it
    const pet = reduce ? [] : Array.from({ length: 10 }, (_, k) => ({ x: .05 + k * .096, col: PETALS[k % PETALS.length], dur: 4200 + (k * 7 % 5) * 500, d: (k * .53) % 3 * 1000, dx: k % 2 ? 26 : -22 }));
    openCard({ cls: again ? 'win again' : 'win', title: st >= 3 ? '完美！' : st === 2 ? '不错呀～' : '继续努力！', inTitle: true, top: 70, above: 60, blocks, w: 350,
      behind(cx, cy, cw, t) {
        const age = t - modal.t0 - T0, p = clamp((age - 100) / 600, 0, 1), k = E.pop(p), gw = 120, gh = gw * 249 / 256;
        g.save(); g.globalAlpha *= Math.min(1, p * 2); g.translate(W / 2, cy - 64 + gh / 2); g.scale(k, k); g.shadowColor = '#4a2a3a55'; g.shadowBlur = 10; g.shadowOffsetY = 8;
        pic(CH + 'gift-closed', -gw / 2, -gh / 2, gw, gh); g.restore();
      },
      front(cx, cy, cw, t) {
        g.save(); g.beginPath(); g.rect(cx + 10, cy + 10, cw - 20, modal.rect.h - 20); g.clip();
        pet.forEach(q => { const u = (((t - modal.t0 - q.d) % q.dur) + q.dur) % q.dur / q.dur; if (t - modal.t0 < q.d) return;
          g.globalAlpha = u < .1 ? u * 8 : u > .85 ? (1 - u) / .15 * .8 : .8; g.fillStyle = q.col;
          g.save(); g.translate(cx + cw * q.x + q.dx * u, cy - 10 + u * (modal.rect.h + 20)); g.rotate(u * 6); g.beginPath(); g.ellipse(0, 0, 4, 2.6, 0, 0, 6.2832); g.fill(); g.restore(); });
        g.restore();
      } });
    if (again) return;
    buzz('heavy', [30, 60, 30]);
    [7, 0, 6, 1, 2, 4, 5, 3].forEach((c, k) => voice(c, k * .16, .7));
    for (let k = 0; k < st; k++) later(() => { if (modal && /win/.test(modal.o.cls)) voice(5, 0, .6, 1 + k * .5); }, (reduce ? 450 : 1500) + k * (reduce ? 250 : 320));
    modal.coins = W2;
  }
  // o: {gained, total}: coins just came in (doubled win, a goal, a gift box)
  function coins(o) {
    purse(o.total, true);
    const cls = modal ? modal.o.cls : '';
    if (cls === 'goals' || cls === 'journey') {
      const at = lastBtnRect || { x: W / 2, y: H / 2, w: 0, h: 0 };
      coinBurst(at.x + at.w / 2, at.y + at.h / 3, o.gained);
      [0, 2, 4].forEach((k, j) => tone(PENTA[k] * 2, .6, .04, [[1, 1], [2.7, .15]], 'sine', j * .07));
      return;
    }
    if (/win/.test(cls) && modal.coins) {
      const c = modal.coins; c.dbl = false; c.doubled = true; c.from = o.total - o.gained; c.to = o.total; c.t = reduce ? 0 : now();
      tone(PENTA[5] * 2, .5, .04, [[1, 1], [2.7, .2]], 'sine', 0); tone(PENTA[7] * 2, .6, .04, [[1, 1], [2.7, .2]], 'sine', .12);
      dirty(); return;
    }
    coinGain = Object.assign({}, o, { t: now() });
  }
  let lastBtnRect = null;   // where the last dialog tap was (coins burst from there)

  // No legal moves left: no dialog, no text. The button that gets the player out lights up and hops (drawTools).
  function stuck() { stuckT = now(); dirty(); }

  /* ======================================================================================================
     Rule cards (teach) and the new-bell card (meet)
     ====================================================================================================== */
  // a bell sprite centred at (x, y)
  function bellAt(c, h, x, y, size, v = '') { const sp = bellSprite(c, h, size, v); if (sp) g.drawImage(sp.cv, x - size / 2 - sp.pad, y - size / 2 - sp.pad, size + sp.pad * 2, size + sp.pad * 2); }
  const cordLine = (x, y0, y1) => { g.fillStyle = '#b0573c'; g.fillRect(x - 1.5, y0, 3, y1 - y0); };
  function teach(kind, onShown) {
    if (startOpen || modal) return whenFree(() => teach(kind, onShown));
    const S = lastS, R = S && S.rules, free = S && S.sh ? S.sh.flat().filter(o => !o.h && TEAS[o.c]).map(o => o.c) : [];
    let title, fig, p, small;
    if (kind === 'seal') {
      const n = (R && Math.max(...R.seal)) || 2, k = free.length ? free : [0, 1], cw = 52;
      title = '封条挂绳'; p = '贴着封条的挂绳先不能动：\n上面的风铃取不下来，也挂不上去。'; small = '红印上的数字是还要装好几串风铃。\n数到 0，封条就揭开了。';
      fig = B.custom(cw * 2.4 + 12, (x, y, w) => {
        const cx = x + w / 2, h = cw * 2.4; cordLine(cx, y, y + h);
        bellAt(k[0] || 0, 0, cx, y + h * .08 + cw / 2, cw, 'seal'); bellAt(k[k.length - 1] || 1, 0, cx, y + h * .52 + cw / 2, cw, 'seal');
        drawSeal({ x: cx - cw * .7, y: y - cw * .1, w: cw * 1.4, h: h }, cw, { n, born: 0 }, now());
      });
    } else if (kind === 'link') {
      const tied = S && S.sh ? S.sh.flat().filter(o => o.t) : [], a = tied[0] ? tied[0].c : 0, b2 = tied[1] ? tied[1].c : 1, cw = 52;
      title = '连环铃'; p = '红线牵着两只风铃：\n被牵着的风铃取不下来。'; small = '两头都露到最下面，红线就松开了。\n同样的风铃可以挂在它下面。';
      fig = B.custom(cw * 2.4 + 12, (x, y, w) => {
        const bw = cw * 2.8, bh = cw * 2.4, ox = x + (w - bw) / 2, X = f => ox + bw * f, Y = f => y + bh * f;
        cordLine(X(.27), y, Y(.72)); cordLine(X(.73), y, Y(.72));
        bellAt(a, 0, X(.27), Y(.42), cw); bellAt(b2, 0, X(.73), Y(.68), cw);
        g.strokeStyle = '#c8261c'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(X(.27), Y(.4)); g.bezierCurveTo(X(.27), Y(.84), X(.73), Y(.92), X(.73), Y(.66)); g.stroke();
        [[.27, .42], [.73, .68]].forEach(([fx, fy]) => { const r = cw * .12, kx = X(fx), ky = Y(fy) - cw / 2 + cw * .44; const gr = g.createRadialGradient(kx - r * .3, ky - r * .3, 0, kx, ky, r); gr.addColorStop(0, '#ff7a62'); gr.addColorStop(.65, '#c8261c'); g.fillStyle = gr; g.beginPath(); g.arc(kx, ky, r, 0, 6.2832); g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff2dc'; g.stroke(); });
      });
    } else if (kind === 'lock') {
      const R2 = R && R.lock ? R.lock : [], li = R2.findIndex(c => c >= 0), c = li >= 0 ? R2[li] : 0, cw = 44;
      const k = S && S.sh && li >= 0 && S.sh[li] ? S.sh[li].filter(o => !o.h && TEAS[o.c]).map(o => o.c) : [];
      title = '风铃锁'; p = '锁上画着哪种风铃，\n就先装好一串那种，锁才会打开。'; small = `打开前，这根挂绳不能取，也不能放。\n现在要先装好一串${nm(c)}。`;
      fig = B.custom(cw * 3.3 + 12, (x, y, w) => {
        const cx = x + w / 2, h = cw * 3.3; cordLine(cx, y, y + h * .62);
        bellAt(k[0] != null ? k[0] : 1, 0, cx, y + h * .04 + cw * .525, cw * 1.05); bellAt(k[1] != null ? k[1] : 2, 0, cx, y + h * .32 + cw * .525, cw * 1.05);
        drawLock(cx, y + h - cw * 1.5 * 176 / 240 - cw * .2, cw * 1.34, c, now() / 1000, 0);
      });
    } else if (kind === 'gold') {
      const c = free.length ? free[free.length - 1] : 0, cw = 44;
      title = '金铃'; p = '金铃是百搭的：它能挂在任何风铃下面，\n任何风铃也能挂在它下面。'; small = '三只同种加金铃就算一串，\n多出来的那只同种风铃，\n不管压在哪里都会一起收走。\n金铃用不用都行。';
      fig = B.custom(cw * 3.6 + 16, (x, y, w) => {
        const cx = x + w / 2; cordLine(cx, y, y + cw * 3.6 + 8);
        [c, c, Logic.GOLD, c].forEach((k2, i) => {
          const by = y + 4 + cw / 2 + i * cw * .9;
          if (isGold(k2)) glow(cx, by, cw * .7, '#ffe08a', .8);
          bellAt(k2, 0, cx, by, cw);
          if (isGold(k2)) { const fs = 10, bw2 = fs * 2.4, bh2 = fs * 1.4; rr(cx + cw * .1, by + cw * .18, bw2, bh2, bh2 / 2); g.fillStyle = '#d6402f'; g.fill(); g.lineWidth = 1; g.strokeStyle = '#fff3dc'; g.stroke(); txt('百搭', cx + cw * .1 + bw2 / 2, by + cw * .18 + bh2 / 2 + .5, { size: fs, color: '#fff8e8' }); }
        });
      });
    } else if (kind === 'box') {
      const c = free.length ? free[free.length - 1] : 0, cw = 40;
      title = '小盒子'; p = '小盒子最多放 2 只\n同一种风铃。'; small = '走不通时，先把风铃放进去，\n之后再拿出来。过关时它要是空的。';
      fig = B.custom(cw * 1.5375 * 728 / 246 + 10, (x, y, w) => {
        const bw = cw * 1.5375, bh = bw * 728 / 246, cx = x + w / 2;
        g.save(); g.shadowColor = '#4a2a3a44'; g.shadowBlur = 4; g.shadowOffsetY = 3; pic(UI + 'box', cx - bw / 2, y, bw, bh); g.restore();
        bellAt(c, 0, cx, y + cw * 1.66, cw * .8); bellAt(c, 0, cx, y + cw * 2.97, cw * .8);
      });
    } else {
      let t = R && R.only ? R.only.find(c => c >= 0) : -1; if (t == null || t < 0) t = 0;
      const cw = 52;
      title = '专用挂钩'; p = '玉色挂钩只挂小牌子上画的那种风铃。'; small = `现在这根只挂${TEAS[t].z}。\n挂上去以后，取下来和平常一样。`;
      fig = B.custom(cw * 2.2 + 12, (x, y, w) => {
        const cx = x + w / 2, h = cw * 2.2; cordLine(cx, y, y + h * .7);
        const hk = tinted(UI + 'hook', 'rgba(110,210,160,.55)'), hh = cw * .5, hw = hh * 45 / 80;
        [.12, .4].forEach(f => { g.save(); g.shadowColor = '#9ff0c8'; g.shadowBlur = 4; pic(hk, cx - hw / 2, y + h * f, hw, hh); g.restore(); });
        const r = cw * .45, ty = y + h - r;
        const gr = g.createRadialGradient(cx - r * .2, ty - r * .3, 0, cx, ty, r); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(.7, '#f4e6cf');
        g.beginPath(); g.arc(cx, ty, r, 0, 6.2832); g.fillStyle = gr; g.fill(); g.lineWidth = 3; g.strokeStyle = '#7cc9a2'; g.stroke();
        bellAt(t, 0, cx, ty, r * 1.68);
      });
    }
    openCard({ cls: 'teach', title, blocks: [B.gap(4), fig, B.gap(6), B.p(p, { mb: 6 }), B.small(small), B.row([{ label: '知道了', act: 'close' }])] });
    if (typeof onShown === 'function') onShown();
  }
  /* First meeting with bells the player has not collected yet: one card per bell (picture, name, source, story);
     the last button "收进图鉴" sends them flying into the album button. */
  function meet(kinds, onDone) {
    if (startOpen || modal) return whenFree(() => meet(kinds, onDone));
    const ks = [...new Set(kinds)].filter(k => TEAS[k]);
    const done = () => { if (onDone) onDone(); };
    if (!ks.length) return done();
    let i = 0, bellR = null;
    const page = () => {
      const k = ks[i], b = TEAS[k], last = i === ks.length - 1;
      const blocks = [
        B.custom(108, (x, y, w, t) => {
          const cx = x + w / 2, cy = y + 52;
          const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 52); gr.addColorStop(0, '#fff6dc'); gr.addColorStop(.35, '#fff6dc'); gr.addColorStop(.62, '#ffe9b833'); gr.addColorStop(.72, '#ffe9b800');
          g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 52, 0, 6.2832); g.fill();
          const u = ((t / 2600) % 2), sw = reduce ? 0 : lerp(-4, 4, E.sine(u > 1 ? 2 - u : u));
          g.save(); g.translate(cx, cy - 52 + 104 * .06); g.rotate(sw * Math.PI / 180); g.translate(-cx, -(cy - 52 + 104 * .06));
          const sp = bellSprite(k, 0, 100); if (sp) g.drawImage(sp.cv, cx - 50 - sp.pad, cy - 50 - sp.pad, 100 + sp.pad * 2, 100 + sp.pad * 2);
          g.restore();
          bellR = { x: cx - 50, y: cy - 50, w: 100, h: 100 };
        }),
        B.p(b.z, { size: 26, font: CUTE, color: '#a2402e', ls: .08, lh: 1.25, mb: 2 })
      ];
      if (b.s) blocks.push(B.p(b.s, { size: 13, color: '#9a7050', mb: 8, lh: 1.4 }));
      blocks.push(B.p(b.t || '', { size: 15, lh: 1.65, align: 'left', indent: true, mb: 10 }));
      if (ks.length > 1) blocks.push(B.custom(18, (x, y, w) => { const tot = ks.length * 8 + (ks.length - 1) * 7; ks.forEach((_, j) => { g.beginPath(); g.arc(x + (w - tot) / 2 + j * 15 + 4, y + 4, 4, 0, 6.2832); g.fillStyle = j === i ? '#d4574a' : '#e6cdb6'; g.fill(); }); }));
      blocks.push(B.row([{ label: last ? '收进图鉴' : '下一个', fn: () => { if (last) finish(); else { i++; page(); } } }]));
      openCard({ cls: 'meet', title: '新风铃', blocks, onBack: () => {} });
      modal.keep = i > 0;
      later(() => voice(k, 0, .8), 120);
    };
    const finish = () => {
      const from = bellR ? Object.assign({}, bellR) : { x: W / 2 - 50, y: H / 2 - 50, w: 100, h: 100 };
      modal = null; scroller = null; dirty();
      const to = L.bAlbum;
      const land = () => { albumPulse = now(); tone(PENTA[5] * 2, .6, .04, [[1, 1], [2.7, .2]], 'sine', 0); tone(PENTA[7] * 2, .7, .04, [[1, 1], [2.7, .2]], 'sine', .12); buzz('light', 12); done(); flushWaiting(); };
      if (reduce || startOpen) return land();
      const t0 = now(), fx = from.x + from.w / 2, fy = from.y + from.h / 2, tx = to.x + to.w / 2, ty = to.y + to.h / 2, dx = tx - fx, dy = ty - fy;
      ks.forEach((k, n) => flyers.push({ t0: t0 + n * 110, dur: 720, end: n === ks.length - 1 ? land : null, draw(p) {
        const e = bezierEase(.4, 0, .6, 1)(p);
        const x = e < .4 ? lerp(0, dx * .35, e / .4) : lerp(dx * .35, dx, (e - .4) / .6), y = e < .4 ? lerp(0, dy * .2 - 40, e / .4) : lerp(dy * .2 - 40, dy, (e - .4) / .6);
        const sc = e < .4 ? lerp(1, .8, e / .4) : lerp(.8, .22, (e - .4) / .6), rot = (e < .4 ? lerp(0, -8, e / .4) : lerp(-8, 6, (e - .4) / .6)) * Math.PI / 180;
        g.save(); g.translate(fx + x, fy + y); g.rotate(rot); g.scale(sc, sc); bellAt(k, 0, 0, 0, from.w); g.restore();
      } }));
    };
    page();
  }

  /* ======================================================================================================
     Video placeholders, boosters for coins or a video, today's limit
     ====================================================================================================== */
  function adBox(label, sub, ms, tall) {
    return B.custom(tall ? 150 : 110, (x, y, w, t) => {
      const h = tall ? 140 : 100; rr(x, y + 4, w, h, 12); g.fillStyle = '#2a2140'; g.fill();
      txt(label, x + w / 2, y + 4 + h / 2 - 18, { size: 16, font: SYS, weight: 700, color: '#fff' });
      txt(sub, x + w / 2, y + 4 + h / 2 + 4, { size: 12, font: SYS, color: '#c8b8e0', maxW: w - 24 });
      const bx = x + 14, bw = w - 28, by = y + 4 + h - 26; rr(bx, by, bw, 8, 4); g.fillStyle = '#ffffff22'; g.fill();
      const k = clamp((t - modal.t0) / (ms || 3000), 0, 1); if (k > 0) { rr(bx, by, Math.max(8, bw * k), 8, 4); g.fillStyle = '#ffd98a'; g.fill(); }
    });
  }
  function ad(what, ms) { openCard({ cls: 'ad', title: '看段视频', blocks: [B.p(`看完一段短视频，就能得到${tr(what)}。`), adBox('激励视频', '占位演示：这里会播放平台的真实广告', ms), B.row([{ label: '不看了', alt: true, act: 'close' }])] }); }
  function interstitial(ms) { openCard({ cls: 'inter', title: '休息一下', blocks: [adBox('插屏广告', '占位演示：这里会显示平台的插屏广告', ms, true), B.row([{ label: '关闭', alt: true, act: 'close' }])], w: 370 }); }
  function costLine(o) {
    const s = o.enough ? `花 ${o.cost} 铜钱（钱袋里有 ${o.coins}）` : `铜钱不够（要 ${o.cost}，只有 ${o.coins}）`;
    return B.custom(26, (x, y, w) => { g.font = font(13, SYS); const tw = g.measureText(s).width + 20; coinIcon(x + (w - tw) / 2 + 8, y + 9, 8); txt(s, x + (w - tw) / 2 + 20, y + 9, { size: 13, font: SYS, align: 'left', color: '#7a6650' }); });
  }
  function pay(o) {
    const title = { hint: '再要一次提示', undo: '再撤销一步', extra: '加一根挂绳' }[o.booster] || `要${tr(o.what || '')}`;
    const fr = freeAd(), lead = (o.booster === 'extra' ? '多一根空挂绳，就有地方腾挪了。' : '免费的次数用完了。') + (fr ? '\n可以免费领取，也可以用铜钱换。' : '\n看段短视频，或者用铜钱换。');
    openCard({ cls: 'pay', title, blocks: [B.p(lead), costLine(o), B.gap(8),
      B.row([{ label: '用铜钱', alt: true, act: 'payCoins', disabled: !o.enough, badge: ['coin', o.cost] }, { label: fr ? '免费领取' : '看视频', act: 'payAd', badge: fr ? null : ['ad', 0] }]),
      B.lnks([{ label: '不用了', act: 'close' }])] });
  }
  function daily(o) {
    const fr = freeAd();
    openCard({ cls: 'pay', title: '今天玩够啦', blocks: [B.p(`今天的 ${o.limit} 个新关卡玩过了，明天再送 ${o.limit} 关。\n现在就想玩第 ${o.level} 关？${fr ? '可以免费领取，也可以用铜钱换。' : '看段视频或用铜钱换。'}`), costLine(o), B.gap(8),
      B.row([{ label: '用铜钱', alt: true, act: 'dayCoins', disabled: !o.enough, badge: ['coin', o.cost] }, { label: fr ? '免费领取' : '看视频', act: 'dayAd', badge: fr ? null : ['ad', 0] }]),
      B.lnks([{ label: '明天再玩', act: 'close' }])] });
  }

  /* ======================================================================================================
     Level select: chapters of ten, each under its background's name; opens at the current chapter
     o: {count, unlocked, stars: {level: n}, current, per, hard, dayLeft}
     ====================================================================================================== */
  function lockIcon(x, y, s, c) { const k = s / 16; g.fillStyle = c; rr(x - 5 * k, y - 1 * k, 10 * k, 8 * k, 2 * k); g.fill(); g.strokeStyle = c; g.lineWidth = 1.8 * k; g.beginPath(); g.arc(x, y - 3 * k, 3 * k, Math.PI, 0); g.lineTo(x + 3 * k, y - 1 * k); g.moveTo(x - 3 * k, y - 3 * k); g.lineTo(x - 3 * k, y - 1 * k); g.stroke(); }
  function mapIcon(x, y, s, c) { const k = s / 24; g.strokeStyle = c; g.lineWidth = 2 * k; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - 9 * k, y - 6 * k); g.lineTo(x - 3 * k, y - 9 * k); g.lineTo(x + 3 * k, y - 6 * k); g.lineTo(x + 9 * k, y - 9 * k); g.lineTo(x + 9 * k, y + 6 * k); g.lineTo(x + 3 * k, y + 9 * k); g.lineTo(x - 3 * k, y + 6 * k); g.lineTo(x - 9 * k, y + 9 * k); g.closePath(); g.moveTo(x - 3 * k, y - 9 * k); g.lineTo(x - 3 * k, y + 6 * k); g.moveTo(x + 3 * k, y - 6 * k); g.lineTo(x + 3 * k, y + 9 * k); g.stroke(); }
  function levels(o) {
    const per = o.per || o.count, groups = [];
    for (let a = 1, k = 0; a <= o.count; a += per, k++) groups.push({ k, a, n: Math.min(per, o.count - a + 1) });
    const left = lastS && lastS.dayLeft !== undefined ? lastS.dayLeft : (o.dayLeft !== undefined ? o.dayLeft : null);
    const hard = L2 => o.hard ? !!o.hard[L2] : !!(window.LEVELS && LEVELS[L2 - 1] && LEVELS[L2 - 1].hard);
    const GAP = 8, BH = 58, HEAD = o.per ? 34 : 0;
    const geo = w => { const bw = (w - GAP * 4) / 5; return { bw, gh: n => HEAD + Math.ceil(n / 5) * (BH + GAP) + 4 }; };
    const list = {
      flex: true,
      h(w) { const q = geo(w); return groups.reduce((s2, gr) => s2 + q.gh(gr.n), 0); },
      start(w) { const q = geo(w); let y = 0; for (const gr of groups) { if (o.current >= gr.a && o.current < gr.a + gr.n) return Math.max(0, y - 4); y += q.gh(gr.n); } return 0; },
      draw(x, y, w) {
        const q = geo(w);
        groups.forEach(gr => {
          if (HEAD) {
            const off = gr.a > o.unlocked;
            g.save(); if (off) g.globalAlpha *= .5;
            const tw = txt(`第${CHN[gr.k] || gr.k + 1}章`, x, y + HEAD / 2 + 2, { size: 18, align: 'left', color: '#c8372a', ls: .06 });
            if (SCENES[gr.k]) txt(SCENES[gr.k].z, x + tw + 8, y + HEAD / 2 + 4, { size: 13, align: 'left', color: '#9a7a64', ls: .04 });
            g.restore();
          }
          for (let j = 0; j < gr.n; j++) {
            const L2 = gr.a + j, bx = x + (j % 5) * (q.bw + GAP), by = y + HEAD + Math.floor(j / 5) * (BH + GAP) + 2;
            const s2 = o.stars[L2] || 0, locked = L2 > o.unlocked, cur = o.current === L2, id = 'lv' + L2, pr = isPressed(id) && !locked;
            g.save(); if (locked) g.globalAlpha *= .45; g.translate(0, pr ? 2 : 0);
            rr(bx, by, q.bw, BH, 16); g.fillStyle = cur ? '#e8604a' : '#f2b3ad'; g.fill();
            rr(bx + 2.5, by + 2.5, q.bw - 5, BH - 7, 13.5);
            if (locked) g.fillStyle = '#efe3cb'; else { const gg = g.createLinearGradient(0, by, 0, by + BH); gg.addColorStop(0, cur ? '#ffe9df' : '#fffaf2'); gg.addColorStop(1, cur ? '#ffd9cc' : '#ffeede'); g.fillStyle = gg; }
            g.fill();
            if (locked) lockIcon(bx + q.bw / 2, by + BH / 2 - 4, 16, '#9b8664');
            else txt(String(L2), bx + q.bw / 2, by + BH / 2 - (s2 ? 6 : 2), { size: 21, color: '#4a2a3a', maxW: q.bw - 8 });
            if (s2) txt('★'.repeat(s2), bx + q.bw / 2, by + BH - 15, { size: 11, font: SYS, color: '#e39a12', ls: .1 });
            if (hard(L2)) { g.save(); g.translate(bx + q.bw - 3.5, by + 2.5); g.rotate(-10 * Math.PI / 180); rr(-8.5, -8.5, 17, 17, 5); g.fillStyle = '#c8372a'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff3dc'; g.stroke(); txt('难', 0, .5, { size: 11, color: '#fff3dc' }); g.restore(); }
            g.restore();
            if (!locked) hit({ x: bx, y: by, w: q.bw, h: BH }, () => act({ lv: L2 }), { id });
          }
          y += q.gh(gr.n);
        });
      }
    };
    const blocks = [B.custom(40, (x, y, w) => {
      g.font = font(15, CUTE); const lab = '游历图卷', bw = g.measureText(lab).width + 50, bx = x + (w - bw) / 2, by = y, pr = isPressed('lvmap');
      g.save(); g.translate(0, pr ? 2 : 0); rr(bx, by, bw, 32, 16); const gr = g.createLinearGradient(0, by, 0, by + 32); gr.addColorStop(0, '#fff9ec'); gr.addColorStop(1, '#f8e9cc'); g.fillStyle = gr; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#e2b77a'; g.stroke();
      mapIcon(bx + 22, by + 16, 18, '#a2402e'); txt(lab, bx + 36, by + 17, { size: 15, align: 'left', color: '#a2402e' });
      if (markN.map) dot(bx + bw - 4, by + 3, 4.5);
      g.restore();
      hit({ x: bx, y: by, w: bw, h: 32 }, () => btn('bMap'), { id: 'lvmap' });
    })];
    if (left !== null) blocks.push(B.small(left > 0 ? `今天还能免费玩 ${left} 个新关卡` : '今天的免费新关卡玩完了，玩过的关随时能重玩', { mb: 6 }));
    blocks.push(list, B.gap(12), B.row([{ label: '关闭', alt: true, act: 'close' }]));
    openCard({ cls: 'levels', title: '选关', blocks, w: 370 });
  }

  /* ======================================================================================================
     Album: every bell kind and background, collected or not. Tap a bell to hear it and read its source.
     o: {bells: [{id, got, chapter}], scenes: [{id, got}], scene, auto}
     ====================================================================================================== */
  let albSel = -1, albTab = 0;   // albTab: 0 bells, 1 backgrounds
  function album(o) {
    const again = modal && modal.o.cls === 'album';
    if (!again) { albSel = -1; albTab = 0; }
    const nb = o.bells.filter(b => b.got).length, ns = o.scenes.filter(x => x.got).length;
    const bl = o.bells.filter(b => TEAS[b.id]), sl = o.scenes.filter(x => SCENES[x.id]);
    const geo = w => { const cols = Math.max(4, Math.floor((w + 4) / 56)), bw = (w - (cols - 1) * 4) / cols, bh = 62; const sw = (w - 16) / 3, sh = sw * 1.5 + 26; return { cols, bw, bh, sw, sh }; };
    const CAP = 46;
    const height = w => { const q = geo(w); return albTab ? Math.ceil(sl.length / 3) * (q.sh + 8) + 44 : CAP + 8 + Math.ceil(bl.length / q.cols) * (q.bh + 6); };
    // two tabs: 风铃 | 背景
    const tabs = B.custom(46, (x, y, w) => {
      const gap = 8, tw = (w - gap) / 2, th = 36;
      [['风铃', nb, o.bells.length], ['背景', ns, o.scenes.length]].forEach(([lab, a, b], k) => {
        const tx = x + k * (tw + gap), on = albTab === k, id = 'at' + k, pr = isPressed(id);
        g.save(); g.translate(0, pr ? 1 : 0);
        rr(tx, y, tw, th, th / 2);
        if (on) { const gr = g.createLinearGradient(0, y, 0, y + th); gr.addColorStop(0, '#f37a5c'); gr.addColorStop(1, '#d9473a'); g.fillStyle = gr; g.fill(); }
        else { g.fillStyle = '#fff3e2'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#efc8b2'; g.stroke(); }
        g.font = font(17, CUTE); const lw = g.measureText(lab).width; g.font = font(13, NUM, 600); const nw = g.measureText(`${a}/${b}`).width;
        const sx = tx + (tw - lw - 6 - nw) / 2;
        txt(lab, sx, y + th / 2 + 1, { size: 17, align: 'left', color: on ? '#fff' : '#a0523e', ls: .04 });
        txt(`${a}/${b}`, sx + lw + 6, y + th / 2 + 2, { size: 13, font: NUM, weight: 600, align: 'left', color: on ? '#ffe6dc' : '#b59580' });
        g.restore();
        hit({ x: tx, y, w: tw, h: th }, () => { if (albTab === k) return; albTab = k; if (scroller) scroller.y = 0; dirty(); }, { id });
      });
    });
    const list = {
      flex: true, h: height,
      draw(x, y, w) {
        const q = geo(w);
        if (!albTab) {
        // caption
        rr(x, y, w, CAP, 12); g.fillStyle = '#fff7ec'; g.fill(); g.save(); g.setLineDash([4, 3]); g.lineWidth = 1.5; g.strokeStyle = '#ecc9b4'; g.stroke(); g.restore();
        if (albSel >= 0 && TEAS[albSel]) { const t2 = TEAS[albSel]; txt(t2.z, x + 10, y + (t2.s ? 15 : CAP / 2), { size: 16, align: 'left', color: '#c8372a', ls: .04 }); if (t2.s) txt(t2.s, x + 10, y + 33, { size: 12, font: SYS, align: 'left', color: '#7a4a3a', maxW: w - 20 }); }
        else txt('点一下收集到的风铃，听听它的声音', x + 10, y + CAP / 2, { size: 13, font: SYS, align: 'left', color: '#9a7a64', maxW: w - 20 });
        y += CAP + 8;
        bl.forEach((b, j) => {
          const bx = x + (j % q.cols) * (q.bw + 4), by = y + Math.floor(j / q.cols) * (q.bh + 6), on = albSel === b.id;
          rr(bx, by, q.bw, q.bh, 12); g.fillStyle = b.got ? (on ? '#fff1d6' : '#fff7ec') : '#f3e8da'; g.fill();
          g.save(); if (!b.got) g.setLineDash([4, 3]); g.lineWidth = on ? 2 : 1.5; g.strokeStyle = on ? '#e0a34a' : '#f2d3c4'; g.stroke(); g.restore();
          if (b.got) bellAt(b.id, 0, bx + q.bw / 2, by + 24, 40);
          else { const im = img(bellKey(b.id, 0)); if (im) { g.save(); g.globalAlpha *= .22; g.drawImage(tinted(bellKey(b.id, 0), '#000') || im, bx + q.bw / 2 - 20, by + 4, 40, 40); g.restore(); } }
          txt(b.got ? TEAS[b.id].z : `第${CHN[b.chapter] || b.chapter + 1}章`, bx + q.bw / 2, by + q.bh - 10, { size: 12, color: b.got ? '#7a4a3a' : '#ae9a88', maxW: q.bw - 4 });
          if (b.got) hit({ x: bx, y: by, w: q.bw, h: q.bh }, () => { albSel = b.id; voice(b.id, 0, .7); dirty(); }, { id: 'ab' + b.id });
        });
        return;
        }
        sl.forEach((x2, j) => {
          const on = x2.id === o.scene, bx = x + (j % 3) * (q.sw + 8), by = y + Math.floor(j / 3) * (q.sh + 8), name = SCENES[x2.id].z.replace(/ · /g, '·');
          rr(bx, by, q.sw, q.sh, 12); g.fillStyle = '#fff7ec'; g.fill(); g.lineWidth = 2; g.strokeStyle = on ? '#e8604a' : '#f2d3c4'; g.stroke();
          if (on) { rr(bx - 2, by - 2, q.sw + 4, q.sh + 4, 14); g.lineWidth = 2; g.strokeStyle = '#ffd7c9'; g.stroke(); }
          g.save(); rr(bx + 4, by + 4, q.sw - 8, (q.sw - 8) * 1.5, 8); g.clip(); pic(SCN + 'thumb-' + x2.id, bx + 4, by + 4, q.sw - 8, (q.sw - 8) * 1.5);
          if (!x2.got) { g.fillStyle = 'rgba(60,50,50,.55)'; g.fillRect(bx, by, q.sw, q.sh); }
          g.restore();
          if (!x2.got) lockIcon(bx + q.sw / 2, by + 4 + (q.sw - 8) * .5, 22, '#fff8ee');
          txt(x2.got ? name : `第${CHN[x2.id] || x2.id + 1}章解锁`, bx + q.sw / 2, by + q.sh - 11, { size: 12, color: x2.got ? '#7a4a3a' : '#ae9a88', maxW: q.sw - 6 });
          if (on) { g.font = font(11, SYS); const ew = g.measureText('使用中').width + 14; rr(bx + q.sw / 2 - ew / 2, by + 8, ew, 18, 9); g.fillStyle = '#e8604a'; g.fill(); txt('使用中', bx + q.sw / 2, by + 17.5, { size: 11, font: SYS, color: '#fff' }); }
          if (x2.got) hit({ x: bx, y: by, w: q.sw, h: q.sh }, () => act({ scene: String(x2.id) }), { id: 'as' + x2.id });
        });
        y += Math.ceil(sl.length / 3) * (q.sh + 8);
        // follow the chapter
        g.font = font(14, CUTE); const lab = '背景跟随章节自动换', aw = g.measureText(lab).width + 62, ax = x + (w - aw) / 2, ay = y + 6;
        rr(ax, ay, aw, 30, 15); g.fillStyle = '#f6e6d6'; g.fill();
        rr(ax + 12, ay + 6, 30, 18, 9); g.fillStyle = o.auto ? '#e8604a' : '#d8c4b2'; g.fill();
        g.beginPath(); g.arc(ax + 12 + (o.auto ? 21 : 9), ay + 15, 7, 0, 6.2832); g.fillStyle = '#fff'; g.fill();
        txt(lab, ax + 50, ay + 15.5, { size: 14, align: 'left', color: '#7a4a3a' });
        hit({ x: ax, y: ay, w: aw, h: 30 }, () => act({ scene: 'auto' }), { id: 'auto' });
      }
    };
    openCard({ cls: 'album', title: '图鉴', blocks: [tabs, list, B.gap(10), B.row([{ label: '关闭', alt: true, act: 'close' }])], w: 370 });
  }

  /* ======================================================================================================
     Journey map (游历图卷): eleven stops on a painted hand-scroll, one per chapter. A stop picks itself and shows
     its line under the map, where a button plays it. A ready gift box sends act('chest', i); the game answers chest().
     o: {chapters: [{from, to, won, stars, chest: 'lock'|'ready'|'open', coins}], current, unlocked}
     ====================================================================================================== */
  let jSel = -1, jLast = null;
  const chestAnim = {};
  function journey(o) {
    const again = modal && modal.o.cls === 'journey';
    jLast = o;
    const ch = o.chapters, unl = o.unlocked || 0;
    const cur = Math.max(0, ch.findIndex(c => o.current >= c.from && o.current <= c.to));
    if (!again || jSel < 0 || jSel >= ch.length) jSel = cur;
    const open = i => i <= cur || ch[i].won > 0 || (unl && ch[i].from <= unl);
    openCard({ cls: 'journey', draw(t, fade) {
      const top = (SAFE.cap ? SAFE.cap.bottom + 4 : SAFE.t + 8), bottom = H - SAFE.b - 12;
      const rh = 190 * 138 / 440, infoH = 64;
      const mw = Math.min(W - 32, 390, (bottom - top - rh + 22 - 8 - infoH) * 2 / 3), mh = mw * 1.5;
      const tot = rh - 22 + mh + 8 + infoH, x0 = (W - mw) / 2, y0 = top + Math.max(0, (bottom - top - tot) / 2);
      const pop = again ? 1 : clamp((t - modal.t0) / 280, 0, 1), sc = again ? 1 : lerp(.92, 1, E.back(pop));
      g.save(); g.globalAlpha = Math.min(1, pop * 1.6); g.translate(W / 2, y0 + tot / 2); g.scale(sc, sc); g.translate(-W / 2, -(y0 + tot / 2));
      const my = y0 + rh - 22;
      hit({ x: x0, y: y0, w: mw, h: tot }, () => {});
      drawMap(x0, my, mw, mh);
      const sec = t / 1000;
      ch.forEach((c, i) => {
        const p = JPOS[i]; if (!p) return;
        const st = !open(i) ? 'lock' : c.won >= c.to - c.from + 1 ? 'done' : 'on';
        const px = x0 + mw * p[0] / 100, py = my + mh * p[1] / 100, r = mw * .112 / 2, side = p[0] < 50 ? 1 : -1;
        // the gift box beside the stop
        const bxp = x0 + mw * (p[0] + side * 10.6) / 100, byp = my + mh * (p[1] - .6) / 100;
        const ca = chestAnim[i] && t - chestAnim[i] < 1500 ? (t - chestAnim[i]) / 1500 : -1;
        if (ca >= 0) {
          const bw = mw * .125; pic(CH + 'gift-open', bxp - bw / 2, byp - bw / 2 * 230 / 256, bw, bw * 230 / 256);
          const lp = E.out(Math.min(1, ca / .6)); g.save(); g.globalAlpha *= 1 - lp; g.translate(bxp + lp * bw * .4, byp - bw * .5 - lp * bw * .9); g.rotate(lp * .6); pic(CH + 'gift-lid', -bw / 2, -bw * 152 / 256 / 2, bw, bw * 152 / 256); g.restore();
        } else if (c.chest === 'ready') {
          const bob = reduce ? 0 : Math.sin(sec / 1.1 * Math.PI * 2) * mw * .008, bw = mw * .125;
          glow(bxp, byp + bob, bw * .95, '#ffd27a', .8 + .2 * Math.sin(sec * 5.7));
          pic(CH + 'gift-closed', bxp - bw / 2, byp - bw / 2 + bob, bw, bw * 249 / 256);
          dot(bxp + bw * .38, byp - bw * .42 + bob, Math.max(3.5, bw * .12));
          hit({ x: bxp - bw * .7, y: byp - bw * .7, w: bw * 1.4, h: bw * 1.4 }, () => { lastBtnRect = { x: bxp - bw / 2, y: byp - bw / 2, w: bw, h: bw }; act({ act: 'chest', n: i }); }, { id: 'jb' + i });
        } else {
          const bw = mw * .08; g.save(); g.globalAlpha *= c.chest === 'open' ? .75 : .45; pic(CH + (c.chest === 'open' ? 'gift-open' : 'gift-closed'), bxp - bw / 2, byp - bw / 2, bw, bw); g.restore();
        }
        // the stop: a round picture of the chapter
        const sel = i === jSel, k = sel ? 1.14 : (i === cur && !reduce ? 1 + .05 * Math.sin(sec * Math.PI) : 1);
        g.save(); g.translate(px, py); g.scale(k, k);
        if (sel) { g.beginPath(); g.arc(0, 0, r + 5, 0, 6.2832); g.fillStyle = '#f2b950'; g.fill(); g.beginPath(); g.arc(0, 0, r + 2.5, 0, 6.2832); g.fillStyle = '#fff'; g.fill(); }
        else { g.shadowColor = '#4a2a1a66'; g.shadowBlur = 4; g.shadowOffsetY = 2; g.beginPath(); g.arc(0, 0, r + 3, 0, 6.2832); g.fillStyle = st === 'lock' ? '#d8c9ad' : '#fff6e2'; g.fill(); g.shadowColor = 'transparent'; }
        g.save(); g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.clip(); pic(SCN + 'thumb-' + i, -r, -r * 1.5, r * 2, r * 3, st === 'lock' ? .55 : 1);
        if (st === 'lock') { g.fillStyle = 'rgba(200,190,170,.45)'; g.fillRect(-r, -r, r * 2, r * 2); }
        g.restore();
        if (st === 'lock') lockIcon(0, 0, r * .9, '#8a6a55');
        if (st === 'done') { const rr2 = r * .38; g.beginPath(); g.arc(r * .7, r * .7, rr2, 0, 6.2832); g.fillStyle = '#d9573f'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(r * .7 - rr2 * .45, r * .7); g.lineTo(r * .7 - rr2 * .1, r * .7 + rr2 * .35); g.lineTo(r * .7 + rr2 * .45, r * .7 - rr2 * .35); g.stroke(); }
        g.restore();
        hit({ x: px - r - 12, y: py - r - 12, w: r * 2 + 24, h: r * 2 + 24 }, () => { jSel = i; tone(PENTA[i % 5] * 2, .5, .04, [[1, 1], [2.7, .15]], 'sine'); dirty(); }, { id: 'js' + i });
      });
      // the little bell marking where the player is
      const pc = JPOS[cur];
      if (pc) { const s2 = mw * .09, bob = reduce ? 0 : Math.sin(sec / 1.6 * Math.PI * 2) * 3; bellAt(0, 0, x0 + mw * pc[0] / 100, my + mh * pc[1] / 100 - s2 * 1.28 + s2 / 2 + bob, s2); }
      // title ribbon over the map's top edge, the close button at its corner
      ribbon(W / 2, y0, 190, '游历图卷');
      const xr = { x: x0 + mw - 34 + 2, y: my + mh * .022, w: 34, h: 34 }, xp = isPressed('jx');
      g.save(); g.shadowColor = '#1b143066'; g.shadowBlur = 6; g.shadowOffsetY = 2; g.beginPath(); g.arc(xr.x + 17, xr.y + 17, 17 * (xp ? .92 : 1), 0, 6.2832); g.fillStyle = '#fff8ea'; g.fill(); g.restore();
      g.beginPath(); g.arc(xr.x + 17, xr.y + 17, 17, 0, 6.2832); g.lineWidth = 1.5; g.strokeStyle = '#e2b77a'; g.stroke(); ICON.close(xr.x + 17, xr.y + 17, 16, '#a2402e');
      hit(xr, () => IN && IN.close && IN.close(), { id: 'jx' });
      // the line under the map for the picked stop
      const iy = my + mh + 8, c = ch[jSel];
      if (c) {
        g.save(); g.shadowColor = '#1b143044'; g.shadowBlur = 10; g.shadowOffsetY = 4; rr(x0, iy, mw, infoH, 14); const gr = g.createLinearGradient(0, iy, 0, iy + infoH); gr.addColorStop(0, '#fff9ec'); gr.addColorStop(1, '#f8e9cc'); g.fillStyle = gr; g.fill(); g.restore();
        rr(x0, iy, mw, infoH, 14); g.lineWidth = 1.5; g.strokeStyle = '#e2b77a'; g.stroke();
        const i = jSel, n = c.to - c.from + 1, isOpen2 = open(i), name = SCENES[i] ? SCENES[i].z : '';
        let lv = c.from;
        if (o.current >= c.from && o.current <= c.to) lv = o.current;
        else if (c.won < n) lv = Math.min(c.to, c.from + c.won, unl ? Math.max(c.from, unl) : 1e9);
        const box = c.chest === 'open' ? '礼盒已打开' : c.chest === 'ready' ? `礼盒可以打开了 · ${c.coins} 铜钱` : `过完 ${n} 关开礼盒 · ${c.coins} 铜钱`;
        const tw = mw - 14 - 10 - 106;
        txt(`第${CHN[i]}章 · ${name}`, x0 + 14, iy + 17, { size: 16, align: 'left', color: '#a2402e', maxW: tw });
        txt(isOpen2 ? `过了 ${c.won} / ${n} 关 · ★ ${c.stars} / ${n * 3}` : `第 ${c.from} 关开始`, x0 + 14, iy + 36, { size: 12, font: SYS, align: 'left', color: '#7a6650', maxW: tw });
        txt(box, x0 + 14, iy + 52, { size: 12, font: SYS, align: 'left', color: '#7a6650', maxW: tw });
        if (isOpen2) pbtn(x0 + mw - 10 - 96, iy + (infoH - 96 * 95 / 300) / 2, 96, lv === o.current ? '继续' : c.won >= n ? '重玩' : '去玩', { lv, id: 'jgo' });
        else { lockIcon(x0 + mw - 64, iy + infoH / 2, 15, '#9a8670'); txt('未到', x0 + mw - 52, iy + infoH / 2 + 1, { size: 14, font: SYS, align: 'left', color: '#9a8670' }); }
      }
      g.restore();
    } });
  }
  // o: {ch, coins, total}: a chapter's gift box opens on the map
  function chest(o) {
    purse(o.total, true);
    [0, 2, 4, 5, 7].forEach((k, j) => tone(PENTA[k % 5] * (k > 4 ? 4 : 2), .7, .045, [[1, 1], [2.7, .15]], 'sine', j * .08));
    buzz('light', 12);
    if (!modal || modal.o.cls !== 'journey') { toast(`礼盒打开了：${o.coins} 铜钱`); return; }
    chestAnim[o.ch] = reduce ? now() - 1400 : now();
    const r = lastBtnRect || { x: W / 2, y: H / 2, w: 0, h: 0 };
    coinBurst(r.x + r.w / 2, r.y + r.h / 3, o.coins);
    dirty();
  }

  /* ======================================================================================================
     Daily goals (今日小目标). o: {list: [{text, have, need, coins, done, got}], box: {coins, ready, got}, canDouble}
     ====================================================================================================== */
  function gbtn(x, y, label, o, coin) {
    g.font = font(15, CUTE); const w = g.measureText(label).width + 22 + (coin ? 18 + g.measureText(String(coin)).width : 0) + (o.ad ? 14 : 0), h = 30, id = 'gb' + label + (o.n || ''), pr = isPressed(id);
    const sc = reduce ? 1 : 1 + .04 * Math.sin(now() / 1200 * Math.PI * 2);
    g.save(); g.translate(x - w / 2, y + (pr ? 2 : 0)); g.translate(w / 2, 0); g.scale(sc, sc); g.translate(-w / 2, 0);
    g.shadowColor = '#a8352a'; g.shadowOffsetY = pr ? 1 : 3; rr(0, -h / 2, w, h, 15); const gr = g.createLinearGradient(0, -h / 2, 0, h / 2); gr.addColorStop(0, '#f37a5c'); gr.addColorStop(1, '#d9473a'); g.fillStyle = gr; g.fill(); g.shadowColor = 'transparent';
    let tx = 11; if (o.ad) { ICON.play(tx + 4, 0, 10, '#fff'); tx += 14; }
    tx += txt(label, tx, 1, { size: 15, align: 'left', color: '#fff' });
    if (coin) { coinIcon(tx + 9, 0, 7.5); txt(String(coin), tx + 18, 1, { size: 15, align: 'left', color: '#fff' }); }
    g.restore();
    hit({ x: x - w / 2, y: y - h / 2, w, h }, () => { lastBtnRect = { x: x - w / 2, y: y - h / 2, w, h }; act(o); }, { id });
    return w;
  }
  function goals(o) {
    const rowH = 58;
    const rows = B.custom(() => o.list.length * (rowH + 8) + 4, (x, y, w) => {
      o.list.forEach((gl, i) => {
        const ry = y + i * (rowH + 8), have = Math.min(gl.have, gl.need), pct = have / gl.need;
        g.save(); if (gl.got) g.globalAlpha *= .62;
        rr(x, ry, w, rowH, 12); g.fillStyle = gl.done && !gl.got ? '#fff1d0' : '#fff6e4'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = gl.done && !gl.got ? '#e9a63a' : '#eed7b0'; g.stroke();
        const rw = 86, tw = w - 12 - 10 - rw - 10;
        txt(gl.text, x + 12, ry + 16, { size: 15, align: 'left', color: '#6a4a32', maxW: tw });
        rr(x + 12, ry + 29, tw, 7, 3.5); g.fillStyle = '#eddcc0'; g.fill();
        if (pct > 0) { rr(x + 12, ry + 29, Math.max(7, tw * pct), 7, 3.5); const gg = g.createLinearGradient(x + 12, 0, x + 12 + tw, 0); gg.addColorStop(0, '#f0b54a'); gg.addColorStop(1, '#de6a3c'); g.fillStyle = gg; g.fill(); }
        txt(`${have} / ${gl.need}`, x + 12, ry + 47, { size: 12, font: SYS, align: 'left', color: '#8a7258' });
        const rx = x + w - 10 - rw / 2, rcy = ry + rowH / 2;
        if (gl.got) txt('已领', rx, rcy + 1, { size: 14, color: '#5c9a6a' });
        else if (gl.done) { g.restore(); gbtn(rx, rcy, '领', { act: 'goal', n: i }, gl.coins); g.save(); }
        else { g.font = font(14, CUTE); const s2 = String(gl.coins), ww = g.measureText(s2).width + 18; coinIcon(rx - ww / 2 + 7, rcy, 7.5); txt(s2, rx - ww / 2 + 17, rcy + 1, { size: 14, align: 'left', color: '#9a7a5a' }); }
        g.restore();
      });
    });
    const box = B.custom(70, (x, y, w, t) => {
      const b = o.box || {}, nGot = o.list.filter(gl => gl.got).length, h = 64;
      rr(x, y, w, h, 12); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#fff3da'); gr.addColorStop(1, '#fde4b8'); g.fillStyle = gr; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#e9b56a'; g.stroke();
      const bob = b.ready && !b.got && !reduce ? Math.sin(t / 1100 * Math.PI * 2) * 2 : 0;
      pic(CH + (b.got ? 'gift-open' : 'gift-closed'), x + 10, y + 9 + bob, 46, 46 * (b.got ? 230 : 249) / 256);
      const boxT = b.got ? '礼盒已打开' : b.ready ? '今日礼盒到啦' : '三个都领完，开礼盒';
      const boxS = b.got ? (o.canDouble ? `${freeAd() ? '免费再得' : '看视频再得'} ${b.coins} 铜钱` : `得到 ${b.coins} 铜钱`) : `${b.coins} 铜钱`;
      const tw = w - 66 - 100;
      txt(boxT, x + 66, y + 24, { size: 15, align: 'left', color: '#6a4a32', maxW: tw });
      txt(boxS, x + 66, y + 44, { size: 12, font: SYS, align: 'left', color: '#8a7258', maxW: tw });
      const rx = x + w - 10 - 44, rcy = y + h / 2;
      if (b.got) { if (o.canDouble) { if (freeAd()) gbtn(rx - 8, rcy, '免费领取', { act: 'goalDouble' }); else gbtn(rx, rcy, '翻倍', { act: 'goalDouble', ad: true }); } else txt('明天再来', rx, rcy + 1, { size: 14, color: '#5c9a6a' }); }
      else if (b.ready) gbtn(rx, rcy, '开礼盒', { act: 'goalBox' });
      else txt(`${nGot} / ${o.list.length}`, rx, rcy + 1, { size: 14, color: '#9a7a5a' });
    });
    openCard({ cls: 'goals', title: '今日小目标', blocks: [B.small('每天零点换一组新目标', { mb: 10 }), rows, box, B.gap(8), B.row([{ label: '关闭', alt: true, act: 'close' }])], w: 360 });
  }

  /* ======================================================================================================
     "收进图鉴": a small banner when a bell kind or a background is collected
     ====================================================================================================== */
  const unlockQ = []; let banner = null;
  function unlock(o) {
    const bell = o.kind === 'bell';
    if (bell ? !TEAS[o.id] : !SCENES[o.id] || o.id === 0) return;
    const wait = bell ? Math.max(1400, busyUntil - now() - 300) : 700;
    later(() => { unlockQ.push(o); nextUnlock(); }, wait);
  }
  function nextUnlock() {
    if (banner || !unlockQ.length) return;
    const o = unlockQ.shift(), bell = o.kind === 'bell';
    banner = { o, t0: now() };
    if (bell) voice(o.id, .05, .6); else [0, 2, 4].forEach((c, k) => tone(PENTA[c] * 2, .6, .03, [[1, 1], [2.7, .15]], 'sine', k * .09));
    later(() => { banner = null; nextUnlock(); }, reduce ? 1900 : 2600);
  }
  function drawBanner(t) {
    if (!banner) return;
    const o = banner.o, bell = o.kind === 'bell', age = t - banner.t0, outAt = reduce ? 1800 : 2200;
    const inP = clamp(age / 500, 0, 1), outP = clamp((age - outAt) / 350, 0, 1);
    const small = bell ? '新风铃 · 收进图鉴' : '新背景 · 收进图鉴', name = bell ? TEAS[o.id].z : SCENES[o.id].z;
    g.font = font(18, CUTE); const nw = g.measureText(name).width * 1.08; g.font = font(12, CUTE); const sw = g.measureText(small).width;
    const w = 10 + 42 + 10 + Math.max(nw, sw) + 18, h = 58, x = (W - w) / 2, y = (SAFE.cap ? SAFE.cap.bottom : SAFE.t) + 84 - outP * 12 - (1 - E.back(inP)) * 20;
    g.save(); g.globalAlpha = Math.min(1, inP * 2) * (1 - outP);
    g.shadowColor = '#1b143055'; g.shadowBlur = 20; g.shadowOffsetY = 8; rr(x, y, w, h, h / 2); g.fillStyle = '#fff8ee'; g.fill(); g.shadowColor = 'transparent';
    g.lineWidth = 2; g.strokeStyle = '#f2b3ad'; g.stroke();
    if (bell) bellAt(o.id, 0, x + 10 + 21, y + h / 2, 42);
    else { g.save(); rr(x + 16, y + 6, 30, 45, 6); g.clip(); pic(SCN + 'thumb-' + o.id, x + 16, y + 6, 30, 45); g.restore(); }
    txt(small, x + 62, y + 19, { size: 12, align: 'left', color: '#9a7a64', ls: .04 });
    txt(name, x + 62, y + 39, { size: 18, align: 'left', color: '#c8372a', ls: .06 });
    g.restore();
  }

  return { TEAS, BELLS: TEAS, SCENES, teachKinds: ['seal', 'hook', 'link', 'box', 'lock', 'gold'], reduce, onInput,
    render, resetBoard, shake, toast, served, show, hide, isOpen, setMuted, wake, sfx, marks,
    win, stuck, ad, pay, daily, teach, meet, levels, album, journey, chest, goals, unlock, interstitial, coins,
    _dbg: { L, bells, get G() { return G; }, get modal() { return modal; }, get S() { return lastS; }, HIT, showWin } };   // for the test page
})();
