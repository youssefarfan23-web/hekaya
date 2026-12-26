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

    function callEmployee(query) {
      var q = norm(query);
      var p = W.player;
      var pool = W.npcs.filter(function (n) { return n.id !== 'hamada' && n.id.indexOf('assist') !== 0; });
      var n = null;
      if (q) {
        for (var i = 0; i < pool.length; i++) { if (norm(pool[i].name).indexOf(q) >= 0) { n = pool[i]; break; } }
      }
      if (!n && !q) {
        var best = 1e9;
        pool.forEach(function (c) { var d = Math.hypot(c.x - p.x, c.y - p.y); if (d < best) { best = d; n = c; } });
      }
      if (!n) return false;
      var spot = { x: p.x + 20, y: p.y + 36 };
      var room = p.room;
      var rect = H.RECTS[room];
      var same = n.room === room;
      n.room = room;
      n.seated = false; n.sitTimer = 0; n.wait = 0;
      if (!same) {
        n.x = rect ? rect.x + rect.w / 2 : spot.x;
        n.y = rect ? rect.y + rect.h - 10 : spot.y + 60;
      }
      n.path = [{ x: spot.x, y: spot.y }];
      n.wp = 0; n.moving = true;
      n.face = p.x > n.x ? 1 : -1;
      W.__called = n.id; W.__calledSaid = 0;
      say(W, n.name + ' جاي على مكتبك');
      toast('نفّذت: ناديت ' + n.name);
      return true;
    }

    function run(text) {
      var v = norm(text);
      if (/(اتجمع|تتجمع|تجمعوا|كلكم|كل الشركة)/.test(v) && /مكتب/.test(v)) return gatherInOffice(), true;
      if (/(ارجع|مكاتبكم|شغلكم|مكانكم)/.test(v)) return backToDesks(), true;
      var m = v.match(/^(?:نادي|ناد|تعالى يا|هات|كلم|جيب)\s+(.+)$/);
      if (m && callEmployee(m[1])) return true;
      if (/^(نادي|ناد)\s*$/.test(v) && callEmployee('')) return true;
      if (/(بريك|راحة)/.test(v)) { if (window.__runOrder) window.__runOrder(W, 'بريك للكل', 'cafe'); say(W, 'بريك للكل'); toast('نفّذت: بريك'); return true; }
      if (/(اجتماع|استعدوا)/.test(v)) { if (window.__runOrder) window.__runOrder(W, 'اجتماع للكل', 'meeting'); say(W, 'كلكم في قاعة الاجتماعات'); toast('نفّذت: اجتماع'); return true; }
      if (W.player.room === 'meeting') { meetingTalk(text); return true; }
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
  // بنحرك كاميرا الرسم نفسها (ctx) مش الـcanvas، فمفيش فراغات سودة حوالين الخريطة
  // ===== المشهد الخارجي: جناين وشوارع وباركينج حوالين المبنى =====
  var bgCache = null, bgKey = '';
  function exteriorImage(W, H) {
    var key = Math.round(W) + 'x' + Math.round(H);
    if (bgCache && bgKey === key) return bgCache;
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W));
    c.height = Math.max(1, Math.round(H));
    var g = c.getContext('2d');
    var seed = 20261226;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

    // نجيلة
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#1d2e21');
    grd.addColorStop(1, '#152219');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    var blades = Math.round((W * H) / 7000);
    for (var i = 0; i < blades; i++) {
      var bx = rnd() * W, by = rnd() * H, br = 0.8 + rnd() * 2.4;
      g.fillStyle = rnd() > 0.5 ? 'rgba(74,116,70,.34)' : 'rgba(38,66,44,.45)';
      g.beginPath(); g.arc(bx, by, br, 0, 6.283); g.fill();
    }

    var roadW = Math.max(54, Math.min(120, W * 0.085));
    var walkW = Math.max(12, roadW * 0.22);

    // رصيف + أسفلت: طريق رأسي يمين وشمال، وطريق أفقي تحت
    function roadV(x0) {
      g.fillStyle = '#3a4046'; g.fillRect(x0 - walkW, 0, roadW + walkW * 2, H);
      g.fillStyle = '#22262c'; g.fillRect(x0, 0, roadW, H);
      g.strokeStyle = 'rgba(230,220,200,.30)'; g.lineWidth = 1.4; g.setLineDash([16, 14]);
      g.beginPath(); g.moveTo(x0 + roadW / 2, 0); g.lineTo(x0 + roadW / 2, H); g.stroke();
      g.setLineDash([]);
    }
    function roadH(y0) {
      g.fillStyle = '#3a4046'; g.fillRect(0, y0 - walkW, W, roadW + walkW * 2);
      g.fillStyle = '#22262c'; g.fillRect(0, y0, W, roadW);
      g.strokeStyle = 'rgba(230,220,200,.30)'; g.lineWidth = 1.4; g.setLineDash([16, 14]);
      g.beginPath(); g.moveTo(0, y0 + roadW / 2); g.lineTo(W, y0 + roadW / 2); g.stroke();
      g.setLineDash([]);
    }
    roadV(roadW * 0.55);
    roadV(W - roadW * 1.55);
    roadH(H - roadW * 1.6);

    // باركينج على اليمين
    var px = W - roadW * 1.5, py = H * 0.16, bw = roadW * 0.8, bh = 30;
    g.strokeStyle = 'rgba(235,235,235,.42)'; g.lineWidth = 1;
    for (var b = 0; b < 5; b++) {
      var yy = py + b * (bh + 4);
      g.strokeRect(px, yy, bw, bh);
      if (b === 1 || b === 3) {
        g.fillStyle = b === 1 ? '#8a3b34' : '#2f4d6b';
        g.fillRect(px + 3, yy + 4, bw - 6, bh - 8);
        g.fillStyle = 'rgba(255,255,255,.18)';
        g.fillRect(px + 3, yy + bh / 2 - 4, bw - 6, 8);
      }
    }

    // شجر على النجيلة
    function tree(tx, ty, r) {
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.beginPath(); g.ellipse(tx + 2, ty + 3, r, r * .8, 0, 0, 6.283); g.fill();
      g.fillStyle = '#2d5834';
      g.beginPath(); g.arc(tx, ty, r, 0, 6.283); g.fill();
      g.fillStyle = '#3d7c45';
      g.beginPath(); g.arc(tx - r * .28, ty - r * .3, r * .62, 0, 6.283); g.fill();
      g.fillStyle = '#4a9150';
      g.beginPath(); g.arc(tx - r * .4, ty - r * .45, r * .32, 0, 6.283); g.fill();
    }
    var spots = [
      [roadW * 1.9, H * 0.12], [roadW * 2.4, H * 0.32], [roadW * 1.8, H * 0.55],
      [roadW * 2.5, H * 0.78], [W - roadW * 2.6, H * 0.10], [W - roadW * 2.2, H * 0.42],
      [W - roadW * 3.1, H * 0.68], [W * 0.18, H - roadW * 2.6], [W * 0.82, H - roadW * 2.4],
      [W * 0.5, H - roadW * 0.9]
    ];
    spots.forEach(function (p, i) { tree(p[0], p[1], 9 + (i % 3) * 3); });

    // عمود نور
    g.fillStyle = 'rgba(255,214,150,.55)';
    [[W * 0.12, H * 0.2], [W * 0.88, H * 0.62]].forEach(function (p) {
      g.beginPath(); g.arc(p[0], p[1], 2.2, 0, 6.283); g.fill();
    });

    bgCache = c; bgKey = key;
    return c;
  }

  var cam = { x: 0, y: 0, f: 0, ww: 0, wh: 0 };
  (function patchCtx() {
    var proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
    if (!proto) return;
    var ocr = proto.clearRect, osv = proto.save, otr = proto.translate, osc = proto.scale;
    var pending = 0, armed = 0;
    var ofr = proto.fillRect, bgPending = 0;
    proto.clearRect = function (x, y) {
      if (x === 0 && y === 0) { pending = 1; bgPending = 1; }
      return ocr.apply(this, arguments);
    };
    proto.fillRect = function (x, y, w, h) {
      if (bgPending && x === 0 && y === 0) {
        bgPending = 0;
        var cv = this.canvas;
        var W = cv.clientWidth || w, H = cv.clientHeight || h;
        if (W > 2 && H > 2) {
          try { this.drawImage(exteriorImage(W, H), 0, 0, W, H); return; } catch (err) {}
        }
      }
      return ofr.apply(this, arguments);
    };
    proto.save = function () {
      armed = (pending === 1) ? 1 : 0; pending = 0;
      return osv.apply(this, arguments);
    };
    proto.translate = function (x, y) {
      if (armed === 1) {
        armed = 2;
        var W = this.canvas.clientWidth || 1, H = this.canvas.clientHeight || 1;
        var tx = x + cam.x, ty = y + cam.y;
        var s = cam.f;
        if (s > 0 && cam.ww > 0 && cam.wh > 0) {
          var wpx = cam.ww * s, hpx = cam.wh * s;
          if (wpx >= W) tx = Math.max(W - wpx, Math.min(0, tx)); else tx = x;
          if (hpx >= H) ty = Math.max(H - hpx, Math.min(0, ty)); else ty = y;
        }
        cam.x = tx - x; cam.y = ty - y;
        return otr.call(this, tx, ty);
      }
      return otr.apply(this, arguments);
    };
    proto.scale = function (x) {
      if (armed === 2) { armed = 0; cam.f = x; }
      return osc.apply(this, arguments);
    };
  })();

  function initCamera(H) {
    var view = document.getElementById('view') || document.getElementById('canvas');
    if (!view) return;
    var browse = false, dragging = false, last = null, moved = 0;

    var ww = 0, wh = 0;
    Object.keys(H.RECTS || {}).forEach(function (k) {
      var r = H.RECTS[k]; if (!r) return;
      ww = Math.max(ww, r.x + r.w); wh = Math.max(wh, r.y + r.h);
    });
    cam.ww = ww; cam.wh = wh;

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

    function pan(dx, dy) { cam.x += dx; cam.y += dy; }
    function reset() { cam.x = 0; cam.y = 0; }
    function setBrowse(on) {
      browse = on;
      bBrowse.style.background = on ? 'rgba(255,154,77,.92)' : 'rgba(16,13,10,.92)';
      bBrowse.style.color = on ? '#1a1208' : '#f0e6d6';
      bBrowse.textContent = on ? 'قفل التصفح' : 'تصفح الخريطة';
      view.style.cursor = on ? 'grab' : '';
    }
    bBrowse.addEventListener('click', function (e) { e.stopPropagation(); setBrowse(!browse); });
    bHome.addEventListener('click', function (e) { e.stopPropagation(); reset(); });

    view.addEventListener('wheel', function (e) {
      if (e.ctrlKey) return;
      e.preventDefault();
      pan(-e.deltaX, -e.deltaY);
    }, { passive: false });

    function down(e) {
      if (!browse) return;
      dragging = true; moved = 0; last = { x: e.clientX, y: e.clientY };
      view.style.cursor = 'grabbing';
    }
    function move(e) {
      if (!dragging || !last) return;
      var dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      moved += Math.abs(dx) + Math.abs(dy);
      pan(dx, dy);
      e.preventDefault();
    }
    function up() {
      if (!dragging) return;
      dragging = false; last = null;
      view.style.cursor = browse ? 'grab' : '';
    }
    view.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up, true);

    document.addEventListener('click', function (e) {
      if (!browse) return;
      if (box.contains(e.target)) return;
      e.stopPropagation(); e.preventDefault();
      if (moved > 8) moved = 0;
    }, true);

    window.__cam = { reset: reset, setBrowse: setBrowse, pan: pan, state: cam };
  }

    // ===== لوحة الإنتاج: ٣ قوائم =====
    function initBoard(H) {
      var KEY = 'hekaya.board.v1';
      var ST = ['مسودة', 'مراجعة', 'معتمد', 'منشور'];
      var COL = { 'مسودة': '#9aa3ad', 'مراجعة': '#e8b04b', 'معتمد': '#6fd8ae', 'منشور': '#ff9a4d' };
      var def = {
        videos: [
          { t: 'حلقة ١ — تعريف الشركة', s: 1 },
          { t: 'ريلز: يوم في المكتب', s: 0 }
        ],
        graphics: [
          { t: 'بوست افتتاح الحساب', s: 1 },
          { t: 'ثامبنيل حلقة ١', s: 0 }
        ],
        rules: [
          { t: 'هوك في أول ثانية', s: 2 },
          { t: 'مونتاج سريع، قطع كل ٢-٣ ثواني', s: 2 },
          { t: 'ممنوع موسيقى — صوت بس', s: 2 },
          { t: 'كل حاجة AI (صور وفيديو)', s: 2 },
          { t: 'جرافيك بنفس هوية الشركة', s: 2 },
          { t: 'كوميديا مصرية بلهجة عامية', s: 2 }
        ]
      };
      var data;
      try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { data = null; }
      if (!data || !data.videos) data = JSON.parse(JSON.stringify(def));

      function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} }

      var host = document.querySelector('[data-act="new"]');
      var bar = host && host.parentNode;
      if (!bar) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'الإنتاج';
      btn.setAttribute('data-prodbar', '1');
      btn.style.cssText = 'background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.18);color:#e9dfd0;border-radius:999px;padding:7px 12px;font:600 12px/1 inherit;cursor:pointer';
      bar.insertBefore(btn, bar.firstChild);

      var panel = document.createElement('div');
      panel.id = 'prodpanel';
      panel.style.cssText = 'position:fixed;top:96px;right:18px;bottom:86px;width:360px;max-width:92vw;z-index:9998;display:none;overflow-y:auto;background:rgba(14,12,9,.98);border:1px solid rgba(255,154,77,.3);border-radius:16px;padding:12px;direction:rtl;box-shadow:0 16px 40px rgba(0,0,0,.55);font:13px/1.5 "SF Arabic","Segoe UI",Tahoma,sans-serif;color:#f0e6d6';
      document.body.appendChild(panel);

      var SECT = [['videos', 'الفيديوهات'], ['graphics', 'الجرافيكس'], ['rules', 'قواعد المونتاج والجرافيك']];

      function row(item, list) {
        var r = document.createElement('div');
        r.style.cssText = 'display:flex;align-items:center;gap:8px;padding:7px 8px;border:1px solid rgba(255,255,255,.1);border-radius:10px;margin-bottom:6px;background:rgba(255,255,255,.03)';
        var t = document.createElement('div');
        t.textContent = item.t;
        t.style.cssText = 'flex:1;font-size:12.5px';
        var st = document.createElement('button');
        st.type = 'button';
        st.textContent = ST[item.s] || ST[0];
        st.style.cssText = 'border:0;border-radius:999px;padding:4px 9px;font:700 11px/1 inherit;cursor:pointer;color:#1a1208;background:' + (COL[ST[item.s] || ST[0]]);
        st.addEventListener('click', function (e) {
          e.stopPropagation();
          item.s = ((item.s || 0) + 1) % ST.length;
          save(); render();
        });
        var del = document.createElement('button');
        del.type = 'button';
        del.textContent = '×';
        del.style.cssText = 'background:transparent;border:0;color:#8d8377;font:700 15px/1 inherit;cursor:pointer;padding:0 2px';
        del.addEventListener('click', function (e) {
          e.stopPropagation();
          var i = list.indexOf(item); if (i >= 0) list.splice(i, 1);
          save(); render();
        });
        r.appendChild(t); r.appendChild(st); r.appendChild(del);
        return r;
      }

      function section(key, title) {
        var box = document.createElement('div');
        box.style.cssText = 'margin-bottom:14px';
        var h = document.createElement('div');
        h.textContent = title;
        h.style.cssText = 'font:700 13px/1.4 inherit;color:#ffd9b0;margin:0 0 7px';
        box.appendChild(h);
        (data[key] || []).forEach(function (it) { box.appendChild(row(it, data[key])); });
        var add = document.createElement('div');
        add.style.cssText = 'display:flex;gap:6px;margin-top:4px';
        var inp = document.createElement('input');
        inp.type = 'text';
        inp.placeholder = 'إضافة عنصر…';
        inp.style.cssText = 'flex:1;background:#0e0c09;border:1px solid rgba(255,255,255,.16);color:#f0e6d6;border-radius:9px;padding:6px 8px;font:12px/1.4 inherit';
        var b = document.createElement('button');
        b.type = 'button'; b.textContent = '+';
        b.style.cssText = 'background:#ff9a4d;color:#1a1208;border:0;border-radius:9px;padding:6px 12px;font:700 14px/1 inherit;cursor:pointer';
        function addIt() {
          var v = (inp.value || '').trim();
          if (!v) return;
          data[key].push({ t: v, s: 0 });
          inp.value = ''; save(); render();
        }
        b.addEventListener('click', function (e) { e.stopPropagation(); addIt(); });
        inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); addIt(); } });
        add.appendChild(inp); add.appendChild(b);
        box.appendChild(add);
        return box;
      }

      function render() {
        panel.innerHTML = '';
        var head = document.createElement('div');
        head.textContent = 'لوحة الإنتاج';
        head.style.cssText = 'font:700 15px/1.4 inherit;color:#ff9a4d;margin:0 0 10px';
        panel.appendChild(head);
        SECT.forEach(function (s) { panel.appendChild(section(s[0], s[1])); });
      }
      render();

      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = panel.style.display !== 'none';
        panel.style.display = open ? 'none' : 'block';
        btn.style.background = open ? 'rgba(255,255,255,.06)' : 'rgba(255,154,77,.22)';
      });
      window.__prod = { data: data, open: function () { panel.style.display = 'block'; }, el: panel };
    }

    // ===== الاجتماع والردود الذكية =====
    function meetingTalk(text) {
      var W = H.world;
      var p = W.player;
      var crew = W.npcs.filter(function (n) {
        return n.room === 'meeting' && n.id !== 'hamada' && n.id.indexOf('assist') !== 0;
      });
      if (!crew.length) {
        toast('مفيش حد في قاعة الاجتماعات — قول «استعدوا للاجتماع» الأول');
        toast('قاعة الاجتماعات فاضية');
        return;
      }
      toast('أنت: ' + text);
      var t = norm(text);
      var RULES = [
        { k: /(مونتاج|مونتير|مونتيرة|حلقة|فيديو)/, r: ['تمام، هنظبط المونتاج النهاردة', 'الحلقة محتاجة يومين تصوير وبعدها مراجعة', 'أنا هقطع النسخة الأولى وأجيبها لبكرة'] },
        { k: /(جرافيك|تصميم|بوست|ثامبنيل|هوية)/, r: ['هعمل ٣ تصاميم وأجيبهم للمراجعة', 'الثامبنيل محتاج عنوان أقوى', 'الهوية جاهزة، محتاج بس صورة الحلقة'] },
        { k: /(فلوس|ميزانية|تكلفة|مصاريف)/, r: ['الميزانية تكفي لو صوّرنا يوم واحد', 'محتاجين موافقة على المصاريف الأول', 'أرخص حل إننا نعملها استوديو بس'] },
        { k: /(نشر|يوتيوب|تيك توك|شورتس|ريلز)/, r: ['هننشر الساعة ٨ بالليل', 'الشورتس محتاجة كابشن جاهز', 'الجدول فيه ٣ فيديوهات الأسبوع ده'] },
        { k: /(مراجعة|جودة|غلط|تعديل)/, r: ['هراجع قبل النشر ومش هنسلّم حاجة ناقصة', 'عايز نسخة تانية للمراجعة', 'الملاحظات هتتنفذ قبل بكرة'] },
        { k: /(وقت|ميعاد|بكرة|النهاردة|متى|امتى)/, r: ['الجدول مضغوط، محتاجين يوم زيادة', 'بكرة الصبح جاهزين', 'لو نبدأ النهاردة نخلص قبل آخر الأسبوع'] }
      ];
      var bank = null;
      for (var i = 0; i < RULES.length; i++) { if (RULES[i].k.test(t)) { bank = RULES[i].r; break; } }
      if (!bank) bank = ['تمام يا باشا، هبدأ فيها', 'أنا مع الفكرة', 'هجهزها وأرجعلك', 'محتاج تفاصيل أكتر وأنا أنفذ'];
      var order = crew.slice().sort(function () { return Math.random() - 0.5; }).slice(0, Math.min(3, crew.length));
      order.forEach(function (n, idx) {
        setTimeout(function () {
          var line = bank[Math.floor(Math.random() * bank.length)];
          toast(n.name + ': ' + line);
          n.face = p.x > n.x ? 1 : -1;
        }, 1500 + idx * 1900);
      });
      toast('كلّمت الفريق — ' + order.length + ' بيردوا عليك');
    }

    // ===== المذكر/المؤنث في أسامي الوظايف =====
    function initGender(H) {
      var W = H.world;
      var FEM = {
        'مساعد المدير': 'مساعدة المدير',
        'منسق زوار': 'منسقة زوار',
        'موظف': 'موظفة',
        'كاتب تاني': 'كاتبة تانية',
        'كاتب': 'كاتبة',
        'مساعد إبداعي': 'مساعدة إبداعية',
        'موظف تنفيذ': 'موظفة تنفيذ',
        'مصور أول': 'مصورة أول',
        'مصور تاني': 'مصورة تانية',
        'مسؤول إضاءة': 'مسؤولة إضاءة',
        'المخرج': 'المخرجة',
        'مقدم محتوى': 'مقدمة محتوى',
        'فني صوت': 'فنية صوت',
        'مونتير': 'مونتيرة',
        'مصمم هوية': 'مصممة هوية',
        'مراجع تاني': 'مراجعة تانية',
        'مسؤول الشورتس': 'مسؤولة الشورتس',
        'محلل بيانات': 'محللة بيانات',
        'منسّق الميتينج': 'منسّقة الميتينج',
        'منسق إنتاج': 'منسقة إنتاج',
        'متابع جودة': 'متابعة جودة',
        'مساعد أول': 'مساعدة أولى',
        'مساعد تاني': 'مساعدة تانية',
        'مساعد تالت': 'مساعدة تالتة'
      };
      var MASC = { 'مراجعة': 'مراجع' };
      W.npcs.forEach(function (n) {
        if (n.sex === 'f' && FEM[n.name]) n.name = FEM[n.name];
        else if (n.sex === 'm' && MASC[n.name]) n.name = MASC[n.name];
      });
      window.__gender = { fem: FEM, masc: MASC };
    }

    // ===== حفظ الحالة بعد الريفريش =====
    function initSave(H) {
      var W = H.world, KEY = 'hekaya.save.v1';
      function snap() {
        var d = { p: { x: Math.round(W.player.x), y: Math.round(W.player.y), room: W.player.room }, n: [] };
        W.npcs.forEach(function (n) { d.n.push({ id: n.id, x: Math.round(n.x), y: Math.round(n.y), room: n.room, face: n.face || 1 }); });
        try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {}
      }
      function load() {
        var raw = null;
        try { raw = localStorage.getItem(KEY); } catch (e) {}
        if (!raw) return false;
        var d; try { d = JSON.parse(raw); } catch (e) { return false; }
        if (!d || !d.p || typeof d.p.x !== 'number') return false;
        W.player.x = d.p.x; W.player.y = d.p.y;
        if (d.p.room) W.player.room = d.p.room;
        (d.n || []).forEach(function (sv) {
          for (var i = 0; i < W.npcs.length; i++) {
            if (W.npcs[i].id === sv.id) {
              var n = W.npcs[i];
              n.x = sv.x; n.y = sv.y; if (sv.room) n.room = sv.room;
              n.face = sv.face || 1;
              break;
            }
          }
        });
        return true;
      }
      var restored = load();
      if (restored) toast('رجّعت آخر مكان لكل الناس');
      setInterval(snap, 2000);
      window.addEventListener('pagehide', snap);
      document.addEventListener('visibilitychange', function () { if (document.hidden) snap(); });
      window.__save = { snap: snap, load: load };
    }

    // ===== شاشة الدخول: المبنى من بره =====
    function initGate(H) {
      if (document.getElementById('hekgate')) return;
      var svg = '' +
'<svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">' +
'<defs>' +
'<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f2740"/><stop offset=".42" stop-color="#3c6b8e"/><stop offset=".72" stop-color="#d99a63"/><stop offset="1" stop-color="#f6cd9c"/></linearGradient>' +
'<linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d6472"/><stop offset=".45" stop-color="#0f3a44"/><stop offset="1" stop-color="#0a2830"/></linearGradient>' +
'<linearGradient id="glassSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0a2b33"/><stop offset="1" stop-color="#061e25"/></linearGradient>' +
'<linearGradient id="turq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ff0e3"/><stop offset="1" stop-color="#1d8f95"/></linearGradient>' +
'<linearGradient id="chrome" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef4f7"/><stop offset=".5" stop-color="#a6b7c1"/><stop offset="1" stop-color="#66787f"/></linearGradient>' +
'<linearGradient id="lawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#33603a"/><stop offset="1" stop-color="#1d3822"/></linearGradient>' +
'<linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e343b"/><stop offset="1" stop-color="#1a1f25"/></linearGradient>' +
'<linearGradient id="scrim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05090d" stop-opacity="0"/><stop offset=".45" stop-color="#05090d" stop-opacity=".55"/><stop offset="1" stop-color="#05090d" stop-opacity=".93"/></linearGradient>' +
'<radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffdca8" stop-opacity=".9"/><stop offset="1" stop-color="#ffdca8" stop-opacity="0"/></radialGradient>' +
'<radialGradient id="warm" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffcf94" stop-opacity=".9"/><stop offset="1" stop-color="#ffcf94" stop-opacity="0"/></radialGradient>' +
'<radialGradient id="vig" cx=".5" cy=".42" r=".78"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>' +
'<filter id="glow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
'</defs>' +
'<rect width="1600" height="900" fill="url(#sky)"/>' +
'<circle cx="1310" cy="470" r="230" fill="url(#sun)"/>' +
'<g opacity=".34" fill="#0c2133">' +
'<rect x="40" y="470" width="120" height="180"/><rect x="180" y="515" width="86" height="135"/><rect x="292" y="452" width="66" height="198"/>' +
'<rect x="1246" y="486" width="104" height="164"/><rect x="1372" y="524" width="76" height="126"/><rect x="1468" y="470" width="96" height="180"/>' +
'</g>' +
'<rect x="0" y="620" width="1600" height="280" fill="url(#lawn)"/>' +
'<rect x="0" y="742" width="1600" height="16" fill="#949ba2"/>' +
'<rect x="0" y="758" width="1600" height="88" fill="url(#road)"/>' +
'<g stroke="#e6dcc8" stroke-width="3" stroke-dasharray="26 22" opacity=".5"><line x1="0" y1="802" x2="1600" y2="802"/></g>' +
'<rect x="0" y="846" width="1600" height="54" fill="#232a30"/>' +
'<rect x="0" y="846" width="1600" height="5" fill="#3d474f"/>' +
'<polygon points="1218,118 1292,158 1292,620 1218,620" fill="url(#glassSide)" stroke="#4c5b64" stroke-width="3"/>' +
'<rect x="380" y="100" width="840" height="520" fill="url(#glass)" stroke="url(#chrome)" stroke-width="9"/>' +
'<g opacity=".55" stroke="#2fb7b0" stroke-width="2">' +
'<line x1="380" y1="208" x2="1220" y2="208"/><line x1="380" y1="318" x2="1220" y2="318"/><line x1="380" y1="428" x2="1220" y2="428"/><line x1="380" y1="536" x2="1220" y2="536"/>' +
'<line x1="470" y1="100" x2="470" y2="620"/><line x1="560" y1="100" x2="560" y2="620"/><line x1="650" y1="100" x2="650" y2="620"/><line x1="920" y1="100" x2="920" y2="620"/><line x1="1010" y1="100" x2="1010" y2="620"/><line x1="1100" y1="100" x2="1100" y2="620"/>' +
'</g>' +
'<g opacity=".30" stroke="#2fb7b0" stroke-width="1.5">' +
'<line x1="1292" y1="208" x2="1292" y2="620"/><line x1="1255" y1="160" x2="1255" y2="620"/>' +
'</g>' +
'<rect x="380" y="92" width="840" height="16" fill="url(#chrome)"/>' +
'<rect x="380" y="108" width="840" height="7" fill="url(#turq)" opacity=".95"/>' +
'<rect x="1218" y="118" width="74" height="9" fill="url(#turq)" opacity=".8"/>' +
'<g filter="url(#glow)">' +
'<text x="800" y="286" text-anchor="middle" font-family="Tahoma,Segoe UI,sans-serif" font-size="104" font-weight="bold" fill="#f5fbff" letter-spacing="3">حكاية</text>' +
'</g>' +
'<g transform="translate(632,250)"><circle r="33" fill="url(#turq)" opacity=".96"/><path d="M-10,-14 L14,0 L-10,14 Z" fill="#06262c"/></g>' +
'<rect x="676" y="352" width="248" height="20" rx="5" fill="url(#chrome)"/>' +
'<rect x="676" y="372" width="248" height="5" fill="url(#turq)" opacity=".85"/>' +
'<rect x="700" y="380" width="200" height="240" fill="#0b2c34" stroke="url(#chrome)" stroke-width="6"/>' +
'<rect x="712" y="392" width="176" height="216" fill="#123f49" opacity=".8"/>' +
'<ellipse cx="800" cy="556" rx="130" ry="86" fill="url(#warm)" opacity=".8"/>' +
'<g stroke="#8fd6d0" stroke-width="2" opacity=".55"><line x1="800" y1="392" x2="800" y2="608"/><line x1="712" y1="500" x2="888" y2="500"/></g>' +
'<g fill="#c9d3d8" opacity=".9"><rect x="700" y="620" width="200" height="7"/><rect x="690" y="627" width="220" height="7"/><rect x="680" y="634" width="240" height="7"/></g>' +

'<g fill="#2f6b3a">' +
'<rect x="400" y="622" width="270" height="16" rx="8"/><rect x="930" y="622" width="270" height="16" rx="8"/>' +
'</g>' +
'<g fill="#3f8548" opacity=".85">' +
'<rect x="410" y="616" width="40" height="10" rx="5"/><rect x="470" y="616" width="40" height="10" rx="5"/><rect x="530" y="616" width="40" height="10" rx="5"/><rect x="590" y="616" width="40" height="10" rx="5"/>' +
'<rect x="940" y="616" width="40" height="10" rx="5"/><rect x="1000" y="616" width="40" height="10" rx="5"/><rect x="1060" y="616" width="40" height="10" rx="5"/><rect x="1120" y="616" width="40" height="10" rx="5"/>' +
'</g>' +
'<g fill="none" stroke="#e9edf0" stroke-width="2.5" opacity=".45">' +
'<rect x="60" y="662" width="84" height="50"/><rect x="156" y="662" width="84" height="50"/><rect x="252" y="662" width="84" height="50"/>' +
'</g>' +
'<g><rect x="66" y="668" width="72" height="38" rx="9" fill="#8f3a33"/><rect x="70" y="676" width="64" height="11" rx="5" fill="#c9d3d8" opacity=".5"/></g>' +
'<g><rect x="162" y="668" width="72" height="38" rx="9" fill="#274a63"/><rect x="166" y="676" width="64" height="11" rx="5" fill="#c9d3d8" opacity=".5"/></g>' +
'<g><rect x="258" y="668" width="72" height="38" rx="9" fill="#b9bec2"/><rect x="262" y="676" width="64" height="11" rx="5" fill="#eef4f7" opacity=".7"/></g>' +
'<g>' +
'<circle cx="1268" cy="700" r="30" fill="#2f6b3a"/><circle cx="1258" cy="690" r="18" fill="#3f8548"/>' +
'<circle cx="1360" cy="712" r="24" fill="#2f6b3a"/><circle cx="1352" cy="704" r="14" fill="#3f8548"/>' +
'<circle cx="1440" cy="726" r="19" fill="#2f6b3a"/>' +
'<circle cx="40" cy="730" r="20" fill="#2f6b3a"/>' +
'</g>' +
'<g><rect x="1240" y="648" width="8" height="40" fill="#4a5560"/><circle cx="1244" cy="644" r="6" fill="#ffd79a" opacity=".9"/><rect x="360" y="648" width="8" height="40" fill="#4a5560"/><circle cx="364" cy="644" r="6" fill="#ffd79a" opacity=".9"/></g>' +
'<rect y="470" width="1600" height="430" fill="url(#scrim)"/>' +
'<rect width="1600" height="900" fill="url(#vig)"/>' +
'</svg>';

      var gate = document.createElement('div');
      gate.id = 'hekgate';
      gate.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#0a1016;display:flex;align-items:flex-end;justify-content:center;transition:opacity .65s ease;direction:rtl';
      gate.innerHTML = svg;
      var art = gate.querySelector('svg');
      art.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';

      var box = document.createElement('div');
      box.style.cssText = 'position:relative;z-index:2;text-align:center;margin:0 16px 28px;padding:18px 26px 22px;border-radius:22px;background:rgba(5,11,15,.74);border:1px solid rgba(127,240,227,.22);box-shadow:0 18px 50px rgba(0,0,0,.5);font-family:"SF Arabic","Segoe UI",Tahoma,sans-serif';
      var name = document.createElement('div');
      name.textContent = 'شركة حكاية لإنتاج المحتوى';
      name.style.cssText = 'color:#f4fbff;font:700 clamp(15px,2.2vw,22px)/1.5 inherit;text-shadow:0 6px 22px rgba(0,0,0,.6);margin-bottom:4px';
      var sub = document.createElement('div');
      sub.textContent = 'محتوى مصري · كوميديا · كله AI';
      sub.style.cssText = 'color:#cfe0e8;font:600 clamp(11px,1.5vw,14px)/1.5 inherit;margin-bottom:18px;text-shadow:0 4px 16px rgba(0,0,0,.8)';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'ادخل إلى الشركة';
      btn.style.cssText = 'border:0;cursor:pointer;border-radius:999px;padding:15px 40px;font:700 clamp(15px,2vw,19px)/1 inherit;color:#052226;background:linear-gradient(135deg,#7ff0e3,#2fb7b0 55%,#1d8f95);box-shadow:0 14px 40px rgba(47,183,176,.45),inset 0 1px 0 rgba(255,255,255,.6);transition:transform .18s ease,box-shadow .18s ease';
      btn.addEventListener('mouseenter', function () { btn.style.transform = 'translateY(-2px) scale(1.02)'; });
      btn.addEventListener('mouseleave', function () { btn.style.transform = ''; });
      box.appendChild(name); box.appendChild(sub); box.appendChild(btn);
      gate.appendChild(box);
      document.body.appendChild(gate);

      // منع أسهم الكيبورد من تحريك اللاعب وإحنا على البوابة
      function blockKeys(e) {
        if (!document.getElementById('hekgate')) return;
        if (e.key && e.key.toLowerCase().indexOf('arrow') === 0) { e.stopPropagation(); e.preventDefault(); }
      }
      window.addEventListener('keydown', blockKeys, true);

      function enter() {
        gate.style.opacity = '0';
        gate.style.pointerEvents = 'none';
        setTimeout(function () {
          if (gate.parentNode) gate.parentNode.removeChild(gate);
          window.removeEventListener('keydown', blockKeys, true);
        }, 700);
      }
      btn.addEventListener('click', function (e) { e.stopPropagation(); enter(); });
      window.__gate = { enter: enter, el: gate };
    }

    // ===== شريط الأوامر (بدل المايك المؤقت) =====
    function initCmdBar(H) {
      var host = document.querySelector('[data-act="new"]');
      var bar = host && host.parentNode;
      if (!bar) return;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'أمر';
      btn.setAttribute('data-cmdbar', '1');
      btn.style.cssText = 'background:rgba(255,154,77,.16);border:1px solid rgba(255,154,77,.5);color:#ffd9b0;border-radius:999px;padding:7px 12px;font:600 12px/1 inherit;cursor:pointer';
      bar.insertBefore(btn, bar.firstChild);

      var panel = document.createElement('div');
      panel.id = 'cmdpanel';
      panel.style.cssText = 'position:fixed;top:96px;right:18px;z-index:9999;display:none;width:300px;max-width:88vw;background:rgba(16,13,10,.97);border:1px solid rgba(255,154,77,.35);border-radius:14px;padding:10px;direction:rtl;box-shadow:0 12px 30px rgba(0,0,0,.5);font:13px/1.5 "SF Arabic","Segoe UI",Tahoma,sans-serif';
      var inp = document.createElement('input');
      inp.id = 'cmd-input';
      inp.type = 'text';
      inp.placeholder = 'اكتب أمر… مثال: نادي كوبي رايتر';
      inp.style.cssText = 'width:100%;box-sizing:border-box;background:#0e0c09;border:1px solid rgba(255,154,77,.3);color:#f0e6d6;border-radius:10px;padding:9px 10px;font:inherit';
      var go = document.createElement('button');
      go.type = 'button';
      go.textContent = 'نفّذ';
      go.style.cssText = 'margin-top:8px;width:100%;background:#ff9a4d;color:#1a1208;border:0;border-radius:10px;padding:9px;font:700 13px/1 inherit;cursor:pointer';
      var chips = document.createElement('div');
      chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:9px';
      ['كل الشركة عندي في المكتب', 'ارجعوا لمكاتبكم', 'خدوا بريك', 'استعدوا للاجتماع', 'نادي موظف'].forEach(function (t) {
        var c = document.createElement('button');
        c.type = 'button'; c.textContent = t;
        c.style.cssText = 'background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);color:#e9dfd0;border-radius:999px;padding:6px 10px;font:600 11px/1 inherit;cursor:pointer';
        c.addEventListener('click', function () { doRun(t); });
        chips.appendChild(c);
      });
      var mic = document.createElement('button');
      mic.type = 'button';
      mic.textContent = 'اتكلم بالأمر';
      mic.style.cssText = 'margin-top:8px;width:100%;background:rgba(255,255,255,.08);color:#f0e6d6;border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:9px;font:700 13px/1 inherit;cursor:pointer';
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      var rec = null, listening = false;
      mic.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!SR) { toast('المايك مش مدعوم في المتصفح ده — اكتب الأمر في الخانة'); return; }
        if (listening && rec) { try { rec.stop(); } catch (err) {} return; }
        try { rec = new SR(); } catch (err) { toast('مش قادر أشغّل المايك هنا'); return; }
        rec.lang = 'ar-EG'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
        rec.onstart = function () { listening = true; mic.textContent = 'بسمعك… (دوس توقف)'; mic.style.borderColor = '#ff9a4d'; };
        rec.onresult = function (ev) {
          var t = '';
          for (var i = ev.resultIndex; i < ev.results.length; i++) t += ev.results[i][0].transcript;
          inp.value = t.trim();
          if (ev.results[ev.results.length - 1].isFinal) toast('سمعت: ' + t.trim() + ' — دوس نفّذ');
        };
        rec.onerror = function (ev) {
          var m = ev.error || '';
          if (m === 'not-allowed' || m === 'service-not-allowed') toast('المتصفح رافض المايك — اسمح للموقع بالميكروفون');
          else toast('المايك وقع (' + m + ') — اكتب الأمر بدل ما تتكلم');
        };
        rec.onend = function () { listening = false; mic.textContent = 'اتكلم بالأمر'; mic.style.borderColor = 'rgba(255,255,255,.18)'; };
        try { rec.start(); } catch (err) { toast('مش قادر أشغّل المايك هنا'); }
      });
      panel.appendChild(inp); panel.appendChild(go); panel.appendChild(mic); panel.appendChild(chips);
      document.body.appendChild(panel);

      function doRun(text) {
        var t = (text || inp.value || '').trim();
        if (!t) return;
        inp.value = '';
        if (!run(t)) toast('مفهمتش الأمر — جرّب: «نادي كوبي رايتر» / «كل الشركة تتجمع عندي» / «ارجعوا لمكاتبكم» / «خدوا بريك» / «استعدوا للاجتماع»');
      }
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = panel.style.display !== 'none';
        panel.style.display = open ? 'none' : 'block';
        if (!open) setTimeout(function () { inp.focus(); }, 30);
      });
      go.addEventListener('click', function (e) { e.stopPropagation(); doRun(); });
      inp.addEventListener('keydown', function (e) {
        e.stopPropagation();
        if (e.key === 'Enter') { e.preventDefault(); doRun(); }
      });
      document.addEventListener('click', function (e) {
        if (panel.style.display === 'none') return;
        if (panel.contains(e.target) || btn.contains(e.target)) return;
        panel.style.display = 'none';
      }, true);
      window.__cmdbar = { open: function () { panel.style.display = 'block'; inp.focus(); }, run: doRun, input: inp };
    }

    // ===== منع انزلاق اللاعب =====
    // 1) مفاتيح بتعلق لو التاب اتقفل أو الإصبع اتشال بره الزرار
    // 2) ضغطة على مكان مستحيل بتسيب اللاعب بيمشي في الحيطة على الفاضي
    function initAntiDrift(H) {
      var W = H.world, K = H.keys;
      var dirs = ['arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
      var held = { arrowup: false, arrowdown: false, arrowleft: false, arrowright: false };
      var byPointer = {};
      var keyMap = { arrowup: 'arrowup', arrowdown: 'arrowdown', arrowleft: 'arrowleft', arrowright: 'arrowright', w: 'arrowup', s: 'arrowdown', a: 'arrowleft', d: 'arrowright' };

      function releaseAll() {
        dirs.forEach(function (k) { held[k] = false; try { K[k] = false; } catch (e) {} });
        byPointer = {};
      }

      window.addEventListener('keydown', function (e) {
        var k = keyMap[(e.key || '').toLowerCase()];
        if (k) held[k] = true;
      }, true);
      window.addEventListener('keyup', function (e) {
        var k = keyMap[(e.key || '').toLowerCase()];
        if (k) held[k] = false;
      }, true);

      var dirBtn = { up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright' };
      document.addEventListener('pointerdown', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-dir]') : null;
        if (!b) return;
        var k = dirBtn[b.dataset.dir];
        if (!k) return;
        held[k] = true;
        byPointer[e.pointerId] = k;
      }, true);
      function upHandler(e) {
        var k = byPointer[e.pointerId];
        if (k) { held[k] = false; delete byPointer[e.pointerId]; }
      }
      window.addEventListener('pointerup', upHandler, true);
      window.addEventListener('pointercancel', function (e) { upHandler(e); releaseAll(); }, true);
      window.addEventListener('blur', releaseAll);
      document.addEventListener('visibilitychange', function () { if (document.hidden) releaseAll(); });

      // مراجعة كل ٢٠٠ مللي: أي مفتاح شغال في اللعبة ومش مضغوط فعلًا يتقفل
      setInterval(function () {
        dirs.forEach(function (k) { if (K[k] && !held[k]) K[k] = false; });
        var p = W.player;
        if (W.target) {
          var moved = Math.hypot(p.x - (W.__adX || 0), p.y - (W.__adY || 0));
          var far = Math.hypot(W.target.x - p.x, W.target.y - p.y) > 2;
          if (moved < 0.8 && far) { W.__adStuck = (W.__adStuck || 0) + 1; } else { W.__adStuck = 0; }
          if (W.__adStuck >= 3) { W.target = null; W.__adStuck = 0; }
        } else { W.__adStuck = 0; }
        if (W.__called) {
          var c = null;
          for (var i = 0; i < W.npcs.length; i++) { if (W.npcs[i].id === W.__called) { c = W.npcs[i]; break; } }
          if (c && !c.moving) {
            c.face = p.x > c.x ? 1 : -1;
            if (!W.__calledSaid) {
              W.__calledSaid = 1;
              var ln = (c.lines && c.lines.length) ? c.lines[0] : 'حاضر يا باشا';
              say(W, c.name + ': ' + ln);
            }
          }
        }
        W.__adX = p.x; W.__adY = p.y;
      }, 200);
    }

    initCamera(H);
    initAntiDrift(H);
    initGate(H);
    initGender(H);
    initBoard(H);
    initCmdBar(H);
    initSave(H);
    window.__extra = { gatherInOffice: gatherInOffice, backToDesks: backToDesks, run: run };
  });
})();
