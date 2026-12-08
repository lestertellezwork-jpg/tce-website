// Scroll films: footage scrubbed by scroll on a pinned stage.
// Frames live in <data-film>/manifest.json + 0001.webp ... (see tools/make-frames.sh).
// No manifest yet: the stage runs on its poster still, so the page works today.
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) root.classList.add('sf-js');
  if (reduce) return;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // wrap each headline word so it can rise out of its own mask
  function splitWords(el) {
    var n = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var parts = c.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'w';
            var s = document.createElement('span'); s.textContent = p; s.style.setProperty('--wi', n++);
            w.appendChild(s); frag.appendChild(w);
          });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1 && c.tagName !== 'BR') { walk(c); }
      });
    })(el);
  }

  function Film(sec) {
    var stage = sec.querySelector('.sf-stage');
    var canvas = sec.querySelector('.sf-canvas');
    var ctx = canvas.getContext('2d');
    var poster = sec.querySelector('.sf-poster');
    var chs = Array.prototype.slice.call(sec.querySelectorAll('.sf-ch'));
    var wipe = sec.querySelector('.sf-wipe');
    var pctEl = sec.querySelector('.sf-pct');
    var nameEl = sec.querySelector('.sf-stage-name');
    var idxEl = sec.querySelector('.sf-idx');
    var rail = sec.querySelector('.sf-rail');
    var dir = (sec.getAttribute('data-film') || '').replace(/\/$/, '');
    var focus = parseFloat(sec.getAttribute('data-focus') || '0.62');
    var frames = [], count = 0, ext = 'webp', pad = 4;
    if (poster) poster.style.objectPosition = (focus * 100) + '% 50%';
    var target = 0, cur = 0, live = false, lastDrawn = -1, active = -1;
    var clips = (sec.getAttribute('data-clips') || '').split('|').filter(Boolean), vids = [], seeking = false, seekAt = 0;

    chs.forEach(function (ch, ci) {
      Array.prototype.slice.call(ch.querySelectorAll('.sf-el')).forEach(function (el, i) { el.style.setProperty('--i', i); });
      var h = ch.querySelector('.sf-h'); if (h) splitWords(h);
      if (rail && ci > 0) { var t = document.createElement('b'); t.style.left = (parseFloat(ch.getAttribute('data-in')) * 100) + '%'; rail.appendChild(t); }
    });

    function size() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round((canvas.clientWidth || stage.clientWidth) * dpr);
      canvas.height = Math.round((canvas.clientHeight || stage.clientHeight) * dpr);
      lastDrawn = -1;
    }

    function draw(i) {
      // nearest frame that has loaded, so a fast scroll never shows a blank
      var img = null;
      for (var d = 0; d < count && !img; d++) {
        var a = frames[i - d], b = frames[i + d];
        if (a && a.complete && a.naturalWidth) img = a; else if (b && b.complete && b.naturalWidth) img = b;
      }
      if (!img) return;
      var cw = canvas.width, chh = canvas.height, iw = img.naturalWidth, ih = img.naturalHeight;
      var s = Math.max(cw / iw, chh / ih), w = iw * s, h = ih * s;
      ctx.drawImage(img, (cw - w) * focus, (chh - h) / 2, w, h);
    }

    function load(i) {
      if (frames[i]) return;
      var im = new Image(); im.decoding = 'async';
      im.onload = function () { if (Math.round(cur * (count - 1)) === i) lastDrawn = -1; };
      im.src = dir + '/' + String(i + 1).padStart(pad, '0') + '.' + ext;
      frames[i] = im;
    }

    function startFrames(m) {
      count = m.count; ext = m.ext || 'webp'; pad = m.pad || 4;
      if (m.focus != null) focus = m.focus;
      load(0);
      frames[0].onload = function () { sec.classList.add('has-frames'); lastDrawn = -1; };
      // coarse pass first so the whole scrub works early, then fill in
      var order = [];
      [16, 4, 1].forEach(function (step) { for (var i = 0; i < count; i += step) if (order.indexOf(i) < 0) order.push(i); });
      var k = 0;
      (function next() {
        for (var n = 0; n < 6 && k < order.length; n++) load(order[k++]);
        if (k < order.length) setTimeout(next, 60);
      })();
    }

    // video mode: one hidden <video> per clip, seek it to the scroll position and paint it
    function startClips() {
      var ready = 0;
      clips.forEach(function (u, k) {
        // "local.mp4^https://backup.mp4": try the site's own copy, fall back to the hosted one
        var srcs = u.split('^'), si = 0;
        var v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = srcs[0];
        v.addEventListener('error', function () { if (++si < srcs.length) { v.src = srcs[si]; v.load(); } });
        v.setAttribute('playsinline', ''); v.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
        v.addEventListener('loadeddata', function () { if (++ready === 1) sec.classList.add('has-frames'); lastDrawn = -1; });
        v.addEventListener('seeked', function () { seeking = false; paintVideo(v); });
        stage.appendChild(v); vids[k] = v;
      });
    }
    function paintVideo(v) {
      if (!v.videoWidth) return;
      var cw = canvas.width, chh = canvas.height, iw = v.videoWidth, ih = v.videoHeight;
      var s = Math.max(cw / iw, chh / ih), w = iw * s, h = ih * s;
      ctx.drawImage(v, (cw - w) * focus, (chh - h) / 2, w, h);
    }
    function scrubVideo(p) {
      var n = vids.length, k = Math.min(n - 1, Math.floor(p * n)), v = vids[k];
      if (!v || !v.duration) return;
      var local = clamp(p * n - k, 0, 1), t = Math.min(v.duration - 0.04, local * v.duration);
      var key = k * 1000 + Math.round(t * 30);
      if (key === lastDrawn) return;
      if (seeking && performance.now() - seekAt < 400) return;
      lastDrawn = key; seeking = true; seekAt = performance.now(); v.currentTime = t;
    }

    function setChapter(p) {
      var on = -1;
      chs.forEach(function (ch, ci) {
        var a = parseFloat(ch.getAttribute('data-in')), b = parseFloat(ch.getAttribute('data-out'));
        var isOn = p >= a && p <= b;
        if (isOn) on = ci;
        ch.classList.toggle('on', isOn);
        ch.classList.toggle('past', !isOn && p > b);
      });
      if (on !== active) {
        if (on >= 0 && active >= 0 && wipe) { wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go'); }
        if (on >= 0) {
          if (nameEl) nameEl.textContent = chs[on].getAttribute('data-name') || '';
          if (idxEl) idxEl.textContent = String(on + 1).padStart(2, '0') + ' / ' + String(chs.length).padStart(2, '0');
        }
        active = on;
      }
    }

    function tick() {
      if (!live) return;
      cur += (target - cur) * 0.16;
      if (Math.abs(target - cur) < 0.0004) cur = target;
      sec.style.setProperty('--p', cur.toFixed(4));
      if (pctEl) pctEl.firstChild.nodeValue = String(Math.round(cur * 100)).padStart(3, '0');
      if (vids.length) {
        scrubVideo(cur);
      } else if (count) {
        var i = Math.round(cur * (count - 1));
        if (i !== lastDrawn) { draw(i); lastDrawn = i; }
      } else if (poster) {
        poster.style.transform = 'scale(' + (1 + cur * 0.09).toFixed(4) + ') translate3d(' + (-cur * 1.5).toFixed(3) + '%,0,0)';
      }
      setChapter(cur);
      requestAnimationFrame(tick);
    }

    function measure() {
      var r = sec.getBoundingClientRect(), run = r.height - window.innerHeight;
      target = run > 0 ? clamp(-r.top / run, 0, 1) : 0;
    }

    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting && !live) { live = true; measure(); requestAnimationFrame(tick); }
        else if (!e.isIntersecting) live = false;
      });
    }, { rootMargin: '200px 0px' }).observe(sec);

    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', function () { size(); measure(); });
    size(); measure(); setChapter(0);

    if (clips.length) startClips();
    else if (dir) {
      fetch(dir + '/manifest.json', { cache: 'no-cache' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (m) { if (m && m.count > 1) startFrames(m); })
        .catch(function () {});
    }
  }

  function boot() { Array.prototype.forEach.call(document.querySelectorAll('.sf'), function (s) { Film(s); }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
