/*
 * Uygulama: parçaları sayfaya yerleştirir; oynatma, başlangıç penceresi, klavye ve
 * ekran genişliğine göre düzen burada.
 */
OM.editor('app', function (OM) {
  'use strict';
  const { clone } = OM.util;
  const { ui, doc, refs, actions, stage, files, rules, panels } = OM;
  const { h, icon, tool, btn, toast, lazy } = ui;

  let player = null, playBox, mid, top, stageBox, live = null;

  /* ================= üst çubuk ================= */
  const topbar = () => {
    const name = h('input', { class: 'in title', type: 'text', maxlength: '60', 'aria-label': 'Oyunun adı', title: 'Oyunun adı', autocomplete: 'off', spellcheck: false });
    name.addEventListener('change', () => { const v = name.value.trim(); if (v && v !== doc.p.name) doc.edit((p) => { p.name = v; }); name.value = doc.p.name; });
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
    const undo = tool('undo', 'Geri al', actions.undo, { key: 'Ctrl Z' }), redo = tool('redo', 'Yinele', actions.redo, { key: 'Ctrl Y' });
    const state = h('span', { class: 'state', role: 'status' });
    const brand = h('button', { type: 'button', class: 'brand', 'aria-haspopup': 'menu', 'aria-label': 'Oyun Tezgâhı menüsü', onclick: () => mainMenu(brand) }, OM.art.thumb('cat', 34, { dpr: 2, pad: 2 }), h('b', null, 'Oyun Tezgâhı'), icon('down', 'chev'));
    const sync = lazy(() => { if (document.activeElement !== name) name.value = doc.p.name; undo.disabled = !doc.canUndo; redo.disabled = !doc.canRedo; document.title = `${doc.p.name} · Oyun Tezgâhı`; });
    doc.on('change open', sync); sync();
    const SAY = { saving: ['Kaydediliyor…', ''], saved: ['Kaydedildi', 'Oyunun bu tarayıcıda kayıtlı. Sayfayı kapatıp açınca kaldığın yerden sürer.'], cloud: ['Kaydedildi', 'Oyunun hesabındaki özel alanda da kayıtlı; başka cihazdan açınca görürsün.'], ram: ['Kaydedilemiyor', 'Tarayıcı kayda izin vermiyor. Menüden “Projeyi dosyaya kaydet”i kullan.'], failed: ['Kaydedilemedi', 'Depolama dolu olabilir. Menüden “Projeyi dosyaya kaydet”i kullan.'] };
    /* Kayıt olmuyorsa bu her ekran boyunda görünmeli: yazı dar ekrana sığmaz, ünlem sığar. */
    const LOSS = { ram: 'Tarayıcın kayda izin vermiyor. Sayfayı kapatırsan oyunun silinir.', failed: 'Oyun kaydedilemedi, tarayıcının deposu dolu olabilir. Sayfayı kapatırsan son değişikliklerin gider.' };
    const tell = () => toast(LOSS[files.state] || SAY[files.state][1], { kind: 'warn', time: 15000, action: 'Dosyaya kaydet', fn: files.exportProject });
    const alarm = h('button', { type: 'button', class: 'alarm', 'aria-label': 'Oyun kaydedilemiyor', title: 'Oyun kaydedilemiyor', onclick: tell }, '!');
    let told = false;
    files.onstate((s) => {
      state.textContent = SAY[s][0]; state.title = SAY[s][1]; state.dataset.s = s;
      if (LOSS[s]) { if (!told) { told = true; tell(); } } else if (s !== 'saving') told = false;
    });
    return h('header', { class: 'top' }, brand, name, state, alarm, h('span', { class: 'grow' }), undo, redo,
      h('button', { type: 'button', class: 'btn export', title: 'Oyunu tek HTML dosyası olarak indir', onclick: files.exportGame }, icon('download'), h('span', null, 'Oyunu indir')),
      h('button', { type: 'button', class: 'btn go', title: 'Oyna (Ctrl Enter)', onclick: () => (player ? stop() : play()) }, icon('play'), h('span', null, 'Oyna')),
      ...(files.inClaude ? ['claude-people', 'claude-comment', 'claude-share'].map((t) => h(t)) : []));
  };

  /* claude.ai'de Paylaş ve Yorum düğmelerini bu sayfa çizer: geniş ekranda çubukta, telefonda ana menüde. */
  const shared = {};
  const shareMenu = async (anchor) => {
    const cui = await files.use('ui'); if (!cui) return;
    for (const what of ['share', 'comment']) { const c = shared[what] = { state: null }; c.set = await cui[what]({ at: anchor, change: (s) => { c.state = s; } }); }
  };
  const shareItems = () => {
    const list = matchMedia('(max-width: 759px)').matches ? ['share', 'comment'].filter((k) => shared[k] && shared[k].set && shared[k].state) : [];
    return list.length ? [...list.map((k) => ({ icon: k === 'share' ? 'share' : 'talk', label: shared[k].state.label, disabled: !!shared[k].state.disabled, fn: () => shared[k].set.set({ open: !shared[k].state.open }) })), '-'] : [];
  };
  const mainMenu = (anchor) => ui.menu(anchor, [
    { icon: 'plus', label: 'Yeni oyun ya da örnek…', fn: () => startDialog() }, { icon: 'folder', label: 'Oyunlarım…', fn: () => startDialog('mine') }, { icon: 'upload', label: 'Dosyadan aç…', fn: () => files.openFile() }, '-',
    { icon: 'download', label: 'Oyunu indir (tek HTML dosyası)', fn: files.exportGame }, { icon: 'file', label: 'Projeyi dosyaya kaydet', fn: files.exportProject }, '-',
    ...shareItems(), { icon: 'help', label: 'Nasıl yapılır?', key: '?', fn: help }]);

  /* ================= orta bölüm ================= */
  const middle = () => {
    const seg = h('div', { class: 'seg views', role: 'tablist' }, [['sahne', 'Sahne', 'scenes'], ['kurallar', 'Kurallar', 'rules']].map(([v, label, ic]) => h('button', { type: 'button', role: 'tab', 'data-v': v, onclick: () => { if (v === 'kurallar' && !doc.typeId && !doc.sel.size && doc.view !== v) doc.setView(v, '@sahne'); else doc.setView(v); } }, icon(ic), h('span', null, label))));
    const magnet = tool('magnet', 'Kenarlara hizala (geçici kapatmak için Ctrl basılı tut)', () => { stage.opt.snap = !stage.opt.snap; magnet.setAttribute('aria-pressed', String(stage.opt.snap)); }, { on: true });
    const grid = tool('grid', 'Izgaraya oturt', () => { stage.opt.grid = !stage.opt.grid; grid.setAttribute('aria-pressed', String(stage.opt.grid)); stage.redraw(); }, { on: false });
    const pickScene = h('button', { type: 'button', class: 'in pickbtn scenepick', 'aria-haspopup': 'listbox', title: 'Sahneler', onclick: () => panels.scenes.pickOne(pickScene) });
    const sync = lazy(() => { pickScene.replaceChildren(icon('scenes'), h('span', null, doc.scene.name), icon('down', 'chev')); for (const b of seg.children) b.setAttribute('aria-selected', String(b.dataset.v === doc.view)); mid.dataset.view = doc.view; });
    stageBox = h('div', { class: 'stagebox' });
    mid = h('main', { class: 'mid', 'data-view': 'sahne' },
      h('div', { class: 'midbar' }, seg, pickScene, h('span', { class: 'grow' }), h('div', { class: 'zoom' }, magnet, grid, h('i', { class: 'vr' }), tool('minus', 'Uzaklaş', () => stage.zoomAt(1 / 1.25), { key: '−' }), h('span', { class: 'zslot' }), tool('plus', 'Yaklaş', () => stage.zoomAt(1.25), { key: '+' }), tool('fit', 'Ekrana sığdır; bir daha bas, bütün sahneyi gör', () => { fitAll = !fitAll; stage.fit(fitAll ? 'start' : 'world'); }, { key: 'F' }))),
      stageBox, rules.view, panels.scenes.el);
    let fitAll = false;
    doc.on('change scene open view', sync); sync();
    return mid;
  };

  /* ================= oynatma ================= */
  const play = () => {
    if (player || ui.dragging) return;
    const p = { ...clone({ ...doc.p, images: 0, sounds: 0 }), images: doc.p.images, sounds: doc.p.sounds };
    let from = doc.scene.id;
    if (!doc.scene.items.length) {
      const other = p.scenes.find((s) => s.items.length);
      if (!other) { toast('Sahne henüz boş. Soldan bir zemin ve bir kahraman sürükle, sonra Oyna’ya bas.'); return; }
      from = other.id;
    }
    ui.closePop(); doc.setView('sahne'); files.save();
    const said = new Set(), info = h('pre', { class: 'live', hidden: true });
    const host = h('div', { class: 'playhost' }), mute = tool(actions.audio().muted ? 'mute' : 'sound', 'Ses', () => { const a = actions.audio(); a.setMuted(!a.muted); mute.replaceChildren(icon(a.muted ? 'mute' : 'sound')); back(); });
    const inner = tool('shapes', 'İç yüzünü göster: çarpışma alanları ve değişkenler', () => { live = live ? null : { n: 0 }; player.setShapes(!!live); info.hidden = !live; inner.setAttribute('aria-pressed', String(!!live)); back(); }, { on: !!live });
    playBox = h('div', { class: 'playbox' }, h('div', { class: 'playbar' }, btn('Durdur', stop, { icon: 'stop', class: 'main' }), tool('restart', 'Baştan başlat', () => player.restart(), { text: h('span', null, 'Baştan') }), h('span', { class: 'grow' }), inner, mute,
      document.fullscreenEnabled ? tool('full', 'Tam ekran', () => { player.root.requestFullscreen().catch(() => {}); back(); }) : null), host, info);
    const back = () => player && player.root.focus({ preventScroll: true });
    mid.append(playBox); info.hidden = !live;
    document.documentElement.classList.add('playing');
    for (const n of [panels.tabs.left, panels.tabs.right, top]) n.inert = true;
    for (const n of mid.children) if (n !== playBox && !n.matches('.toasts')) n.inert = true;
    player = OM.player.mount(host, p, {
      scene: from, audio: actions.audio(), shapes: !!live,
      onError: (e) => { console.error(e); if (!said.has(e.message)) { said.add(e.message); toast(`Oyunda bir hata oldu: ${e.message}`, { kind: 'warn', time: 8000 }); } },
      onFrame: (g) => { if (live && live.n++ % 12 === 0) info.textContent = [`${g.scene.name}  ${g.time.toFixed(1)} sn  ${g.things.length} nesne`, ...g.varDefs ? Object.values(g.varDefs).filter((v) => !v.own).map((v) => `${v.name}: ${g.show(g.getVar(v.id))}`) : []].join('\n'); },
    });
  };
  const stop = () => {
    if (!player) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    player.stop(); player = null; playBox.remove();
    document.documentElement.classList.remove('playing');
    for (const n of [panels.tabs.left, panels.tabs.right, top, ...mid.children]) n.inert = false;
    stage.redraw(); stage.canvas.focus({ preventScroll: true });
  };

  /* ================= başlangıç penceresi ================= */
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'az önce' : m < 60 ? `${m} dakika önce` : m < 1440 ? `${Math.round(m / 60)} saat önce` : new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); };
  const BLANKS = [
    { name: 'Boş: koş ve zıpla', note: 'Yandan görünüş, yerçekimi var', make: () => OM.project.blank('Yeni oyun') },
    { name: 'Boş: tepeden bakış', note: 'Yerçekimi yok, dört yöne yürünür', make: () => { const p = OM.project.blank('Yeni oyun'); Object.assign(p.scenes[0], { gravity: 0, bg: { id: 'cimenlik', color: OM.backgrounds.defs.cimenlik.color } }); return p; } },
  ];
  const cache = new Map();
  const startDialog = (part) => {
    const mine = h('div', { class: 'games' }), mineBox = h('section', { hidden: true }, h('h3', null, 'Oyunlarım'), mine);
    const go = async (project) => { d.close(); await files.start(project); panels.tabs.show('parts'); };
    const card = (title, note, pic, fn) => h('button', { type: 'button', class: 'gcard', onclick: fn }, pic, h('b', null, title), h('small', null, note));
    const shot = (key, make) => { const slot = h('span', { class: 'gpic' }); setTimeout(() => { if (!cache.has(key)) { const p = make(); cache.set(key, refs.sceneThumb(p, p.start, 220)); } const c = cache.get(key), q = OM.art.makeCanvas(c.width, c.height); q.getContext('2d').drawImage(c, 0, 0); q.className = c.className; slot.replaceChildren(q); }, 0); return slot; };
    const list = OM.templates.list;
    const body = [
      h('p', { class: 'lead' }, 'Parçaları sürükleyip bırak, davranış ekle, Oyna’ya bas. Hazır bir örnek açıp içini değiştirmek en hızlı başlangıçtır.'),
      part === 'mine' ? mineBox : null,
      h('section', null, h('h3', null, 'Örnekten başla'), h('div', { class: 'games' }, list.map((t) => card(t.name, t.kind, shot(t.id, t.make), () => go(t.make()))))),
      h('section', null, h('h3', null, 'Sıfırdan başla'), h('div', { class: 'games' }, BLANKS.map((b) => card(b.name, b.note, shot(b.name, b.make), () => go(b.make()))))),
      part === 'mine' ? null : mineBox,
    ];
    const d = ui.dialog(body, { title: 'Neyle başlayalım?', class: 'start', actions: [btn('Dosyadan aç', async () => { if (await files.openFile()) d.close(); }, { icon: 'upload' }), btn('Kapat', () => d.close())] });
    const fill = (rows) => {
      mineBox.hidden = !rows.length && part !== 'mine';
      mine.replaceChildren(...(rows.length ? rows.map((r) => h('div', { class: 'gcell' }, card(r.name + (r.id === doc.p.id ? ' (açık)' : ''), ago(r.time), r.thumb ? h('span', { class: 'gpic' }, h('img', { src: r.thumb, alt: '' })) : h('span', { class: 'gpic none' }, icon('scenes')), async () => { if (r.id !== doc.p.id) { try { await files.save(); await files.load(r); } catch (e) { toast(e.message, { kind: 'warn' }); return; } } d.close(); }),
        tool('trash', `${r.name}: sil`, async () => { if (await ui.confirm('Oyun silinsin mi?', `“${r.name}” kalıcı olarak silinecek. Bu geri alınamaz.`, 'Sil', true)) { await files.drop(r.id); if (r.id === doc.p.id) await files.start(OM.project.blank(), { save: false }); fill(await files.list(1)); } }))) : [h('p', { class: 'hint' }, 'Henüz kayıtlı oyunun yok. Bir şey yaptığın anda kendiliğinden buraya kaydolur.')]));
    };
    files.list().then(fill).then(() => files.list(8000)).then((rows) => { if (d.el.open) fill(rows); });
    return d;
  };

  /* ================= yardım ================= */
  const help = () => {
    const touch = matchMedia('(pointer: coarse)').matches;
    const keys = touch
      ? [['Dokun', 'Seç. Parçalar’da dokunduğun parça sahneye eklenir'], ['Tutup sürükle', 'Listelerdeki parçayı, davranışı ya da bloğu taşı'], ['Basılı tut', 'Sahnede menüyü açar'], ['Boşluğu sürükle', 'Sahneyi kaydır'], ['İki parmak', 'Yaklaş, uzaklaş, kaydır']]
      : [['Ctrl Enter', 'Oyna, durdur'], ['Ctrl Z / Ctrl Y', 'Geri al, yinele'], ['Ctrl D', 'Çoğalt; art arda basınca aynı aralıkla dizer'], ['Ctrl C / X / V', 'Kopyala, kes, yapıştır'], ['Alt + sürükle', 'Kopyasını sürükle'], ['Ok tuşları', 'Bir piksel kaydır; Shift ile on'], ['Del', 'Sil'], ['Ctrl A', 'Hepsini seç'], ['PgUp / PgDn', 'Öne, arkaya; Shift ile en öne, en arkaya'], ['X / K', 'Yüzünü çevir, kilitle'], ['F / Shift F', 'Açılış ekranını, bütün sahneyi göster'], ['Tekerlek', 'Sahneyi kaydır; Ctrl ile yaklaş'], ['Boşluk + sürükle', 'Sahneyi kaydır'], ['Esc', 'Seçimi bırak, sürüklemeden vazgeç']];
    ui.dialog([
      h('ol', { class: 'steps' }, [['Parçayı sürükle.', 'Parçalar’dan zemin ve kahraman al, sahneye bırak. Dokunmak da olur.'], ['Davranış bırak.', '“Kovala”, “Toplanabilir” gibi davranışları nesnenin üstüne bırak; ayarları Özellikler’de.'], ['Yetmezse kural yaz.', 'Kurallar’da blokları dizerek “puan 10 olunca oyunu kazan” gibi cümleler kur.'], ['Oyna ve paylaş.', 'Oyna ile dene. “Oyunu indir” tek bir HTML dosyası verir: internetsiz, telefonda da açılır.']].map(([b, t]) => h('li', null, h('b', null, b), ' ', t))),
      h('p', { class: 'hint' }, 'Aynı nesnenin bütün kopyaları davranışlarını, kurallarını ve fiziğini paylaşır; yeri, boyu, rengi ve yazısı kopyaya özeldir. Bir kopya farklı davransın istersen ' + (touch ? 'basılı tut' : 'sağ tıkla') + ', “Ayrı nesne yap”.'),
      h('table', { class: 'keys' }, h('tbody', null, keys.map(([k, t]) => h('tr', null, h('th', null, k), h('td', null, t))))),
    ], { title: 'Nasıl yapılır', class: 'help', actions: [] });
  };

  /* ================= klavye ================= */
  const typing = (n) => n instanceof Element && (n.matches('input:not([type=checkbox]):not([type=color]),textarea,select') || n.isContentEditable);
  const onKey = (e) => {
    if (e.defaultPrevented || document.querySelector('dialog[open]') || ui.dragging) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.length === 1 ? e.key.toLocaleLowerCase('tr') : e.key, on = (fn) => { e.preventDefault(); fn(); };
    if (mod && k === 'Enter') return on(() => (player ? stop() : play()));
    if (player) { if (k === 'Escape' && !document.fullscreenElement) on(stop); return undefined; }
    if (mod && k === 's') return on(() => { files.save(); toast('Oyunun her değişiklikte kendiliğinden kaydediliyor.', { time: 2500 }); });
    if (typing(e.target)) return undefined;
    if (mod && k === 'z') return on(e.shiftKey ? actions.redo : actions.undo);
    if (mod && k === 'y') return on(actions.redo);
    if (k === '?') return on(help);
    if (doc.view === 'kurallar') { if (rules.key(e)) e.preventDefault(); return undefined; }
    const at = document.activeElement, free = !at || at === document.body || mid.contains(at) || !!at.closest('.layers');
    if (!free) { if (k === 'Escape') { at.blur(); stage.canvas.focus({ preventScroll: true }); } return undefined; }
    if (mod) {
      if (k === 'd') on(stage.again); else if (k === 'c') { if (doc.copy()) on(() => {}); } else if (k === 'x') { if (doc.copy()) on(actions.remove); } else if (k === 'v') { if (doc.canPaste) on(() => doc.paste()); } else if (k === 'a') on(() => doc.select(doc.scene.items.filter((i) => !i.lock).map((i) => i.id)));
      return undefined;
    }
    const step = e.shiftKey ? 10 : 1, go = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[k];
    if (go && doc.sel.size && !at.closest('.layers')) return on(() => doc.patch((i) => ({ x: i.x + go[0], y: i.y + go[1] }), 'nudge'));
    switch (k) {
      case 'Delete': case 'Backspace': return on(actions.remove);
      case 'Escape': return on(() => doc.select([]));
      case 'PageUp': return on(() => doc.order(e.shiftKey ? 'top' : 1));
      case 'PageDown': return on(() => doc.order(e.shiftKey ? 'bottom' : -1));
      case 'f': return on(() => stage.fit(e.shiftKey ? 'world' : 'start'));
      case 'x': return doc.sel.size ? on(stage.flip) : undefined;
      case 'k': return doc.sel.size ? on(stage.lock) : undefined;
      case '+': case '=': return on(() => stage.zoomAt(1.25));
      case '-': return on(() => stage.zoomAt(1 / 1.25));
      case ' ': if (at === stage.canvas || at === document.body) { e.preventDefault(); if (!e.repeat) stage.hold(true); } return undefined;
      default: return undefined;
    }
  };

  /* ================= açılış ================= */
  const boot = async () => {
    const root = document.getElementById('app');
    await Promise.race([OM.fonts.load(), new Promise((ok) => setTimeout(ok, 1500))]);
    top = topbar();
    root.replaceChildren(top, panels.tabs.left, middle(), panels.tabs.right);
    const small = matchMedia('(max-width: 759px)'), tight = matchMedia('(max-width: 1099px)'), size = () => panels.tabs.setMode(small.matches ? 'small' : tight.matches ? 'tight' : 'wide');
    shareMenu(top.querySelector('.brand')).catch((e) => console.warn(e));
    small.addEventListener('change', size); tight.addEventListener('change', size); size(); panels.tabs.layout();
    stage.mount(stageBox);
    mid.querySelector('.zslot').replaceWith(stage.zoomLabel);
    stage.canvas.addEventListener('click', () => { if (doc.sel.size) panels.peek(); });
    window.addEventListener('keydown', onKey); window.addEventListener('keyup', (e) => { if (e.key === ' ') stage.hold(false); }); window.addEventListener('blur', () => stage.hold(false));
    doc.on('write', () => { panels.tabs.show('props', true); requestAnimationFrame(() => requestAnimationFrame(() => { const a = panels.props.el.querySelector('textarea'); if (a) { a.focus(); a.select(); } })); });
    files.acceptDrops(document.body);
    const rows = await files.list(1).catch(() => []);
    let opened = false;
    if (rows.length) try { await files.load(rows[0]); opened = true; files.catchUp().catch((e) => console.warn(e)); } catch (e) { console.warn(e); }
    if (!opened) { doc.open(OM.templates.list[0].make()); startDialog(); }
    root.classList.add('ready');
  };

  return { boot, play, stop, startDialog, help, get player() { return player; } };
});
