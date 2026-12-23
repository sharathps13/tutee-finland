/* ==========================================================================
   Aurora (WebGL2), vanilla port of the React Bits component, in a file of its
   own so it can run in a worker: creating the WebGL context and linking the
   shader wait on the GPU process, which froze the page for 0.3-0.7s while it
   was loading. reactbits.js hands the canvas over with
   transferControlToOffscreen(); browsers without that load this same file as
   a normal script and call TCAurora() on the page instead.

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
(function (root) {
  'use strict';

  var AURORA_VS = '#version 300 es\nin vec2 aPosition;\nvoid main() {\n  gl_Position = vec4(aPosition, 0.0, 1.0);\n}';
  var AURORA_FS = [
    '#version 300 es',
    'precision highp float;', 'precision highp int;',
    'uniform vec2 uResolution;', 'uniform float uTime;', 'uniform vec3 uStops[5];', 'uniform int uStopCount;',
    'uniform float uAmplitude;', 'uniform float uBlend;', 'uniform float uHeight;', 'uniform float uScale;',
    'uniform float uGlow;', 'uniform float uBrightness;', 'uniform int uLayers;', 'uniform float uFlip;',
    'uniform vec3 uPointer;', 'uniform float uReveal;', 'uniform float uOpacity;', 'uniform float uLightMode;',
    'out vec4 outColor;',
    'vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }',
    'float snoise(vec2 v) {',
    '  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);',
    '  vec2 i = floor(v + dot(v, C.yy));',
    '  vec2 x0 = v - i + dot(i, C.xx);',
    '  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);',
    '  vec4 x12 = x0.xyxy + C.xxzz;',
    '  x12.xy -= i1;',
    '  i = mod(i, 289.0);',
    '  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));',
    '  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);',
    '  m = m * m;', '  m = m * m;',
    '  vec3 x = 2.0 * fract(p * C.www) - 1.0;',
    '  vec3 h = abs(x) - 0.5;',
    '  vec3 ox = floor(x + 0.5);',
    '  vec3 a0 = x - ox;',
    '  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);',
    '  vec3 g;',
    '  g.x = a0.x * x0.x + h.x * x0.y;',
    '  g.yz = a0.yz * x12.xz + h.yz * x12.yw;',
    '  return 130.0 * dot(m, g);',
    '}',
    'float smootherstep(float edge0, float edge1, float x) {',
    '  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);',
    '  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);',
    '}',
    'vec3 oklabToLinear(vec3 c) {',
    '  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;',
    '  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;',
    '  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;',
    '  l = l * l * l; m = m * m * m; s = s * s * s;',
    '  return vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,',
    '              -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,',
    '              -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);',
    '}',
    'vec3 toSrgb(vec3 c) {',
    '  c = clamp(c, 0.0, 1.0);',
    '  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));',
    '}',
    'vec3 ramp(float t) {',
    '  float x = clamp(t, 0.0, 1.0) * float(uStopCount - 1);',
    '  int i = int(min(floor(x), float(uStopCount - 2)));',
    '  float f = x - float(i);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  vec3 lch = mix(uStops[i], uStops[i + 1], f);',
    '  lch.x = mix(lch.x, min(lch.x, 0.7), uLightMode);',
    '  return toSrgb(oklabToLinear(vec3(lch.x, lch.y * cos(lch.z), lch.y * sin(lch.z))));',
    '}',
    'float hash(vec2 p) {',
    '  p = fract(p * vec2(123.34, 456.21));',
    '  p += dot(p, p + 45.32);',
    '  return fract(p.x * p.y);',
    '}',
    'void main() {',
    '  vec2 frag = gl_FragCoord.xy;',
    '  float y = 1.0 - frag.y / uResolution.y;',
    '  y = mix(y, 1.0 - y, uFlip);',
    '  float u = frag.x / uResolution.x;',
    '  float X = (frag.x - uResolution.x * 0.5) / uResolution.y;',
    '  float t = uTime;',
    '  float reach = uPointer.z * exp(-pow((X - uPointer.x) / 0.38, 2.0));',
    '  vec3 glow = vec3(0.0);',
    '  float cover = 0.0;',
    '  for (int k = 0; k < 3; k++) {',
    '    if (k >= uLayers) break;',
    '    float layer = float(k);',
    '    float seed = layer * 13.7;',
    '    float pace = t * (1.0 - layer * 0.18);',
    '    float warp = snoise(vec2(X * 0.45 * uScale + pace * 0.02 + seed, pace * 0.05 + seed));',
    '    float wave = snoise(vec2(X * 0.75 * uScale + warp * 0.35 - pace * 0.03 + seed, pace * 0.07 - seed)) * 0.72',
    '      + snoise(vec2(X * 1.6 * uScale + warp * 0.5 + pace * 0.04 - seed, pace * 0.1 + seed * 0.5)) * 0.28;',
    '    float hem = uHeight + layer * 0.07 + wave * 0.15 * uAmplitude;',
    '    hem += reach * 0.08 * (layer < 0.5 ? 1.0 : 0.4);',
    '    hem = mix(-0.25, hem, uReveal);',
    '    float soft = (0.04 + uBlend * 0.16) * (1.0 + layer * 0.9);',
    '    float rise = hem - y;',
    '    float low = -soft - uGlow * 0.14;',
    '    float high = 0.26 + soft * 0.6;',
    '    float body = pow(smootherstep(low, high, rise), 1.5 + uGlow * 0.6);',
    '    float lobes = 0.86 + 0.14 * snoise(vec2(X * 0.9 * uScale - pace * 0.025 + seed, y * 0.3 + pace * 0.04));',
    '    float alpha = body * lobes * (layer < 0.5 ? 1.0 : 0.32 / layer);',
    '    alpha = clamp(alpha * (1.0 + reach * 0.25 * smootherstep(0.9, 0.0, abs(y - hem))), 0.0, 1.0);',
    '    vec3 tint = ramp(u + 0.05 * sin(pace * 0.08 + layer * 2.3) + layer * 0.1 + max(rise, 0.0) * 0.05);',
    '    glow = 1.0 - (1.0 - glow) * (1.0 - tint * alpha);',
    '    cover = 1.0 - (1.0 - cover) * (1.0 - alpha);',
    '  }',
    '  float fade = smootherstep(0.0, 0.7, uReveal) * uOpacity;',
    '  float strength = clamp(uBrightness, 0.0, 2.0);',
    '  glow *= fade * min(strength, 1.0);',
    '  cover *= fade * min(strength, 1.0);',
    '  glow = 1.0 - pow(1.0 - glow, vec3(max(strength, 1.0)));',
    '  float dither = (hash(frag) - 0.5) / 255.0;',
    '  if (uLightMode > 0.5) {',
    '    vec3 tint = cover > 0.0001 ? glow / cover : vec3(0.0);',
    '    cover *= smootherstep(0.0, 0.25, cover);',
    '    float alpha = cover * 0.7;',
    '    outColor = vec4(tint * alpha + dither, clamp(alpha + dither, 0.0, 1.0));',
    '    return;',
    '  }',
    '  outColor = vec4(glow + dither, clamp(cover + dither, 0.0, 1.0));',
    '}'
  ].join('\n');

  function toOklch(rgb) {
    var lin = rgb.map(function (c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    var r = lin[0], g = lin[1], b = lin[2];
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    var m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    var s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    var lab = [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
               1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
               0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
    return [lab[0], Math.hypot(lab[1], lab[2]), Math.atan2(lab[2], lab[1])];
  }
  function unwrapHues(stops) {
    var known = stops.findIndex(function (s) { return s[1] > 0.02; });
    var prev = known === -1 ? 0 : stops[known][2];
    return stops.map(function (s) {
      var hue = s[1] > 0.02 ? s[2] : prev;
      while (hue - prev > Math.PI) hue -= Math.PI * 2;
      while (hue - prev < -Math.PI) hue += Math.PI * 2;
      prev = hue;
      return [s[0], s[1], hue];
    });
  }

  /* o: { w, h, stops: [[r,g,b] 0-1, ...], amplitude, blend, height, brightness, speed, still }
     done(ok) is called once the shader is ready (true) or can't run (false).
     Returns { size(w, h), pointer(x, y, inside, snap), play(on) }. */
  function TCAurora(canvas, o, done) {
    var none = { size: function () {}, pointer: function () {}, play: function () {} };
    var gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) { done(false); return none; }
    var ext = gl.getExtension('KHR_parallel_shader_compile');
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, AURORA_VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, AURORA_FS));
    gl.bindAttribLocation(prog, 0, 'aPosition');
    gl.linkProgram(prog);

    var U = {}, ready = false, on = false, raf = 0, last = 0, acc = 0, clock = 0, reveal = o.still ? 1 : 0;
    var w = o.w, h = o.h, px = 0, py = 0, reach = 0, tx = 0, ty = 0, inside = false;

    function size(nw, nh) {
      w = nw; h = nh;
      if (!ready) return;
      canvas.width = Math.max(1, Math.round(w)); canvas.height = Math.max(1, Math.round(h));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U.uResolution, canvas.width, canvas.height);
      if (o.still) draw();
    }
    function draw() {
      gl.uniform1f(U.uTime, clock); gl.uniform1f(U.uReveal, 1 - Math.pow(1 - reveal, 3));
      gl.uniform3f(U.uPointer, px, py, reach);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function start() {
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { done(false); return; }
      gl.useProgram(prog);
      var vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      ['uResolution', 'uTime', 'uStops', 'uStopCount', 'uAmplitude', 'uBlend', 'uHeight', 'uScale', 'uGlow', 'uBrightness',
       'uLayers', 'uFlip', 'uPointer', 'uReveal', 'uOpacity', 'uLightMode'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
      var lch = unwrapHues(o.stops.map(toOklch)), flat = new Float32Array(15);
      lch.forEach(function (s, i) { flat[i * 3] = s[0]; flat[i * 3 + 1] = s[1]; flat[i * 3 + 2] = s[2]; });
      gl.uniform3fv(U.uStops, flat); gl.uniform1i(U.uStopCount, lch.length);
      gl.uniform1f(U.uAmplitude, o.amplitude);
      gl.uniform1f(U.uBlend, o.blend);
      gl.uniform1f(U.uHeight, o.height);
      gl.uniform1f(U.uScale, 1); gl.uniform1f(U.uGlow, 0.6); gl.uniform1f(U.uBrightness, o.brightness);
      gl.uniform1i(U.uLayers, 2); gl.uniform1f(U.uFlip, 0); gl.uniform1f(U.uOpacity, 1); gl.uniform1f(U.uLightMode, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      ready = true;
      size(w, h);
      done(true);
      if (on) { on = false; play(true); }
    }
    // Where the browser compiles shaders in the background, wait for it to say
    // it has finished: asking for the result any sooner blocks the GPU process.
    (function wait() {
      if (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR) && !gl.isContextLost()) setTimeout(wait, 30);
      else start();
    })();

    function frame(now) {
      if (!on) return;
      raf = requestAnimationFrame(frame);
      var dt = last ? Math.max(0.0005, Math.min(0.05, (now - last) / 1000)) : 1 / 60;
      last = now;
      // A slow drift: 30 frames a second is indistinguishable from 60.
      acc += dt;
      if (acc < 1 / 31) return;
      dt = acc; acc = 0;
      clock += dt * o.speed;
      reveal = Math.min(1, reveal + dt / 2.4);
      var k = 1 - Math.exp(-dt / 0.6);
      px += (tx - px) * k; py += (ty - py) * k;
      reach += ((inside ? 1 : 0) - reach) * (1 - Math.exp(-dt / (inside ? 0.9 : 1.4)));
      draw();
    }
    function play(want) {
      if (!ready || o.still) { on = want; return; }
      if (want === on) return;
      on = want; last = 0;
      if (on) raf = requestAnimationFrame(frame); else cancelAnimationFrame(raf);
    }
    return {
      size: size, play: play,
      pointer: function (x, y, isIn, snap) { tx = x; ty = y; inside = isIn; if (snap) { px = x; py = y; } }
    };
  }
  root.TCAurora = TCAurora;

  // In a worker: the page sends the canvas once, then sizes, pointer moves and play/pause.
  if (typeof document === 'undefined') {
    var a = null;
    root.onmessage = function (e) {
      var m = e.data;
      if (m.canvas) a = TCAurora(m.canvas, m.o, function (ok) { root.postMessage(ok ? 'ready' : 'fail'); });
      else if (a && m.size) a.size(m.size[0], m.size[1]);
      else if (a && m.pointer) a.pointer(m.pointer[0], m.pointer[1], m.pointer[2], m.pointer[3]);
      else if (a && 'play' in m) a.play(m.play);
    };
  }
})(self);
