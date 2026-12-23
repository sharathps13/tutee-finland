/* ==========================================================================
   Vanilla ports of React Bits components used across the Finland pages:
   Aurora (WebGL2), Noise, ScrollReveal, ScrollStack, ShinyText,
   DecryptedText, StarBorder and ImageTrail. Rewritten without React, GSAP
   or any third-party runtime so they run under the site's strict CSP.
   Each one is opt-in through a data attribute and does nothing (or renders
   statically) under prefers-reduced-motion.

   Based on React Bits — https://github.com/DavidHDev/react-bits
   MIT + Commons Clause License Condition v1.0
   Copyright (c) 2026 David Haz

   Permission is hereby granted, free of charge, to any person obtaining a copy
   of this software and associated documentation files (the "Software"), to
   deal in the Software without restriction, including without limitation the
   rights to use, copy, modify, merge, publish, and distribute the Software as
   part of an application, website, or product, subject to the following
   conditions: The above copyright notice and this permission notice shall be
   included in all copies or substantial portions of the Software.
   Commons Clause: you may use this Software, including for any commercial
   purpose, so long as you do not sell, sublicense, or redistribute the
   components themselves — whether alone, in a bundle, or as a ported version.
   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
   ========================================================================== */
(function () {
  'use strict';

  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var fine = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

  /* Tell fn(true/false) whether `el` is on screen in a visible tab, now and on every change. */
  function visible(el, fn) {
    var on = null, inView = true;
    function sync() { var want = inView && !document.hidden; if (want !== on) { on = want; fn(want); } }
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { inView = e[e.length - 1].isIntersecting; sync(); }).observe(el);
    document.addEventListener('visibilitychange', sync);
    sync();
  }

  /* Run fn once the page is really on screen (first contentful paint; at the
     latest after 3s), so canvas effects never hold it up. */
  function afterPaint(fn) {
    var done = false, t0 = 0, last = 0, good = 0;
    // Then wait until frames arrive on time (three in a row, a second at most):
    // straight after a first visit's paint the graphics process is still busy.
    function settle() {
      var now = performance.now();
      good = last && now - last < 40 ? good + 1 : 0;
      last = now;
      if (good > 2 || now - t0 > 1000) setTimeout(fn, 0); else requestAnimationFrame(settle);
    }
    var go = function () { if (!done) { done = true; t0 = performance.now(); requestAnimationFrame(settle); } };
    var types = window.PerformanceObserver && PerformanceObserver.supportedEntryTypes;
    if (!types || types.indexOf('paint') < 0 || performance.getEntriesByName('first-contentful-paint').length) { go(); return; }
    new PerformanceObserver(function (list, po) {
      if (list.getEntriesByName('first-contentful-paint').length) { po.disconnect(); go(); }
    }).observe({ type: 'paint', buffered: true });
    setTimeout(go, 3000);
  }

  /* Run `tick(dt, now)` on rAF only while `el` is on screen and the tab is visible. */
  function visibleLoop(el, tick) {
    var on = false, raf = 0, last = 0, inView = true;
    function frame(now) {
      var dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      tick(dt, now);
      if (on) raf = requestAnimationFrame(frame);
    }
    function sync() {
      var want = inView && !document.hidden;
      if (want === on) return;
      on = want; last = 0;
      if (on) raf = requestAnimationFrame(frame); else cancelAnimationFrame(raf);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { inView = e[0].isIntersecting; sync(); }).observe(el);
    }
    document.addEventListener('visibilitychange', sync);
    sync();
  }

  /* ------------------------------------------------------------------ *
   * Aurora — WebGL2 background  <canvas data-gl="aurora" data-stops="…">
   * The renderer is aurora.js, run in a worker so that starting WebGL never
   * freezes the page. This side only measures, listens and reveals.
   * ------------------------------------------------------------------ */
  function cssRgb(value) {
    var hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
    if (hex) return [1, 2, 3].map(function (i) { return parseInt(hex[i], 16) / 255; });
    var c = document.createElement('canvas'); c.width = c.height = 1;
    var x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#ffffff'; x.fillStyle = value; x.fillRect(0, 0, 1, 1);
    var d = x.getImageData(0, 0, 1, 1).data;
    return [d[0] / 255, d[1] / 255, d[2] / 255];
  }
  var AURORA_SRC = './assets/js/aurora.js';
  function aurora(canvas, noWorker) {
    var ds = canvas.dataset, host = canvas.parentNode, view = null, snapped = false;
    var stops = (ds.stops || '#003580,#2fe3b4,#6c8cff').split(',').slice(0, 5);
    if (stops.length === 1) stops.push(stops[0]);
    function dims() {
      // The aurora is all soft gradients, so half resolution (stretched by
      // CSS) looks the same and costs a quarter of the GPU work.
      var r = canvas.getBoundingClientRect(), k = Math.min(window.devicePixelRatio || 1, 1.5) * 0.5;
      return [r.width * k, r.height * k];
    }
    var d = dims();
    var o = {
      w: d[0], h: d[1], stops: stops.map(function (c) { return cssRgb(c.trim()); }), still: reduce,
      amplitude: Number(ds.amplitude || 1.1), blend: Number(ds.blend || 0.6), height: Number(ds.height || 0.45),
      brightness: Number(ds.brightness || 1), speed: Number(ds.speed || 0.8)
    };
    function ready() {
      canvas.classList.add('is-on');
      // The CSS aurora stays underneath until the WebGL one has faded in (.gl-bg
      // fades over 1.2s), so the hand-over is seamless now that it starts later.
      if (reduce) host.classList.add('has-gl'); else setTimeout(function () { host.classList.add('has-gl'); }, 1300);
    }
    function wire() {
      if ('ResizeObserver' in window) new ResizeObserver(function () { var n = dims(); view.size(n[0], n[1]); }).observe(host);
      if (reduce) return;
      visible(host, function (on) { view.play(on); });
      if (!fine) return;
      // One reading per frame at most, and only while the aurora is on screen.
      var at = null, inView = true;
      visible(host, function (on) { inView = on; });
      window.addEventListener('pointermove', function (e) {
        if (!inView) return;
        if (!at) requestAnimationFrame(function () {
          var r = host.getBoundingClientRect(), x = at.x, y = at.y;
          at = null;
          var inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom, snap = inside && !snapped;
          if (snap) snapped = true;
          view.pointer((x - r.left - r.width / 2) / r.height, (y - r.top) / r.height, inside, snap);
          last = [(x - r.left - r.width / 2) / r.height, (y - r.top) / r.height];
        });
        at = { x: e.clientX, y: e.clientY };
      }, { passive: true });
      var last = [0, 0];
      document.documentElement.addEventListener('pointerleave', function () { view.pointer(last[0], last[1], false, false); });
    }

    if (!noWorker && window.Worker && canvas.transferControlToOffscreen) {
      var w = null;
      try { w = new Worker(AURORA_SRC); } catch (e) { w = null; }
      if (w) {
        var fresh = canvas.cloneNode(false), done = false;
        var fallBack = function () {
          // The worker can't draw WebGL here (Safari before 17): a canvas that
          // has been handed over can't be taken back, so a fresh copy replaces it.
          if (done) return;
          done = true; w.terminate();
          canvas.parentNode.replaceChild(fresh, canvas);
          aurora(fresh, true);
        };
        w.onmessage = function (e) {
          if (e.data === 'fail') { fallBack(); return; }
          done = true; ready();
        };
        w.onerror = fallBack;
        var off = canvas.transferControlToOffscreen();
        w.postMessage({ canvas: off, o: o }, [off]);
        view = {
          size: function (a, b) { w.postMessage({ size: [a, b] }); },
          pointer: function (x, y, i, s) { w.postMessage({ pointer: [x, y, i, s] }); },
          play: function (on) { w.postMessage({ play: on }); }
        };
        wire();
        return;
      }
    }
    var s = document.createElement('script');
    s.src = AURORA_SRC;
    s.onload = function () { view = window.TCAurora(canvas, o, function (ok) { if (ok) ready(); }); wire(); };
    document.head.appendChild(s);
  }

  /* ------------------------------------------------------------------ *
   * Noise — animated film grain  <div data-noise>
   * ------------------------------------------------------------------ */
  var grainUrl = '';
  function grainTile() {
    if (grainUrl) return grainUrl;
    var c = document.createElement('canvas'); c.width = c.height = 128;
    // willReadFrequently keeps this canvas off the GPU. Without it, toDataURL has
    // to read the tile back and waits for everything the GPU has queued: the page
    // froze for over a second while loading.
    var x = c.getContext('2d', { willReadFrequently: true }), img = x.createImageData(128, 128), d = img.data, state = 1013904223;
    function rand() {
      state = (state + 0x6d2b79f5) | 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    var range = 0.5 + 0.6 * 1.1;
    for (var i = 0; i < d.length; i += 4) {
      var v = clamp(0.5 + (rand() + rand() - 1) * range, 0, 1) * 255;
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    grainUrl = c.toDataURL('image/png');   // data: URL — allowed by img-src
    return grainUrl;
  }
  function noise(el) {
    afterPaint(function () { idle(function () { el.style.backgroundImage = 'url(' + grainTile() + ')'; }); });
    if (reduce || !el.animate) return;
    // The grain jumps to a random spot 18 times a second (the layer is one tile
    // larger on the right and bottom). As one stepped transform animation it runs
    // on the compositor alone, so the page isn't woken for it on every frame.
    var STEPS = 54, frames = [];
    for (var i = 0; i <= STEPS; i++) frames.push({ transform: 'translate3d(' + -Math.round(Math.random() * 128) + 'px,' + -Math.round(Math.random() * 128) + 'px,0)', easing: 'steps(1, end)' });
    var move = el.animate(frames, { duration: STEPS * 1000 / 18, iterations: Infinity });
    visible(el.parentNode, function (on) { if (on) move.play(); else move.pause(); });
  }

  /* ------------------------------------------------------------------ *
   * ScrollReveal — words brighten and un-blur as you scroll  [data-scroll-reveal]
   * ------------------------------------------------------------------ */
  function scrollReveal(el) {
    var text = el.textContent.trim();
    el.setAttribute('aria-label', text);
    var inner = document.createElement('span');
    inner.className = 'sr-text'; inner.setAttribute('aria-hidden', 'true');
    var pieces = [];
    // Keep inline markup (e.g. a highlighted span) by splitting text nodes in place.
    (function walk(node, into) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          n.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { into.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement('span'); w.className = 'sr-word'; w.textContent = part;
            into.appendChild(w); pieces.push(w);
          });
        } else if (n.nodeType === 1) {
          var clone = n.cloneNode(false); into.appendChild(clone); walk(n, clone);
        }
      });
    })(el, inner);
    el.textContent = ''; el.appendChild(inner);
    if (reduce) return;
    var STAGGER = 0.05, SPAN = 0.5, total = SPAN + (pieces.length - 1) * STAGGER, base = 0.1;
    var ticking = false;
    function update() {
      ticking = false;
      var r = el.getBoundingClientRect(), vh = window.innerHeight;
      var start = vh - 0.2 * Math.min(r.height, vh), end = vh - r.height * 0.15 - vh * 0.35;
      var p = clamp((start - r.top) / Math.max(1, start - end), 0, 1);
      pieces.forEach(function (w, i) {
        var t = clamp((p * total - i * STAGGER) / SPAN, 0, 1);
        w.style.opacity = t >= 1 ? '' : (base + (1 - base) * t).toFixed(3);
        w.style.filter = t >= 1 ? '' : 'blur(' + (4 * (1 - t)).toFixed(2) + 'px)';
      });
      var rot = clamp((vh - r.top) / (vh * 0.8), 0, 1);
      inner.style.transform = 'rotate(' + (3 * (1 - rot)).toFixed(2) + 'deg)';
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ------------------------------------------------------------------ *
   * ScrollStack — sticky cards that scale and dim as later ones cover them
   * <div data-scroll-stack> > .stack-card …
   * ------------------------------------------------------------------ */
  function scrollStack(root) {
    var cards = $$('.stack-card', root);
    if (cards.length < 2 || reduce) return;
    var ITEM_SCALE = 0.05, BASE = 0.85, DIM = 0.22, OFFSET = 22;
    var ticking = false;
    function update() {
      ticking = false;
      var depth = cards.map(function () { return 0; });
      var rects = cards.map(function (c) { return c.getBoundingClientRect(); });
      var stackTop = parseFloat(getComputedStyle(cards[0]).top) || 100;
      for (var j = 1; j < cards.length; j++) {
        var pinBefore = stackTop + (j - 1) * OFFSET;
        var start = pinBefore + rects[j - 1].height;
        var span = Math.max(1, start - pinBefore - OFFSET);
        var cover = clamp((start - rects[j].top) / span, 0, 1);
        for (var i = 0; i < j; i++) depth[i] += cover;
      }
      cards.forEach(function (c, i) {
        var d = depth[i];
        c.style.transform = d < 0.0005 ? '' : 'scale(' + Math.max(BASE, 1 - d * ITEM_SCALE).toFixed(4) + ')';
        c.style.setProperty('--stack-dim', (1 - Math.pow(1 - DIM, d)).toFixed(3));
      });
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  /* ------------------------------------------------------------------ *
   * ShinyText — a soft highlight sweeps across the text  [data-shiny]
   * ------------------------------------------------------------------ */
  function shiny(el) {
    el.classList.add('shiny-text');
    var base = el.getAttribute('data-shiny') || 'rgba(255,255,255,.62)', shine = '#ffffff';
    // The text fill is transparent, so it always needs a painted background.
    el.style.backgroundImage = 'linear-gradient(' + base + ',' + base + ')';
    if (reduce) return;
    var speed = 2.4, delay = 1.6, t = 0, on = false, raf = 0, timer = 0, last = 0;
    // One sweep, then a rest on a timer (no frames are asked for while resting).
    function rest() {
      cancelAnimationFrame(raf); clearTimeout(timer);
      el.style.backgroundImage = 'linear-gradient(' + base + ',' + base + ')';
      if (on) timer = setTimeout(function () { t = 0; last = 0; raf = requestAnimationFrame(sweep); }, delay * 1000);
    }
    visible(el, function (v) { on = v; rest(); });
    function sweep(now) {
      t += last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      var k = Math.min(1, t / speed), e = 0.5 - Math.cos(Math.PI * k) / 2;
      var pos = 122 - e * 144;   // 100+22 → -22 (shineWidth 40)
      el.style.backgroundImage = 'linear-gradient(120deg,' + base + ' 0%,' + base + ' ' + (pos - 20) + '%,' + shine + ' ' + pos + '%,' + base + ' ' + (pos + 20) + '%,' + base + ' 100%)';
      if (k >= 1) rest(); else raf = requestAnimationFrame(sweep);
    }
  }

  /* ------------------------------------------------------------------ *
   * DecryptedText — letters scramble then settle  [data-decrypt="view|hover"]
   * ------------------------------------------------------------------ */
  var POOL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÅabcdefghijklmnopqrstuvwxyzäöå!@#$%&*';
  function decrypt(el) {
    var text = el.textContent, mode = el.getAttribute('data-decrypt') || 'view';
    el.setAttribute('aria-label', text);
    var vis = document.createElement('span'); vis.setAttribute('aria-hidden', 'true');
    el.textContent = ''; el.appendChild(vis); vis.textContent = text;
    if (reduce) return;
    var timer = 0;
    function run() {
      clearInterval(timer);
      var it = 0, MAX = 12;
      timer = setInterval(function () {
        it++;
        var revealN = Math.floor(text.length * it / MAX);
        vis.textContent = text.split('').map(function (ch, i) {
          if (ch === ' ' || i < revealN) return ch;
          return POOL[(Math.random() * POOL.length) | 0];
        }).join('');
        if (it >= MAX) { clearInterval(timer); vis.textContent = text; }
      }, 45);
    }
    if (mode === 'hover') { el.addEventListener('mouseenter', run); el.addEventListener('focus', run); }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.5 });
      io.observe(el);
    }
  }

  /* ------------------------------------------------------------------ *
   * StarBorder — a comet of light laps the button border  [data-star-border]
   * ------------------------------------------------------------------ */
  function starBorder(el) {
    if (reduce) return;
    var c = document.createElement('canvas');
    c.className = 'star-border__light'; c.setAttribute('aria-hidden', 'true');
    el.insertBefore(c, el.firstChild);
    el.classList.add('star-border');
    // Drawn by canvas-worker.js; this side only measures and listens.
    var paint = window.TCPainter('star', c, { color: el.getAttribute('data-star-border') || '#2fe3b4' });
    function size() {
      var r = el.getBoundingClientRect();
      if (r.width) paint('size', r.width, r.height, Math.min(r.height / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12), Math.min(window.devicePixelRatio || 1, 2));
    }
    // The observer reports the size as soon as the button is laid out (straight
    // away, or when its section is first rendered), so nothing is measured here.
    if ('ResizeObserver' in window) new ResizeObserver(size).observe(el); else size();
    if (fine) el.addEventListener('mouseenter', function () { paint('lap'); });
    afterPaint(function () { visible(el, function (on) { paint('play', on); }); });
  }

  /* ------------------------------------------------------------------ *
   * ImageTrail — photos pop along the cursor path  [data-image-trail="a.jpg|b.jpg"]
   * ------------------------------------------------------------------ */
  function imageTrail(host) {
    if (reduce || !fine) return;
    var srcs = host.getAttribute('data-image-trail').split('|').filter(Boolean);
    if (!srcs.length) return;
    var layer = document.createElement('div');
    layer.className = 'trail'; layer.setAttribute('aria-hidden', 'true');
    host.appendChild(layer);
    var imgs = srcs.map(function (s) {
      var d = document.createElement('div'); d.className = 'trail__img';
      d.innerHTML = '<div class="trail__inner" style="background-image:url(' + s + ')"></div>';
      layer.appendChild(d);
      return { el: d, anim: null };
    });
    var mouse = { x: 0, y: 0 }, last = { x: 0, y: 0 }, cache = { x: 0, y: 0 }, idx = -1, z = 1, primed = false;
    host.addEventListener('pointermove', function (e) {
      var r = host.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
      if (!primed) { primed = true; last.x = cache.x = mouse.x; last.y = cache.y = mouse.y; }
    });
    visibleLoop(host, function () {
      cache.x += (mouse.x - cache.x) * 0.1; cache.y += (mouse.y - cache.y) * 0.1;
      if (!primed || Math.hypot(mouse.x - last.x, mouse.y - last.y) <= 90) return;
      last.x = mouse.x; last.y = mouse.y;
      idx = (idx + 1) % imgs.length;
      var it = imgs[idx], el = it.el, w = el.offsetWidth, h = el.offsetHeight;
      if (it.anim) it.anim.cancel();
      el.style.zIndex = ++z;
      var from = 'translate(' + (cache.x - w / 2) + 'px,' + (cache.y - h / 2) + 'px) scale(1)';
      var to = 'translate(' + (mouse.x - w / 2) + 'px,' + (mouse.y - h / 2) + 'px) scale(1)';
      var out = 'translate(' + (mouse.x - w / 2) + 'px,' + (mouse.y - h / 2) + 'px) scale(.2)';
      it.anim = el.animate([
        { opacity: 1, transform: from, offset: 0, easing: 'cubic-bezier(.33,1,.68,1)' },
        { opacity: 1, transform: to, offset: 0.5, easing: 'cubic-bezier(.25,1,.5,1)' },
        { opacity: 0, transform: out, offset: 1 }
      ], { duration: 800, fill: 'forwards' });
    });
  }

  // Work that can wait for a quiet moment after first paint.
  var idle = window.requestIdleCallback
    ? function (fn) { requestIdleCallback(fn, { timeout: 1500 }); }
    : function (fn) { setTimeout(fn, 250); };

  function boot() {
    // The aurora starts once the page has painted and settled.
    $$('canvas[data-gl="aurora"]').forEach(function (c) { afterPaint(function () { idle(function () { aurora(c); }); }); });
    $$('[data-noise]').forEach(noise);
    $$('[data-scroll-reveal]').forEach(scrollReveal);
    $$('[data-scroll-stack]').forEach(scrollStack);
    $$('[data-shiny]').forEach(shiny);
    // On phones the Life and Family labels are readable at once, with no scramble.
    var phone = window.matchMedia && window.matchMedia('(max-width: 699px)').matches;
    $$('[data-decrypt]').forEach(function (el) { if (!(phone && el.closest('#life, #family'))) decrypt(el); });
    $$('[data-star-border]').forEach(starBorder);
    $$('[data-image-trail]').forEach(imageTrail);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
