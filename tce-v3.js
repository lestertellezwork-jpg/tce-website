// TCE v3 scroll and reveal effects. Everything ends visible; reduced motion skips it all.
(function () {
  var root = document.documentElement;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) { root.classList.add('v3-static'); return; }
  root.classList.add('v3-js');
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function each(sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); }

  function splitInto(el, cls, wrap) {
    var n = 0;
    (function walk(node, hl) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
            var s = document.createElement('span'); s.className = cls + (hl ? ' hl' : '');
            if (wrap) { var i = document.createElement('span'); i.textContent = p; s.appendChild(i); i.style.setProperty('--wi', n); }
            else s.textContent = p;
            s.style.setProperty('--wi', n++); frag.appendChild(s);
          });
          node.replaceChild(frag, c);
        } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c, hl || c.classList.contains('hl'));
      });
    })(el, false);
  }

  // headlines: every word rises out of its own mask when it scrolls in
  each('.strip-head h2, .lic-head h2, .page-hero-v2 h1, .v3-h2, .v3-cta h2, .v3-prac h3', function (h) {
    if (h.closest('.sf')) return;
    h.setAttribute('data-v3-words', ''); splitInto(h, 'vw', true);
  });

  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -12% 0px' });
  each('[data-v3-words], [data-v3-up], [data-v3-clip]', function (el) { io.observe(el); });
  // the inner page hero is on screen at load
  each('.page-hero-v2 [data-v3-words]', function (el) { requestAnimationFrame(function () { el.classList.add('in'); }); });

  // count up numbers
  var cio = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return; cio.unobserve(e.target);
      var el = e.target, to = parseFloat(el.getAttribute('data-v3-to')), t0 = performance.now(), dur = 1400;
      (function step(t) { var k = clamp((t - t0) / dur, 0, 1); k = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(to * k).toLocaleString(); if (k < 1) requestAnimationFrame(step); })(t0);
    });
  }, { threshold: .4 });
  each('[data-v3-to]', function (el) { cio.observe(el); });

  // scroll driven pieces, one rAF loop
  var fills = [], hpins = [], steps = [], parallax = [];
  each('[data-v3-fill]', function (el) { splitInto(el, 'fw', false); fills.push({ el: el, words: el.querySelectorAll('.fw') }); });
  each('.v3-hpin', function (el) { hpins.push({ el: el, track: el.querySelector('.v3-htrack'), bar: el, cur: el.querySelector('.v3-hcount b'), n: el.querySelectorAll('.v3-disc').length }); });
  each('.v3-steps', function (el) { steps.push({ el: el, items: el.querySelectorAll('.v3-step') }); });
  each('.v3-proj img, .v3-cta img', function (el) { parallax.push(el); });

  var ticking = false;
  function frame() {
    ticking = false;
    var vh = window.innerHeight;
    fills.forEach(function (f) {
      var r = f.el.getBoundingClientRect();
      var p = clamp((vh * .85 - r.top) / (r.height + vh * .45), 0, 1);
      var on = Math.round(p * f.words.length);
      for (var i = 0; i < f.words.length; i++) f.words[i].classList.toggle('on', i < on);
    });
    hpins.forEach(function (h) {
      if (!h.track) return;
      var r = h.el.getBoundingClientRect(), run = r.height - vh;
      var p = run > 0 ? clamp(-r.top / run, 0, 1) : 0;
      var max = Math.max(0, h.track.scrollWidth - window.innerWidth);
      h.track.style.transform = 'translate3d(' + (-max * p).toFixed(1) + 'px,0,0)';
      h.el.style.setProperty('--hp', p.toFixed(4));
      if (h.cur) h.cur.textContent = String(Math.min(h.n, 1 + Math.floor(p * h.n * .999))).padStart(2, '0');
    });
    steps.forEach(function (s) {
      var r = s.el.getBoundingClientRect();
      var p = clamp((vh * .6 - r.top) / r.height, 0, 1);
      s.el.style.setProperty('--sp', p.toFixed(4));
      for (var i = 0; i < s.items.length; i++) {
        var ir = s.items[i].getBoundingClientRect();
        s.items[i].classList.toggle('lit', ir.top < vh * .6);
      }
    });
    parallax.forEach(function (img) {
      var r = img.parentNode.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var p = (r.top + r.height / 2 - vh / 2) / vh;
      img.style.setProperty('--py', (-p * 50).toFixed(1) + 'px');
    });
    var hero = document.querySelector('.sf-hero');
    if (hero) hero.classList.toggle('scrolled-in', window.scrollY > 60);
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  frame();
})();
