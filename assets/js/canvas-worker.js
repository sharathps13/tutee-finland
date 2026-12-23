/* ==========================================================================
   Tutee Connect Finland: the canvas effects that run on every frame, kept off
   the page's own thread so they never compete with scrolling.

   * snow: the hero's snowfall, the map and the big numbers it gathers into
   * star: the comet of light that laps the main buttons (StarBorder)

   finland.js starts this file as a worker (see painter() there) and only sends
   it sizes, shapes and what the visitor does. Where a browser can't draw 2D in
   a worker, the same file is loaded as a normal script and draws on the page.

   StarBorder is a vanilla port of the React Bits component
   https://github.com/DavidHDev/react-bits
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
(function (root) {
  'use strict';

  var inWorker = typeof document === 'undefined';
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function tile(w, h) {
    if (inWorker) return new OffscreenCanvas(w, h);
    var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  }
  /* tick(now, dt) on every frame between play(true) and play(false). */
  function loop(tick) {
    var on = false, raf = 0, last = 0;
    function frame(now) {
      var dt = last ? clamp((now - last) / 1000, 0.0005, 0.05) : 1 / 60;
      last = now;
      tick(now, dt);
      if (on) raf = root.requestAnimationFrame(frame);
    }
    return function (want) {
      if (want === on) return;
      on = want; last = 0;
      if (on) raf = root.requestAnimationFrame(frame); else root.cancelAnimationFrame(raf);
    };
  }

  /* ------------------------------------------------------------------ *
   * StarBorder   o: { color }
   * ------------------------------------------------------------------ */
  function star(c, o) {
    var ctx = null, w = 0, h = 0, P = 0, R = 0, dpr = 1, PAD = 48;
    var DURATION = 4.5, phase = 0, lapT = 1, TH = 1.5, next = null;
    // Parse the colour once, not on every stroke of every frame.
    var hex = o.color.match(/^#(..)(..)(..)$/);
    var rgbPrefix = hex ? 'rgba(' + parseInt(hex[1], 16) + ',' + parseInt(hex[2], 16) + ',' + parseInt(hex[3], 16) + ',' : '';
    function rgba(a) { return rgbPrefix ? rgbPrefix + a.toFixed(3) + ')' : o.color; }
    // Point at arc length s on a rounded rect (origin at its top-left).
    function pointAt(s) {
      var W = w - TH, H = h - TH, a = Math.PI * R / 2, segs = [W - 2 * R, a, H - 2 * R, a, W - 2 * R, a, H - 2 * R, a];
      s = ((s % P) + P) % P;
      for (var i = 0; i < 8; i++) {
        if (s <= segs[i] || i === 7) {
          var f = segs[i] ? s / segs[i] : 0;
          switch (i) {
            case 0: return [R + f * (W - 2 * R), 0];
            case 1: return [W - R + R * Math.sin(f * Math.PI / 2), R - R * Math.cos(f * Math.PI / 2)];
            case 2: return [W, R + f * (H - 2 * R)];
            case 3: return [W - R + R * Math.cos(f * Math.PI / 2), H - R + R * Math.sin(f * Math.PI / 2)];
            case 4: return [W - R - f * (W - 2 * R), H];
            case 5: return [R - R * Math.sin(f * Math.PI / 2), H - R + R * Math.cos(f * Math.PI / 2)];
            case 6: return [0, H - R - f * (H - 2 * R)];
            default: return [R - R * Math.cos(f * Math.PI / 2), R - R * Math.sin(f * Math.PI / 2)];
          }
        }
        s -= segs[i];
      }
      return [0, 0];
    }
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2; }
    var play = loop(function (now, dt) {
      if (next) {   // a new size is applied with the frame that draws it, so the light never blinks
        w = next[0]; h = next[1]; dpr = next[3]; R = next[2] - TH / 2; next = null;
        c.width = (w + PAD * 2) * dpr; c.height = (h + PAD * 2) * dpr;
        P = 2 * (w - TH - 2 * R) + 2 * (h - TH - 2 * R) + 2 * Math.PI * R;
      }
      if (!P) return;
      ctx = ctx || c.getContext('2d');
      var lap = 0;
      if (lapT < 1) {
        var before = lapT; lapT = Math.min(1, lapT + dt / 0.9);
        lap = (ease(lapT) - ease(before)) * P;
      }
      phase += P / DURATION * dt + lap;
      ctx.setTransform(dpr, 0, 0, dpr, (PAD + TH / 2) * dpr, (PAD + TH / 2) * dpr);
      ctx.clearRect(-PAD, -PAD, w + PAD * 2, h + PAD * 2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      // A segment every ~5px is visually identical to every 2px and less than
      // half the canvas work per frame.
      var len = P * 0.3, steps = clamp(Math.ceil(len / 5), 2, 40);
      for (var i = 0; i < steps; i++) {
        var a = pointAt(phase - len * i / steps), b = pointAt(phase - len * (i + 1) / steps);
        var u = 1 - (i + 0.5) / steps, fade = u * u;
        ctx.strokeStyle = rgba(fade * 0.12); ctx.lineWidth = 2 + 6 * 0.6;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
        ctx.strokeStyle = rgba(fade); ctx.lineWidth = TH;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      var head = pointAt(phase), rad = 12 + 40 * 0.6;
      var g = ctx.createRadialGradient(head[0], head[1], 0, head[0], head[1], rad);
      g.addColorStop(0, rgba(0.24)); g.addColorStop(0.2, rgba(0.1)); g.addColorStop(0.5, rgba(0.024)); g.addColorStop(1, rgba(0));
      ctx.fillStyle = g; ctx.fillRect(head[0] - rad, head[1] - rad, rad * 2, rad * 2);
    });
    return {
      size: function (nw, nh, r, d) { next = [nw, nh, r, d]; },
      lap: function () { if (lapT >= 1) lapT = 0; },
      play: play
    };
  }

  /* ------------------------------------------------------------------ *
   * Hero snow. The page works out where everything goes (it needs the DOM and
   * the text font); this keeps the flakes, moves them and draws.
   * tell({ map: true|false }) when the map's cities can be hovered or not,
   * tell({ slow: true }) when the device can't keep up with this much snow.
   * ------------------------------------------------------------------ */
  function snow(canvas, o, tell) {
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, dpr = 1, N = 0, parts = [], cities = [], outline = [], glyphs = [];
    var stage = -1, held = false, mapShown = 0, mapAt = 0, outShown = 0, outAt = 0, time = 0;
    var mx = -9999, my = -9999, hover = -1, mapOn = false, lite = true, slow = 0, seen = 0;

    /* Round, softly anti-aliased dots (pre-rendered once) instead of squares,
       so the map stays crisp at any size. */
    function dotSprite(rgb) {
      var z = 16, c = tile(z, z), x = c.getContext('2d');
      var g = x.createRadialGradient(z / 2, z / 2, 0, z / 2, z / 2, z / 2);
      g.addColorStop(0, 'rgba(' + rgb + ',1)'); g.addColorStop(0.45, 'rgba(' + rgb + ',.95)'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      x.fillStyle = g; x.fillRect(0, 0, z, z);
      return c;
    }
    var DOTS = null;

    function size(w, h, d, n, isLite) {
      W = w; H = h; dpr = d; lite = isLite; glyphs = []; seen = slow = 0;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (n === N) return;
      N = n; parts = [];
      for (var i = 0; i < N; i++) {
        parts.push({ x: Math.random() * W, y: Math.random() * H, mode: 'fall',
          fx: 0, fy: 0, tx: 0, ty: 0, cx: 0, cy: 0, t0: 0, dur: 1,
          fall: 14 + Math.random() * 30, sway: Math.random() * 6.28,
          tw: 0.6 + Math.random() * 1.6, g: Math.random() < 0.16, r: 0.8 + Math.random() * 0.9 });
      }
    }

    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

    /* Send every particle to stage k: a curved, staggered flight that sweeps
       left to right across the shape (s: x, y, x, y, ... or null for snowfall). */
    function go(k, s, quick) {
      var now = root.performance.now(), minX = W, maxX = 0, len2 = s ? s.length / 2 : 0, i;
      stage = k; held = !!s;
      for (i = 0; i < len2; i++) { var sx = s[i * 2]; if (sx < minX) minX = sx; if (sx > maxX) maxX = sx; }
      var span = Math.max(1, maxX - minX);
      for (i = 0; i < parts.length; i++) {
        var p = parts[i], tx, ty;
        if (s) {
          var q = i % len2, extra = i >= len2;
          tx = s[q * 2] + (extra ? ((i * 7) % 5 - 2) * 0.6 : 0); ty = s[q * 2 + 1] + (extra ? ((i * 3) % 5 - 2) * 0.6 : 0);
        } else { tx = Math.random() * W; ty = Math.random() * H * 0.9 - H * 0.1; }
        p.fx = p.x; p.fy = p.y; p.tx = tx; p.ty = ty;
        var dx = tx - p.x, dy = ty - p.y, len = Math.hypot(dx, dy) || 1, bend = (Math.random() - 0.5) * Math.min(260, len * 0.6);
        p.cx = (p.x + tx) / 2 - dy / len * bend; p.cy = (p.y + ty) / 2 + dx / len * bend;
        var order = s ? (tx - minX) / span : Math.random();
        // Start immediately; a tiny left-to-right offset keeps the wave without a pause.
        p.t0 = now + (quick ? 0 : order * 0.08) * 1000;
        p.dur = (quick ? 0.4 : 0.55 + Math.random() * 0.15) * 1000;
        p.mode = 'fly';
      }
      if (k === 0) mapAt = now + (quick ? 0 : 1000);
      outShown = 0; outAt = now + (quick ? 0 : 600);
    }

    function update(now, dt) {
      time += dt;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (p.mode === 'fly') {
          var t = clamp((now - p.t0) / p.dur, 0, 1), e = ease(t), u = 1 - e;
          p.x = u * u * p.fx + 2 * u * e * p.cx + e * e * p.tx;
          p.y = u * u * p.fy + 2 * u * e * p.cy + e * e * p.ty;
          if (t >= 1) p.mode = held ? 'hold' : 'fall';
        } else if (p.mode === 'hold') {
          p.x = p.tx + Math.sin(time * p.tw + i) * 0.55;
          p.y = p.ty + Math.cos(time * p.tw * 0.8 + i) * 0.55;
        } else {
          p.sway += dt * 0.8;
          p.y += p.fall * dt; p.x += Math.sin(p.sway) * 0.25;
          if (p.y > H + 8) { p.y = -8; p.x = Math.random() * W; }
        }
      }
      var want = stage === 0 && now > mapAt ? 1 : 0;
      mapShown += (want - mapShown) * Math.min(1, dt * (want ? 2.2 : 6));
      if ((mapShown > 0.5) !== mapOn) { mapOn = !mapOn; tell({ map: mapOn }); }
      var wantOut = glyphs[stage] && now > outAt ? 1 : 0;
      outShown += (wantOut - outShown) * Math.min(1, dt * (wantOut ? 3 : 8));
    }

    // Lantern: snow near the cursor brightens gently; size and position never change.
    function draw(now) {
      DOTS = DOTS || [dotSprite('234,242,255'), dotSprite('125,243,211')];
      ctx.clearRect(0, 0, W, H);
      var lantern = mx > -999, R = 160, R2 = R * R;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        var a = 0.62 + 0.38 * Math.sin(time * p.tw * 2 + i), s = p.r * 2.6;
        if (lantern) {
          var dx = p.x - mx, dy = p.y - my, d2 = dx * dx + dy * dy;
          if (d2 < R2) { var k = 1 - Math.sqrt(d2) / R; a = Math.min(1, a + k * k * 0.35); }
        }
        ctx.globalAlpha = a;
        ctx.drawImage(DOTS[p.g ? 1 : 0], p.x - s / 2, p.y - s / 2, s, s);
      }
      drawNetwork(now);
      drawGlyph();
      ctx.globalAlpha = 1;
    }

    // Green outline over the current number (36 / 2 YRS / 30 H), drawn by the
    // page in its own font and laid over the snow here.
    function drawGlyph() {
      var g = glyphs[stage];
      if (!g || outShown < 0.01) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.22 * outShown; ctx.drawImage(g.halo, g.x, g.y);
      ctx.globalAlpha = 0.95 * outShown; ctx.drawImage(g.line, g.x, g.y);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /* "Connect": lines of light trace from Helsinki to every campus city,
       with pulses travelling along them, once the map has formed. */
    function curve(a, b, i) {
      var mdx = (a.x + b.x) / 2, mdy = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
      var bend = (i % 2 ? 1 : -1) * Math.min(60, len * 0.22);
      return { cx: mdx - dy / len * bend, cy: mdy + dx / len * bend };
    }
    function at(a, c, b, t) {
      var u = 1 - t;
      return [u * u * a.x + 2 * u * t * c.cx + t * t * b.x, u * u * a.y + 2 * u * t * c.cy + t * t * b.y];
    }
    function drawNetwork(now) {
      if (mapShown < 0.01 || !cities.length) return;
      if (outline.length) {
        ctx.beginPath();
        outline.forEach(function (q, i) { ctx[i ? 'lineTo' : 'moveTo'](q[0], q[1]); });
        ctx.closePath();
        ctx.globalAlpha = 0.1 * mapShown; ctx.fillStyle = '#2fe3b4'; ctx.fill();
        ctx.globalAlpha = 0.95 * mapShown; ctx.strokeStyle = '#2fe3b4'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
        // A wide faint stroke under the line gives the glow without canvas shadows (slow).
        ctx.stroke();
        ctx.globalAlpha = 0.22 * mapShown; ctx.lineWidth = 8; ctx.stroke(); ctx.lineWidth = 1.6;
      }
      var hub = cities[0], grow = clamp((now - mapAt) / 1600, 0, 1);
      ctx.lineWidth = 1.1; ctx.strokeStyle = '#2fe3b4';
      for (var i = 1; i < cities.length; i++) {
        var c = cities[i], ctl = curve(hub, c, i), reach = clamp(grow * 1.4 - i * 0.04, 0, 1);
        if (reach <= 0) continue;
        ctx.globalAlpha = 0.32 * mapShown;
        ctx.beginPath(); ctx.moveTo(hub.x, hub.y);
        for (var s = 1; s <= 24; s++) { var q = at(hub, ctl, c, reach * s / 24); ctx.lineTo(q[0], q[1]); }
        ctx.stroke();
        if (reach >= 1) {
          var pt = at(hub, ctl, c, (time * 0.32 + i * 0.17) % 1);
          ctx.globalAlpha = 0.95 * mapShown; ctx.fillStyle = '#c9fff0';
          ctx.beginPath(); ctx.arc(pt[0], pt[1], 2.1, 0, Math.PI * 2); ctx.fill();
        }
      }
      cities.forEach(function (c, i) {
        var on = i === hover, pulse = (time * 0.55 + i * 0.13) % 1;
        ctx.globalAlpha = mapShown * (1 - pulse) * 0.6; ctx.strokeStyle = on ? '#ffd58f' : '#2fe3b4';
        ctx.beginPath(); ctx.arc(c.x, c.y, (i ? 4 : 6) + pulse * (i ? 14 : 22), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = mapShown; ctx.fillStyle = on ? '#ffd58f' : (i ? '#2fe3b4' : '#ffffff');
        ctx.beginPath(); ctx.arc(c.x, c.y, on ? 5 : (i ? 3.4 : 4.6), 0, Math.PI * 2); ctx.fill();
      });
    }

    var play = loop(function (now, dt) {
      // If frames keep running long once the intro has settled, ask for less snow, for good.
      if (!lite && stage > -1 && dt < 0.05) {
        seen++; if (dt > 0.022) slow++;
        if (seen >= 120) { if (slow > 48) { lite = true; tell({ slow: true }); } seen = slow = 0; }
      }
      update(now, dt); draw(now);
    });
    function fromData(d) { var c = tile(d.width, d.height); c.getContext('2d').putImageData(d, 0, 0); return c; }
    return {
      size: size, go: go, play: play,
      map: function (c, line) { cities = c; outline = line; },
      // The outline of number k: two ImageData strokes and where they go, in canvas pixels.
      glyph: function (k, halo, line, x, y) { glyphs[k] = { halo: fromData(halo), line: fromData(line), x: x, y: y }; },
      noGlyphs: function () { glyphs = []; },
      pointer: function (x, y, h) { mx = x; my = y; hover = h; },
      // Reduced motion: the map, fully formed, with its network drawn once.
      still: function (s) {
        var n = s.length / 2;
        parts.forEach(function (p, i) { p.x = s[i % n * 2]; p.y = s[i % n * 2 + 1]; p.mode = 'hold'; });
        stage = 0; held = true; mapShown = 1; mapAt = -1e9;
        draw(root.performance.now());
      }
    };
  }

  var KINDS = { snow: snow, star: star };
  if (!inWorker) { root.TCCanvas = KINDS; return; }

  var able = false, views = {};
  try { able = !!root.requestAnimationFrame && !!new OffscreenCanvas(1, 1).getContext('2d'); } catch (e) { /* no 2D here */ }
  root.onmessage = function (e) {
    var m = e.data;
    if (m.kind) views[m.id] = KINDS[m.kind](m.canvas, m.o, function (t) { root.postMessage({ id: m.id, tell: t }); });
    else views[m.id][m.call].apply(null, m.args);
  };
  root.postMessage(able ? 'ok' : 'no');
})(self);
