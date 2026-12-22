/*
 * Oynatıcı: oyunun sayfadaki kabuğu. Tuvali sığdırır, girdileri toplar, dokunmatik
 * düğmeleri gösterir, başlangıç / duraklatma / bitiş ekranlarını yönetir.
 *
 *   const p = OM.player.mount(öğe, proje, { title: true, toolbar: true });
 *   p.stop();
 */
OM.engine('player', function (OM) {
  'use strict';
  const { idsOf } = OM.input;

  const CSS = `
.omp{position:relative;width:100%;height:100%;overflow:hidden;background:#101c2a;color:#1a2838;font-family:"OM Rubik",ui-rounded,"Segoe UI",system-ui,sans-serif;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;outline:none}
.omp canvas{position:absolute;display:block;touch-action:none}
.omp button{font:inherit;color:inherit;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.omp-bar{position:absolute;top:max(10px,env(safe-area-inset-top));right:max(10px,env(safe-area-inset-right));display:flex;gap:8px;z-index:4}
.omp-bar button{width:40px;height:40px;border-radius:12px;background:rgba(16,28,42,.55);color:#fff;display:grid;place-items:center;padding:0}
.omp-bar button:hover{background:rgba(16,28,42,.8)}
.omp svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.omp :focus-visible{outline:3px solid #ffc933;outline-offset:2px}
.omp-over{position:absolute;inset:0;display:grid;place-items:center;padding:16px;background:rgba(16,28,42,.55);z-index:5;overflow:auto}
.omp-over[hidden],.omp-pad[hidden]{display:none}
.omp-card{background:#fff;border-radius:22px;padding:26px 30px 24px;text-align:center;max-width:min(420px,100%);box-sizing:border-box;box-shadow:0 8px 0 rgba(16,28,42,.35);animation:omp-in .28s cubic-bezier(.2,1.3,.4,1)}
.omp-card h1{margin:0 0 6px;font-size:clamp(24px,6vw,34px);line-height:1.12;font-weight:800;overflow-wrap:anywhere;text-wrap:balance}
.omp-card p{margin:0 0 6px;font-size:16px;line-height:1.45;color:#4a5b70}
.omp-card .omp-score{font-size:20px;font-weight:700;color:#1a2838}
.omp-card .omp-go{margin-top:14px;min-height:50px;padding:0 30px;border-radius:15px;background:#ff4f2e;color:#fff;font-size:19px;font-weight:700;box-shadow:0 4px 0 #b52f15}
.omp-card .omp-go:active{transform:translateY(3px);box-shadow:0 1px 0 #b52f15}
.omp-pad{position:absolute;inset:auto 0 0 0;height:0;z-index:3;pointer-events:none}
.omp-key{position:absolute;bottom:0;border-radius:50%;background:rgba(255,255,255,.26);border:2px solid rgba(255,255,255,.7);box-sizing:border-box;color:#fff;display:grid;place-items:center;pointer-events:auto;touch-action:none;font-weight:700;font-size:18px;text-shadow:0 1px 3px rgba(16,28,42,.7)}
.omp-key.on{background:rgba(255,255,255,.62);color:#1a2838;text-shadow:none}
.omp-key svg{width:44%;height:44%;stroke-width:3}
@keyframes omp-in{from{transform:scale(.86);opacity:0}}
@media (prefers-reduced-motion:reduce){.omp-card{animation:none}}`;

  const ICON = {
    left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', up: '<path d="M5 15l7-7 7 7"/>', down: '<path d="M5 9l7 7 7-7"/>',
    jump: '<path d="M12 20V6M6 11l6-6 6 6"/>', space: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>',
    pause: '<path d="M8 5v14M16 5v14"/>', play: '<path d="M8 5l11 7-11 7z"/>', full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    sound: '<path d="M4 10v4h4l5 4V6l-5 4zM17 9a4 4 0 010 6"/>', mute: '<path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4"/>',
  };
  const svg = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html) n.innerHTML = html; return n; };
  const text = (tag, cls, s) => { const n = el(tag, cls); n.textContent = s; return n; };

  const localStore = (project) => {
    const key = (id) => `oyun-tezgahi:${project.id || project.name}:${id}`;
    return {
      get(id) { try { const v = localStorage.getItem(key(id)); return v == null ? null : JSON.parse(v); } catch { return null; } },
      set(id, v) { try { localStorage.setItem(key(id), JSON.stringify(v)); } catch { /* özel pencere: kayıt yok, oyun sürsün */ } },
    };
  };

  /**
   * o: title → "Oyna" ekranıyla başla; toolbar → ses, duraklat, tam ekran düğmeleri;
   *    scene → başlanacak sahne; audio → var olan ses; onError, onFrame(oyun)
   */
  const mount = (host, project, o = {}) => {
    if (!document.getElementById('omp-css')) { const st = el('style'); st.id = 'omp-css'; st.textContent = CSS; document.head.append(st); }
    const root = el('div', 'omp'), canvas = el('canvas'), pad = el('div', 'omp-pad'), over = el('div', 'omp-over'), bar = el('div', 'omp-bar');
    root.tabIndex = -1; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', project.name || 'Oyun');
    over.hidden = true; root.append(canvas, pad, bar, over); host.append(root);
    const ctx = canvas.getContext('2d', { alpha: false });
    const audio = o.audio || new OM.audio.Audio();
    const game = new OM.game.Game(project, { audio, store: localStore(project), onError: o.onError });
    if (o.scene) game.reset(o.scene);
    const input = game.input;
    let mode = 'play', raf = 0, last = 0, scale = 1, shapes = !!o.shapes, padFor = null, shown = false, live = true;
    let touchy = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    const off = [];
    const on = (t, type, fn, opt) => { t.addEventListener(type, fn, opt); off.push(() => t.removeEventListener(type, fn, opt)); };

    /* ---------- boyut ---------- */
    const layout = () => {
      const W = root.clientWidth, H = root.clientHeight;
      if (!W || !H) return;
      const k = Math.min(W / game.W, H / game.H), w = Math.round(game.W * k), h = Math.round(game.H * k), dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tall = touchy && H - h > 170;       // dik tutulan telefonda düğmeler oyunun altına sığar
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      canvas.style.left = (W - w) / 2 + 'px'; canvas.style.top = (tall ? Math.min((H - h) * 0.28, H - h - 170) : (H - h) / 2) + 'px';
      const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      scale = pw / game.W;
      placePad(W, H, tall);
    };

    /* ---------- dokunmatik düğmeler ---------- */
    let keys = [];
    const LABEL = { jump: 'Zıpla', space: 'Ateş', left: 'Sol', right: 'Sağ', up: 'Yukarı', down: 'Aşağı' };
    const buildPad = () => {
      const want = game.pads();
      for (const k of keys) if (k.on) input.release(k.id);
      pad.textContent = ''; keys = [];
      if (want.has('any')) { want.delete('any'); want.add('space'); }
      for (const id of want) {
        const n = el('div', 'omp-key', ICON[id] ? svg(id) : '');
        if (!ICON[id]) n.textContent = OM.input.names[id] || id;
        n.setAttribute('aria-label', LABEL[id] || OM.input.names[id] || id);
        // "Zıpla", ateş de boşluktaysa yukarı oka basar; ikisi karışmaz.
        keys.push({ role: id, id: id === 'jump' ? (want.has('space') ? 'up' : 'space') : id, n, on: false });
        pad.append(n);
      }
      pad.hidden = !touchy || !keys.length;
    };
    const placePad = (W, H, tall) => {
      const s = Math.max(54, Math.min(76, W * 0.17, H * 0.22)), m = Math.max(14, W * 0.03), y = tall ? Math.min(46, (H - s * 2) * 0.1) : m * 0.8;
      const put = (k, x, dy, size = s) => { if (!k) return; Object.assign(k.n.style, { width: size + 'px', height: size + 'px', left: x + 'px', bottom: `calc(${y + dy}px + env(safe-area-inset-bottom))` }); };
      const by = (id) => keys.find((k) => k.role === id), gap = s * 1.12;
      const cross = by('up') && by('down');
      put(by('left'), m, cross ? gap * 0.72 : 0); put(by('right'), m + gap * (cross ? 1.5 : 1), cross ? gap * 0.72 : 0);
      put(by('up'), by('left') ? m + gap * (cross ? 0.75 : 0.5) : m, cross ? gap * 1.44 : gap); put(by('down'), by('left') ? m + gap * 0.75 : m, 0);
      const big = s * 1.18;
      let i = 0;
      for (const k of keys) {
        if (['left', 'right', 'up', 'down'].includes(k.role)) continue;
        if (i === 0) put(k, W - m - big, 0, big); else put(k, W - m - big - gap * (i % 2 ? 0.62 : 1.24), i % 2 ? gap * 0.98 : 0);
        i++;
      }
    };
    // Parmak kaldırılmadan bir düğmeden ötekine kaydırılabilsin diye her dokunuş yeniden sınanır.
    const fingers = new Map();
    const pressPad = () => {
      for (const k of keys) {
        let hit = false;
        const r = k.n.getBoundingClientRect();
        for (const f of fingers.values()) if (f.x > r.left - 10 && f.x < r.right + 10 && f.y > r.top - 10 && f.y < r.bottom + 10) hit = true;
        if (hit !== k.on) { k.on = hit; k.n.classList.toggle('on', hit); if (hit) input.press(k.id); else input.release(k.id); }
      }
    };
    on(pad, 'pointerdown', (e) => { e.preventDefault(); audio.unlock(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { pad.setPointerCapture(e.pointerId); } catch { /* yapay olay */ } pressPad(); });
    on(pad, 'pointermove', (e) => { const f = fingers.get(e.pointerId); if (f) { f.x = e.clientX; f.y = e.clientY; pressPad(); } });
    for (const t of ['pointerup', 'pointercancel']) on(pad, t, (e) => { if (fingers.delete(e.pointerId)) pressPad(); });

    /* ---------- imleç ve klavye ---------- */
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * game.W, ((e.clientY - r.top) / r.height) * game.H]; };
    let finger = null;
    on(canvas, 'pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault(); root.focus({ preventScroll: true }); audio.unlock();
      if (e.pointerType === 'touch' && !touchy) { touchy = true; buildPad(); layout(); }
      finger = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch { /* yapay olay */ }
      input.pointerDown(...local(e));
    });
    on(canvas, 'pointermove', (e) => { if (finger === null || finger === e.pointerId) input.pointerMove(...local(e)); });
    for (const t of ['pointerup', 'pointercancel']) on(canvas, t, (e) => { if (finger === e.pointerId) { finger = null; input.pointerUp(); } });
    on(canvas, 'contextmenu', (e) => e.preventDefault());

    const typing = (e) => e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]');
    on(window, 'keydown', (e) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape' || (e.key === 'p' && !game.pads().has('p'))) { if (o.toolbar && (mode === 'play' || mode === 'pause')) { e.preventDefault(); toggle(); } return; }
      if (mode !== 'play') {
        if ((e.key === 'Enter' || e.key === ' ') && !over.hidden && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat) proceed(); }
        return;
      }
      const ids = idsOf(e);
      if (!ids.length) return;
      if (['left', 'right', 'up', 'down', 'space'].includes(ids[0])) e.preventDefault();   // sayfa kaymasın
      audio.unlock();
      if (!e.repeat) ids.forEach((id) => input.press(id));
    });
    on(window, 'keyup', (e) => idsOf(e).forEach((id) => input.release(id)));
    on(window, 'blur', () => { input.releaseAll(); fingers.clear(); });
    on(document, 'visibilitychange', () => { if (document.hidden) { input.releaseAll(); audio.suspend(); } else if (mode === 'play') audio.resume(); });

    /* Oyun kolu: yön çubuğu ya da artı düğme; A zıplar, B ve X "x" tuşudur. */
    const held = {};
    const gamepad = () => {
      const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean);
      if (!g) return;
      const b = (i) => !!(g.buttons[i] && g.buttons[i].pressed), ax = g.axes[0] || 0, ay = g.axes[1] || 0;
      const now = { left: ax < -0.4 || b(14), right: ax > 0.4 || b(15), up: ay < -0.5 || b(12), down: ay > 0.5 || b(13), space: b(0), x: b(1) || b(2) };
      for (const k in now) if (now[k] !== !!held[k]) { held[k] = now[k]; if (now[k]) input.press(k); else input.release(k); }
    };

    /* ---------- ekranlar ---------- */
    let proceed = null;                    // açık ekranın düğmesi ne yapıyorsa
    const card = (title, rows, button, act) => {
      const c = el('div', 'omp-card'), go = text('button', 'omp-go', button), born = performance.now();
      // Oyun biterken basılı kalan ya da peş peşe basılan tuş, sonucu okutmadan kapatmasın.
      proceed = () => { if (mode === 'end' && performance.now() - born < 400) return; audio.unlock(); over.hidden = true; act(); root.focus({ preventScroll: true }); };
      go.type = 'button'; go.onclick = () => proceed();
      over.onclick = mode === 'title' ? (e) => { if (e.target === over) proceed(); } : null;
      c.append(text('h1', '', title), ...rows, go);
      over.replaceChildren(c); over.hidden = false;
      if (!touchy) go.focus({ preventScroll: true });
    };
    const begin = () => { mode = 'play'; last = 0; shown = false; audio.resume(); refresh(); };
    const toggle = () => {
      if (mode === 'play') {
        mode = 'pause'; input.releaseAll(); audio.suspend();
        card('Duraklatıldı', game.hints(touchy).map((h) => text('p', '', h)), 'Sürdür', begin);
      } else if (mode === 'pause') { over.hidden = true; begin(); root.focus({ preventScroll: true }); }
    };
    const showEnd = () => {
      const win = game.over.win, score = game.varDefs.puan;
      mode = 'end'; input.releaseAll();
      card(win ? 'Kazandın!' : 'Kaybettin', score ? [text('p', 'omp-score', `${score.name}: ${game.show(game.getVar('puan'))}`)] : [], win ? 'Yeniden oyna' : 'Tekrar dene', () => { if (win) game.reset(); else game.retry(); begin(); });
      if (o.onEnd) o.onEnd(win);
    };

    const buttons = {};
    if (o.toolbar) {
      const add = (id, label, icon, fn) => { const b = el('button', '', svg(icon)); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.onclick = () => { fn(); b.blur(); }; bar.append(b); buttons[id] = b; };
      add('mute', 'Sesi kapat', 'sound', () => { audio.unlock(); audio.setMuted(!audio.muted); refresh(); });
      if (document.fullscreenEnabled) add('full', 'Tam ekran', 'full', () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen().catch(() => {}); });
      add('pause', 'Duraklat', 'pause', toggle);
    }
    const refresh = () => {
      if (buttons.mute) { buttons.mute.innerHTML = svg(audio.muted ? 'mute' : 'sound'); buttons.mute.title = audio.muted ? 'Sesi aç' : 'Sesi kapat'; buttons.mute.setAttribute('aria-label', buttons.mute.title); }
    };

    /* ---------- döngü ---------- */
    const frame = (now) => {
      if (!live) return;
      raf = requestAnimationFrame(frame);
      let alpha = 1;
      if (mode === 'play') {
        gamepad();
        alpha = game.advance(last ? Math.min((now - last) / 1000, 0.1) : 0);
        last = now;
        if (padFor !== game.scene) { padFor = game.scene; buildPad(); layout(); }
        if (game.over && game.over.t > 1.1 && !shown) { shown = true; showEnd(); }
      } else if (mode === 'end') { game.advance(1 / 60); last = now; }
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      game.draw(ctx, scale, alpha, { shapes });
      if (o.onFrame) o.onFrame(game);
    };
    const ro = new ResizeObserver(layout); ro.observe(root);
    layout();
    if (o.title) {
      mode = 'title'; game.fade = 0;       // başlığın arkasında oyunun ilk görüntüsü dursun
      card(project.name || 'Oyun', game.hints(touchy).slice(0, 4).map((h) => text('p', '', h)), 'Oyna', () => { game.reset(o.scene); begin(); });
    } else { audio.unlock(); root.focus({ preventScroll: true }); }
    raf = requestAnimationFrame(frame);

    return {
      game, root, canvas, audio,
      get mode() { return mode; },
      toggle,
      restart() { over.hidden = true; game.reset(o.scene); begin(); root.focus({ preventScroll: true }); },
      setShapes(v) { shapes = v; },
      stop() {
        live = false; cancelAnimationFrame(raf); ro.disconnect();
        off.forEach((f) => f()); audio.stopMusic(); game.song = null; root.remove();
      },
    };
  };

  /** Dışa aktarılan oyunun giriş noktası. */
  const run = (project) => {
    const host = document.getElementById('oyun') || document.body;
    Promise.all([OM.fonts.load(), OM.look.preload(project)]).then(() => mount(host, project, { title: true, toolbar: true }));
  };

  return { mount, run };
});
