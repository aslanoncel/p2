/*
 * Sahne: kesim matının üstündeki çalışma alanı. Parçalar buraya bırakılır; seçilir,
 * taşınır, uzatılır, döndürülür. Çizimi oyunla aynı işlevler yapar (look, backgrounds).
 *
 * Koordinatlar: "dünya" sahnenin birimi, "görünüm" tuvalin CSS pikseli.
 */
OM.editor('stage', function (OM) {
  'use strict';
  const { clamp, TAU, DEG } = OM.util;
  const { ui, doc, refs, actions } = OM;
  const { h, tool, drag } = ui;
  const { rr } = OM.art.brush;
  const ACCENT = '#ff4f2e', GUIDE = '#ff2f92', SUN = '#ffc933';

  let root, cv, ctx, quick, note, W = 0, H = 0, dpr = 1, queued = false, seen = false;
  const view = { x: 0, y: 0, k: 1 }, views = new Map(), opt = { snap: true, grid: false };
  let lines = [], marquee = null, preview = null, target = null, mat = {}, held = false, moving = false;

  const has = (t, id) => t && t.behaviors.find((b) => b.id === id && b.on !== false);
  const toWorld = (px, py) => [px / view.k + view.x, py / view.k + view.y];
  const toView = (x, y) => [(x - view.x) * view.k, (y - view.y) * view.k];
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const redraw = () => { if (!queued && cv) { queued = true; requestAnimationFrame(render); } };

  /** Oyun açılınca kameranın gösterdiği alan. Arayüz parçaları buna göre durur. */
  const frame = () => {
    const s = doc.scene, { w, h: hh } = doc.p.screen, hero = s.items.find((i) => has(doc.typeOf(i), 'camera'));
    const cx = hero ? clamp(hero.x, w / 2, Math.max(s.world.w - w / 2, w / 2)) : w / 2, cy = hero ? clamp(hero.y - hh * 0.06, hh / 2, Math.max(s.world.h - hh / 2, hh / 2)) : hh / 2;
    return { x: Math.round(cx - w / 2), y: Math.round(cy - hh / 2), w, h: hh };
  };
  const at = (it, F = frame()) => (doc.typeOf(it).hud ? [it.x + F.x, it.y + F.y] : [it.x, it.y]);
  const sizeOf = (it) => { const t = doc.typeOf(it); return [it.w || t.w, it.h || t.h]; };
  /** Dönmüş kopyanın eksenlere paralel kutusu. */
  const boxOf = (it, F) => {
    const [w, hh] = sizeOf(it), [x, y] = at(it, F), a = (it.rot || 0) * DEG, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const hw = (w * c + hh * s) / 2, hv = (w * s + hh * c) / 2;
    return { l: x - hw, r: x + hw, t: y - hv, b: y + hv };
  };
  const union = (list) => list.reduce((m, b) => ({ l: Math.min(m.l, b.l), r: Math.max(m.r, b.r), t: Math.min(m.t, b.t), b: Math.max(m.b, b.b) }));
  const inside = (it, x, y, pad = 0, F) => {
    const [w, hh] = sizeOf(it), [cx, cy] = at(it, F), a = -(it.rot || 0) * DEG, dx = x - cx, dy = y - cy, c = Math.cos(a), s = Math.sin(a);
    const need = Math.max(pad, 7 / view.k - Math.min(w, hh) / 2, 0);
    return Math.abs(dx * c - dy * s) <= w / 2 + need && Math.abs(dx * s + dy * c) <= hh / 2 + need;
  };
  /** Üstteki kopya. Arayüz parçaları oyunda en önde çizildiği için önce onlara bakılır. */
  const hit = (x, y, skipHud) => {
    const F = frame(), list = doc.scene.items, usable = (i) => !i.lock && inside(i, x, y, 0, F);
    for (const hud of skipHud ? [false] : [true, false]) for (let n = list.length - 1; n >= 0; n--) if (!!doc.typeOf(list[n]).hud === hud && usable(list[n])) return list[n];
    return null;
  };

  /* ================= görünüm ================= */
  const keep = () => {                    // dünya bütünüyle gözden kaybolmasın
    const { w, h: hh } = doc.scene.world, m = 90 / view.k;
    view.x = clamp(view.x, m - W / view.k, w - m); view.y = clamp(view.y, m - H / view.k, hh - m);
  };
  const zoomAt = (px, py, k) => { const [x, y] = toWorld(px, py); view.k = clamp(k, 0.06, 6); view.x = x - px / view.k; view.y = y - py / view.k; keep(); redraw(); label(); };
  const label = () => { if (note) note.textContent = `%${Math.round(view.k * 100)}`; };
  /** what: 'world' bütün sahne, 'start' açılış ekranı, 'sel' seçim */
  const fit = (what = 'start') => {
    if (!W || !H) return;
    const F = frame(), { w, h: hh } = doc.scene.world, list = doc.picked(), close = what === 'start' && W < 520 && doc.scene.items.length > 0, m = close ? 14 : W < 520 ? 26 : 34;
    const b = what === 'sel' && list.length ? union(list.map((i) => boxOf(i, F))) : what === 'world' ? { l: 0, t: 0, r: w, b: hh } : { l: F.x, t: Math.min(F.y, Math.max(hh - F.h * 1.4, 0)), r: F.x + F.w, b: Math.max(F.y + F.h, Math.min(hh, F.y + F.h)) };
    const bw = Math.max(b.r - b.l, 60), bh = Math.max(b.b - b.t, 60);
    // Dar ekranda açılış ekranının tamamını sığdırmak parçaları minicik yapar; yüksekliğe göre sığdır.
    const kw = (W - m * 2) / bw, kh = (H - m * 2) / bh;
    view.k = clamp(close ? Math.min(kh, kw * 1.7) : Math.min(kw, kh), 0.06, what === 'sel' ? 2.5 : 1.6);
    view.x = close && bw * view.k > W - m * 2 ? b.l - m / view.k : (b.l + b.r) / 2 - W / view.k / 2;
    view.y = (b.t + b.b) / 2 - H / view.k / 2;
    label(); redraw();
  };
  const resize = () => {
    const r = root.getBoundingClientRect(), w = Math.round(r.width), hh = Math.round(r.height);
    if (!w || !hh || (w === W && hh === H && dpr === Math.min(window.devicePixelRatio || 1, 2.5))) return;
    const [cx, cy] = toWorld(W / 2, H / 2);
    W = w; H = hh; dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    if (!seen) { seen = true; fit(); } else { view.x = cx - W / view.k / 2; view.y = cy - H / view.k / 2; keep(); }
    render();
  };

  /* ================= hizalama ================= */
  const rails = (skip, hud) => {
    const F = frame(), { w, h: hh } = doc.scene.world, xs = [], ys = [], [vx, vy] = toWorld(0, 0), [vr, vb] = toWorld(W, H);
    for (const it of doc.scene.items) {
      if (skip.has(it.id) || !!doc.typeOf(it).hud !== hud) continue;
      const b = boxOf(it, F);
      if (b.r < vx || b.l > vr || b.b < vy || b.t > vb) continue;
      xs.push([b.l, b], [b.r, b], [(b.l + b.r) / 2, b]); ys.push([b.t, b], [b.b, b], [(b.t + b.b) / 2, b]);
    }
    const R = hud ? { l: F.x, t: F.y, r: F.x + F.w, b: F.y + F.h } : { l: 0, t: 0, r: w, b: hh }, m = hud ? 14 : 0;
    xs.push([R.l, R], [R.r, R], [(R.l + R.r) / 2, R]); ys.push([R.t, R], [R.b, R], [(R.t + R.b) / 2, R]);
    if (m) { xs.push([R.l + m, R], [R.r - m, R]); ys.push([R.t + m, R], [R.b - m, R]); }
    return { xs, ys };
  };
  const near = (values, list, tol) => {
    let best = null;
    for (const v of values) for (const [to, b] of list) { const d = to - v; if (Math.abs(d) <= tol && (!best || Math.abs(d) < Math.abs(best.d) - 0.01)) best = { d, to, b }; }
    return best;
  };
  /** Taşınan kutuyu yakın kenarlara oturtur; kayma miktarını verir ve kılavuz çizgilerini kurar. */
  const snapBox = (b, R, free) => {
    lines = [];
    if (free) return [0, 0];
    if (opt.grid) return [Math.round(b.l / 20) * 20 - b.l, Math.round(b.t / 20) * 20 - b.t];
    if (!opt.snap) return [0, 0];
    const tol = 7 / view.k, X = near([b.l, b.r, (b.l + b.r) / 2], R.xs, tol), Y = near([b.t, b.b, (b.t + b.b) / 2], R.ys, tol), dx = X ? X.d : 0, dy = Y ? Y.d : 0;
    if (X) lines.push([X.to, Math.min(b.t + dy, X.b.t), X.to, Math.max(b.b + dy, X.b.b)]);
    if (Y) lines.push([Math.min(b.l + dx, Y.b.l), Y.to, Math.max(b.r + dx, Y.b.r), Y.to]);
    return [dx, dy];
  };

  /* ================= tutamaçlar ================= */
  const SIDES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  const corner = (it, hx, hy, F) => { const [w, hh] = sizeOf(it), [x, y] = at(it, F), a = (it.rot || 0) * DEG, c = Math.cos(a), s = Math.sin(a), dx = (hx * w) / 2, dy = (hy * hh) / 2; return [x + dx * c - dy * s, y + dx * s + dy * c]; };
  const turnPoint = (it, F) => { const [w, hh] = sizeOf(it), [x, y] = at(it, F), a = (it.rot || 0) * DEG, d = hh / 2 + 26 / view.k; return [x + Math.sin(a) * d, y - Math.cos(a) * d]; };
  /** Davranışın sahnede sürüklenebilen noktası (git gel'in ucu). */
  const farPoint = (it) => { const b = has(doc.typeOf(it), 'oscillate'); if (!b) return null; const p = OM.behaviors.resolve(b, it), [x, y] = at(it); return [x + p.dx, y + p.dy]; };
  const small = (it) => { const [w, hh] = sizeOf(it); return Math.min(w, hh) * view.k; };
  const handles = (it) => {
    const F = frame(), t = doc.typeOf(it), list = [], tiny = small(it) < (coarse.matches ? 66 : 30), text = t.kind === 'text';
    for (const [hx, hy] of SIDES) { if ((tiny || text) && !(hx && hy)) continue; list.push({ kind: 'size', hx, hy, at: corner(it, hx, hy, F) }); }
    if (!t.hud) list.push({ kind: 'turn', at: turnPoint(it, F) });
    const far = farPoint(it); if (far) list.unshift({ kind: 'far', at: far });
    return list;
  };
  /* Parmak ucu tutamaçtan büyüktür: nesnenin içine basmak hep taşımadır, tutamaç kenarda ve dışarıda tutulur. */
  const coarse = matchMedia('(pointer: coarse)');
  const within = (it, px, py) => {
    const F = frame(), [w, hh] = sizeOf(it), hud = doc.typeOf(it).hud, [cx, cy] = toView(it.x + (hud ? F.x : 0), it.y + (hud ? F.y : 0)), a = -(it.rot || 0) * DEG;
    const x = px - cx, y = py - cy, lx = x * Math.cos(a) - y * Math.sin(a), ly = x * Math.sin(a) + y * Math.cos(a), hw = (w * view.k) / 2, hv = (hh * view.k) / 2;
    return Math.min(hw - Math.abs(lx), hv - Math.abs(ly)) > clamp(Math.min(hw, hv) * 0.25, 3, 14);
  };
  const grab = (px, py, touch) => {
    const list = doc.picked();
    if (list.length === 1 && !list[0].lock && !(touch && within(list[0], px, py))) {
      let best = null, d = touch ? 24 : 10;
      for (const q of handles(list[0])) { const [x, y] = toView(...q.at), e = Math.hypot(x - px, y - py) - (q.kind === 'size' ? 0 : 3); if (e < d) { d = e; best = q; } }
      if (best) return { ...best, it: list[0] };
    }
    const { w, h: hh } = doc.scene.world, [r, my] = toView(w, hh / 2), [mx, b] = toView(w / 2, hh), pad = touch ? 14 : 4;
    const cy = clamp(my, 40, H - 40), cx = clamp(mx, 40, W - 40);
    if (px > r + 2 - pad && px < r + 22 + pad && Math.abs(py - cy) < 34 + pad) return { kind: 'world', ax: 1, ay: 0 };
    if (py > b + 2 - pad && py < b + 22 + pad && Math.abs(px - cx) < 34 + pad) return { kind: 'world', ax: 0, ay: 1 };
    return null;
  };
  const CURSOR = (q) => {
    if (q.kind === 'turn') return 'grab'; if (q.kind === 'far') return 'move'; if (q.kind === 'world') return q.ax ? 'ew-resize' : 'ns-resize';
    const a = ((Math.atan2(q.hy, q.hx) / DEG + (q.it.rot || 0)) % 180 + 180) % 180;
    return ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'][Math.round(a / 45) % 4];
  };

  /* ================= sürüklemeler ================= */
  let tip = '';
  const edgePan = (() => {                 // kenara yaklaşınca sahne kayar
    let raf = 0, px = 0, py = 0, fn = null;
    const go = () => {
      raf = 0;
      const push = (v, n) => (v < 34 ? (v - 34) / 34 : v > n - 34 ? (v - n + 34) / 34 : 0), dx = clamp(push(px, W), -1.4, 1.4), dy = clamp(push(py, H), -1.4, 1.4);
      if (!fn || (!dx && !dy)) return;
      const x = view.x, y = view.y; view.x += (dx * 11) / view.k; view.y += (dy * 11) / view.k; keep();
      if (view.x !== x || view.y !== y) { fn(); redraw(); raf = requestAnimationFrame(go); }
    };
    return { run(x, y, f) { px = x; py = y; fn = f; if (!raf) raf = requestAnimationFrame(go); }, stop() { fn = null; cancelAnimationFrame(raf); raf = 0; } };
  })();
  const finish = () => { lines = []; tip = ''; moving = false; edgePan.stop(); redraw(); };

  const pan = (e, tapped) => {
    const x0 = e.clientX, y0 = e.clientY, vx = view.x, vy = view.y;
    drag(e, { cursor: 'grabbing', move(x, y) { view.x = vx - (x - x0) / view.k; view.y = vy - (y - y0) / view.k; keep(); redraw(); } });
    if (tapped) doc.select([]);
  };

  const move = (e, it) => {
    const [px, py] = local(e), [wx, wy] = toWorld(px, py);
    let from, box0, R, F, last = null;
    const step = () => {
      const [x, y] = toWorld(...last.p), free = last.alt;
      let dx = x - wx, dy = y - wy;
      if (last.shift) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const [sx, sy] = snapBox({ l: box0.l + dx, r: box0.r + dx, t: box0.t + dy, b: box0.b + dy }, R, free);
      for (const [i, x1, y1] of from) { i.x = Math.round(x1 + dx + (last.shift && !dx ? 0 : sx)); i.y = Math.round(y1 + dy + (last.shift && !dy ? 0 : sy)); }
      const one = from.length === 1 ? from[0][0] : null; tip = one ? `${one.x}, ${one.y}` : '';
      doc.emit('live');
    };
    drag(e, {
      cursor: 'grabbing',
      start(ev) {
        if (!doc.sel.has(it.id)) doc.select(it.id);
        doc.begin(); moving = true;
        if (ev.altKey) doc.duplicate(0, 0);                 // Alt basılıyken sürüklemek kopyalar
        const list = doc.picked().filter((i) => !i.lock);
        F = frame(); from = list.map((i) => [i, i.x, i.y]); box0 = union(list.map((i) => boxOf(i, F))); R = rails(new Set(list.map((i) => i.id)), !!doc.typeOf(list[0]).hud);
      },
      move(x, y, ev) { const r = cv.getBoundingClientRect(); last = { p: [x - r.left, y - r.top], alt: ev.ctrlKey || ev.metaKey, shift: ev.shiftKey }; step(); edgePan.run(...last.p, step); },
      drop() {
        const x = from[0][0].x - from[0][1], y = from[0][0].y - from[0][2]; if (x || y) lastMove = [x, y];
        doc.commit();
      },
      cancel: doc.cancel, end: finish,
    });
  };
  let lastMove = null;

  const size = (e, q) => {
    const { it, hx, hy } = q, t = doc.typeOf(it), a = (it.rot || 0) * DEG, c = Math.cos(a), s = Math.sin(a);
    const [w0, h0] = sizeOf(it), F = frame(), [cx, cy] = at(it, F), def = t.kind === 'sprite' ? OM.art.defs[t.sprite] : null;
    const free = (def && def.stretch) || t.kind === 'bar', text = t.kind === 'text', least = 6;
    const R = rails(new Set([it.id]), !!t.hud);
    drag(e, {
      far: 1, cursor: CURSOR(q),
      start() { doc.begin(); moving = true; },
      move(px, py, ev) {
        const r = cv.getBoundingClientRect(); let [x, y] = toWorld(px - r.left, py - r.top);
        lines = [];
        if (!it.rot && !(ev.ctrlKey || ev.metaKey)) {
          const tol = 7 / view.k, X = hx && (opt.grid ? { to: Math.round(x / 20) * 20 } : opt.snap && near([x], R.xs, tol)), Y = hy && (opt.grid ? { to: Math.round(y / 20) * 20 } : opt.snap && near([y], R.ys, tol));
          if (X) { x = X.to; if (X.b) lines.push([x, Math.min(cy - h0 / 2, X.b.t), x, Math.max(cy + h0 / 2, X.b.b)]); }
          if (Y) { y = Y.to; if (Y.b) lines.push([Math.min(cx - w0 / 2, Y.b.l), y, Math.max(cx + w0 / 2, Y.b.r), y]); }
        }
        const mid = ev.altKey, ax = mid ? cx : cx - ((hx * w0) / 2) * c + ((hy * h0) / 2) * s, ay = mid ? cy : cy - ((hx * w0) / 2) * s - ((hy * h0) / 2) * c;
        const lx = (x - ax) * c + (y - ay) * s, ly = -(x - ax) * s + (y - ay) * c, f = mid ? 2 : 1;
        let w = hx ? Math.max(lx * hx * f, least) : w0, hh = hy ? Math.max(ly * hy * f, least) : h0;
        if (text || (hx && hy && free === !!ev.shiftKey)) { const k = Math.max(hx ? w / w0 : 0, hy ? hh / h0 : 0, least / Math.min(w0, h0)); w = w0 * k; hh = h0 * k; }
        w = Math.round(w); hh = Math.round(hh);
        const ox = mid ? 0 : (hx * w) / 2, oy = mid ? 0 : (hy * hh) / 2;
        it.w = w; it.h = hh; it.x = Math.round((ax + ox * c - oy * s - (t.hud ? F.x : 0)) * 2) / 2; it.y = Math.round((ay + ox * s + oy * c - (t.hud ? F.y : 0)) * 2) / 2;
        tip = `${w} × ${hh}`; doc.emit('live');
      },
      drop: doc.commit, cancel: doc.cancel, end: finish,
    });
  };

  const turn = (e, q) => {
    const { it } = q, [cx, cy] = at(it);
    drag(e, {
      far: 1, cursor: 'grabbing', start() { doc.begin(); moving = true; },
      move(px, py, ev) {
        const r = cv.getBoundingClientRect(), [x, y] = toWorld(px - r.left, py - r.top);
        let a = Math.round(Math.atan2(y - cy, x - cx) / DEG + 90);
        if (ev.shiftKey) a = Math.round(a / 15) * 15; else if (Math.abs(a - Math.round(a / 45) * 45) < 4) a = Math.round(a / 45) * 45;
        a = ((a + 540) % 360) - 180; if (a) it.rot = a; else delete it.rot;
        tip = `${a}°`; doc.emit('live');
      },
      drop: doc.commit, cancel: doc.cancel, end: finish,
    });
  };

  const reach = (e, q) => {
    const { it } = q, [cx, cy] = at(it), R = rails(new Set(), false);
    drag(e, {
      far: 1, cursor: 'move', start() { doc.begin(); moving = true; },
      move(px, py, ev) {
        const r = cv.getBoundingClientRect(); let [x, y] = toWorld(px - r.left, py - r.top); const tol = 9 / view.k; lines = [];
        if (Math.abs(x - cx) < tol) x = cx; if (Math.abs(y - cy) < tol) y = cy;
        if (opt.snap && !ev.ctrlKey) { const b = boxOf(it), Y = y !== cy && near([y + (b.b - b.t) / 2, y - (b.b - b.t) / 2], R.ys, tol); if (Y) y += Y.d; }
        it.p = { ...it.p, oscillate: { ...(it.p || {}).oscillate, dx: Math.round(x - cx), dy: Math.round(y - cy) } };
        tip = `${it.p.oscillate.dx}, ${it.p.oscillate.dy}`; doc.emit('live');
      },
      drop: doc.commit, cancel: doc.cancel, end: finish,
    });
  };

  /** Sahnenin sağ ya da alt kenarını çekerek bölümü uzatır. */
  const stretch = (e, q) => {
    const s = doc.scene, { w: sw, h: sh } = doc.p.screen, x0 = e.clientX, y0 = e.clientY, w0 = s.world.w, h0 = s.world.h;
    let cx = 0, cy = 0;
    const apply = () => {
      const { x: vx, y: vy } = view, go = (v, least, unit) => { v = Math.max(v, least); const u = Math.round(v / unit) * unit; return Math.abs(v - u) < 14 / view.k ? u : Math.round(v / 20) * 20; };
      s.world = { w: q.ax ? go(w0 + (cx - x0) / view.k + (vx - from[0]), sw, sw) : w0, h: q.ay ? go(h0 + (cy - y0) / view.k + (vy - from[1]), sh, sh) : h0 };
      tip = `${s.world.w} × ${s.world.h}`; doc.emit('live');
    };
    const from = [view.x, view.y];
    drag(e, {
      far: 1, cursor: CURSOR(q), start() { doc.begin(); moving = true; },
      move(x, y) { cx = x; cy = y; apply(); const r = cv.getBoundingClientRect(); edgePan.run(x - r.left, y - r.top, apply); },
      drop: doc.commit, cancel: doc.cancel, end: finish,
    });
  };

  const lasso = (e) => {
    const more = e.shiftKey, was = [...doc.sel], [x0, y0] = toWorld(...local(e));
    drag(e, {
      far: 4, cursor: 'crosshair',
      move(px, py) {
        const r = cv.getBoundingClientRect(), [x, y] = toWorld(px - r.left, py - r.top), F = frame();
        marquee = { l: Math.min(x0, x), r: Math.max(x0, x), t: Math.min(y0, y), b: Math.max(y0, y) };
        const got = doc.scene.items.filter((i) => { if (i.lock) return false; const b = boxOf(i, F), big = b.l < marquee.l && b.r > marquee.r; return !big && b.r > marquee.l && b.l < marquee.r && b.b > marquee.t && b.t < marquee.b; }).map((i) => i.id);
        doc.select(more ? [...was, ...got] : got); redraw();
      },
      end() { marquee = null; redraw(); },
    });
    if (!more) doc.select([]);
  };

  /* ================= olaylar ================= */
  const fingers = new Map();
  let pinch = null, press = 0, lastTap = 0;

  const onDown = (e) => {
    cv.focus({ preventScroll: true }); ui.closePop(); actions.audio().unlock();
    const touch = e.pointerType === 'touch', [px, py] = local(e);
    clearTimeout(press);
    if (touch) {
      fingers.set(e.pointerId, [px, py]);
      if (fingers.size === 2) { const [a, b] = [...fingers.values()]; ui.cancelDrag(); pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, k: view.k, at: toWorld((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; return; }
      if (fingers.size > 2) return;
      press = setTimeout(() => { if (fingers.size === 1) { ui.cancelDrag(); const it = hit(...toWorld(px, py)); if (it && !doc.sel.has(it.id)) doc.select(it.id); context({ x: e.clientX, y: e.clientY }, it, toWorld(px, py)); } }, 520);
    }
    if (e.button === 1 || (e.button === 0 && held)) { e.preventDefault(); const x0 = e.clientX, y0 = e.clientY, vx = view.x, vy = view.y; const mv = (ev) => { view.x = vx - (ev.clientX - x0) / view.k; view.y = vy - (ev.clientY - y0) / view.k; keep(); redraw(); }, up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); cv.style.cursor = ''; }; cv.style.cursor = 'grabbing'; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); return; }
    if (e.button !== 0) return;
    const q = grab(px, py, touch);
    if (q) return ({ size, turn, far: reach, world: stretch })[q.kind](e, q);
    const [x, y] = toWorld(px, py), it = hit(x, y);
    if (!it) { if (touch) pan(e, true); else lasso(e); return; }
    if (e.shiftKey) return doc.select(it.id, 'toggle');
    // Parmakla: ekranı kaplayan zemini tutmak kaydırmaktır; önce dokunup seçmek gerekir.
    const [w, hh] = sizeOf(it), huge = w * view.k > W * 0.62 || hh * view.k > H * 0.62;
    if (touch && huge && !doc.sel.has(it.id)) { pan(e); const t0 = Date.now(); const up = () => { window.removeEventListener('pointerup', up); if (Date.now() - t0 < 300 && !ui.dragging) doc.select(it.id); }; window.addEventListener('pointerup', up); return; }
    if (!doc.sel.has(it.id)) doc.select(it.id);
    move(e, it);
    const now = Date.now(); if (now - lastTap < 340 && doc.typeOf(it).kind === 'text') doc.emit('write', it); lastTap = now;
  };
  const onMove = (e) => {
    const [px, py] = local(e);
    if (e.pointerType === 'touch') {
      const f = fingers.get(e.pointerId);
      if (f) { if (Math.hypot(px - f[0], py - f[1]) > 9) clearTimeout(press); if (pinch) { fingers.set(e.pointerId, [px, py]); const [a, b] = [...fingers.values()]; if (b) { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; view.k = clamp((pinch.k * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.d, 0.06, 6); view.x = pinch.at[0] - mx / view.k; view.y = pinch.at[1] - my / view.k; keep(); label(); redraw(); } } }
      return;
    }
    if (ui.dragging) return;
    const q = grab(px, py), it = q ? null : hit(...toWorld(px, py));
    cv.style.cursor = held ? 'grab' : q ? CURSOR(q) : it ? 'move' : 'default';
  };
  const onUp = (e) => { clearTimeout(press); if (fingers.delete(e.pointerId) && fingers.size < 2) pinch = null; };
  const onWheel = (e) => {
    e.preventDefault();
    const [px, py] = local(e), unit = e.deltaMode === 1 ? 32 : 1;
    if (e.ctrlKey || e.metaKey) return zoomAt(px, py, view.k * Math.exp(-clamp(e.deltaY * unit, -120, 120) * (Math.abs(e.deltaY) < 40 ? 0.012 : 0.0025)));
    let dx = e.deltaX * unit, dy = e.deltaY * unit;
    // Yatay uzun bölümlerde düz tekerlek yana kaydırır: gidilecek yer orasıdır.
    if (e.shiftKey || (!dx && doc.scene.world.h * view.k <= H + 2)) { dx = dx || dy; dy = 0; }
    view.x += dx / view.k; view.y += dy / view.k; keep(); redraw();
    return undefined;
  };

  /* ================= bağlam menüsü ================= */
  const context = (anchor, it, xy) => {
    const n = doc.picked().length, one = n === 1 ? doc.picked()[0] : null, all = doc.picked(), locked = all.some((i) => i.lock);
    if (!n) {
      return ui.menu(anchor, [{ icon: 'paste', label: 'Yapıştır', key: 'Ctrl V', disabled: !doc.canPaste, fn: () => doc.paste(xy) }, { icon: 'shapes', label: 'Hepsini seç', key: 'Ctrl A', fn: () => doc.select(doc.scene.items.filter((i) => !i.lock).map((i) => i.id)) }, '-', { icon: 'fit', label: 'Açılış ekranını göster', key: 'F', fn: () => fit('start') }, { icon: 'full', label: 'Bütün sahneyi göster', key: 'Shift F', fn: () => fit('world') }]);
    }
    const t = one && doc.typeOf(one), copies = t ? OM.project.countOf(doc.p, t.id) : 0;
    return ui.menu(anchor, [
      { icon: 'copy', label: 'Çoğalt', key: 'Ctrl D', fn: again }, { icon: 'file', label: 'Kopyala', key: 'Ctrl C', fn: doc.copy }, { icon: 'paste', label: 'Yapıştır', key: 'Ctrl V', disabled: !doc.canPaste, fn: () => doc.paste(xy) }, '-',
      { icon: 'front', label: 'En öne getir', key: 'Shift PgUp', fn: () => doc.order('top') }, { icon: 'up', label: 'Bir öne', key: 'PgUp', fn: () => doc.order(1) }, { icon: 'down', label: 'Bir arkaya', key: 'PgDn', fn: () => doc.order(-1) }, { icon: 'back', label: 'En arkaya gönder', key: 'Shift PgDn', fn: () => doc.order('bottom') }, '-',
      { icon: 'flip', label: 'Yüzünü çevir', key: 'X', fn: flip }, { icon: locked ? 'unlock' : 'lock', label: locked ? 'Kilidi aç' : 'Kilitle', key: 'K', fn: lock },
      t && copies > 1 ? { icon: 'split', label: 'Ayrı nesne yap', fn: actions.split } : null, t && !t.hud ? { icon: 'rules', label: 'Kurallarını düzenle', fn: () => doc.setView('kurallar', t.id) } : null, '-',
      { icon: 'trash', label: n > 1 ? `${n} kopyayı sil` : 'Sil', key: 'Del', danger: true, fn: actions.remove },
    ]);
  };
  /** Çoğalt: ardı ardına basılınca son taşımanın yönünde dizer. */
  let chain = null;
  const again = () => {
    const list = doc.picked(); if (!list.length) return;
    const key = [...doc.sel].join(), d = chain && chain.key === key && lastMove ? lastMove : null, b = union(list.map((i) => boxOf(i)));
    const step = d || (list.length === 1 && doc.typeOf(list[0]).role === 'zemin' ? [b.r - b.l, 0] : [Math.max(24, Math.min(b.r - b.l + 8, 80)), 0]);
    doc.duplicate(Math.round(step[0]), Math.round(step[1])); lastMove = step; chain = { key: [...doc.sel].join() };
  };
  const flip = () => doc.patch((i) => ({ flip: i.flip ? undefined : true }));
  const lock = () => { const on = !doc.picked().some((i) => i.lock); doc.patch({ lock: on || undefined }); if (on) { ui.toast('Kilitlendi: sahnede yanlışlıkla tutulmaz. Kilidi Katmanlar listesinden açabilirsin.'); doc.select([]); } };

  /* ================= bırakma ve yer bulma ================= */
  /** (x) hizasında, verilen yükseklikten aşağıdaki ilk zeminin üstü. */
  const surface = (x, y) => { let top = null; for (const i of doc.scene.items) { const t = doc.typeOf(i); if (t.hud || t.role !== 'zemin' || (t.body.kind !== 'static' && t.body.kind !== 'dynamic')) continue; const b = boxOf(i); if (x > b.l && x < b.r && b.t >= y - 4 && (top === null || b.t < top)) top = b.t; } return top; };
  const typeOfRef = (ref) => (typeof ref === 'string' ? OM.library.create(ref, { project: doc.p, scene: doc.scene }).type : doc.type(ref.type));
  /** Dünya noktasını kopya konumuna çevirir; arayüz parçasını ekrana, ötekileri sahneye sığdırır. */
  const settle = (t, x, y, w = t.w, hh = t.h) => {
    const F = frame(), { w: ww, h: wh } = doc.scene.world;
    if (t.hud) return [clamp(x - F.x, Math.min(w / 2, F.w / 2), Math.max(F.w - w / 2, F.w / 2)), clamp(y - F.y, Math.min(hh / 2, F.h / 2), Math.max(F.h - hh / 2, F.h / 2))];
    return [clamp(x, -w * 0.4, ww + w * 0.4), clamp(y, -hh * 2, wh + hh * 0.4)];
  };
  /**
   * Kalın ve sade bir zemin, tabanı boş ekrana boydan boya döşenir: { x, y, w }. Yer doluysa null.
   * whole: ekranın tabanında hiç zemin olmasın; değilse yalnızca x'in altı boş olsun yeter.
   */
  const pave = (t, x, whole) => {
    const F = frame(), s = doc.scene, { w: ww, h: wh } = s.world, col = Math.floor(clamp(x, 0, ww - 1) / F.w) * F.w, w = Math.min(F.w, ww - col);
    if (t.role !== 'zemin' || s.gravity === 0 || t.kind !== 'sprite' || t.body.kind !== 'static' || t.body.oneWay || t.h < 50 || t.behaviors.length) return null;
    if (s.items.some((i) => { const b = boxOf(i); return doc.typeOf(i).role === 'zemin' && b.b > wh - 12 && b.l < (whole ? col + w : x) && b.r > (whole ? col : x); })) return null;
    return { x: col + w / 2, y: wh - t.h / 2, w };
  };
  /** Dokunarak ekleme: parçaya mantıklı bir yer bulur. */
  const add = (ref) => {
    const t = typeOfRef(ref), F = frame(), s = doc.scene, { w: ww, h: wh } = s.world;
    let [x, y] = toWorld(W / 2, H * 0.45), more;
    x = clamp(x, t.w / 2, Math.max(ww - t.w / 2, t.w / 2)); y = clamp(y, t.h / 2, wh - t.h / 2);
    if (t.hud) {
      const spot = { hearts: [20 + t.w / 2, 34], bar: [20 + t.w / 2, 30] }[t.kind] || (t.lib === '@score' ? [20 + t.w / 2, 76] : t.lib === '@clock' ? [F.w / 2, 34] : t.lib === '@button' ? [F.w / 2, F.h * 0.7] : [F.w / 2, 60]);
      const busy = (px, py) => s.items.some((i) => doc.typeOf(i).hud && Math.abs(i.x - px) < 30 && Math.abs(i.y - py) < 20);
      while (busy(...spot) && spot[1] < F.h - 40) spot[1] += 42;
      [x, y] = spot;
    } else if (pave(t, x)) {
      const q = pave(t, x); more = { w: q.w }; x = q.x; y = q.y;
    } else {
      const stands = s.gravity !== 0 && t.role !== 'zemin' && (t.body.kind === 'dynamic' || ['gear', 'decor', 'danger'].includes((OM.art.defs[t.sprite] || {}).group));
      if (stands && t.role === 'oyuncu') x = clamp(F.x + 120, 0, ww);
      const from = y, drop = () => { if (stands) { const top = surface(x, from - 120) ?? surface(x, 0); if (top !== null) y = top - t.h / 2; } };
      // Dolu yere konmaz: yanındaki ilk boşluğa geçer, görünen alan biterse üst sıraya. Yalnızca süs olan parçaların önüne konabilir.
      const busy = () => s.items.some((i) => { const q = doc.typeOf(i), b = boxOf(i); return !q.hud && (q.id === t.id || q.body.kind !== 'none') && Math.abs((b.l + b.r) / 2 - x) < (b.r - b.l + t.w) * 0.4 && Math.abs((b.t + b.b) / 2 - y) < (b.b - b.t + t.h) * 0.4; });
      const step = t.role === 'zemin' ? t.w : Math.max(24, t.w + 6), lo = Math.max(toWorld(0, 0)[0], 0) + t.w / 2, hi = Math.min(toWorld(W, 0)[0], ww) - t.w / 2;
      drop();
      for (let n = 0; n < 60 && busy(); n++) { x += step; if (x > hi) { x = lo; if (!stands) y = y > t.h * 1.6 ? y - t.h - 6 : wh - t.h / 2; } drop(); }
    }
    const it = doc.place(ref, x, y, more), type = doc.typeOf(it), b = boxOf(it), [l, tp] = toView(b.l, b.t), [r, bt] = toView(b.r, b.b);
    if (r < 20 || l > W - 20 || bt < 20 || tp > H - 20) { view.x = (b.l + b.r) / 2 - W / view.k / 2; view.y = clamp(view.y, b.b - H / view.k + 30 / view.k, b.t - 30 / view.k); keep(); }
    pulse(it); actions.audio().play('tik'); actions.advise(type); redraw();
    return it;
  };
  let flash = null;
  const pulse = (it) => { flash = { id: it.id, t: performance.now() }; redraw(); };

  const over = (cx, cy) => { const el = document.elementFromPoint(cx, cy); return !!el && root.contains(el) && !root.querySelector('.omp'); };
  /** Kütüphaneden sürükleme sırasında: önizlemeyi kurar. İmleç sahnede değilse false. */
  const dragOver = (t, cx, cy, o = {}) => {
    if (!over(cx, cy)) { if (preview) { preview = null; lines = []; redraw(); } return false; }
    const r = cv.getBoundingClientRect(), lift = o.touch ? 46 : 0; let [x, y] = toWorld(cx - r.left, cy - r.top - lift);
    const F = frame(), w = t.w, hh = t.h;
    const [sx, sy] = snapBox({ l: x - w / 2, r: x + w / 2, t: y - hh / 2, b: y + hh / 2 }, rails(new Set(), !!t.hud), o.free);
    x += sx; y += sy;
    const [ix, iy] = settle(t, x, y), q = !o.free && x > 0 && x < doc.scene.world.w && y > doc.scene.world.h - t.h * 1.15 ? pave(t, x, true) : null;
    preview = q ? { t, x: q.x, y: q.y, ix: q.x, iy: q.y, more: { w: q.w } } : { t, x: ix + (t.hud ? F.x : 0), y: iy + (t.hud ? F.y : 0), ix, iy };
    if (q) lines = [];
    edgePan.run(cx - r.left, cy - r.top, () => dragOver(t, cx, cy, o));
    redraw();
    return true;
  };
  const dragOut = () => { preview = null; lines = []; edgePan.stop(); redraw(); };
  const dropPart = (ref) => {
    if (!preview) return null;
    const { ix, iy, more } = preview; dragOut();
    const it = doc.place(ref, ix, iy, more); pulse(it); actions.audio().unlock(); actions.audio().play('tik'); actions.advise(doc.typeOf(it));
    return it;
  };
  /** Davranış sürüklenirken altındaki kopyayı parlatır. */
  const aim = (cx, cy) => { const r = cv.getBoundingClientRect(), t = over(cx, cy) ? hit(...toWorld(cx - r.left, cy - r.top)) : null; if (t !== target) { target = t; redraw(); } return t; };
  const unaim = () => { const t = target; target = null; redraw(); return t; };

  /* ================= çizim ================= */
  let back = null, backTimer = 0;
  /** Sahnenin arka planı tek bitmap olarak saklanır; yakınlaştırma durunca netleştirilir. */
  const backdrop = () => {
    const s = doc.scene, { w, h: hh } = s.world, base = [doc.p.id, s.id, s.bg.id, s.bg.color].join('|'), want = Math.min(OM.art.step(view.k * dpr), Math.sqrt(13e6 / (w * hh)));
    const make = () => { back = { base, s: want, w, h: hh, canvas: OM.backgrounds.wide(s.bg, doc.p.screen.w, w, hh, want) }; };
    if (!back || back.base !== base) make();
    else if (Math.abs(back.s - want) > 0.01 || back.w !== w || back.h !== hh) { clearTimeout(backTimer); if (doc.busy) return back; backTimer = setTimeout(() => { make(); redraw(); }, 160); }
    return back;
  };
  const drawBack = (c) => {
    const { w, h: hh } = doc.scene.world, b = backdrop();
    c.save(); c.beginPath(); c.rect(0, 0, w, hh); c.clip();
    for (let x = 0; x < w; x += b.w) c.drawImage(b.canvas, x, 0, b.w, Math.max(b.h, hh));      // boy değişirken eskisi yinelenir
    c.restore();
  };
  const drawMat = (c) => {
    c.fillStyle = mat.base; c.fillRect(0, 0, W, H);
    let step = 20; while (step * view.k < 15) step *= step === 20 ? 3 : 2;
    const [x0, y0] = toWorld(0, 0), [x1, y1] = toWorld(W, H);
    c.lineWidth = 1;
    for (const [n, color] of [[step, mat.line], [step * 4, mat.bold]]) {
      c.strokeStyle = color; c.beginPath();
      for (let x = Math.floor(x0 / n) * n; x < x1; x += n) { const p = Math.round((x - view.x) * view.k) + 0.5; c.moveTo(p, 0); c.lineTo(p, H); }
      for (let y = Math.floor(y0 / n) * n; y < y1; y += n) { const p = Math.round((y - view.y) * view.k) + 0.5; c.moveTo(0, p); c.lineTo(W, p); }
      c.stroke();
    }
    // Matın kenarındaki ölçüler
    const { w, h: hh } = doc.scene.world, [ox, oy] = toView(0, 0); let n = step * 4; while (n * view.k < 58) n *= 2;
    c.fillStyle = mat.ink; c.font = '500 10.5px "OM Rubik", sans-serif'; c.textBaseline = 'alphabetic'; c.textAlign = 'center';
    if (oy > 16) for (let x = Math.max(0, Math.ceil(x0 / n) * n); x <= Math.min(w, x1); x += n) c.fillText(x, (x - view.x) * view.k, oy - 7);
    c.textAlign = 'right';
    if (ox > 26) for (let y = Math.max(n, Math.ceil(y0 / n) * n); y <= Math.min(hh, y1); y += n) c.fillText(y, ox - 7, (y - view.y) * view.k + 4);
  };
  const paint = (c, it, t, x, y, alpha = 1) => {
    const L = OM.look.of(t, it), [w, hh] = [L.w, L.h], r = (w + hh) / 2;
    const [vx, vy] = toView(x, y); if (vx < -r * view.k || vx > W + r * view.k || vy < -r * view.k || vy > H + r * view.k) return;
    c.save(); c.translate(x, y); if (it.rot) c.rotate(it.rot * DEG); if (it.flip) c.scale(-1, 1);
    c.globalAlpha = (it.alpha ?? 1) * alpha * (it.hidden ? 0.32 : 1);
    OM.look.draw(c, L, { scale: view.k * dpr, images: doc.p.images, text: t.kind === 'text' ? doc.fill(L.text) : '' });
    c.restore();
  };
  const outline = (c, it, color, width, dash, F, pad = 0) => {
    const [w, hh] = sizeOf(it), [x, y] = toView(...at(it, F));
    c.save(); c.translate(x, y); if (it.rot) c.rotate(it.rot * DEG);
    c.strokeStyle = color; c.lineWidth = width; c.setLineDash(dash || []); c.strokeRect((-w * view.k) / 2 - pad, (-hh * view.k) / 2 - pad, w * view.k + pad * 2, hh * view.k + pad * 2); c.restore();
  };
  const arrow = (c, x1, y1, x2, y2) => { const a = Math.atan2(y2 - y1, x2 - x1), r = 9; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.moveTo(x2 - Math.cos(a - 0.5) * r, y2 - Math.sin(a - 0.5) * r); c.lineTo(x2, y2); c.lineTo(x2 - Math.cos(a + 0.5) * r, y2 - Math.sin(a + 0.5) * r); c.stroke(); };
  const twice = (c, draw, dash = [7, 6]) => { c.lineCap = 'round'; c.lineJoin = 'round'; c.setLineDash([]); c.strokeStyle = 'rgba(16,28,42,.55)'; c.lineWidth = 5; draw(); c.setLineDash(dash); c.strokeStyle = SUN; c.lineWidth = 2.5; draw(); c.setLineDash([]); };
  const tag = (c, text, x, y, back2 = '#1a2838', ink = '#ffffff') => {
    c.font = '600 12px "OM Rubik", sans-serif'; const w = c.measureText(text).width + 14; x = clamp(x, w / 2 + 4, W - w / 2 - 4); y = clamp(y, 14, H - 14);
    c.fillStyle = back2; c.beginPath(); rr(c, x - w / 2, y - 11, w, 22, 7); c.fill(); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y + 0.5);
  };
  const dot = (c, x, y, r, fill = '#ffffff', edge = ACCENT) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = edge; c.stroke(); };

  /** Seçili kopyanın davranışlarını sahnede gösterir: zıplama yayı, gidiş yolu, menzil... */
  const drawGuides = (c, it) => {
    const t = doc.typeOf(it), [x, y] = at(it), [w, hh] = sizeOf(it), [px, py] = toView(x, y), k = view.k, G = doc.scene.gravity * 1800 * (t.body.gravity ?? 1);
    for (const beh of t.behaviors) {
      if (beh.on === false) continue;
      const p = OM.behaviors.resolve(beh, it), ring = (r) => twice(c, () => { c.beginPath(); c.arc(px, py, Math.max(0, r * k), 0, TAU); c.stroke(); });
      if (beh.id === 'oscillate') { const [ex, ey] = toView(x + p.dx, y + p.dy); c.save(); c.setLineDash([5, 5]); c.strokeStyle = SUN; c.lineWidth = 1.5; c.strokeRect(ex - (w * k) / 2, ey - (hh * k) / 2, w * k, hh * k); c.restore(); twice(c, () => { c.beginPath(); c.moveTo(px, py); c.lineTo(ex, ey); c.stroke(); }); dot(c, ex, ey, 7, SUN, '#1a2838'); }
      else if (beh.id === 'platformer' && G > 0 && p.jump > 0) {
        const J = Math.sqrt(2 * G * p.jump), up = J / G, down = Math.sqrt((2 * p.jump) / (G * 1.25)), dir = it.flip ? -1 : 1, foot = y + hh / 2;
        twice(c, () => { c.beginPath(); for (let i = 0; i <= 24; i++) { const T = ((up + down) * i) / 24, yy = T < up ? foot - J * T + (G * T * T) / 2 : foot - p.jump + (G * 1.25 * (T - up) ** 2) / 2; c.lineTo(...toView(x + dir * p.speed * T, yy)); } c.stroke(); }, [2, 7]);
      } else if (beh.id === 'patrol' && p.dist) twice(c, () => { const d = p.dist * k; arrow(c, px, py, px - d, py); arrow(c, px, py, px + d, py); });
      else if (beh.id === 'chase') ring(p.range); else if (beh.id === 'talk') ring(p.r); else if (beh.id === 'wander') ring(p.r);
      else if (beh.id === 'trampoline') twice(c, () => arrow(c, px, py, px, py - p.jump * k));
      else if (beh.id === 'velocity' && ['sol', 'sag', 'yukari', 'asagi'].includes(p.dir)) twice(c, () => { const d = { sol: [-1, 0], sag: [1, 0], yukari: [0, -1], asagi: [0, 1] }[p.dir], r = Math.max(w, hh) * k * 0.5; arrow(c, px + d[0] * r, py + d[1] * r, px + d[0] * (r + 46), py + d[1] * (r + 46)); });
      else if ((beh.id === 'lock' && p.key) || beh.id === 'teleport') { const to = doc.scene.items.filter((i) => i !== it && i.type === (beh.id === 'lock' ? p.key : p.to || t.id)); for (const o of to.slice(0, 6)) twice(c, () => { c.beginPath(); c.moveTo(px, py); c.lineTo(...toView(o.x, o.y)); c.stroke(); }, [2, 7]); }
    }
  };

  const drawEmpty = (c) => {
    const F = frame(), flat = doc.scene.gravity === 0, y = F.y + F.h;
    c.save(); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3 / view.k; c.setLineDash([10 / view.k, 8 / view.k]);
    const say = (text, x, yy, px = 22) => { c.font = `600 ${px}px "OM Rubik", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.setLineDash([]); c.strokeStyle = 'rgba(26,40,56,.8)'; c.lineWidth = 5; c.strokeText(text, x, yy); c.fillStyle = '#ffffff'; c.fillText(text, x, yy); };
    if (!flat) { c.beginPath(); rr(c, F.x + 24, y - 78, F.w - 48, 60, 10); c.stroke(); say('1. Buraya bir zemin sürükle', F.x + F.w / 2, y - 47); c.save(); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3 / view.k; c.setLineDash([10 / view.k, 8 / view.k]); c.beginPath(); rr(c, F.x + 120, y - 172, 84, 84, 10); c.stroke(); c.restore(); say('2. Bir kahraman koy', F.x + 162, y - 196); say('3. Oyna’ya bas', F.x + F.w / 2, F.y + F.h * 0.34, 30); } else { c.beginPath(); rr(c, F.x + F.w / 2 - 50, F.y + F.h / 2 - 50, 100, 100, 10); c.stroke(); say('Bir kahraman sürükle', F.x + F.w / 2, F.y + F.h / 2 + 78); }
    c.restore();
  };

  const render = () => {
    queued = false;
    if (!W || !H) return;
    const c = ctx, F = frame(), s = doc.scene, { w, h: hh } = s.world, list = s.items, picks = doc.picked();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMat(c);
    const [ox, oy] = toView(0, 0), ww = w * view.k, wh = hh * view.k;
    c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(ox + 5, oy + 6, ww, wh);
    c.fillStyle = '#ffffff'; c.fillRect(ox - 2, oy - 2, ww + 4, wh + 4);
    c.save(); c.translate(-view.x * view.k, -view.y * view.k); c.scale(view.k, view.k);
    drawBack(c);
    for (const hud of [false, true]) for (const it of list) { const t = doc.typeOf(it); if (t && !!t.hud === hud) paint(c, it, t, ...at(it, F)); }
    if (!list.length && !preview) drawEmpty(c);
    if (preview) paint(c, preview.more || {}, preview.t, preview.x, preview.y, 0.82);
    c.restore();

    if (opt.grid) { c.save(); c.beginPath(); c.rect(ox, oy, ww, wh); c.clip(); let n = 20; while (n * view.k < 9) n *= 2; c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1; c.beginPath(); for (let x = Math.max(0, Math.floor(view.x / n) * n); x <= w && x < view.x + W / view.k; x += n) { const p = Math.round((x - view.x) * view.k) + 0.5; c.moveTo(p, oy); c.lineTo(p, oy + wh); } for (let y = Math.max(0, Math.floor(view.y / n) * n); y <= hh && y < view.y + H / view.k; y += n) { const p = Math.round((y - view.y) * view.k) + 0.5; c.moveTo(ox, p); c.lineTo(ox + ww, p); } c.stroke(); c.restore(); }
    // Açılış ekranı çerçevesi
    if (w > F.w || hh > F.h) {
      const [fx, fy] = toView(F.x, F.y); c.setLineDash([9, 6]); c.lineWidth = 3.5; c.strokeStyle = 'rgba(16,28,42,.45)'; c.strokeRect(fx, fy, F.w * view.k, F.h * view.k); c.lineWidth = 1.8; c.strokeStyle = '#ffffff'; c.strokeRect(fx, fy, F.w * view.k, F.h * view.k); c.setLineDash([]);
      if (F.w * view.k > 150) tag(c, 'Açılış ekranı', fx + F.w * view.k - 52, fy + F.h * view.k - 14, 'rgba(16,28,42,.72)');
    }
    // Bölümü uzatma tutamaçları
    if (!preview && !target) for (const [x, y, side] of [[ox + ww + 12, clamp(oy + wh / 2, 40, H - 40), 1], [clamp(ox + ww / 2, 40, W - 40), oy + wh + 12, 0]]) {
      c.fillStyle = mat.grip; c.beginPath(); if (side) rr(c, x - 7, y - 30, 14, 60, 7); else rr(c, x - 30, y - 7, 60, 14, 7); c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); for (const d of [-3, 3]) if (side) { c.moveTo(x + d * 0.8, y - 8); c.lineTo(x + d * 0.8, y + 8); } else { c.moveTo(x - 8, y + d * 0.8); c.lineTo(x + 8, y + d * 0.8); } c.stroke();
    }

    if (doc.typeId && picks.length <= 1) for (const it of list) if (it.type === doc.typeId && !doc.sel.has(it.id)) outline(c, it, 'rgba(255,255,255,.85)', 1.5, [4, 4], F, 2);
    if (picks.length === 1 && !moving) drawGuides(c, picks[0]); else if (picks.length === 1 && farPoint(picks[0])) drawGuides(c, picks[0]);
    for (const it of picks) { outline(c, it, '#ffffff', 4, null, F, 1); outline(c, it, it.lock ? '#7a8ba0' : ACCENT, 2, null, F, 1); }
    if (picks.length === 1 && !picks[0].lock && !moving) for (const q of handles(picks[0])) { const [x, y] = toView(...q.at); if (q.kind === 'size') dot(c, x, y, q.hx && q.hy ? 5.5 : 4.5); else if (q.kind === 'turn') { const [tx, ty] = toView(...corner(picks[0], 0, -1, F)); c.strokeStyle = ACCENT; c.lineWidth = 2; c.beginPath(); c.moveTo(tx, ty); c.lineTo(x, y); c.stroke(); dot(c, x, y, 7, ACCENT, '#ffffff'); } }
    if (target) { outline(c, target, 'rgba(16,28,42,.5)', 9, null, F, 5); outline(c, target, SUN, 5, null, F, 5); const b = boxOf(target, F), [x, y] = toView((b.l + b.r) / 2, b.t); tag(c, doc.typeOf(target).name, x, y - 22, SUN, '#1a2838'); }
    if (flash) { const u = (performance.now() - flash.t) / 380, it = doc.item(flash.id); if (it && u < 1) { c.globalAlpha = 1 - u; outline(c, it, '#ffffff', 5, null, F, 4 + u * 20); c.globalAlpha = 1; redraw(); } else flash = null; }
    if (lines.length) { c.strokeStyle = GUIDE; c.lineWidth = 1.5; for (const [x1, y1, x2, y2] of lines) { const [a, b] = toView(x1, y1), [d, e] = toView(x2, y2); c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); } }
    if (marquee) { const [x, y] = toView(marquee.l, marquee.t), [r, b] = toView(marquee.r, marquee.b); c.fillStyle = 'rgba(255,201,51,.18)'; c.fillRect(x, y, r - x, b - y); c.strokeStyle = SUN; c.lineWidth = 1.5; c.strokeRect(x, y, r - x, b - y); }
    if (tip) { const b = picks.length ? union(picks.map((i) => boxOf(i, F))) : { l: 0, r: w, b: hh }, [x, y] = toView((b.l + b.r) / 2, b.b); tag(c, tip, picks.length ? x : ox + ww - 60, y + 22); }
    placeQuick(picks, F);
  };

  /* ---------- seçimin üstündeki kısa yol çubuğu ---------- */
  let quickKey = '';
  const placeQuick = (picks, F) => {
    const show = picks.length && !moving && !marquee && !preview && !target && !root.querySelector('.omp');
    quick.hidden = !show;
    if (!show) { quickKey = ''; return; }
    const t = doc.type(doc.typeId), rules = t ? t.scripts.length : 0, key = [...doc.sel].join() + '|' + doc.typeId + rules + (t ? t.behaviors.length : 0) + picks.map((i) => !!i.lock).join();
    if (key !== quickKey) {
      quickKey = key;
      const bar = [];
      if (t && !t.hud) bar.push(tool('wand', 'Davranış ekle', (e) => ui.chooser(e.currentTarget, { label: 'Davranış ekle', search: true, groups: refs.behaviorGroups(t), pick: (id) => actions.addBehavior(t.id, id) }), { text: 'Davranış' }), tool('rules', 'Kurallar', () => doc.setView('kurallar', t.id), { text: rules ? String(rules) : undefined }));
      bar.push(tool('copy', 'Çoğalt', again, { key: 'Ctrl D' }), tool('trash', 'Sil', actions.remove, { key: 'Del' }), tool('dots', 'Diğer işler', (e) => context(e.currentTarget)));
      quick.replaceChildren(...bar);
    }
    const b = union(picks.map((i) => boxOf(i, F))), [l, tp] = toView(b.l, b.t), [r, bt] = toView(b.r, b.b), qw = quick.offsetWidth, qh = quick.offsetHeight, up = picks.length === 1 && !doc.typeOf(picks[0]).hud ? 44 : 16;
    let y = tp - qh - up; if (y < 6) y = bt + 18; if (y + qh > H - 6) y = clamp(tp + 8, 6, H - qh - 6);
    quick.style.transform = `translate(${Math.round(clamp((l + r) / 2 - qw / 2, 6, Math.max(W - qw - 6, 6)))}px, ${Math.round(y)}px)`;
  };

  const theme = () => { const s = getComputedStyle(root), v = (n, or) => s.getPropertyValue(n).trim() || or; mat = { base: v('--mat', '#12646b'), line: v('--mat-line', 'rgba(255,255,255,.07)'), bold: v('--mat-bold', 'rgba(255,255,255,.15)'), ink: v('--mat-ink', 'rgba(255,255,255,.6)'), grip: v('--mat-grip', 'rgba(16,28,42,.5)') }; redraw(); };

  const mount = (host) => {
    cv = h('canvas', { tabIndex: 0, class: 'stage-cv', role: 'application', 'aria-label': 'Sahne. Parçaları buraya sürükle; seçili parçayı ok tuşlarıyla taşı.' });
    quick = h('div', { class: 'quick', role: 'toolbar', 'aria-label': 'Seçili parça', hidden: true });
    note = h('button', { type: 'button', class: 'zoomv', title: 'Yakınlığı sıfırla', onclick: () => zoomAt(W / 2, H / 2, 1) }, '%100');
    root = host; host.append(cv, quick);
    ctx = cv.getContext('2d', { alpha: false });
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
    cv.addEventListener('wheel', onWheel, { passive: false });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.pointerType === 'touch') return; const xy = toWorld(...local(e)), it = hit(...xy); if (it && !doc.sel.has(it.id)) doc.select(it.id); if (!it) doc.select([]); context({ x: e.clientX, y: e.clientY }, it, xy); });
    new ResizeObserver(resize).observe(host);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
    new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    doc.on('change live select', redraw);
    doc.on('open', () => { views.clear(); seen = false; back = null; });
    doc.on('scene', (() => { let was = null; return () => { if (was) views.set(was, { ...view }); was = doc.scene.id; const v = views.get(was); if (v) { Object.assign(view, v); label(); } else if (W) fit(); redraw(); }; })());
    theme(); resize();
  };

  return {
    mount, redraw, fit, add, again, context, flip, lock, zoomAt: (f) => zoomAt(W / 2, H / 2, view.k * f), get zoomLabel() { return note; }, opt, view, frame, boxOf, hit, toWorld, toView,
    dragOver, dragOut, dropPart, aim, unaim, typeOfRef, pulse, hold(v) { held = v; if (cv) cv.style.cursor = v ? 'grab' : 'default'; }, get el() { return root; }, get canvas() { return cv; },
    center: () => toWorld(W / 2, H / 2), sizeOf, settle,
  };
});
