/* "Leaving already?" (the Singapore page's reminder, Dec 2026). Once a visitor has touched the enquiry form (clicked
   into it or typed), and until it is sent:
   - moving the pointer out through the top of the window (towards the tab bar or close button) opens a friendly
     reminder card, once per visit; on phones and tablets there is no pointer to watch, so it opens when the visitor
     switches away and comes back;
   - closing or reloading the tab triggers the browser's own "Leave site?" check. Browsers do not let a page restyle
     or reword that dialog, which is why the styled card is shown first, while the visitor can still be won back.
   Links to the universities directory, and phone / email / WhatsApp links, are not leaving, so they get no check. */
(function () {
  'use strict';
  var SITE = {
    form: 'form[data-lead-form]',          // the counselling form in #contact (two steps)
    part: '',                              // the sent form is hidden (finland.js showLeadDone)
    section: 'contact',
    directory: /\/(universities|university)(\.html)?$/,
    lead: 'Your free Finland consultation is just a few seconds away.',
    points: ["A one-to-one call with a Finland counsellor", "Your shortlist, scholarships and visa steps, planned", "Free, with no obligation"],
    theme: {
      font: 'inherit', head: 'inherit', headWeight: '700',
      backdrop: 'rgba(6,22,49,.55)',
      top: 'linear-gradient(135deg,#061631 0%,#003580 58%,#7a0f14 135%)',
      ink: '#0b1b2e', muted: '#5a6b80', tickBg: '#e6eef8', tick: '#003580',
      go: 'linear-gradient(135deg,#9d1a20,#7a0f14)', goShadow: 'rgba(122,15,20,.3)', focus: '#f2a93b'
    }
  };

  var form = document.querySelector(SITE.form);
  if (!form) return;
  var engaged = false, shown = false, modal = null, back = null, passUntil = 0;
  function engage() { engaged = true; }
  form.addEventListener('focusin', engage);
  form.addEventListener('input', engage);
  form.addEventListener('pointerdown', engage);
  // once sent, the site hides the form and shows its confirmation instead, so nothing is left to lose
  function live() {
    if (!engaged || !document.body.contains(form) || form.hidden) return false;
    var part = SITE.part ? form.querySelector(SITE.part) : null;
    return !(part && part.hidden);
  }

  /* A click on a link to the universities directory is a chosen move within the site, not leaving (the shortlist
     carries over to that page), and phone, email and WhatsApp links open another app. The pass expires after a few
     seconds in case the navigation does not happen (a modifier-click opening a new tab, say). */
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (!/^https?:$/.test(u.protocol) || (u.origin === location.origin && SITE.directory.test(u.pathname))) passUntil = Date.now() + 4000;
  }, true);
  window.addEventListener('beforeunload', function (e) {
    if (!live() || Date.now() < passUntil) return;
    e.preventDefault();
    e.returnValue = '';
    return '';
  });

  var T = SITE.theme;
  var css = '.lv-wrap{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;background:' + T.backdrop + ';backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);opacity:0;transition:opacity .25s ease}'
    + '.lv-wrap.on{opacity:1}.lv-card{position:relative;width:min(440px,100%);max-height:calc(100vh - 32px);overflow:auto;border-radius:22px;background:#fff;color:' + T.ink + ';box-shadow:0 30px 80px rgba(0,0,0,.35);transform:translateY(16px) scale(.97);transition:transform .35s cubic-bezier(.16,1,.3,1);font-family:' + T.font + ';text-align:center}'
    + '.lv-wrap.on .lv-card{transform:none}.lv-top{padding:26px 24px 20px;background:' + T.top + ';color:#fff}'
    + '.lv-ic{display:inline-grid;place-items:center;width:58px;height:58px;border-radius:50%;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.3);font-size:28px;margin-bottom:10px}'
    + '.lv-top h2{margin:0 0 6px;font-family:' + T.head + ';font-weight:' + T.headWeight + ';font-size:23px;line-height:1.2;letter-spacing:normal;text-transform:none;color:#fff}.lv-top p{margin:0;font-size:14.5px;line-height:1.45;opacity:.9;color:#fff}'
    + '.lv-body{padding:18px 24px 24px}.lv-list{list-style:none;margin:0 0 18px;padding:0;text-align:left;font-size:14.5px;line-height:1.45}.lv-list li{margin:0;padding:6px 0 6px 28px;position:relative}'
    + '.lv-list li:before{content:"\\2713";position:absolute;left:0;top:6px;width:20px;height:20px;border-radius:50%;background:' + T.tickBg + ';color:' + T.tick + ';font-size:12px;font-weight:700;display:grid;place-items:center}'
    + '.lv-go{display:block;width:100%;border:0;border-radius:14px;padding:14px 18px;font:inherit;font-weight:700;font-size:16px;color:#fff;background:' + T.go + ';cursor:pointer;box-shadow:0 10px 24px ' + T.goShadow + '}'
    + '.lv-go:hover{filter:brightness(1.08)}.lv-no{margin-top:10px;background:none;border:0;font:inherit;font-size:13.5px;color:' + T.muted + ';text-decoration:underline;cursor:pointer}'
    + '.lv-x{position:absolute;top:10px;right:12px;width:34px;height:34px;border:0;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;font-size:20px;line-height:1;cursor:pointer}'
    + '.lv-card button:focus-visible{outline:3px solid ' + T.focus + ';outline-offset:2px}'
    + '@media (prefers-reduced-motion:reduce){.lv-wrap,.lv-card{transition:none}}';

  function close() {
    if (!modal) return;
    var m = modal;
    modal = null;
    m.classList.remove('on');
    document.removeEventListener('keydown', onKey);
    setTimeout(function () { m.remove(); }, 260);
    if (back && back.focus && document.body.contains(back)) { try { back.focus({ preventScroll: true }); } catch (e) { /* old browser */ } }
  }
  function onKey(e) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab' || !modal) return;
    // keep the keyboard inside the card while it is open
    var b = modal.querySelectorAll('button'), first = b[0], last = b[b.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  // the first required field still empty in the part of the form on screen (else its first field)
  function firstEmpty() {
    var all = [].slice.call(form.querySelectorAll('input, select, textarea')).filter(function (i) {
      if (i.type === 'hidden' || i.tabIndex < 0 || i.disabled || i.closest('[hidden]')) return false;
      return i.getClientRects().length > 0;
    });
    return all.filter(function (i) {
      if (!i.required) return false;
      if (i.type === 'radio' || i.type === 'checkbox') return !form.querySelector('input[name="' + i.name + '"]:checked');
      return !String(i.value || '').trim();
    })[0] || all[0];
  }
  /* Bring the field to fill in to the middle of the screen (clear of the sticky header) and put the cursor in it.
     Sections can still grow while the page scrolls past them (images, late layout), which moves the target, so once
     scrolling stops it is aimed again (up to three times); a wheel, touch or key from the visitor stops this. */
  function finish() {
    back = null;
    close();
    var f = firstEmpty(), target = f || document.getElementById(SITE.section) || form;
    var smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches, tries = 0, t = 0, over = false;
    function go() { target.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: f ? 'center' : 'start' }); }
    function placed() {
      var r = target.getBoundingClientRect();
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) return true;   // page end
      return f ? r.top >= 90 && r.bottom <= window.innerHeight - 30 : Math.abs(r.top) < 120;
    }
    function settle() {
      if (over) return;
      if (!placed() && tries < 3) { tries++; go(); t = setTimeout(settle, 700); }
      else end();
    }
    function onScroll() { clearTimeout(t); t = setTimeout(settle, 160); }
    function end() {
      if (over) return;
      over = true;
      clearTimeout(t);
      window.removeEventListener('scroll', onScroll);
      ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { window.removeEventListener(ev, end, true); });
      if (f) { try { f.focus({ preventScroll: true }); } catch (e) { /* old browser */ } }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { window.addEventListener(ev, end, { capture: true, passive: true }); });
    go();
    t = setTimeout(settle, 700);
  }
  function show() {
    if (shown || !live()) return;
    shown = true;
    if (!document.getElementById('lv-css')) {
      var s = document.createElement('style');
      s.id = 'lv-css';
      s.textContent = css;
      document.head.appendChild(s);
    }
    var nameIn = form.querySelector('[name="name"]');
    var first = nameIn ? (nameIn.value.trim().split(/\s+/)[0] || '') : '';
    back = document.activeElement;
    modal = document.createElement('div');
    modal.className = 'lv-wrap';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'lv-h');
    modal.innerHTML = '<div class="lv-card"><button class="lv-x" type="button" aria-label="Close">&times;</button>'
      + '<div class="lv-top"><div class="lv-ic" aria-hidden="true">&#9992;&#xFE0F;</div><h2 id="lv-h"></h2><p></p></div>'
      + '<div class="lv-body"><ul class="lv-list"></ul>'
      + '<button class="lv-go" type="button">Finish my enquiry</button><button class="lv-no" type="button">No thanks, I’ll leave</button></div></div>';
    modal.querySelector('#lv-h').textContent = first ? ('Wait, ' + first + '! Are you sure you want to go?') : 'Wait! Are you sure you want to go?';
    modal.querySelector('.lv-top p').textContent = SITE.lead;
    var ul = modal.querySelector('.lv-list');
    SITE.points.forEach(function (p) { var li = document.createElement('li'); li.textContent = p; ul.appendChild(li); });
    modal.addEventListener('click', function (e) { if (e.target === modal) close(); });
    modal.querySelector('.lv-x').addEventListener('click', close);
    modal.querySelector('.lv-no').addEventListener('click', close);
    modal.querySelector('.lv-go').addEventListener('click', finish);
    document.body.appendChild(modal);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (modal) modal.classList.add('on'); }); });
    try { modal.querySelector('.lv-go').focus({ preventScroll: true }); } catch (e) { /* old browser */ }
  }
  // exit intent: the pointer leaves the page through the top edge
  document.addEventListener('mouseout', function (e) { if (!e.relatedTarget && e.clientY <= 0) show(); });
  // on phones there is no pointer to watch: show it when the visitor switches away and comes back
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && matchMedia('(pointer:coarse)').matches) show();
  });
})();
