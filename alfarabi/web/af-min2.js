/* af-min2.js — «أسئلة وزارية» محسّنة:
   - المدرس يختار الصفوف المستهدفة (ثالث متوسط افتراضياً، ويقدر يضيف صفوف ثانية) وما في حد 40 صورة (حتى 150 بالمنشور).
   - لكل صورة عنوان ووصف/جواب. الطالب يضغط الصورة فتنفتح بعارض يكبّر (قرص بإصبعين أو ضغطتين) ويعرض العنوان والوصف.
   - الصور تُحفظ كل صورة بعقدة مستقلة (ministry_img) وتُحمَّل عند الحاجة فقط: القائمة خفيفة وسريعة، ولا يوجد حد 10MB لمنشور واحد.
   - المنشورات القديمة (بصور مضمّنة) تبقى تظهر كما هي (للثالث). */
(function () {
  'use strict';
  var USER = function () {
    if (!U || U.role === 'guest') return;
    var MAXP = 150, doc = document;
    function fbb() { return P.FBBASE || null; }
    function db(path, opt, ms) {
      var b = fbb(); if (!b) return Promise.reject(new Error('ما اكو اتصال بقاعدة البيانات، تأكد من الإنترنت ثم حاول'));
      var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null, to = ac ? setTimeout(function () { try { ac.abort(); } catch (e) { } }, ms || 20000) : 0;
      opt = opt || {}; if (ac) opt.signal = ac.signal;
      return fetch(b + path, opt).then(function (r) {
        if (to) clearTimeout(to);
        if (r.status === 401 || r.status === 403) throw new Error('قاعدة البيانات رفضت العملية: قواعد الحماية Rules غير منشورة');
        if (!r.ok) throw new Error('خطأ من الخادم (' + r.status + ')');
        return r.text().then(function (t) { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } });
      }, function (e) { if (to) clearTimeout(to); throw new Error(e && e.name === 'AbortError' ? 'انتهت مهلة الاتصال، تأكد من الإنترنت' : 'تعذّر الاتصال بالإنترنت'); });
    }
    function grOf(x) { return Array.isArray(x.gr) && x.gr.length ? x.gr.map(String) : ['3']; }
    function fmt(ts) { try { return new Date(ts).toLocaleDateString('ar-IQ', { day: 'numeric', month: 'long' }); } catch (e) { return ''; } }
    function pgs(x) { return Array.isArray(x.pg) ? x.pg.filter(Boolean) : Object.keys(x.pg || {}).sort(function (a, b) { return a - b; }).map(function (k) { return x.pg[k]; }); }
    function direct(p) { return p.d ? p.d : (p.u ? (/^https?:/.test(p.u) ? p.u : P.location.origin + p.u) : ''); }

    /* ---------- صفحات الصور (ترقيم بالمفتاح) ---------- */
    function page(endKey, n) {
      var q = '/ministry.json?orderBy=%22%24key%22&limitToLast=' + (n + 2) + (endKey ? '&endAt=%22' + encodeURIComponent(endKey) + '%22' : '');
      return db(q).then(function (d) {
        var ks = Object.keys(d || {}).sort().reverse(); if (endKey) ks = ks.filter(function (k) { return k !== endKey; });
        var more = ks.length > n; ks = ks.slice(0, n);
        return { items: ks.map(function (k) { var x = d[k]; x.key = k; return x; }), more: more, last: ks[ks.length - 1] };
      });
    }

    /* ---------- تحميل الصورة عند الحاجة (كاش بالذاكرة) ---------- */
    var IMG = {};
    function imgUrl(key, i, p) {
      var u = direct(p); if (u) return Promise.resolve(u);
      var id = key + '/' + i; if (IMG[id]) return Promise.resolve(IMG[id]);
      return db('/ministry_img/' + key + '/' + i + '.json', null, 30000).then(function (o) { var d = o && o.d; if (!d) throw new Error('الصورة غير موجودة'); IMG[id] = d; return d; });
    }
    var io = null;
    function lazy(root) {
      var els = [].slice.call(root.querySelectorAll('img[data-mi]'));
      if (!els.length) return;
      function load(el) {
        if (el.__ld) return; el.__ld = 1;
        var id = el.dataset.mi.split('/'), key = id[0], i = +id[1], p = el.__p || {};
        imgUrl(key, i, p).then(function (u) { el.src = u; el.classList.add('ok'); }).catch(function () { el.__ld = 0; el.alt = 'تعذّر تحميل الصورة، اضغط للمحاولة'; el.classList.add('er'); });
      }
      if (typeof IntersectionObserver === 'undefined') { els.forEach(load); return; }
      if (!io) io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); load(e.target); } }); }, { rootMargin: '600px 0px' });
      els.forEach(function (el) { el.__load = function () { load(el); }; io.observe(el); });
    }

    function css() {
      if (doc.getElementById('afm2-css')) return;
      var s = doc.createElement('style'); s.id = 'afm2-css';
      s.textContent = '.mq2-f{margin:8px 0;border-radius:14px;overflow:hidden;background:#f2f5fa;cursor:zoom-in}.mq2-f img{display:block;width:100%;min-height:150px;background:#e6ecf5;object-fit:cover;opacity:.0;transition:opacity .25s}.mq2-f img.ok{opacity:1;object-fit:contain}' +
        '.mq2-f img.er{opacity:1;min-height:90px;color:#d9283d}.mq2-c{padding:8px 12px 10px;text-align:right;background:#fff}.mq2-c b{display:block;font-size:15px}.mq2-c span{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;color:#33476b;font-size:13.5px;line-height:1.8;white-space:pre-wrap}' +
        '.mq2-g{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.mq2-g button{border:1.5px solid #cfe3f7;background:#fff;border-radius:999px;padding:7px 14px;font:inherit;font-weight:700;color:#33476b}.mq2-g button.on{background:#1d7fc4;border-color:#1d7fc4;color:#fff}' +
        '.mq2-tag{display:inline-block;background:#e6f2ff;color:#1d7fc4;border-radius:10px;padding:1px 8px;font-size:11.5px;font-weight:700;margin-inline-start:4px}' +
        '.mq2-p{display:flex;gap:8px;align-items:flex-start;background:#fff;border:1.5px solid #e1e8f4;border-radius:14px;padding:8px;margin:0 0 8px}.mq2-p>i{flex:none;width:64px;height:64px;border-radius:10px;background:#eef2fa center/cover}' +
        '.mq2-p div{flex:1;min-width:0}.mq2-p input,.mq2-p textarea{width:100%;box-sizing:border-box;border:1.5px solid #e1e8f4;border-radius:10px;padding:8px;font:inherit;margin:0 0 5px;background:#f6f9fd}.mq2-p button{flex:none;border:0;background:#fde8ea;color:#d9283d;border-radius:10px;width:34px;height:34px}' +
        '.mq2-v{position:fixed;inset:0;z-index:2147483000;background:#000;display:flex;flex-direction:column;direction:rtl;color:#fff;font-family:Cairo,sans-serif;touch-action:none}.mq2-v .t{display:flex;align-items:center;justify-content:space-between;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 6px}' +
        '.mq2-v .t button{width:42px;height:42px;border:0;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font-size:20px}.mq2-v .m{flex:1;min-height:0;position:relative;overflow:hidden;display:grid;place-items:center}.mq2-v .m img{max-width:100%;max-height:100%;transform-origin:center;will-change:transform;-webkit-user-drag:none;user-select:none}' +
        '.mq2-v .n{position:absolute;top:50%;width:40px;height:56px;margin-top:-28px;border:0;background:rgba(255,255,255,.16);color:#fff;font-size:26px;border-radius:12px}.mq2-v .cp{max-height:34vh;overflow:auto;padding:10px 16px calc(14px + env(safe-area-inset-bottom,0px));background:#111;line-height:1.9}.mq2-v .cp b{display:block;font-size:16px}.mq2-v .cp span{color:#cfd6e2;font-size:14px;white-space:pre-wrap}';
      doc.head.appendChild(s);
    }
    css();

    /* ---------- بطاقة المنشور ---------- */
    function cardHtml(x, del) {
      var pg = pgs(x), g = grOf(x).map(function (k) { return '<span class="mq2-tag">' + esc(GN[k] || k) + '</span>'; }).join('');
      return '<article class="mq-i" data-k="' + esc(x.key) + '"><div class="mq-h"><b>' + esc(x.t || x.s || 'أسئلة وزارية') + '</b><small>' + esc(x.s || '') + ' — ' + esc(x.by || '') + ' — ' + fmt(x.ts) + (del ? ' ' + g : '') + '</small></div>' + (x.n ? '<p class="mq-n">' + esc(x.n) + '</p>' : '') +
        pg.map(function (p, i) {
          var u = direct(p);
          return '<figure class="mq2-f" data-pi="' + i + '"><img ' + (u ? 'class="ok" src="' + u + '"' : 'data-mi="' + esc(x.key) + '/' + i + '"') + ' alt="" decoding="async">' +
            ((p.h || p.a) ? '<figcaption class="mq2-c">' + (p.h ? '<b>' + esc(p.h) + '</b>' : '') + (p.a ? '<span>' + esc(p.a) + '</span>' : '') + '</figcaption>' : '') + '</figure>';
        }).join('') + (del ? '<div class="qp-a"><button class="dl" data-del="' + esc(x.key) + '">حذف هذا المنشور</button></div>' : '') + '</article>';
    }
    function bindPost(root, items) {
      [].slice.call(root.querySelectorAll('.mq2-f img[data-mi]')).forEach(function (el) {
        var f = el.closest('.mq-i'), x = items.filter(function (t) { return t.key === f.dataset.k; })[0], i = +el.closest('.mq2-f').dataset.pi;
        el.__p = x ? pgs(x)[i] : {};
      });
      lazy(root);
    }

    /* ---------- عارض الصورة: تكبير + عنوان ووصف + تنقّل ---------- */
    function viewer(x, start) {
      var pg = pgs(x), cur = start, sc = 1, tx = 0, ty = 0, d0 = 0, s0 = 1, px = 0, py = 0, sx = 0, lastTap = 0;
      var o = doc.createElement('div'); o.className = 'mq2-v';
      o.innerHTML = '<div class="t"><button data-x aria-label="إغلاق">✕</button><span data-c style="font-size:13px;opacity:.8"></span></div><div class="m"><img alt="">' + (pg.length > 1 ? '<button class="n" style="right:6px" data-p>›</button><button class="n" style="left:6px" data-n>‹</button>' : '') + '</div><div class="cp" data-cp></div>';
      doc.body.appendChild(o);
      var im = o.querySelector('img'), cp = o.querySelector('[data-cp]'), ct = o.querySelector('[data-c]'), m = o.querySelector('.m');
      function ap() { im.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')'; }
      function show(i) {
        cur = (i + pg.length) % pg.length; var p = pg[cur]; sc = 1; tx = ty = 0; ap(); im.style.opacity = '.35'; im.removeAttribute('src');
        ct.innerHTML = pg.length > 1 ? '<bdi dir="ltr">' + (cur + 1) + ' / ' + pg.length + '</bdi>' : '';
        cp.innerHTML = (p.h ? '<b>' + esc(p.h) + '</b>' : '') + (p.a ? '<span>' + esc(p.a) + '</span>' : (p.h ? '' : '<span style="opacity:.6">بدون وصف</span>'));
        imgUrl(x.key, cur, p).then(function (u) { if (pg[cur] === p) { im.src = u; im.style.opacity = '1'; } }).catch(function () { cp.innerHTML += '<div style="color:#ff8b8b">تعذّر تحميل الصورة</div>'; });
      }
      function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
      m.addEventListener('touchstart', function (e) {
        if (e.touches.length === 2) { d0 = dist(e.touches); s0 = sc; }
        else { px = e.touches[0].clientX; py = e.touches[0].clientY; sx = px; }
      }, { passive: true });
      m.addEventListener('touchmove', function (e) {
        if (e.touches.length === 2 && d0) { sc = Math.max(1, Math.min(6, s0 * dist(e.touches) / d0)); ap(); }
        else if (e.touches.length === 1 && sc > 1) { var t = e.touches[0]; tx += t.clientX - px; ty += t.clientY - py; px = t.clientX; py = t.clientY; ap(); }
      }, { passive: true });
      m.addEventListener('touchend', function (e) {
        if (e.touches.length) return; d0 = 0;
        if (sc <= 1.02) { sc = 1; tx = ty = 0; ap(); var dx = (e.changedTouches[0] || {}).clientX - sx; if (Math.abs(dx) > 70 && pg.length > 1) show(cur + (dx > 0 ? 1 : -1)); }
        var now = Date.now(); if (now - lastTap < 300) { sc = sc > 1 ? 1 : 2.5; tx = ty = 0; ap(); } lastTap = now;
      }, { passive: true });
      o.onclick = function (e) {
        if (e.target.closest('[data-x]')) { o.remove(); return; }
        if (e.target.closest('[data-n]')) show(cur + 1); else if (e.target.closest('[data-p]')) show(cur - 1);
      };
      show(cur);
    }
    function onZoom(e, items) {
      var f = e.target.closest('.mq2-f'); if (!f) return false;
      var a = f.closest('.mq-i'), x = items.filter(function (t) { return t.key === a.dataset.k; })[0]; if (!x) return false;
      var im = f.querySelector('img'); if (im && im.classList.contains('er') && im.__load) { im.__ld = 0; im.classList.remove('er'); im.__load(); return true; }
      viewer(x, +f.dataset.pi); return true;
    }

    /* ---------- الطالب ---------- */
    V.ministryView = function () {
      mark('');
      var S0 = { items: [], last: null, more: false, sub: '' }, my = String(U.grade || '');
      shell('أسئلة وزارية', GN[my] || '', '<div class="sc"><div class="qs-ch" id="mqF"></div><div id="mqL"><div class="qs-no">جاري التحميل...</div></div><button class="bt qn-back" id="mqM" style="display:none">عرض المزيد</button></div>', home);
      function paint() {
        var subs = []; S0.items.forEach(function (x) { if (x.s && subs.indexOf(x.s) < 0) subs.push(x.s); });
        $('mqF').innerHTML = subs.length > 1 ? ['الكل'].concat(subs).map(function (s) { return '<button type="button" data-s="' + esc(s === 'الكل' ? '' : s) + '" class="' + ((S0.sub || '') === (s === 'الكل' ? '' : s) ? 'on' : '') + '">' + esc(s) + '</button>'; }).join('') : '';
        var l = S0.items.filter(function (x) { return !S0.sub || x.s === S0.sub; });
        $('mqL').innerHTML = l.length ? l.map(function (x) { return cardHtml(x, false); }).join('') : '<div class="qs-no">لا توجد أسئلة منشورة بعد</div>';
        $('mqM').style.display = S0.more ? 'block' : 'none'; bindPost($('mqL'), S0.items);
      }
      function load(tries) {
        $('mqM').disabled = true;
        page(S0.last, 12).then(function (p) {
          var mine = p.items.filter(function (x) { return grOf(x).indexOf(my) > -1; });
          S0.items = S0.items.concat(mine); S0.last = p.last || S0.last; S0.more = p.more; $('mqM').disabled = false;
          if (!mine.length && p.more && (tries || 0) < 6) return load((tries || 0) + 1);
          paint();
        }).catch(function (e) { $('mqL').innerHTML = '<div class="qs-no">' + esc(e.message) + '</div>'; $('mqM').disabled = false; });
      }
      $('mqM').onclick = function () { load(0); };
      card.onclick = function (e) { if (onZoom(e, S0.items)) return; var b = e.target.closest('[data-s]'); if (b) { S0.sub = b.dataset.s; paint(); } };
      load(0);
    };
    try { if (U.role === 'student' && typeof MENU !== 'undefined' && !MENU.some(function (m) { return m[0] === 'ministryView'; })) MENU.splice(MENU.length - 2, 0, ['ministryView', 'أسئلة وزارية']); } catch (e) { }

    /* ---------- المدرس ---------- */
    V.ministry = function () {
      if (U.role !== 'teacher' && U.role !== 'admin') { toast('هذا القسم للمدرسين فقط'); return; }
      mark(''); var pend = [], busy = false, sel = ['3'];
      try { var sv = JSON.parse(LS.getItem('af_min_gr') || 'null'); if (Array.isArray(sv) && sv.length) sel = sv.map(String); } catch (e) { }
      shell('أسئلة وزارية', 'نشر الأسئلة للطلاب', '<div class="sc"><div class="fd"><input id="mqT" placeholder="العنوان (مثال: وزاري 2025 دور أول)" maxlength="80"></div><div class="fd"><input id="mqS" placeholder="المادة" value="' + esc(U.subject || '') + '" maxlength="40"></div>' +
        '<p class="qn-lb" style="margin:6px 4px 2px">الصفوف المستهدفة</p><div class="mq2-g" id="mqG"></div>' +
        '<button class="bt" id="mqPk" style="background:#fff;color:#0aa6f5;border:1.5px solid #0aa6f5">اختيار صور الأسئلة (بلا حد، حتى ' + MAXP + ' بالمنشور)</button><div id="mqPv"></div>' +
        '<div class="fd" style="height:auto;padding:8px 12px"><textarea id="mqN" rows="2" placeholder="ملاحظة للطلاب (اختياري)" style="flex:1;border:0;outline:0;background:transparent;font:inherit;resize:none;text-align:right"></textarea></div><div class="mq-pr" id="mqPr" style="display:none"><i></i></div><p class="hint" id="mqMsg"></p><button class="bt" id="mqGo">نشر</button>' +
        '<p class="qn-lb">منشوراتي</p><div id="mqL"><div class="qs-no">جاري التحميل...</div></div><button class="bt qn-back" id="mqM" style="display:none">عرض المزيد</button></div>', U.role === 'admin' ? home : V.settings);
      function grades() { $('mqG').innerHTML = ['1', '2', '3', '4', '5'].map(function (k) { return '<button type="button" data-g="' + k + '" class="' + (sel.indexOf(k) > -1 ? 'on' : '') + '">' + esc(GN[k]) + '</button>'; }).join(''); $('mqGo').textContent = pend.length ? 'نشر ' + pend.length + ' صورة' : 'نشر'; }
      $('mqG').onclick = function (e) { var b = e.target.closest('[data-g]'); if (!b || busy) return; var k = b.dataset.g, i = sel.indexOf(k); if (i > -1) { if (sel.length > 1) sel.splice(i, 1); else toast('اختر صفاً واحداً على الأقل'); } else sel.push(k); try { LS.setItem('af_min_gr', JSON.stringify(sel)); } catch (e) { } grades(); };
      function draw() {
        $('mqPv').innerHTML = pend.map(function (p, i) { return '<div class="mq2-p"><i style="background-image:url(' + p.th + ')"></i><div><input placeholder="عنوان الصورة" data-h="' + i + '" maxlength="120" value="' + esc(p.h || '') + '"><textarea rows="2" placeholder="وصف الصورة / الجواب (اختياري)" data-a="' + i + '" maxlength="1500">' + esc(p.a || '') + '</textarea></div><button data-rm="' + i + '" aria-label="حذف">✕</button></div>'; }).join(''); grades();
      }
      $('mqPv').oninput = function (e) { var h = e.target.closest('[data-h]'), a = e.target.closest('[data-a]'); if (h) pend[+h.dataset.h].h = h.value; if (a) pend[+a.dataset.a].a = a.value; };
      $('mqPv').onclick = function (e) { var b = e.target.closest('[data-rm]'); if (b && !busy) { pend.splice(+b.dataset.rm, 1); draw(); } };
      function prep(file, mx, q) {
        return new Promise(function (res, rej) {
          var u = URL.createObjectURL(file), im = new Image();
          im.onload = function () { try { var s = Math.min(1, mx / Math.max(im.width, im.height)), c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s)); var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL('image/jpeg', q)); } catch (e) { rej(e); } };
          im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('img')); }; im.src = u;
        });
      }
      function addFiles(list) {
        var fs = [].slice.call(list || []).slice(0, MAXP - pend.length);
        if (!fs.length) { if (pend.length >= MAXP) toast('وصلت الحد (' + MAXP + ' صورة بالمنشور)، انشره ثم أنشئ منشوراً ثانياً'); else toast('ما انختارت أي صورة'); return; }
        var bad = 0, okc = 0;
        (function nx(i) {
          if (i >= fs.length) { $('mqMsg').textContent = bad ? 'تعذّر قراءة ' + bad + ' صورة من ' + fs.length : ''; draw(); if (!okc) toast('تعذّر قراءة الصورة، جرّب صورة ثانية أو ارفعها من معرض آخر'); return; }
          $('mqMsg').textContent = 'جاري تجهيز الصور (' + (i + 1) + '/' + fs.length + ')...';
          prep(fs[i], 1400, 0.72).then(function (d) { return prep(fs[i], 140, 0.6).then(function (t) { pend.push({ d: d, th: t, h: '', a: '' }); okc++; }); }).catch(function () { bad++; }).then(function () { setTimeout(function () { nx(i + 1); }, 0); });
        })(0);
      }
      function sysPick() {
        var f = doc.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.multiple = true; f.style.cssText = 'position:fixed;left:-9999px;opacity:0'; doc.body.appendChild(f);
        var done = 0, go = function () { if (done || !f.files || !f.files.length) return; done = 1; var l = [].slice.call(f.files); setTimeout(function () { f.remove(); }, 60000); addFiles(l); };
        f.addEventListener('change', go); f.addEventListener('input', go);
        f.click();
      }
      $('mqPk').onclick = function () {
        if (busy) return;
        /* معرض التطبيق (يعرض كل صور الجهاز) على الأندرويد، وإلا منتقي النظام */
        if (P.afPhotos) P.afPhotos(doc, true, addFiles, sysPick); else sysPick();
      };
      function putRetry(path, body, n) { return db(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, 60000).catch(function (e) { if (n > 0) return new Promise(function (r) { setTimeout(r, 800); }).then(function () { return putRetry(path, body, n - 1); }); throw e; }); }
      $('mqGo').onclick = function () {
        if (busy) return;
        var sj = $('mqS').value.trim();
        if (!pend.length) { toast('اختر صورة واحدة على الأقل'); return; } if (!sj) { toast('اكتب المادة'); return; } if (!fbb()) { toast('ما اكو اتصال بقاعدة البيانات'); return; }
        busy = true; $('mqGo').disabled = true; $('mqPr').style.display = 'block';
        var items = pend.slice(), tot = items.length, ts = Date.now(), key = 'm' + ts, bar = $('mqPr').firstChild, meta = [];
        (function nx(i) {
          if (i >= tot) return fin();
          $('mqMsg').textContent = 'جاري رفع الصورة ' + (i + 1) + ' من ' + tot + '... لا تغلق الصفحة'; bar.style.width = Math.round(i / tot * 92) + '%';
          putRetry('/ministry_img/' + key + '/' + i + '.json', { d: items[i].d }, 2).then(function () { meta.push({ h: (items[i].h || '').trim().slice(0, 120), a: (items[i].a || '').trim().slice(0, 1500), i: 1 }); nx(i + 1); })
            .catch(function (e) { fail(e.message, i); });
        })(0);
        function fail(msg, at) {
          busy = false; $('mqGo').disabled = false; $('mqMsg').textContent = 'فشل رفع الصورة ' + (at + 1) + ': ' + msg + '. لم يُنشر شي، جرّب مرة ثانية.';
          db('/ministry_img/' + key + '.json', { method: 'DELETE' }).catch(function () { });
        }
        function fin() {
          var item = { t: $('mqT').value.trim().slice(0, 80), s: sj.slice(0, 40), by: U.name || '', tid: String(uid), ts: ts, n: $('mqN').value.trim().slice(0, 400), gr: sel.slice(), pg: meta };
          putRetry('/ministry/' + key + '.json', item, 2).then(function () { return db('/ministry/' + key + '.json'); }).then(function (back) {
            if (!back || !back.pg) throw new Error('لم يتأكد النشر');
            bar.style.width = '100%';
            try { sel.forEach(function (g) { notify(stuIds(g), SD.name, 'أسئلة وزارية جديدة' + (sj ? ' — ' + sj : ''), 'min'); }); } catch (e) { }
            toast('تم النشر (' + tot + ' صورة) ووصل للطلاب'); V.ministry();
          }).catch(function (e) { busy = false; $('mqGo').disabled = false; $('mqMsg').textContent = e.message; });
        }
      };
      var S1 = { items: [], last: null, more: false };
      function mine(x) { return U.role === 'admin' || String(x.tid) === String(uid); }
      function paint() { var l = S1.items.filter(mine); $('mqL').innerHTML = l.length ? l.map(function (x) { return cardHtml(x, true); }).join('') : '<div class="qs-no">ما نشرت أي أسئلة بعد</div>'; $('mqM').style.display = S1.more ? 'block' : 'none'; bindPost($('mqL'), S1.items); }
      function load() { page(S1.last, 15).then(function (p) { S1.items = S1.items.concat(p.items); S1.last = p.last || S1.last; S1.more = p.more; paint(); }).catch(function (e) { $('mqL').innerHTML = '<div class="qs-no">' + esc(e.message) + '</div>'; }); }
      $('mqM').onclick = load;
      card.onclick = function (e) {
        if (onZoom(e, S1.items)) return;
        var d = e.target.closest('[data-del]'); if (!d) return; if (!confirm('حذف هذا المنشور؟')) return;
        db('/ministry/' + d.dataset.del + '.json', { method: 'DELETE' }).then(function () { db('/ministry_img/' + d.dataset.del + '.json', { method: 'DELETE' }).catch(function () { }); S1.items = S1.items.filter(function (x) { return x.key !== d.dataset.del; }); paint(); toast('تم الحذف'); }).catch(function (e2) { toast(e2.message); });
      };
      draw(); load();
    };
  };
  try {
    var src = window.userMain && window.userMain.toString();
    if (src) {
      var k = src.lastIndexOf('}');
      src = src.slice(0, k) + '\n/* ===== af-min2 ===== */\n(' + USER.toString() + ')();\n}';
      window.userMain = (0, eval)('(' + src + ')');
    }
  } catch (e) { try { console.warn('af-min2', e); } catch (x) { } }
})();
