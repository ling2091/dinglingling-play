// Test build only (added by release/build_web.py --test): all levels open, no daily limit.
(function () {
  var KEY = 'teashop.v1', n = (window.LEVELS || []).length;
  try {
    if (window.Logic && Logic.DAILY) Logic.DAILY.free = 1e9;
    var raw = window.Platform ? Platform.load(KEY) : JSON.parse(localStorage.getItem(KEY) || 'null');
    var p = raw && typeof raw === 'object' ? raw : {};
    if (n && (p.unlocked || 0) < n) { p.unlocked = n; window.Platform ? Platform.save(KEY, p) : localStorage.setItem(KEY, JSON.stringify(p)); }
  } catch (e) { console.warn('test unlock failed', e); }
  document.addEventListener('DOMContentLoaded', function () {
    var s = document.querySelector('.snote'); if (s) s.textContent = '测试版：全部 ' + n + ' 关已开放，每日关卡上限已取消。';
  });
})();
