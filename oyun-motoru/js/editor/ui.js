/*
 * Arayüz parçaları: öğe kurucu, simgeler, sürükleme, açılır menü ve seçici, bildirim,
 * iletişim kutusu, form alanları. Editörün geri kalanı yalnızca bunları kullanır.
 */
OM.editor('ui', function (OM) {
  'use strict';
  const { clamp, num: toNum } = OM.util;

  /* ---------- simgeler (24x24, çizgi) ---------- */
  const ICONS = {
    // davranışlar
    run: '<circle cx="14.500" cy="4.500" r="2"/><path d="M13 8.500L9 12l3 3-1 6M13 8.500l2.500 3H19M9 12l-2.500 3H3M12 15l4 2v4"/>',
    move: '<path d="M12 3v18M3 12h18M9.500 5.500L12 3l2.500 2.500M9.500 18.500L12 21l2.500-2.500M5.500 9.500L3 12l2.500 2.500M18.500 9.500L21 12l-2.500 2.500"/>',
    rocket: '<path d="M12 3c4 2.500 5 7 4 12H8C7 10 8 5.500 12 3zM8 12l-3 3.500V19l4-2M16 12l3 3.500V19l-4-2M12 18v3"/><circle cx="12" cy="9.500" r="1.500"/>',
    pointer: '<path d="M6 3.500l12.500 8.500-5.600 1.200L15.500 19l-2.600 1.200-2.700-6L6 17.500z"/>',
    wing: '<path d="M3 6c6-.5 9.500 1 12 4 2 2.500 3.500 5 6 5-3 2.500-7 3-10.500 1.500C6.500 14.500 4 11 3 6zM8 11.500l3 2.500M11.500 9.500l3.500 4"/>',
    hand: '<path d="M8 12.500V6a1.500 1.500 0 013 0v5M11 11V4.500a1.500 1.500 0 013 0V11M14 11V6a1.500 1.500 0 013 0v8c0 4.500-2 7-5.500 7C8 21 6.500 19 5 15.500l-1.300-3a1.500 1.500 0 012.700-1.200L8 14"/>',
    sling: '<path d="M12 21v-7M12 14c-4 0-5.500-3-5.500-9M12 14c4 0 5.500-3 5.500-9M6.500 7.500c3 3 8 3 11 0"/>',
    patrol: '<path d="M3 8h15M15 5l3 3-3 3M21 16H6M9 13l-3 3 3 3"/>',
    chase: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
    oscillate: '<circle cx="4.500" cy="12" r="2"/><circle cx="19.500" cy="12" r="2"/><path d="M8.500 12h7M10.500 9.500L8 12l2.500 2.500M13.500 9.500L16 12l-2.500 2.500"/>',
    arrow: '<path d="M3 12h17M14 6l6 6-6 6"/>',
    ball: '<circle cx="15" cy="5.500" r="2.500"/><path d="M3 20l3.500-6 3.500 6 5-9.500L20 20"/>',
    wander: '<path d="M3 16c3-6 5 3 8-2s2-9 5-8 1 7 5 7M18.500 10.500L21 13l-2.500 2.500"/>',
    spin: '<path d="M20 12a8 8 0 11-2.600-5.900M20 3v4.500h-4.500"/>',
    collect: '<circle cx="10.500" cy="13.500" r="7"/><path d="M10.500 10.500v6M7.500 13.500h6M19 2.500v5M16.500 5h5"/>',
    hazard: '<path d="M12 3.500L2.500 20h19zM12 10v4.500M12 17.300v.1"/>',
    health: '<path d="M12 20S3.500 15 3.500 9A4.500 4.500 0 0112 7a4.500 4.500 0 018.500 2c0 6-8.500 11-8.500 11z"/>',
    break: '<path d="M4 4h8l-2 5 3.500 2.500L10 15l1 5H4zM16 4h4v16h-5l.5-4L19 12l-4-3z"/>',
    spring: '<path d="M5 4h14M7 7.500l10 3-10 3 10 3M5 20h14"/>',
    goal: '<path d="M5 21V4h14v9H5M9.700 4v9M14.300 4v9M5 8.500h14"/>',
    flag: '<path d="M6 21V4l12 4.500L6 13"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3M12 15v2"/>',
    portal: '<ellipse cx="12" cy="12" rx="6" ry="9"/><ellipse cx="12" cy="12" rx="2.200" ry="4.500"/>',
    talk: '<path d="M4 5h16v11h-9l-5 4v-4H4zM8 9.500h8M8 12.500h5"/>',
    power: '<path d="M13 3L5 13.500h6L10 21l8.500-10.500H12z"/>',
    crumble: '<path d="M3 7h18M5 7v4.500h5V7M14 7v5.500h5V7M8 15.500L7 19M12 14v6.500M16 16.500l1 3.500"/>',
    shoot: '<circle cx="12" cy="12" r="6.500"/><path d="M12 2.500V8M12 16v5.500M2.500 12H8M16 12h5.500"/>',
    spawner: '<path d="M4 10h9v10H4zM12 11l8-7.500M15 3.500h5V9M13 16h7M17.500 13.500L20 16l-2.500 2.500"/>',
    timer: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.700 1.800M9.500 2.500h5"/>',
    camera: '<rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11l6-3.500v9L15 13"/>',
    bounds: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.500"/>',
    water: '<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0"/>',
    ladder: '<path d="M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10"/>',
    bob: '<circle cx="12" cy="12" r="2.500"/><path d="M12 7V3M9.500 5.500L12 3l2.500 2.500M12 17v4M9.500 18.500L12 21l2.500-2.500"/>',
    depth: '<path d="M2.500 19l7-11.500 4 6.500M10.500 19l5.500-7.500 5.500 7.500zM2.500 19h19"/>',
    button: '<rect x="3" y="7.500" width="18" height="9" rx="3"/><path d="M8 12h8"/>',
    // arayüz
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/>', redo: '<path d="M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3"/>',
    play: '<path d="M7 4.500l12.500 7.500L7 19.500z" fill="currentColor"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>', restart: '<path d="M4 12a8 8 0 102.600-5.900M4 3v4.500h4.500"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.500l5 5L19.500 7"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5.500M14 11v5.500"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    paste: '<path d="M9 5H6v16h12V5h-3M9 3h6v4H9z"/>', front: '<rect x="4" y="4" width="11" height="11" rx="2" fill="currentColor"/><path d="M18.500 9.500V18.500H9.500"/>', back: '<path d="M4 14.500V4h10.500"/><rect x="9" y="9" width="11" height="11" rx="2"/>',
    flip: '<path d="M12 3v18M9 7L3 17h6zM15 7l6 10h-6z"/>', unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 017.700-1.500"/>',
    eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>', eyeoff: '<path d="M4 4l16 16M9.500 6a9.500 9.500 0 012.500-.3c6 0 9.500 6.300 9.500 6.300a17 17 0 01-3 3.700M6.500 7.700A16.500 16.500 0 002.500 12s3.500 6.500 9.500 6.500a9.500 9.500 0 004.300-1"/>',
    sound: '<path d="M4 10v4h4l5 4V6l-5 4zM17 9a4 4 0 010 6M19.500 6.500a8 8 0 010 11"/>', mute: '<path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4"/>', music: '<path d="M9 18V5l11-2v13"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', search: '<circle cx="10.500" cy="10.500" r="6"/><path d="M15 15l5.500 5.500"/>', layers: '<path d="M12 3l9 5-9 5-9-5zM3.500 12.500L12 17l8.500-4.500M3.500 16.500L12 21l8.500-4.500"/>',
    grid: '<path d="M4 4h16v16H4zM4 9.300h16M4 14.700h16M9.300 4v16M14.700 4v16"/>', magnet: '<path d="M5 4h4.500v8.500a2.500 2.500 0 005 0V4H19v8.500a7 7 0 01-14 0zM5 8h4.500M14.500 8H19"/>', fit: '<path d="M8 4H4v4M16 4h4v4M8 20H4v-4M16 20h4v-4"/><rect x="8.500" y="9.500" width="7" height="5" rx="1"/>',
    download: '<path d="M12 4v11M7 10.500l5 5 5-5M4 20h16"/>', upload: '<path d="M12 16V5M7 9.500l5-5 5 5M4 20h16"/>', folder: '<path d="M3 6h6l2 2.500h10V19H3z"/>', file: '<path d="M6 3h8l4 4v14H6zM14 3v4h4"/>', home: '<path d="M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-5h4v5"/>',
    down: '<path d="M6 9l6 6 6-6"/>', up: '<path d="M6 15l6-6 6 6"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', dots: '<circle cx="5" cy="12" r="1.500" fill="currentColor"/><circle cx="12" cy="12" r="1.500" fill="currentColor"/><circle cx="19" cy="12" r="1.500" fill="currentColor"/>',
    edit: '<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19zM13.500 7l3.500 3.500"/>', image: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.500" cy="10" r="1.700"/><path d="M4 18l5.500-5 3.500 3 3-2.500 4.500 4"/>',
    rules: '<path d="M4 5h9v5H4zM4 10h14v4.500H4zM4 14.500h11V19H4z"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 113.500 2.300c-.7.300-1 .900-1 1.700M12 16.700v.1"/>',
    parts: '<rect x="4" y="4" width="7" height="7" rx="1.500"/><rect x="13" y="13" width="7" height="7" rx="1.500"/><rect x="4" y="13" width="7" height="7" rx="1.500"/><path d="M16.500 4v7M13 7.500h7"/>',
    split: '<rect x="3" y="8" width="8" height="8" rx="1.500"/><rect x="15" y="3" width="6" height="6" rx="1.500"/><rect x="15" y="15" width="6" height="6" rx="1.500"/><path d="M11 10.500l4-3M11 13.500l4 3"/>', scenes: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.500h4M3 14.500h4M17 9.500h4M17 14.500h4"/>',
    text: '<path d="M5 7V4.500h14V7M12 4.500v15M9 19.500h6"/>', drag: '<path d="M9 5v.1M15 5v.1M9 12v.1M15 12v.1M9 19v.1M15 19v.1" stroke-width="3"/>', star: '<path d="M12 3.500l2.600 5.500 6 .800-4.400 4.200 1.100 6L12 17l-5.300 3 1.100-6-4.400-4.200 6-.800z"/>', shapes: '<rect x="3.500" y="3.500" width="17" height="17" rx="2" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="4"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 2.500 3 4 3s3-1 4-3M9 9.500v.1M15 9.500v.1"/>', blank: '',
    'a-l': '<path d="M4 4v16M7.500 7h12v3.500h-12zM7.500 13.500h7V17h-7z"/>', 'a-cx': '<path d="M12 3.500v3.500M12 10.500v3M12 17v3.500M5.500 7h13v3.500h-13zM8 13.500h8V17H8z"/>', 'a-r': '<path d="M20 4v16M4.500 7h12v3.500h-12zM9.500 13.500h7V17h-7z"/>',
    'a-t': '<path d="M4 4h16M7 7.500h3.500v12H7zM13.500 7.500H17v7h-3.500z"/>', 'a-cy': '<path d="M3.500 12H7M10.500 12h3M17 12h3.500M7 5.500h3.500v13H7zM13.500 8H17v8h-3.500z"/>', 'a-b': '<path d="M4 20h16M7 4.500h3.500v12H7zM13.500 9.500H17v7h-3.500z"/>',
    'a-dx': '<path d="M4 4v16M20 4v16M10 7.500h4v9h-4z"/>', 'a-dy': '<path d="M4 4h16M4 20h16M7.500 10v4h9v-4z"/>',
    share: '<path d="M12 15V4M8 7.500L12 3.500l4 4M5 12v8h14v-8"/>', key: '<circle cx="8" cy="15.500" r="4"/><path d="M11 12.500L20 4M16 8l3 3"/>', wand: '<path d="M4 20L14.500 9.500M17 3v4M15 5h4M19 11v3M17.500 12.500h3M9 3.500v3M7.500 5h3"/>',
  };
  const icon = (id, cls) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ico' + (cls ? ' ' + cls : ''));
    s.innerHTML = ICONS[id] ?? ICONS.star;
    return s;
  };

  /* ---------- öğe kurucu ---------- */
  const h = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'style') for (const s in v) n.style.setProperty(s, v[s]);
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (typeof v !== 'string' && k in n) n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
    return n;
  };
  /** Simgeli düğme. label ekran okuyucuya ve ipucuna gider. */
  const tool = (ic, label, fn, o = {}) => h('button', { type: 'button', class: 'tool ' + (o.class || ''), title: o.key ? `${label} (${o.key})` : label, 'aria-label': label, 'aria-pressed': o.on === undefined ? undefined : String(!!o.on), disabled: o.disabled, onclick: fn }, icon(ic), o.text);
  const btn = (label, fn, o = {}) => h('button', { type: 'button', class: 'btn ' + (o.class || ''), disabled: o.disabled, onclick: fn }, o.icon ? icon(o.icon) : null, h('span', null, label));

  /* ---------- sürükleme ---------- */
  let active = null;
  if (typeof document !== 'undefined') {
    // Basılı tutarak başlayan sürükleme sırasında sayfa kaymasın, uzun basma menüsü açılmasın.
    document.addEventListener('touchmove', (e) => { if (active && active.on && e.cancelable) e.preventDefault(); }, { passive: false });
    window.addEventListener('contextmenu', (e) => { if (active && active.touch) e.preventDefault(); }, true);
  }
  const cancelDrag = () => { if (active) active.cancel(); };
  /**
   * pointerdown olayından bir sürükleme başlatır. o: start(e) → false dönerse başlamaz,
   * move(x, y, e), drop(x, y, e), cancel(), end(), far (eşik), cursor.
   * hold: parmakla bu kadar ms basılı tutmak da başlatır; kaydırılabilen listeler için.
   * Sürüklemeye dönüşmeyen basış, olağan "click" olayıyla gelir.
   */
  const drag = (e, o) => {
    if (e.button > 0 || active) return;
    const id = e.pointerId, x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === 'touch', far = o.far ?? (touch ? 9 : 4);
    let on = false, x = x0, y = y0, timer = 0;
    const root = document.documentElement;
    const end = (how, ev) => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop); window.removeEventListener('keydown', key, true);
      active = null; root.classList.remove('is-dragging'); root.style.removeProperty('--drag-cursor');
      if (!on) return;
      if (how === 'drop') {
        const kill = (c) => { c.stopPropagation(); c.preventDefault(); };
        window.addEventListener('click', kill, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', kill, true), 0);
        if (o.drop) o.drop(x, y, ev);
      } else if (o.cancel) o.cancel();
      if (o.end) o.end();
    };
    const go = (ev) => {
      if (o.start && o.start(ev) === false) { end('cancel'); return false; }
      clearTimeout(timer); on = active.on = true; root.classList.add('is-dragging'); if (o.cursor) root.style.setProperty('--drag-cursor', o.cursor);
      return true;
    };
    const move = (ev) => {
      if (ev.pointerId !== id) return;
      x = ev.clientX; y = ev.clientY;
      if (!on && (Math.hypot(x - x0, y - y0) < far || !go(ev))) return;
      if (o.move) o.move(x, y, ev);
    };
    const up = (ev) => { if (ev.pointerId === id) end('drop', ev); };
    const stop = (ev) => { if (ev.pointerId === id) end('cancel', ev); };
    const key = (ev) => { if (ev.key === 'Escape' && on) { ev.preventDefault(); ev.stopPropagation(); end('cancel', ev); } };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop); window.addEventListener('keydown', key, true);
    active = { on: false, touch, cancel: () => end('cancel') };
    if (touch && o.hold) timer = setTimeout(() => { if (!on && go(e)) { if (navigator.vibrate) navigator.vibrate(10); if (o.move) o.move(x, y, e); } }, o.hold);
  };
  /** İmleci izleyen, sayfanın en üstünde duran öğe. */
  const ghost = (el, dx = 0, dy = 0) => {
    const g = h('div', { class: 'ghost' }, el);
    document.body.append(g);
    return { el: g, move(x, y) { g.style.transform = `translate(${x + dx}px, ${y + dy}px)`; }, show(v) { g.style.visibility = v ? '' : 'hidden'; }, remove() { g.remove(); } };
  };

  /* ---------- açılır kutular ---------- */
  let open = null;
  const closePop = (refocus) => { if (!open) return; const p = open; open = null; p.el.remove(); p.off(); if (p.onclose) p.onclose(); if (refocus && p.anchor && p.anchor.isConnected && p.anchor.focus) p.anchor.focus({ preventScroll: true }); };
  /** anchor: öğe ya da { x, y }. Kutuyu görünür alana sığdırır. */
  const pop = (anchor, body, o = {}) => {
    closePop();
    const isEl = anchor instanceof Element, host = (isEl && anchor.closest('dialog')) || document.body;
    const el = h('div', { class: 'pop ' + (o.class || '') }, body);
    host.append(el);
    const place = () => {
      const r = isEl ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0 };
      const vw = document.documentElement.clientWidth, vh = window.innerHeight, m = 8;
      if (o.match) el.style.minWidth = Math.min(r.width, vw - m * 2) + 'px';
      const w = el.offsetWidth, below = vh - r.bottom - m - 4, above = r.top - m - 4, need = Math.min(el.scrollHeight + 2, 460);
      const under = below >= need || below >= above;
      el.style.maxHeight = Math.min(under ? below : above, 460) + 'px';
      const hh = Math.min(need, under ? below : above);
      el.style.left = clamp(o.end ? r.right - w : r.left, m, Math.max(vw - w - m, m)) + 'px';
      el.style.top = (under ? r.bottom + 4 : r.top - 4 - Math.min(el.offsetHeight, hh)) + 'px';
    };
    place();
    const down = (e) => { if (!el.contains(e.target) && !(isEl && anchor.contains(e.target))) closePop(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closePop(true); } else if (e.key === 'Tab') closePop(true); };
    const away = (e) => { if (!el.contains(e.target)) closePop(); };
    window.addEventListener('pointerdown', down, true); window.addEventListener('keydown', key, true); window.addEventListener('resize', closePop); window.addEventListener('scroll', away, true);
    open = { el, anchor: isEl ? anchor : null, onclose: o.onclose, off() { window.removeEventListener('pointerdown', down, true); window.removeEventListener('keydown', key, true); window.removeEventListener('resize', closePop); window.removeEventListener('scroll', away, true); } };
    return { el, close: closePop, place };
  };
  /** Ok tuşlarıyla gezinme: seçilebilir öğeler arasında dolaştırır. */
  const roam = (box, sel, cols = 1) => {
    box.addEventListener('keydown', (e) => {
      const list = [...box.querySelectorAll(sel)].filter((n) => !n.disabled && n.offsetParent);
      const i = list.indexOf(document.activeElement), n = list.length;
      if (!n) return;
      const to = { ArrowDown: i + cols, ArrowUp: i < 0 ? n - 1 : i - cols, ArrowRight: cols > 1 ? i + 1 : NaN, ArrowLeft: cols > 1 ? i - 1 : NaN, Home: 0, End: n - 1 }[e.key];
      if (to === undefined || Number.isNaN(to)) return;
      if (e.target.tagName === 'INPUT' && (e.key === 'Home' || e.key === 'End')) return;
      e.preventDefault(); list[(to + n) % n].focus();
    });
  };

  /** items: { icon, label, key, fn, danger, disabled, on } ya da '-' */
  const menu = (anchor, items, o = {}) => {
    const box = h('div', { class: 'menu', role: 'menu' });
    for (const it of items) {
      if (!it) continue;
      if (it === '-') { box.append(h('div', { class: 'sep', role: 'separator' })); continue; }
      box.append(h('button', { type: 'button', role: 'menuitem', class: it.danger ? 'danger' : '', disabled: it.disabled, onclick: () => { closePop(true); it.fn(); } },
        icon(it.on === undefined ? it.icon : it.on ? 'check' : it.icon || 'blank'), h('span', null, it.label), it.key ? h('kbd', null, it.key) : null));
    }
    roam(box, 'button');
    const p = pop(anchor, box, o), first = box.querySelector('button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
    return p;
  };

  /**
   * Seçici: listeden bir değer seçtirir. groups: [{ label, options: [{ value, label, thumb(), icon, color, note }] }]
   * grid → küçük resimli ızgara. footer: [{ icon, label, fn }]
   */
  const chooser = (anchor, o) => {
    const box = h('div', { class: 'chooser' + (o.grid ? ' is-grid' : ''), role: 'listbox', 'aria-label': o.label || 'Seçenekler' });
    const total = o.groups.reduce((n, g) => n + g.options.length, 0), rows = [];
    let find = null;
    if (total > 14 || o.search) {
      find = h('input', { type: 'search', class: 'in find', placeholder: 'Ara', 'aria-label': 'Ara', autocomplete: 'off', spellcheck: false });
      box.append(find);
      find.addEventListener('input', () => {
        const q = find.value.trim().toLocaleLowerCase('tr');
        for (const [n, text] of rows) n.hidden = !!q && !text.includes(q);
        for (const g of box.querySelectorAll('.grp')) g.hidden = ![...g.querySelectorAll('.opt')].some((n) => !n.hidden);
      });
      find.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const n = rows.find(([r]) => !r.hidden); if (n) n[0].click(); } });
    }
    for (const g of o.groups) {
      if (!g.options.length) continue;
      const list = h('div', { class: 'opts' });
      for (const q of g.options) {
        const n = h('button', { type: 'button', role: 'option', class: 'opt', 'aria-selected': String(q.value === o.value), title: q.note, onclick: () => { closePop(true); o.pick(q.value); } },
          q.thumb ? h('span', { class: 'th' }, q.thumb()) : q.color ? h('span', { class: 'dot', style: { background: q.color } }) : q.icon ? icon(q.icon) : null, h('span', null, q.label));
        rows.push([n, (q.label + ' ' + (g.label || '')).toLocaleLowerCase('tr')]);
        list.append(n);
      }
      box.append(h('div', { class: 'grp' }, g.label ? h('div', { class: 'cap' }, g.label) : null, list));
    }
    if (o.footer) box.append(h('div', { class: 'foot' }, o.footer.map((f) => h('button', { type: 'button', class: 'opt', onclick: () => { closePop(true); f.fn(); } }, icon(f.icon), h('span', null, f.label)))));
    roam(box, '.opt', o.grid ? 4 : 1);
    const p = pop(anchor, box, { match: true, onclose: o.onclose, class: o.grid ? 'wide' : '' });
    const now = box.querySelector('[aria-selected="true"]');
    if (now) now.scrollIntoView({ block: 'nearest' });
    // Dokunmatikte arama kutusuna odaklanmak klavyeyi açıp listeyi örter.
    (find && matchMedia('(pointer: fine)').matches ? find : now || box.querySelector('.opt') || box).focus({ preventScroll: true });
    return p;
  };

  /* ---------- ortak panel parçaları ---------- */
  /** Çok sık gelen olayları tek kareye toplar. */
  const lazy = (fn) => { let q = 0; return () => { if (!q) q = requestAnimationFrame(() => { q = 0; fn(); }); }; };
  /** Küçük resim, görünür alana yaklaşınca çizilir. */
  const eyes = new Map();
  const see = (root, el, make) => {
    let io = eyes.get(root);
    if (!io) { io = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { io.unobserve(e.target); e.target.replaceChildren(e.target.make()); } }, { root, rootMargin: '240px' }); eyes.set(root, io); }
    el.make = make; io.observe(el);
    return el;
  };
  /**
   * Bölüm rayı ve kaydırılan raf. secs: [{ id, label, mark: öğe, el }]. Raya basınca o bölüme
   * gidilir; raf kaydıkça ray izler. Telefonda raf yana kayar, davranış aynıdır.
   */
  const railed = (cls, secs, head) => {
    const shelf = h('div', { class: 'shelf' }, secs.map((s) => s.el)), marks = secs.map((s) => h('button', { type: 'button', class: 'mark', title: s.label, 'data-mark': s.id, onclick: () => go(s) }, s.mark, h('span', null, s.label))), rail = h('div', { class: 'rail' }, marks);
    let hold = 0;
    const light = (n) => marks.forEach((m, i) => {
      if (i !== n) { m.removeAttribute('aria-current'); return; }
      if (m.hasAttribute('aria-current')) return;
      m.setAttribute('aria-current', 'true');
      if (m.offsetTop < rail.scrollTop || m.offsetTop + m.offsetHeight > rail.scrollTop + rail.clientHeight) rail.scrollTop = m.offsetTop - 20;
      if (m.offsetLeft < rail.scrollLeft || m.offsetLeft + m.offsetWidth > rail.scrollLeft + rail.clientWidth) rail.scrollLeft = m.offsetLeft - 40;
    });
    const flat = () => document.documentElement.dataset.mode === 'small' && cls === 'parts';
    const go = (s) => { hold = performance.now() + 250; if (flat()) shelf.scrollLeft = s.el.offsetLeft - 6; else shelf.scrollTop = s.el.offsetTop - 2; light(secs.indexOf(s)); };
    shelf.addEventListener('scroll', lazy(() => {
      if (performance.now() < hold) return;
      const side = flat(), at = side ? shelf.scrollLeft + 24 : shelf.scrollTop + 24;
      let n = 0;
      secs.forEach((s, i) => { if (!s.el.hidden && (side ? s.el.offsetLeft : s.el.offsetTop) <= at) n = i; });
      light(n);
    }), { passive: true });
    light(0);
    return { el: h('div', { class: 'panel railed ' + cls }, head, h('div', { class: 'two' }, rail, shelf)), shelf, rail, marks, go: (id) => { const s = secs.find((x) => x.id === id); if (s) go(s); } };
  };

  /* ---------- bildirim ---------- */
  let shelf = null;
  /** o: { action, fn, time, kind: 'warn' } */
  const toast = (text, o = {}) => {
    if (!shelf) shelf = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    // Açık pencere varsa onun içinde (yoksa perdenin altında kalır), yoksa sahnenin altında: düğmeleri örtmesin.
    const host = document.querySelector('dialog[open]') || document.querySelector('.mid') || document.body;
    if (shelf.parentNode !== host) host.append(shelf);
    for (const old of [...shelf.children]) if (old.dataset.text === text || shelf.children.length > 1) old.remove();
    const n = h('div', { class: 'toast ' + (o.kind || ''), 'data-text': text }, h('span', null, text));
    const bye = () => { n.classList.add('out'); setTimeout(() => n.remove(), 180); };
    if (o.action) n.append(h('button', { type: 'button', onclick: () => { n.remove(); o.fn(); } }, o.action));
    n.append(h('button', { type: 'button', class: 'x', 'aria-label': 'Kapat', onclick: bye }, icon('close')));
    shelf.append(n);
    setTimeout(bye, o.time || (o.action ? 9000 : 4200));
    return n;
  };

  /* ---------- iletişim kutusu ---------- */
  /** o: { title, class, onclose, actions: [düğmeler] } → { el, close } */
  const dialog = (body, o = {}) => {
    closePop();
    const el = h('dialog', { class: 'dlg ' + (o.class || ''), 'aria-label': o.title });
    const close = () => { if (el.open) el.close(); };
    el.append(...[o.title && !o.bare ? h('header', null, h('h2', null, o.title), tool('close', 'Kapat', close)) : null, h('div', { class: 'body', tabIndex: -1 }, body), o.actions ? h('footer', null, o.actions) : null].filter(Boolean));
    el.addEventListener('close', () => { if (shelf && el.contains(shelf)) (document.querySelector('.mid') || document.body).append(shelf); el.remove(); if (o.onclose) o.onclose(); });
    el.addEventListener('pointerdown', (e) => { if (e.target === el && !o.stay) close(); });
    document.body.append(el); el.showModal(); el.querySelector('.body').focus({ preventScroll: true });   // odak ilk düğmeye değil içeriğe gelsin
    return { el, close };
  };
  /** Tek satırlık soru. Vazgeçilirse null döner. */
  const ask = (title, value = '', o = {}) => new Promise((done) => {
    let out = null;
    const inp = h('input', { type: 'text', class: 'in', maxlength: String(o.max || 60), 'aria-label': title, autocomplete: 'off', spellcheck: false });
    inp.value = value;
    const ok = () => { const v = inp.value.trim(); if (!v) return inp.focus(); out = v; d.close(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    const d = dialog([o.text ? h('p', null, o.text) : null, inp], { title, class: 'small', onclose: () => done(out), actions: [btn('Vazgeç', () => d.close()), btn(o.yes || 'Tamam', ok, { class: 'main' })] });
    inp.focus(); inp.select();
  });
  const confirm = (title, text, yes = 'Tamam', danger) => new Promise((done) => {
    let out = false;
    const d = dialog(h('p', null, text), { title, class: 'small', onclose: () => done(out), actions: [btn('Vazgeç', () => d.close()), btn(yes, () => { out = true; d.close(); }, { class: danger ? 'danger' : 'main' })] });
  });

  /* ---------- form alanları ---------- */
  const fmt = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? '' : String(Math.round(v * 100) / 100).replace('.', ','));
  const PALETTE = ['#e2412f', '#ff7a2f', '#ffc62e', '#a8cf38', '#22b06a', '#19a7a0', '#2fa8e1', '#2f7de1', '#8a5cf0', '#d65bb8', '#ff8fb0', '#8a5a3c', '#ffffff', '#c3ccd8', '#6f7f93', '#1a2838'];
  let serial = 0;

  /**
   * Form: kurduğu her alanı tanır; sync() değerleri belgeden yeniden okur. Yazılmakta
   * olan kutuya dokunmaz, böylece her değişiklikte panel baştan kurulmaz.
   */
  const form = () => {
    const syncs = [];
    const row = (label, ctl, o = {}) => {
      const id = 'f' + ++serial, target = o.focus || ctl;
      if (label && target.tagName !== 'DIV') target.id = id;
      const lab = label ? h(target.tagName === 'DIV' ? 'span' : 'label', { class: 'lab', for: target.tagName === 'DIV' ? undefined : id, title: o.hint }, label) : null;
      if (label && target.tagName === 'DIV') { lab.id = id; target.setAttribute('aria-labelledby', id); }
      return h('div', { class: 'row ' + (o.class || '') }, lab, ctl);
    };
    const F = {
      sync() { for (const f of syncs) f(); },
      onsync(f) { syncs.push(f); f(); },
      row,

      /** o: get, set(v), min, max, step, unit, hint */
      num(label, o) {
        const step = o.step || 1, inp = h('input', { type: 'text', class: 'in', inputmode: o.min >= 0 ? 'decimal' : 'text', autocomplete: 'off', spellcheck: false });
        const show = () => { if (document.activeElement !== inp || !inp.dataset.dirty) { const v = o.get(); inp.value = fmt(v); inp.placeholder = v === null ? 'karışık' : ''; } };
        const put = (v) => { v = clamp(Math.round(v * 1000) / 1000, o.min ?? -1e6, o.max ?? 1e6); if (v !== o.get()) o.set(v); delete inp.dataset.dirty; show(); };
        const take = () => { if (!inp.dataset.dirty) return; const s = inp.value.trim(); if (s === '' || !Number.isFinite(toNum(s, NaN))) { delete inp.dataset.dirty; show(); } else put(toNum(s)); };
        const bump = (k) => put(toNum(o.get()) + k * step);
        inp.addEventListener('input', () => { inp.dataset.dirty = '1'; });
        inp.addEventListener('change', take); inp.addEventListener('blur', take);
        inp.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { take(); inp.select(); } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); take(); bump((e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1)); }
        });
        inp.addEventListener('focus', () => inp.select());
        const hold = (k) => (e) => {
          if (e.button > 0) return;
          e.preventDefault(); take(); bump(k);
          let t = setTimeout(function again() { bump(k); t = setTimeout(again, 60); }, 420);
          const off = () => { clearTimeout(t); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); };
          window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
        };
        const box = h('span', { class: 'numbox' }, h('button', { type: 'button', tabIndex: -1, 'aria-label': 'Azalt', onpointerdown: hold(-1) }, icon('minus')), inp, h('button', { type: 'button', tabIndex: -1, 'aria-label': 'Artır', onpointerdown: hold(1) }, icon('plus')), o.unit ? h('span', { class: 'unit' }, o.unit) : null);
        const r = row(label, box, { focus: inp, hint: o.hint, class: o.class });
        const lab = r.querySelector('.lab');
        if (lab) {                                  // etiketi yana çekerek değeri değiştir
          lab.classList.add('scrub');
          lab.addEventListener('pointerdown', (e) => { const v0 = toNum(o.get()), sx = e.clientX; drag(e, { cursor: 'ew-resize', move: (x) => put(Math.round((v0 + Math.round((x - sx) / 5) * step) / step) * step) }); });
        }
        F.onsync(show);
        return r;
      },

      text(label, o) {
        const inp = h(o.area ? 'textarea' : 'input', { class: 'in', type: o.area ? undefined : 'text', rows: o.area ? 2 : undefined, maxlength: String(o.max || 400), placeholder: o.placeholder, autocomplete: 'off', spellcheck: false });
        inp.addEventListener('input', () => { if (!o.lazy) o.set(inp.value); });
        inp.addEventListener('change', () => { if (o.lazy) { const v = inp.value.trim(); if (v) o.set(v); inp.value = o.get(); } });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !o.area) inp.blur(); });
        F.onsync(() => { if (document.activeElement !== inp) inp.value = o.get() ?? ''; });
        return row(label, inp, { class: (o.area ? 'tall ' : '') + (o.class || ''), hint: o.hint });
      },

      check(label, o) {
        const inp = h('input', { type: 'checkbox', class: 'sw', onchange: () => o.set(inp.checked) });
        F.onsync(() => { inp.checked = !!o.get(); });
        return h('label', { class: 'row check', title: o.hint }, h('span', { class: 'lab' }, label), inp);
      },

      /** options: [[değer, etiket]] ya da () → gruplar (chooser). */
      pick(label, o) {
        const b = h('button', { type: 'button', class: 'in pickbtn', 'aria-haspopup': 'listbox' });
        const groups = () => (typeof o.options === 'function' ? o.options() : [{ options: o.options.map(([value, text, more]) => ({ value, label: text, ...more })) }]);
        b.addEventListener('click', () => chooser(b, { label, value: o.get(), groups: groups(), footer: o.footer && o.footer(), grid: o.grid, pick: (v) => { o.set(v); F.sync(); } }));
        F.onsync(() => {
          const v = o.get(), q = groups().flatMap((g) => g.options).find((x) => x.value === v);
          b.replaceChildren(...[q && q.thumb ? h('span', { class: 'th' }, q.thumb()) : q && q.icon ? icon(q.icon) : null, h('span', { class: q ? '' : 'none' }, q ? q.label : o.none || 'Seç'), icon('down', 'chev')].filter(Boolean));
        });
        return row(label, b, { hint: o.hint, class: o.class });
      },

      /** Birkaç seçenek yan yana. options: [[değer, etiket, ipucu]] */
      seg(label, o) {
        const box = h('div', { class: 'seg', role: 'group' }, o.options.map(([v, text, tip]) => h('button', { type: 'button', title: tip, 'data-v': String(v), onclick: () => { o.set(v); F.sync(); } }, text)));
        F.onsync(() => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(o.get()))); });
        return row(label, box, { hint: o.hint, class: o.class });
      },

      color(label, o) {
        const b = h('button', { type: 'button', class: 'swatch', 'aria-label': `${label}: renk seç` });
        b.addEventListener('click', () => palette(b, o.get(), (v) => { o.set(v); F.sync(); }, o.reset));
        F.onsync(() => { b.style.setProperty('--c', o.get() || o.base || '#888888'); });
        return row(label, b, { hint: o.hint });
      },
    };
    return F;
  };

  /** Renk seçici: hazır renkler + özel. reset: "kendi rengi" düğmesi. */
  const palette = (anchor, value, pick, reset) => {
    const custom = h('input', { type: 'color', 'aria-label': 'Özel renk', value: /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#ff7a2f', oninput: () => pick(custom.value) });
    const box = h('div', { class: 'palette' }, h('div', { class: 'dots' }, PALETTE.map((c) => h('button', { type: 'button', class: 'dot', style: { background: c }, 'aria-label': c, 'aria-pressed': String(c === value), onclick: () => { closePop(true); pick(c); } }))), h('label', { class: 'custom' }, custom, h('span', null, 'Başka renk')), reset ? h('button', { type: 'button', class: 'opt', onclick: () => { closePop(true); pick(''); } }, icon('restart'), h('span', null, reset)) : null);
    roam(box, 'button', 8);
    pop(anchor, box);
    box.querySelector('button').focus({ preventScroll: true });
  };

  /** Açılıp kapanan bölüm; durumu ad ile hatırlanır. */
  const folded = {};
  const section = (title, kids, o = {}) => {
    const key = o.key || title, d = h('details', { class: 'sec ' + (o.class || '') }, h('summary', null, o.icon ? icon(o.icon) : null, h('span', null, title), o.badge !== undefined ? h('b', { class: 'badge' }, String(o.badge)) : null, icon('down', 'chev')), h('div', { class: 'in-sec' }, kids));
    d.open = folded[key] !== undefined ? folded[key] : !o.closed;
    d.addEventListener('toggle', () => { folded[key] = d.open; });
    return d;
  };

  return { h, icon, ICONS, tool, btn, drag, cancelDrag, ghost, lazy, see, railed, pop, closePop, get popped() { return !!open; }, get dragging() { return !!active; }, roam, menu, chooser, toast, dialog, ask, confirm, form, palette, section, fmt, PALETTE };
});
