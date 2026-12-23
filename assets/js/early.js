/* Tutee Connect Finland: keep the first paint light (index.html).
 * Loaded in <head> without defer, right after quicksand.css.
 *
 * 1. Start the text font now. A browser only opens a web font once it has laid
 *    text out and found it needs it, then lays the page out again when the font
 *    is ready. The file is already preloaded in index.html (all weights share
 *    one variable font), so nothing extra is downloaded.
 * 2. Hold what nobody can see yet. The is-early classes on <html> make
 *    finland.css (Phase 15) leave out the closed menu and chat, the rails and
 *    the reason cube (a whole screen below), and the FAQ and contact form
 *    (which the browser's autofill would otherwise lay out while the page
 *    loads) until the first screen is painted. They always go again: after the
 *    first paint, one a frame so no frame is long, or all at once at the first
 *    scroll, touch or key, or after 3 seconds. Without this script, in a
 *    browser that doesn't report its first paint, or when the link goes to a
 *    #section, nothing is held. */
(function () {
  'use strict';
  if (document.fonts && document.fonts.load) {
    ['400', '500', '600', '700'].forEach(function (w) {
      document.fonts.load(w + ' 16px Quicksand').catch(function () { /* the CSS still loads it */ });
    });
  }

  var types = window.PerformanceObserver && PerformanceObserver.supportedEntryTypes;
  if (!types || types.indexOf('paint') < 0 || location.hash) return;
  var root = document.documentElement, held = ['is-early', 'is-early-steps', 'is-early-cube'];
  var evs = ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown'];
  function next() {
    if (!held.length) return;
    root.classList.remove(held.shift());
    if (held.length) { requestAnimationFrame(function () { setTimeout(next, 0); }); return; }
    evs.forEach(function (ev) { window.removeEventListener(ev, all); });
    window.dispatchEvent(new Event('tc:shown'));   // finland.js starts the rails and the cube
  }
  function all() { while (held.length > 1) root.classList.remove(held.shift()); next(); }
  held.forEach(function (c) { root.classList.add(c); });
  evs.forEach(function (ev) { window.addEventListener(ev, all, { passive: true }); });
  setTimeout(all, 3000);
  try {
    new PerformanceObserver(function (list, po) {
      if (!list.getEntriesByName('first-contentful-paint').length) return;
      po.disconnect();
      setTimeout(next, 0);
    }).observe({ type: 'paint', buffered: true });
  } catch (e) { all(); }
})();
