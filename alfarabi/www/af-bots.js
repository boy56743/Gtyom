/* af-bots.js — «البوت الذكي» للمواد (طلاب الثالث فقط).
   - الإدارة تمنح المدرس صلاحية إنشاء البوتات (حد أقصى 4 للمدرس).
   - المدرس: الإعدادات ← «إنشاء بوت ذكي» (اسم، صورة، وصف، معرّف) ثم يستلم تفاصيل البوت والتوكن.
   - الطالب (ثالث متوسط): يظهر له البوت داخل قناة مادة المدرس وفي القائمة؛ «ابدأ» ثم يرسل ورقة الإجابة كصورة.
   - الإجابات والنتائج مشفّرة طرف لطرف (X25519 + XSalsa20-Poly1305 عبر TweetNaCl): المفتاح الخاص يبقى على جهاز صاحبه فقط.
   - بدون سيرفر: كل شي عبر قاعدة Firebase الحالية بمسار جديد bots/ (لا تغيير بالقواعد ولا بالخادم). */
(function () {
  'use strict';

  /* ===================== مشترك بين المستخدم والإدارة ===================== */
  var COMMON = function (PW) {
    var NC = PW.nacl;
    var C = {};
    C.K = function (x) { return String(x == null ? '' : x).replace(/[.#$\[\]\/]/g, '_'); };
    C.fb = function () { return PW.FBBASE || ''; };
    C.api = function (path, method, body, qs) {
      var b = C.fb(); if (!b) return Promise.reject(new Error('لا يوجد اتصال بقاعدة البيانات'));
      var u = b + '/bots/' + path + '.json' + (qs ? '?' + qs : (method && method !== 'GET' ? '' : '?_=' + Date.now()));
      var ac = (typeof AbortController !== 'undefined') ? new AbortController() : null, to = ac ? setTimeout(function () { try { ac.abort(); } catch (e) { } }, 20000) : 0;
      return fetch(u, { method: method || 'GET', headers: { 'Content-Type': 'application/json' }, body: body == null ? undefined : JSON.stringify(body), cache: 'no-store', signal: ac ? ac.signal : undefined })
        .then(function (r) {
          if (to) clearTimeout(to);
          if (r.status === 401 || r.status === 403) throw new Error('قاعدة البيانات رفضت العملية (قواعد الحماية Rules)');
          if (!r.ok) throw new Error('خطأ من الخادم (' + r.status + ')');
          return r.text().then(function (t) { try { return t ? JSON.parse(t) : null; } catch (e) { return null; } });
        }, function (e) { if (to) clearTimeout(to); throw new Error(e && e.name === 'AbortError' ? 'انتهت مهلة الاتصال' : 'تعذّر الاتصال بالإنترنت'); });
    };
    C.b64 = function (u) { var s = '', n = 0x8000; for (var i = 0; i < u.length; i += n) s += String.fromCharCode.apply(null, u.subarray(i, i + n)); return PW.btoa(s); };
    C.ub64 = function (s) { var b = PW.atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
    /* تشفير موثّق: المرسل بمفتاحه الخاص والمستلم بمفتاحه العام (nacl.box) */
    C.enc = function (obj, theirPub, mySecret) {
      var n = NC.randomBytes(24), m = new TextEncoder().encode(JSON.stringify(obj));
      return { n: C.b64(n), c: C.b64(NC.box(m, n, C.ub64(theirPub), C.ub64(mySecret))) };
    };
    C.dec = function (b, theirPub, mySecret) {
      try { var m = NC.box.open(C.ub64(b.c), C.ub64(b.n), C.ub64(theirPub), C.ub64(mySecret)); return m ? JSON.parse(new TextDecoder().decode(m)) : null; } catch (e) { return null; }
    };
    C.keypair = function () { var k = NC.box.keyPair(); return { pub: C.b64(k.publicKey), sec: C.b64(k.secretKey) }; };
    C.fp = function (pub) { return String(pub).replace(/[^A-Za-z0-9]/g, '').slice(0, 10).toUpperCase(); };
    C.shrink = function (file, mx, q, cb) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try { var s = Math.min(1, mx / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); cb(c.toDataURL('image/jpeg', q)); } catch (e) { cb(null); }
      };
      im.onerror = function () { URL.revokeObjectURL(u); cb(null); };
      im.src = u;
    };
    C.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    C.time = function (ts) { try { return new Date(ts).toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    C.css = function (doc) {
      if (doc.getElementById('afb-css')) return;
      var s = doc.createElement('style'); s.id = 'afb-css';
      s.textContent = '.afbx{position:fixed;inset:0;z-index:2147483000;background:#0e1013;color:#eef1f5;display:flex;flex-direction:column;direction:rtl;font-family:Cairo,sans-serif}' +
        '.afbx .h{display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top,0px)) 10px 10px;background:#14171b}' +
        '.afbx .h b{font-size:16px;display:block}.afbx .h small{color:#9b9ea4;font-size:12px}.afbx .bk{width:42px;height:42px;border-radius:50%;border:0;background:#1d2126;color:#fff;font-size:20px}' +
        '.afbx .av{width:42px;height:42px;border-radius:50%;background:#2563eb center/cover;flex:none;display:grid;place-items:center;font-weight:800}' +
        '.afbx .ms{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:6px}' +
        '.afbx .bb{max-width:82%;padding:8px 12px;border-radius:16px;font-size:15px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere}' +
        '.afbx .bb.me{align-self:flex-start;background:#2f64b5}.afbx .bb.bot{align-self:flex-end;background:#212225}' +
        '.afbx .bb img{display:block;max-width:100%;max-height:240px;object-fit:cover;border-radius:10px;margin-bottom:4px}.afbx .bb small{display:block;color:#aab3c0;font-size:10.5px;margin-top:2px;direction:ltr;text-align:left}' +
        '.afbx .st{margin:8px;padding:14px;border:0;border-radius:14px;background:#2f64b5;color:#fff;font:inherit;font-size:17px;font-weight:800}' +
        '.afbx .in{display:flex;gap:8px;align-items:center;padding:8px 10px calc(10px + env(safe-area-inset-bottom,0px))}' +
        '.afbx .in input[type=text]{flex:1;min-width:0;border:1px solid #2a2e35;border-radius:22px;background:#171a1e;color:#fff;padding:11px 14px;font:inherit}' +
        '.afbx .in button{width:44px;height:44px;border-radius:50%;border:0;background:#4f77f0;color:#fff;font-size:18px;flex:none}' +
        '.afbx .pv{display:flex;align-items:center;gap:8px;padding:4px 12px;color:#aab3c0;font-size:13px}.afbx .pv img{width:44px;height:44px;border-radius:8px;object-fit:cover}' +
        '.afbc{background:#fff;border:1.5px solid #e1e8f4;border-radius:18px;padding:12px;margin:0 0 10px;display:flex;gap:12px;align-items:center;color:#14213d}' +
        '.afbc .av{width:52px;height:52px;border-radius:50%;background:#2563eb center/cover;flex:none;display:grid;place-items:center;color:#fff;font-weight:800}.afbc b{display:block}.afbc small{color:#6b7a90}' +
        '.afbc .ac{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}.afbc button{border:0;border-radius:12px;padding:9px 14px;font:inherit;font-weight:700;background:#eef2fa;color:#14213d}.afbc button.p{background:#1d7fc4;color:#fff}.afbc button.d{background:#fde8ea;color:#d9283d}' +
        '.afbs{margin:6px 10px;background:#1b1f26;border:1px solid #2a2e35;border-radius:16px;padding:8px 12px;display:flex;gap:10px;align-items:center;color:#eef1f5;cursor:pointer}.afbs .av{width:40px;height:40px;border-radius:50%;background:#2563eb center/cover;flex:none;display:grid;place-items:center;color:#fff;font-weight:800}' +
        '.afbd{position:fixed;inset:0;z-index:2147483100;background:rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;padding:18px;direction:rtl;font-family:Cairo,sans-serif}.afbd>div{background:#fff;color:#14213d;border-radius:20px;padding:18px;width:100%;max-width:380px;max-height:90vh;overflow:auto}' +
        '.afbd h3{margin:0 0 10px}.afbd input,.afbd textarea{width:100%;box-sizing:border-box;border:1.5px solid #e1e8f4;border-radius:12px;padding:11px;font:inherit;margin:0 0 8px;background:#f6f9fd}.afbd .r{display:flex;gap:8px;margin-top:6px}.afbd .r button{flex:1;border:0;border-radius:12px;padding:11px;font:inherit;font-weight:800;background:#eef2fa;color:#14213d}.afbd .r button.p{background:#1d7fc4;color:#fff}';
      doc.head.appendChild(s);
    };
    C.dlg = function (doc, html) {
      var o = doc.createElement('div'); o.className = 'afbd'; o.innerHTML = '<div>' + html + '</div>'; doc.body.appendChild(o); return o;
    };
    return C;
  };

  /* ===================== المستخدمون (طالب + مدرس) ===================== */
  var USER = function () {
    var PW = P, NC = PW.nacl;
    if (!NC || U.role === 'guest') return;
    var C = PW.__afbC || (PW.__afbC = PW.__afbCommon(PW));
    var K = C.K, esc = C.esc, doc = document;
    var UK = K(String(uid));
    var isStu = U.role === 'student' && String(U.grade) === '3';
    var isTea = U.role === 'teacher';
    var _store = function (k, v) { try { if (v === undefined) return JSON.parse(LS.getItem(k) || 'null'); if (v === null) LS.removeItem(k); else LS.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
    C.css(doc);
    try { PW.__afbV = V; } catch (e) { }

    function bots(cb) { C.api('def', 'GET').then(function (o) { var a = []; Object.keys(o || {}).forEach(function (k) { var d = o[k]; if (d && d.id) a.push(d); }); cb(a); }).catch(function () { cb(null); }); }
    function avStyle(d) { return d.img ? ' style="background-image:url(' + d.img + ')"' : ''; }
    function ini(d) { return d.img ? '' : esc(String(d.name || '؟').slice(0, 1)); }

    /* ---------------- مفاتيح الطالب ---------------- */
    function myKeys() {
      var sec = _store('af_bot_usk_' + UK), pub = _store('af_bot_upk_' + UK);
      if (!sec || !pub) { var k = C.keypair(); sec = k.sec; pub = k.pub; _store('af_bot_usk_' + UK, sec); _store('af_bot_upk_' + UK, pub); _store('af_bot_upub_' + UK, null); }
      if (_store('af_bot_upub_' + UK) !== pub) { C.api('usr/' + UK, 'PUT', { pub: pub, n: U.name || '', ts: Date.now() }).then(function () { _store('af_bot_upub_' + UK, pub); }).catch(function () { }); }
      return { sec: sec, pub: pub };
    }

    /* ---------------- محادثة الطالب مع البوت ---------------- */
    function openBot(d) {
      var kk = myKeys(), cvk = 'af_bot_cv_' + d.id + '_' + UK, seenK = 'af_bot_sn_' + d.id + '_' + UK;
      var cv = _store(cvk) || { st: 0, m: [] }, seen = _store(seenK) || {};
      var used = _store('af_bot_used_' + UK) || []; if (used.indexOf(d.id) < 0) { used.push(d.id); _store('af_bot_used_' + UK, used); }
      var o = doc.createElement('div'); o.className = 'afbx';
      o.innerHTML = '<div class="h"><button class="bk" data-x>›</button><div class="av"' + avStyle(d) + '>' + ini(d) + '</div><div><b>' + esc(d.name) + '</b><small>@' + esc(d.handle || '') + ' · بوت المادة</small></div></div><div class="ms" id="afbm"></div><div id="afbb"></div>';
      doc.body.appendChild(o);
      var ms = o.querySelector('#afbm'), bar = o.querySelector('#afbb'), pend = null, timer = 0;
      function save() { _store(cvk, cv); }
      function add(f, t, img) { cv.m.push({ f: f, t: t || '', img: img || '', ts: Date.now() }); if (cv.m.length > 40) cv.m = cv.m.slice(-40); save(); draw(); }
      function draw() {
        ms.innerHTML = cv.m.map(function (x) { return '<div class="bb ' + (x.f === 'm' ? 'me' : 'bot') + '">' + (x.img ? '<img src="' + x.img + '">' : '') + esc(x.t) + '<small>' + C.time(x.ts) + '</small></div>'; }).join('');
        ms.scrollTop = ms.scrollHeight;
        if (!cv.st) { bar.innerHTML = '<button class="st" style="width:calc(100% - 16px)" data-start>ابدأ</button>'; }
        else {
          bar.innerHTML = (pend ? '<div class="pv"><img src="' + pend + '"><span>صورة جاهزة للإرسال</span><button data-rm style="margin-inline-start:auto;border:0;background:none;color:#ff6b6b;font:inherit">إزالة</button></div>' : '') +
            '<div class="in"><button data-pick style="background:#2a2e35">+</button><input type="text" id="afbcap" placeholder="اكتب وصفاً (اختياري)..."><button data-send>➤</button></div><input type="file" accept="image/*" id="afbf" hidden>';
        }
      }
      function reply() {
        add('b', '• أهلاً بك عزيزي ' + (U.name || '') + ' في بوت التواصل الخاص بي ❤️\n\n- أرسل الجواب في صورة إلى البوت ويتم تصليح الورقة وإعطاؤك النتيجة - قم بالإرسال 📢');
      }
      function sendAnswer() {
        var cap = (o.querySelector('#afbcap') || {}).value || '';
        if (!pend) { toast('اختر صورة ورقة الإجابة أولاً'); return; }
        var mid = 'm' + Date.now() + Math.random().toString(36).slice(2, 6), img = pend, capT = cap.trim();
        var box = C.enc({ t: 'a', cap: capT, img: img, n: U.name || '' }, d.pub, kk.sec);
        C.api('in/' + d.id + '/' + mid, 'PUT', { u: UK, n: U.name || '', ts: Date.now(), b: box }).then(function () {
          add('m', capT, img); pend = null; draw();
          setTimeout(function () { add('b', '✅ تم استلام أجوبة الأسئلة، يمكنك الانتظار حتى الرد بالنتيجة 📢'); }, 400);
        }).catch(function (e) { toast('تعذّر الإرسال: ' + (e && e.message || '')); });
      }
      function poll() {
        if (!o.isConnected) { clearInterval(timer); return; }
        C.api('out/' + d.id + '/' + UK, 'GET').then(function (r) {
          var ch = 0;
          Object.keys(r || {}).sort().forEach(function (mid) {
            if (seen[mid]) return; seen[mid] = 1; ch = 1;
            var x = C.dec(r[mid].b, d.pub, kk.sec); if (!x) return;
            if (x.t === 'bad') cv.m.push({ f: 'b', t: 'جوابك سيء جداً، راجع الدرس وأعد المحاولة.\nالأستاذ: ' + (x.tn || ''), img: '', ts: r[mid].ts || Date.now() });
            else if (x.t === 'res') cv.m.push({ f: 'b', t: 'تم تصليح جوابك ورسلته 🖍️\n\nالأستاذ المحترم: ' + (x.tn || '') + '\nالدرجة النهائية: ' + x.score + ' / 100\n\nملاحظة: ' + (x.note || '—'), img: '', ts: r[mid].ts || Date.now() });
          });
          if (ch) { _store(seenK, seen); save(); draw(); }
        }).catch(function () { });
      }
      o.onclick = function (e) {
        var t = e.target;
        if (t.closest('[data-x]')) { clearInterval(timer); o.remove(); return; }
        if (t.closest('[data-start]')) { cv.st = 1; cv.m.push({ f: 'm', t: '/start', img: '', ts: Date.now() }); save(); draw(); setTimeout(reply, 350); return; }
        if (t.closest('[data-pick]')) {
          var take = function (list) { var fl = list && list[0]; if (!fl) { toast('ما انختارت صورة'); return; } C.shrink(fl, 1000, 0.75, function (du) { if (!du) { toast('تعذّر قراءة الصورة، جرّب صورة ثانية'); return; } pend = du; var cp = (o.querySelector('#afbcap') || {}).value || ''; draw(); var i2 = o.querySelector('#afbcap'); if (i2) i2.value = cp; }); };
          var sys = function () { var f = o.querySelector('#afbf'); if (f) { f.onchange = function () { take(f.files); }; f.click(); } };
          if (PW.afPhotos) PW.afPhotos(doc, false, take, sys); else sys(); return; }
        if (t.closest('[data-rm]')) { pend = null; draw(); return; }
        if (t.closest('[data-send]')) { sendAnswer(); return; }
      };
      draw(); poll(); timer = setInterval(poll, 6000);
    }

    /* ---------------- قائمة بوتات الطالب ---------------- */
    V.bots = function () {
      mark('');
      if (!isStu) { toast('هذه الميزة لطلاب الثالث المتوسط'); return; }
      shell('بوتات المواد', '', '<div class="sc"><p class="hint" style="margin:2px 4px 8px">بوتات مدرسي موادك. افتح البوت واضغط «ابدأ».</p><div id="afbl"><p class="hint">جاري التحميل...</p></div></div>', home);
      bots(function (a) {
        var L = card.querySelector('#afbl'); if (!L) return;
        if (a === null) { L.innerHTML = '<p class="hint">تعذّر الاتصال بقاعدة البيانات.</p>'; return; }
        a = a.filter(function (d) { return String(d.gr) === '3' && !d.off; });
        L.innerHTML = a.length ? a.map(function (d, i) { return '<div class="afbc" data-i="' + i + '" style="cursor:pointer"><div class="av"' + avStyle(d) + '>' + ini(d) + '</div><div style="flex:1;min-width:0"><b>' + esc(d.name) + '</b><small>' + esc(d.desc || '') + '</small><small style="display:block">أ. ' + esc(d.on || '') + '</small></div></div>'; }).join('') : '<p class="hint">لا توجد بوتات متاحة بعد.</p>';
        L.onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) openBot(a[+b.dataset.i]); };
      });
    };
    try { if (isStu && typeof MENU !== 'undefined' && !MENU.some(function (m) { return m[0] === 'bots'; })) { var ix = -1; MENU.forEach(function (m, i) { if (m[0] === 'chat') ix = i; }); MENU.splice(ix + 1, 0, ['bots', 'بوتات المواد']); } } catch (e) { }

    /* ---------------- شريط البوت داخل قناة المادة (للطالب) ---------------- */
    if (isStu) {
      var cache = { t: 0, a: [] };
      function strip(cx) {
        if (!cx || cx.__afbDone) return; cx.__afbDone = 1;
        var id = cx.dataset.id, ch = null;
        try { var recs = JSON.parse(LS.getItem('alfarabi_rec_v1') || '[]'); for (var i = 0; i < recs.length; i++) if (recs[i].k === 'ch' && String(recs[i].id) === String(id)) { ch = recs[i]; break; } } catch (e) { }
        if (!ch || !ch.o) return;
        var go = function (a) {
          a = (a || []).filter(function (d) { return String(d.gr) === '3' && !d.off && String(d.own) === String(ch.o); }); if (!a.length) return;
          var top = cx.querySelector('#tgh, .tg-top'); if (!top) return;
          var w = doc.createElement('div'); w.id = 'afbstrip';
          w.innerHTML = a.map(function (d, i) { return '<div class="afbs" data-i="' + i + '"><div class="av"' + avStyle(d) + '>' + ini(d) + '</div><div style="flex:1;min-width:0"><b>' + esc(d.name) + '</b><small style="display:block;color:#9b9ea4">' + esc(d.desc || 'اضغط للدخول إلى البوت') + '</small></div><span style="color:#1d7fc4;font-weight:800">بوت</span></div>'; }).join('');
          top.parentNode.insertBefore(w, top.nextSibling);
          w.onclick = function (e) { var b = e.target.closest('[data-i]'); if (b) openBot(a[+b.dataset.i]); };
        };
        if (Date.now() - cache.t < 60000 && cache.a.length) go(cache.a); else bots(function (a) { if (a) { cache = { t: Date.now(), a: a }; } go(a); });
      }
      try { new MutationObserver(function () { doc.querySelectorAll('.cx.tg').forEach(strip); }).observe(doc.body, { childList: true }); } catch (e) { }
    }

    /* ---------------- إشعار الطالب بنتيجة جديدة (أثناء فتح التطبيق) ---------------- */
    if (isStu) {
      setInterval(function () {
        if (document.hidden) return;
        var used = _store('af_bot_used_' + UK) || []; used.forEach(function (bid) {
          C.api('out/' + bid + '/' + UK, 'GET', null, 'shallow=true').then(function (r) {
            var seen = _store('af_bot_sn_' + bid + '_' + UK) || {}, nw = Object.keys(r || {}).filter(function (k) { return !seen[k]; });
            var last = _store('af_bot_nt_' + bid + '_' + UK) || 0;
            if (nw.length && nw.length !== last) { _store('af_bot_nt_' + bid + '_' + UK, nw.length); try { toast('وصلك رد من البوت ✓ افتح «بوتات المواد»'); } catch (e) { } }
          }).catch(function () { });
        });
      }, 25000);
    }

    /* ======================= المدرس ======================= */
    function perm(cb) { C.api('perm/' + UK, 'GET').then(function (p) { cb(!!(p && p.ts)); }).catch(function () { cb(false); }); }
    function mine(cb) { bots(function (a) { cb(a === null ? null : a.filter(function (d) { return String(d.own) === String(uid) && !d.del; })); }); }

    V.botcreate = function () {
      mark('settings');
      shell('إنشاء بوت ذكي', '', '<div class="sc"><p class="hint">جاري التحقق من الصلاحية...</p></div>', V.settings);
      perm(function (ok) {
        if (!ok) { card.querySelector('.sc').innerHTML = '<p class="hint" style="margin:10px 6px">ما عندك صلاحية إنشاء بوتات. تواصل مع الإدارة لتفعيلها لك.</p>'; return; }
        mine(function (a) {
          var sc = card.querySelector('.sc'); if (!sc) return;
          if (a === null) { sc.innerHTML = '<p class="hint">تعذّر الاتصال بقاعدة البيانات.</p>'; return; }
          if (a.length >= 4) { sc.innerHTML = '<p class="hint" style="margin:10px 6px">وصلت الحد الأقصى (4 بوتات). احذف بوتاً من «بوتاتي» لإنشاء جديد.</p>'; return; }
          var img = '';
          sc.innerHTML = '<div class="fd"><label>اسم البوت</label><input id="bn" maxlength="40" placeholder="مثال: بوت التواصل"></div>' +
            '<div class="fd"><label>معرّف البوت (حروف إنجليزية وأرقام و _)</label><input id="bh" dir="ltr" maxlength="30" placeholder="my_physics_bot"></div>' +
            '<div class="fd"><label>وصف البوت</label><textarea id="bd" rows="3" maxlength="200" placeholder="ماذا يفعل البوت؟"></textarea></div>' +
            '<div class="fd"><label>صورة البوت</label><div style="display:flex;gap:10px;align-items:center"><div class="afbc" style="border:0;padding:0;margin:0;background:none"><div class="av" id="bi" style="width:64px;height:64px"></div></div><button class="bt ghost" id="bp" type="button">اختيار صورة</button><input type="file" accept="image/*" id="bf" hidden></div></div>' +
            '<button class="bt" id="bg">تشغيل البوت وإنشاؤه</button><p class="hint" style="font-size:12px">يظهر البوت لطلاب الثالث المتوسط بقناة مادتك. الإجابات والنتائج مشفّرة ولا يقرأها غيرك وغير الطالب.</p>';
          var f = sc.querySelector('#bf');
          sc.querySelector('#bp').onclick = function () { f.click(); };
          f.onchange = function () { var fl = f.files && f.files[0]; if (!fl) return; C.shrink(fl, 256, 0.8, function (du) { if (du) { img = du; var b = sc.querySelector('#bi'); b.style.backgroundImage = 'url(' + du + ')'; } }); };
          sc.querySelector('#bg').onclick = function () {
            var name = sc.querySelector('#bn').value.trim(), h = sc.querySelector('#bh').value.trim().replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, ''), ds = sc.querySelector('#bd').value.trim();
            if (!name) return toast('اكتب اسم البوت'); if (h.length < 4) return toast('المعرّف 4 أحرف أو أكثر (إنجليزي)'); if (!ds) return toast('اكتب وصفاً للبوت');
            var btn = this; btn.disabled = true; btn.textContent = 'جاري الإنشاء...';
            C.api('def', 'GET').then(function (all) {
              var taken = Object.keys(all || {}).some(function (k) { var d = all[k]; return d && !d.del && String(d.handle).toLowerCase() === h.toLowerCase(); });
              if (taken) { btn.disabled = false; btn.textContent = 'تشغيل البوت وإنشاؤه'; toast('هذا المعرّف مستخدم، جرّب غيره'); return; }
              var id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kp = C.keypair();
              var def = { id: id, own: String(uid), on: U.name || '', sj: U.subject || '', name: name, handle: h, desc: ds, img: img, pub: kp.pub, gr: '3', ts: Date.now() };
              return C.api('def/' + id, 'PUT', def).then(function () {
                _store('af_bot_sk_' + id, kp.sec);
                var tok = 'AFB-' + id.toUpperCase() + '-' + C.fp(kp.pub);
                sc.innerHTML = '<div class="afbc" style="flex-direction:column;align-items:stretch"><b style="font-size:17px;color:#0b7a3b">تم إنشاء بوت ذكي بنجاح ✅</b>' +
                  '<div style="line-height:2;margin-top:6px"><div>اسم البوت: <b>' + esc(name) + '</b></div><div>المعرّف: <b dir="ltr">@' + esc(h) + '</b></div><div>الوصف: ' + esc(ds) + '</div><div>المرحلة: ثالث متوسط</div><div>التوكن (للتعريف داخل التطبيق): <b dir="ltr" style="user-select:all;word-break:break-all">' + esc(tok) + '</b></div></div>' +
                  '<p class="hint" style="font-size:12px">احتفظ بجهازك: مفتاح فك التشفير محفوظ عليه فقط، وإذا مسحت بيانات التطبيق ما تقدر تقرأ الإجابات القديمة.</p>' +
                  '<div class="ac"><button class="p" id="bcopy">نسخ التفاصيل</button><button id="bmine">بوتاتي</button></div></div>';
                sc.querySelector('#bcopy').onclick = function () { var t = 'تم إنشاء بوت ذكي بنجاح\nاسم البوت: ' + name + '\nالمعرّف: @' + h + '\nالوصف: ' + ds + '\nالتوكن: ' + tok; try { (PW.navigator.clipboard ? PW.navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast('تم النسخ'); }).catch(function () { toast('انسخ النص يدوياً'); }); } catch (e) { toast('انسخ النص يدوياً'); } };
                sc.querySelector('#bmine').onclick = function () { V.botmine(); };
              });
            }).catch(function (e) { btn.disabled = false; btn.textContent = 'تشغيل البوت وإنشاؤه'; toast('تعذّر الإنشاء: ' + (e && e.message || '')); });
          };
        });
      });
    };

    /* ---------------- بوتاتي + الوارد ---------------- */
    V.botmine = function () {
      mark('settings');
      shell('بوتاتي', '', '<div class="sc"><p class="hint">جاري التحميل...</p></div>', V.settings);
      mine(function (a) {
        var sc = card.querySelector('.sc'); if (!sc) return;
        if (a === null) { sc.innerHTML = '<p class="hint">تعذّر الاتصال بقاعدة البيانات.</p>'; return; }
        sc.innerHTML = (a.length ? a.map(function (d, i) { return '<div class="afbc"><div class="av"' + avStyle(d) + '>' + ini(d) + '</div><div style="flex:1;min-width:0"><b>' + esc(d.name) + '</b><small dir="ltr">@' + esc(d.handle) + '</small>' + (d.off ? '<small style="color:#d9283d">متوقف</small>' : '') +
          '<div class="ac"><button class="p" data-in="' + i + '">وارد الإجابات</button><button data-off="' + i + '">' + (d.off ? 'تشغيل' : 'إيقاف') + '</button><button class="d" data-del="' + i + '">حذف</button></div></div></div>'; }).join('') : '<p class="hint" style="margin:10px 6px">ما عندك بوتات بعد.</p>') +
          '<button class="bt" id="bnew">إنشاء بوت ذكي</button>';
        sc.querySelector('#bnew').onclick = function () { V.botcreate(); };
        sc.onclick = function (e) {
          var b = e.target.closest('[data-in]'), o = e.target.closest('[data-off]'), x = e.target.closest('[data-del]');
          if (b) inbox(a[+b.dataset.in]);
          else if (o) { var d = a[+o.dataset.off]; C.api('def/' + d.id + '/off', 'PUT', d.off ? 0 : 1).then(function () { V.botmine(); }).catch(function () { toast('تعذّر التنفيذ'); }); }
          else if (x) { var d2 = a[+x.dataset.del]; if (confirm('حذف البوت «' + d2.name + '» نهائياً؟')) C.api('def/' + d2.id, 'DELETE').then(function () { V.botmine(); }).catch(function () { toast('تعذّر الحذف'); }); }
        };
      });
    };

    function inbox(d) {
      var sec = _store('af_bot_sk_' + d.id), o = doc.createElement('div'); o.className = 'afbx'; o.style.background = '#eef4fd'; o.style.color = '#14213d';
      o.innerHTML = '<div class="h" style="background:#fff;color:#14213d"><button class="bk" data-x style="background:#eef2fa;color:#14213d">›</button><div><b>وارد ' + esc(d.name) + '</b><small>الإجابات المشفّرة تُفك على جهازك فقط</small></div></div><div class="ms" id="afbi" style="background:#eef4fd"><p style="color:#6b7a90">جاري التحميل...</p></div>';
      doc.body.appendChild(o);
      var L = o.querySelector('#afbi'), graded = _store('af_bot_gr_' + d.id) || {}, cacheM = {}, pubs = {}, timer = 0;
      if (!sec) { L.innerHTML = '<p style="margin:14px">مفتاح فك التشفير غير موجود على هذا الجهاز (البوت أُنشئ من جهاز آخر أو مُسحت بيانات التطبيق).</p>'; }
      o.onclick = function (e) {
        if (e.target.closest('[data-x]')) { clearInterval(timer); o.remove(); return; }
        var im = e.target.closest('img'); if (im) { var z = doc.createElement('div'); z.style.cssText = 'position:fixed;inset:0;z-index:2147483200;background:#000;display:grid;place-items:center'; z.innerHTML = '<img src="' + im.src + '" style="max-width:100%;max-height:100%">'; z.onclick = function () { z.remove(); }; doc.body.appendChild(z); return; }
        var bad = e.target.closest('[data-bad]'), rate = e.target.closest('[data-rate]');
        if (bad) send(bad.dataset.bad, { t: 'bad', tn: U.name || '' }, 'bad');
        if (rate) rateDlg(rate.dataset.rate);
      };
      function sendOut(mid, payload, kind) {
        var m = cacheM[mid]; if (!m || !pubs[m.u]) { toast('مفتاح الطالب غير متوفر'); return; }
        var box = C.enc(payload, pubs[m.u], sec), id = 'o' + Date.now() + Math.random().toString(36).slice(2, 5);
        C.api('out/' + d.id + '/' + m.u + '/' + id, 'PUT', { ts: Date.now(), b: box }).then(function () { graded[mid] = kind; _store('af_bot_gr_' + d.id, graded); toast('تم الإرسال للطالب ✓'); draw(); }).catch(function () { toast('تعذّر الإرسال'); });
      }
      function send(mid, payload, kind) { sendOut(mid, payload, kind); }
      function rateDlg(mid) {
        var m = cacheM[mid]; if (!m) return;
        var dl = C.dlg(doc, '<h3>تقييم النتيجة</h3><p style="margin:0 0 8px;color:#6b7a90">الطالب: <b>' + esc(m.n) + '</b></p><input id="rs" type="number" min="0" max="100" inputmode="numeric" placeholder="الدرجة من 100"><textarea id="rn" rows="3" placeholder="ملاحظة للطالب"></textarea><div class="r"><button id="rc">إلغاء</button><button class="p" id="rg">حفظ وإرسال</button></div>');
        dl.querySelector('#rc').onclick = function () { dl.remove(); };
        dl.querySelector('#rg').onclick = function () {
          var s = dl.querySelector('#rs').value.trim(), sc = +s;
          if (s === '' || isNaN(sc) || sc < 0 || sc > 100) { toast('اكتب درجة من 0 إلى 100'); return; }
          sendOut(mid, { t: 'res', score: Math.round(sc * 10) / 10, note: dl.querySelector('#rn').value.trim(), tn: U.name || '' }, 'res'); dl.remove();
        };
      }
      function draw() {
        var ks = Object.keys(cacheM).sort().reverse();
        L.innerHTML = ks.length ? ks.map(function (mid) {
          var m = cacheM[mid], st = graded[mid];
          return '<div class="afbc" style="flex-direction:column;align-items:stretch"><div style="display:flex;justify-content:space-between"><b>' + esc(m.n) + '</b><small>' + C.time(m.ts) + '</small></div>' + (m.x ? (m.x.img ? '<img src="' + m.x.img + '" style="width:100%;max-height:380px;object-fit:contain;background:#f2f5fa;border-radius:12px;margin-top:6px">' : '') + (m.x.cap ? '<div style="margin-top:6px">' + esc(m.x.cap) + '</div>' : '') : '<small style="color:#d9283d">تعذّر فك التشفير</small>') +
            '<div class="ac">' + (st === 'res' ? '<span style="color:#0b7a3b;font-weight:800">✓ تم التقييم</span>' : (st === 'bad' ? '<span style="color:#d9283d;font-weight:800">أُرسل: جوابك سيء</span>' : '')) + '<button class="d" data-bad="' + mid + '">جوابك سيء كلش</button><button class="p" data-rate="' + mid + '">تقييم النتيجة</button></div></div>';
        }).join('') : '<p style="margin:14px;color:#6b7a90">لا توجد إجابات واردة بعد.</p>';
      }
      function pubOf(uk) {
        if (pubs[uk]) return Promise.resolve(pubs[uk]);
        var pin = _store('af_bot_pin_' + uk);
        return C.api('usr/' + uk, 'GET').then(function (u) { if (u && u.pub) { if (!pin) _store('af_bot_pin_' + uk, u.pub); pubs[uk] = pin || u.pub; return pubs[uk]; } return null; });
      }
      function load() {
        if (!o.isConnected) { clearInterval(timer); return; }
        if (!sec) return;
        C.api('in/' + d.id, 'GET', null, 'shallow=true').then(function (keys) {
          var need = Object.keys(keys || {}).filter(function (k) { return !cacheM[k]; }).sort().slice(-25);
          return Promise.all(need.map(function (k) {
            return C.api('in/' + d.id + '/' + k, 'GET').then(function (m) {
              if (!m || !m.b) return; return pubOf(m.u).then(function (pk) { cacheM[k] = { u: m.u, n: m.n || '', ts: m.ts, x: pk ? C.dec(m.b, pk, sec) : null }; });
            }).catch(function () { });
          }));
        }).then(function () { draw(); }).catch(function () { L.innerHTML = '<p style="margin:14px">تعذّر الاتصال بقاعدة البيانات.</p>'; });
      }
      load(); timer = setInterval(load, 8000);
    }

    /* إشعار المدرس بوصول إجابة جديدة (أثناء فتح التطبيق) */
    if (isTea) {
      setInterval(function () {
        if (document.hidden) return;
        mine(function (a) {
          (a || []).forEach(function (d) {
            C.api('in/' + d.id, 'GET', null, 'shallow=true').then(function (k) {
              var n = Object.keys(k || {}).length, last = _store('af_bot_cnt_' + d.id);
              if (last == null) _store('af_bot_cnt_' + d.id, n);
              else if (n > last) { _store('af_bot_cnt_' + d.id, n); try { toast('وصلت إجابة جديدة على بوت «' + d.name + '»'); } catch (e) { } }
            }).catch(function () { });
          });
        });
      }, 30000);
    }

    /* خيارات المدرس بإعداداته */
    if (isTea) {
      var _vs = V.settings;
      V.settings = function () {
        _vs();
        try {
          var sc = card.querySelector('.sc'); if (!sc || sc.querySelector('[data-v="botcreate"]')) return;
          var base = sc.querySelector('[data-v="cset"]') || sc.querySelector('.option'); if (!base) return;
          [['botmine', 'بوتاتي'], ['botcreate', 'إنشاء بوت ذكي']].forEach(function (x) {
            var n = base.cloneNode(true); n.setAttribute('data-v', x[0]);
            var lab = n.querySelector('.opt-text') || n.querySelector('span') || n; lab.textContent = x[1];
            n.onclick = function (e) { e.stopPropagation(); V[x[0]](); };
            sc.insertBefore(n, base);
          });
        } catch (e) { }
      };
    }
  };

  /* ===================== الإدارة: صلاحية إنشاء البوتات ===================== */
  var ADMIN = function () {
    var PW = parent, C = PW.__afbC || (PW.__afbC = PW.__afbCommon(PW)), esc = C.esc;
    C.css(document);
    try { PW.__afbVA = V; } catch (e) { }
    V.botperm = function () {
      shell('صلاحية إنشاء البوتات', '', '<div class="sc"><p class="hint" style="margin:2px 4px 8px">فعّل الصلاحية للمدرسين الذين يحق لهم إنشاء «بوت ذكي» (حد أقصى 4 بوتات لكل مدرس).</p><div id="afbp"><p class="hint">جاري التحميل...</p></div></div>', V.settings);
      var db = {}; try { db = JSON.parse(PW.localStorage.getItem('alfarabi_db_v1') || '{}'); } catch (e) { }
      var ts = (db.accounts || []).filter(function (a) { return a && a.role === 'teacher' && !a.kicked; });
      function box(cb, n) { var L = document.getElementById('afbp'); if (L) return cb(L); if ((n || 0) < 30) setTimeout(function () { box(cb, (n || 0) + 1); }, 100); }
      function err(m) { box(function (L) { L.innerHTML = '<p class="hint" style="color:#d9283d">' + esc(m) + '</p><button class="bt" id="afbr">إعادة المحاولة</button>'; var r = L.querySelector('#afbr'); if (r) r.onclick = function () { V.botperm(); }; }); }
      if (!ts.length) { box(function (L) { L.innerHTML = '<p class="hint">لا يوجد مدرسون مسجلون بهذا الجهاز بعد. افتح «حسابات المدرسين» وتأكد أنها تظهر، ثم أعد المحاولة.</p>'; }); return; }
      C.api('perm', 'GET').then(function (pm) {
        pm = pm || {};
        box(function (L) {
          L.innerHTML = ts.map(function (a, i) { var k = C.K(String(a.createdAt || a.name)), on = pm[k] && pm[k].ts; return '<div class="afbc"><div style="flex:1;min-width:0"><b>' + esc(a.name) + '</b><small>' + esc(a.subject || 'مدرس') + '</small></div><button class="' + (on ? 'd' : 'p') + '" data-i="' + i + '">' + (on ? 'إلغاء الصلاحية' : 'منح الصلاحية') + '</button></div>'; }).join('');
          L.onclick = function (e) {
            var b = e.target.closest('[data-i]'); if (!b) return; var a = ts[+b.dataset.i], k = C.K(String(a.createdAt || a.name)), on = pm[k] && pm[k].ts;
            b.disabled = true; b.textContent = 'جاري...';
            (on ? C.api('perm/' + k, 'DELETE') : C.api('perm/' + k, 'PUT', { ts: Date.now(), n: a.name || '' })).then(function () { toast(on ? 'أُلغيت الصلاحية' : 'تم منح الصلاحية'); V.botperm(); }).catch(function (er) { b.disabled = false; b.textContent = on ? 'إلغاء الصلاحية' : 'منح الصلاحية'; toast('تعذّر التنفيذ: ' + (er && er.message || '')); });
          };
        });
      }).catch(function (e) { err('تعذّر التحميل: ' + (e && e.message || '')); });
    };
    var _vs = V.settings;
    V.settings = function () {
      _vs();
      try {
        var sc = document.querySelector('.sc'); if (!sc || sc.querySelector('[data-v="botperm"]')) return;
        var base = sc.querySelector('.option'); if (!base) return;
        var n = base.cloneNode(true); n.setAttribute('data-v', 'botperm');
        var lab = n.querySelector('.opt-text') || n.querySelector('span') || n; lab.textContent = 'صلاحية إنشاء البوتات';
        n.onclick = function (e) { e.stopPropagation(); V.botperm(); };
        sc.insertBefore(n, base);
      } catch (e) { }
    };
  };

  /* ===================== التركيب ===================== */
  try {
    window.__afbCommon = function (PW) { return (new Function('return (' + COMMON.toString() + ')'))()(PW); };
    var src = window.userMain && window.userMain.toString();
    if (src) {
      var k = src.lastIndexOf('}');
      src = src.slice(0, k) + '\n/* ===== af-bots ===== */\n(' + USER.toString() + ')();\n}';
      window.userMain = (0, eval)('(' + src + ')');
    }
  } catch (e) { try { console.warn('af-bots user', e); } catch (x) { } }
  try {
    var t = 0, iv = setInterval(function () {
      t++;
      var s = window.ADMIN_SRC;
      if (typeof s === 'string') {
        var a = '\nhome();\n})();', i = s.lastIndexOf(a);
        if (i > -1 && s.indexOf('/* ===== af-bots ===== */') < 0) window.ADMIN_SRC = s.slice(0, i) + '\n/* ===== af-bots ===== */\n(' + ADMIN.toString() + ')();\n' + s.slice(i);
        clearInterval(iv);
      } else if (t > 100) clearInterval(iv);
    }, 100);
  } catch (e) { }
})();
