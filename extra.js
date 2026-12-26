(function () {
  function ready(cb) { if (window.__hekaya) return cb(window.__hekaya); setTimeout(function(){ready(cb);}, 200); }
  function say(W, text) { W.announcement = { text: text, until: W.time + 9 }; }
  function toast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(t.__h); t.__h = setTimeout(function(){ t.hidden = true; }, 4500);
  }
  function norm(s) { return (s || '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim(); }

  ready(function (H) {
    var W = H.world;

    function gatherInOffice() {
      var slots = [];
      for (var ry = 0; ry < 4; ry++) for (var cx = 0; cx < 12; cx++) slots.push({ x: 45 + cx * 55, y: 182 + ry * 27 });
      var k = 0;
      W.npcs.forEach(function (n) {
        if (n.id === 'hamada' || n.id.indexOf('assist') === 0) return;
        var s = slots[k % slots.length];
        var sameRoom = n.room === 'office';
        n.room = 'office';
        if (!sameRoom) { n.x = 335; n.y = 344; }
        n.path = [{ x: s.x, y: s.y }];
        n.wp = 0; n.wait = 0.08 * (k % 10); n.moving = true; n.seated = false;
        k++;
      });
      say(W, 'كلكم في مكتبي حالًا');
      toast('نفّذت: كل الشركة جاية على مكتبك');
    }

    function backToDesks() {
      W.npcs.forEach(function (n) {
        if (n.id === 'hamada' || n.id.indexOf('assist') === 0) return;
        if (!n.home) return;
        n.room = n.home.room; n.x = n.home.x; n.y = n.home.y;
        n.path = (n.home.path || [{ x: n.home.x, y: n.home.y }]).map(function (p) { return { x: p.x, y: p.y }; });
        n.wp = 0; n.wait = 0; n.moving = true; n.seated = false;
      });
      say(W, 'كلكم ترجعوا لمكاتبكم');
      toast('نفّذت: رجعوا لمكاتبهم');
    }

    function run(text) {
      var v = norm(text);
      if (/(اتجمع|تتجمع|تجمعوا|كلكم|كل الشركة)/.test(v) && /مكتب/.test(v)) return gatherInOffice(), true;
      if (/(ارجع|مكاتبكم|شغلكم|مكانكم)/.test(v)) return backToDesks(), true;
      if (/(بريك|راحة)/.test(v)) { if (window.__runOrder) window.__runOrder(W, 'بريك للكل', 'cafe'); say(W, 'بريك للكل'); toast('نفّذت: بريك'); return true; }
      if (/(اجتماع|استعدوا)/.test(v)) { if (window.__runOrder) window.__runOrder(W, 'اجتماع للكل', 'meeting'); say(W, 'كلكم في قاعة الاجتماعات'); toast('نفّذت: اجتماع'); return true; }
      return false;
    }

    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-act="announce"]') : null;
      if (!btn) return;
      var input = document.getElementById('mic-input');
      var text = input ? input.value.trim() : '';
      if (!text) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (!run(text)) {
        toast('مفهمتش الأمر — جرّب: «كل الشركة تتجمع عندي في المكتب» / «ارجعوا لمكاتبكم» / «خدوا بريك» / «استعدوا للاجتماع»');
      }
    }, true);


  // ===== كاميرا/تصفح مستقل عن اللاعب =====
  function initCamera(H) {
    var canvas = document.getElementById('canvas');
    var view = document.getElementById('view');
    if (!canvas || !view) return;
    var pan = { x: 0, y: 0 };
    var browse = false;
    var dragging = false, last = null, moved = 0;

    var box = document.createElement('div');
    box.id = 'cambox';
    box.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:9998;display:flex;gap:8px;direction:rtl;font:600 12px/1 "SF Arabic","Segoe UI",Tahoma,sans-serif';
    var bBrowse = document.createElement('button');
    bBrowse.textContent = 'تصفح الخريطة';
    var bHome = document.createElement('button');
    bHome.textContent = 'رجّعني لمكاني';
    [bBrowse, bHome].forEach(function (b) {
      b.style.cssText = 'background:rgba(16,13,10,.92);color:#f0e6d6;border:1px solid rgba(255,154,77,.45);border-radius:999px;padding:9px 14px;cursor:pointer;font:inherit';
    });
    box.appendChild(bBrowse); box.appendChild(bHome);
    document.body.appendChild(box);

    function apply() {
      canvas.style.transform = (pan.x || pan.y) ? 'translate3d(' + pan.x + 'px,' + pan.y + 'px,0)' : '';
      canvas.style.transition = 'transform .18s ease';
    }
    function reset() {
      pan.x = 0; pan.y = 0; apply();
      if (browse) { browse = false; bBrowse.style.background = 'rgba(16,13,10,.92)'; bBrowse.textContent = 'تصفح الخريطة'; }
    }
    function setBrowse(on) {
      browse = on;
      bBrowse.style.background = on ? 'rgba(255,154,77,.92)' : 'rgba(16,13,10,.92)';
      bBrowse.style.color = on ? '#1a1208' : '#f0e6d6';
      bBrowse.textContent = on ? 'قفل التصفح' : 'تصفح الخريطة';
      canvas.style.cursor = on ? 'grab' : '';
    }
    bBrowse.addEventListener('click', function (e) { e.stopPropagation(); setBrowse(!browse); });
    bHome.addEventListener('click', function (e) { e.stopPropagation(); reset(); });

    // عجلة الماوس/التراك باد
    view.addEventListener('wheel', function (e) {
      if (e.ctrlKey) return; // الزوم بتاع الموقع
      e.preventDefault();
      pan.x -= e.deltaX; pan.y -= e.deltaY;
      pan.x = Math.max(-900, Math.min(900, pan.x));
      pan.y = Math.max(-900, Math.min(900, pan.y));
      apply();
    }, { passive: false });

    // سحب بالإصبع/الماوس في وضع التصفح
    function down(e) {
      if (!browse) return;
      dragging = true; moved = 0; last = { x: e.clientX, y: e.clientY };
      canvas.style.cursor = 'grabbing';
    }
    function move(e) {
      if (!dragging || !last) return;
      var dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      moved += Math.abs(dx) + Math.abs(dy);
      pan.x = Math.max(-900, Math.min(900, pan.x + dx));
      pan.y = Math.max(-900, Math.min(900, pan.y + dy));
      apply();
      e.preventDefault();
    }
    function up() {
      if (!dragging) return;
      dragging = false; last = null;
      canvas.style.cursor = browse ? 'grab' : '';
    }
    view.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up, true);

    // في وضع التصفح، ممنوع الضغط يحرّك اللاعب
    document.addEventListener('click', function (e) {
      if (!browse) return;
      if (box.contains(e.target)) return;
      if (moved > 8) { e.stopPropagation(); e.preventDefault(); moved = 0; return; }
      e.stopPropagation(); e.preventDefault();
    }, true);

    window.__cam = { reset: reset, setBrowse: setBrowse, pan: pan };
  }

    initCamera(H);
    window.__extra = { gatherInOffice: gatherInOffice, backToDesks: backToDesks, run: run };
  });
})();
