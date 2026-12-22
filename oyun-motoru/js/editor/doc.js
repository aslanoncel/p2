/*
 * Belge: açık proje, seçim, geri alma ve projeyi değiştiren bütün komutlar.
 *
 * Kural: proje yalnızca edit() içinde (ya da begin/commit arasında) değiştirilir. Her
 * edit tek bir geri alma adımıdır; aynı anahtarla art arda gelenler birleşir.
 *
 * Olaylar: open (yeni proje), change (içerik değişti), live (sürükleme sürüyor),
 *          select (seçim), scene (etkin sahne), view (sahne/kurallar görünümü).
 */
OM.editor('doc', function (OM) {
  'use strict';
  const { uid, clone } = OM.util;
  const P = OM.project;
  const DEPTH = 150;

  const heard = {};
  const on = (ev, fn) => { for (const k of ev.split(' ')) (heard[k] = heard[k] || []).push(fn); };
  const emit = (ev, data) => { for (const fn of (heard[ev] || []).slice()) fn(data); };

  let p = P.blank(), sceneId = p.scenes[0].id, typeId = null, sel = new Set();
  let past = [], future = [], gesture = null, mergeKey = '', mergeAt = 0, clip = null, view = 'sahne', owner = '@sahne';

  const scene = () => p.scenes.find((s) => s.id === sceneId) || p.scenes[0];
  const type = (id) => p.types.find((t) => t.id === id) || null;
  const item = (id) => scene().items.find((i) => i.id === id) || null;
  const typeOf = (it) => type(it.type);
  const picked = () => scene().items.filter((i) => sel.has(i.id));

  /* ---------- geçmiş ---------- */
  /* Eklenen resim ve sesler büyük olabilir: metne çevrilmez, başvuru olarak saklanır.
     Bu yüzden images ve sounds nesneleri yerinde değiştirilmez, yenisiyle değiştirilir. */
  const snap = () => ({ json: JSON.stringify({ ...p, images: 0, sounds: 0 }), images: p.images, sounds: p.sounds, sceneId, sel: [...sel], typeId });
  const restore = (s) => {
    p = JSON.parse(s.json); p.images = s.images; p.sounds = s.sounds;
    const moved = sceneId !== s.sceneId;
    sceneId = p.scenes.some((x) => x.id === s.sceneId) ? s.sceneId : p.scenes[0].id;
    typeId = type(s.typeId) ? s.typeId : null;
    sel = new Set(s.sel.filter((id) => item(id)));
    if (owner !== '@sahne' && !type(owner)) owner = '@sahne';
    if (moved) emit('scene');
    emit('select'); emit('change');
  };
  const push = (s) => { past.push(s); if (past.length > DEPTH) past.shift(); future = []; };

  let depth = 0;
  const edit = (fn, key = '') => {
    if (gesture || depth) { const r = fn(p, scene()); if (gesture) emit('live'); return r; }     // içteki düzenleme dıştakinin adımına katılır
    const now = Date.now(), join = key && key === mergeKey && now - mergeAt < 1200, before = join ? null : snap();
    let r;
    depth++;
    try { r = fn(p, scene()); } finally { depth--; }
    if (!join) push(before); else future = [];
    mergeKey = key; mergeAt = now;
    emit('change');
    return r;
  };
  const begin = () => { if (!gesture) gesture = snap(); };
  const commit = () => { if (!gesture) return; const g = gesture; gesture = null; mergeKey = ''; if (JSON.stringify({ ...p, images: 0, sounds: 0 }) !== g.json || p.images !== g.images) { push(g); emit('change'); } else emit('live'); };
  const cancel = () => { if (!gesture) return; const g = gesture; gesture = null; restore(g); };
  const undo = () => { if (gesture || !past.length) return false; future.push(snap()); mergeKey = ''; restore(past.pop()); return true; };
  const redo = () => { if (gesture || !future.length) return false; past.push(snap()); mergeKey = ''; restore(future.pop()); return true; };

  const open = (project, o = {}) => {
    p = project; sceneId = o.scene && p.scenes.some((s) => s.id === o.scene) ? o.scene : p.start; typeId = null; sel = new Set(); past = []; future = []; gesture = null; mergeKey = ''; view = 'sahne'; owner = '@sahne';
    emit('open'); emit('scene'); emit('select'); emit('view'); emit('change');
  };

  /* ---------- seçim ---------- */
  const select = (ids, more) => {
    const list = [].concat(ids).filter((id) => id && item(id));
    if (!more) sel = new Set(list); else for (const id of list) if (sel.has(id) && more === 'toggle') sel.delete(id); else sel.add(id);
    const kinds = new Set(picked().map((i) => i.type));
    typeId = kinds.size === 1 ? [...kinds][0] : null;
    if (typeId) owner = typeId;
    emit('select');
  };
  const selectType = (id) => { sel = new Set(); typeId = type(id) ? id : null; if (typeId) owner = typeId; emit('select'); };
  const setScene = (id) => { if (id === sceneId || !p.scenes.some((s) => s.id === id)) return; sceneId = id; sel = new Set(); typeId = null; emit('scene'); emit('select'); };
  const setView = (v, own) => { if (own) owner = own; if (view === v && !own) return; view = v; emit('view'); };

  /* ---------- parça ekleme ---------- */
  const steers = ['platformer', 'topdown', 'thruster', 'follow', 'flap', 'sling'];
  const steerOf = (t) => (t.behaviors.find((b) => steers.includes(b.id)) || {}).id;
  const kit = (t) => t.behaviors.map((b) => b.id).sort().join();
  /**
   * Kütüphane parçasının türü. Oyunda aynı davranışları taşıyan bir eşi varsa onu kullanır:
   * yirmi altın yirmi kopyadır, yirmi ayrı nesne değil. Davranışı değiştirilmişse ya da sahne
   * yerçekimsizse (kedi zıplamaz, dört yöne yürür) fabrikadan çıkmış gibi yenisi kurulur.
   */
  const typeFor = (lib) => {
    const made = OM.library.create(lib, { project: p, scene: scene() }), have = p.types.find((t) => t.lib === lib && kit(t) === kit(made.type));
    if (have) return have;
    p.types.push(...made.also, made.type);
    return made.type;
  };
  const putItem = (t, x, y, more) => { const it = { id: uid('i'), type: t.id, x: Math.round(x), y: Math.round(y), ...more }; scene().items.push(it); return it; };
  /** ref: kütüphane kimliği ya da { type } */
  const place = (ref, x, y, more) => edit(() => {
    const t = typeof ref === 'string' ? typeFor(ref) : type(ref.type), it = putItem(t, x, y, more);
    select(it.id);
    return it;
  });

  /* ---------- kopyalarla ilgili komutlar ---------- */
  const duplicate = (dx = 24, dy = 24) => {
    const list = picked();
    if (!list.length) return;
    edit((q, s) => {
      const made = list.map((i) => ({ ...clone(i), id: uid('i'), x: i.x + dx, y: i.y + dy }));
      s.items.push(...made); select(made.map((i) => i.id));
    });
  };
  const remove = () => {
    const list = picked();
    if (!list.length) return 0;
    edit((q, s) => { s.items = s.items.filter((i) => !sel.has(i.id)); select([]); });
    return list.length;
  };
  /** how: 'top' | 'bottom' | 1 | -1 */
  const order = (how) => edit((q, s) => {
    const mine = picked(), rest = s.items.filter((i) => !sel.has(i.id));
    if (how === 'top') s.items = [...rest, ...mine];
    else if (how === 'bottom') s.items = [...mine, ...rest];
    else {
      const a = s.items, idx = a.map((i, n) => (sel.has(i.id) ? n : -1)).filter((n) => n >= 0);
      for (const n of how > 0 ? idx.reverse() : idx) { const m = n + how; if (a[m] && !sel.has(a[m].id)) [a[n], a[m]] = [a[m], a[n]]; }
    }
  });
  const copy = () => { const list = picked(); if (!list.length) return false; clip = clone({ items: list, types: [...new Set(list.map((i) => i.type))].map(type), shift: 0 }); clip.images = p.images; return true; };
  const paste = (at) => {
    if (!clip) return false;
    edit((q, s) => {
      for (const t of clip.types) {
        if (type(t.id)) continue;
        q.types.push({ ...clone(t), name: P.uniqueName(q.types, t.name) });
        if (t.image && !q.images[t.image] && clip.images[t.image]) q.images = { ...q.images, [t.image]: clip.images[t.image] };
      }
      clip.shift += 24;
      const cx = clip.items.reduce((n, i) => n + i.x, 0) / clip.items.length, cy = clip.items.reduce((n, i) => n + i.y, 0) / clip.items.length;
      const made = clip.items.map((i) => ({ ...clone(i), id: uid('i'), x: Math.round(at ? at[0] + i.x - cx : i.x + clip.shift), y: Math.round(at ? at[1] + i.y - cy : i.y + clip.shift) }));
      s.items.push(...made); select(made.map((i) => i.id));
    });
    return true;
  };
  /** Seçili kopyaları kendi başına bir nesneye çevirir: artık ötekilerden bağımsız değişirler. */
  const split = () => edit((q) => {
    const list = picked(), t = clone(typeOf(list[0]));
    t.id = uid('t'); t.name = P.uniqueName(q.types, t.name);
    q.types.push(t);
    for (const i of list) i.type = t.id;
    select(list.map((i) => i.id));
    return t;
  });
  /** Seçili kopyaların alanını değiştirir. */
  const patch = (o, key) => edit(() => { for (const i of picked()) { const v = typeof o === 'function' ? o(i) : o; for (const k in v) if (v[k] === undefined) delete i[k]; else i[k] = v[k]; } }, key && key + [...sel].join());

  /* ---------- davranışlar ---------- */
  /** Eklenen davranış ve yanında gelenler: { beh, also: [tür], replaced: davranış adı } */
  const addBehavior = (tid, id) => {
    const t = type(tid), def = OM.behaviors.defs[id];
    if (!t || !def) return null;
    if (t.behaviors.some((b) => b.id === id)) return { had: true };
    return edit((q) => {
      const out = { also: [], replaced: null }, beh = { id, on: true, p: {} };
      if (steers.includes(id)) { const old = t.behaviors.find((b) => steers.includes(b.id)); if (old) { out.replaced = OM.behaviors.defs[old.id].name; t.behaviors = t.behaviors.filter((b) => b !== old); } }
      t.behaviors.push(beh);
      if (def.setup) def.setup(t, beh.p);
      for (const [key, , slot, , opt] of def.params) {
        if (slot !== 'type' || !opt || !opt.make || beh.p[key]) continue;
        const have = q.types.find((x) => x.lib === opt.make), made = have || (() => { const m = OM.library.create(opt.make, { project: q, scene: scene() }); q.types.push(...m.also, m.type); out.also.push(m.type); return m.type; })();
        beh.p[key] = made.id;
      }
      out.beh = beh;
      return out;
    });
  };
  const removeBehavior = (tid, id) => edit((q) => { const t = type(tid); t.behaviors = t.behaviors.filter((b) => b.id !== id); for (const s of q.scenes) for (const i of s.items) if (i.type === tid && i.p) delete i.p[id]; });

  /* ---------- sahneler ---------- */
  const addScene = (o = {}) => edit((q) => {
    const now = scene(), s = P.scene(P.uniqueName(q.scenes, `Sahne ${q.scenes.length + 1}`), { bg: clone(now.bg), gravity: now.gravity, music: now.music, ...o });
    q.scenes.splice(q.scenes.indexOf(now) + 1, 0, s);
    setScene(s.id);
    return s;
  });
  const copyScene = (id) => edit((q) => {
    const from = q.scenes.find((s) => s.id === id), s = clone(from);
    s.id = uid('s'); s.name = P.uniqueName(q.scenes, from.name); for (const i of s.items) i.id = uid('i');
    q.scenes.splice(q.scenes.indexOf(from) + 1, 0, s); setScene(s.id);
  });
  const removeScene = (id) => edit((q) => {
    if (q.scenes.length < 2) return;
    const n = q.scenes.findIndex((s) => s.id === id);
    q.scenes.splice(n, 1); P.forget(q, 'scene', id);
    if (q.start === id) q.start = q.scenes[0].id;
    if (sceneId === id) { sceneId = q.scenes[Math.max(n - 1, 0)].id; sel = new Set(); typeId = null; emit('scene'); emit('select'); }
  });
  const moveScene = (id, to) => edit((q) => { const n = q.scenes.findIndex((s) => s.id === id), [s] = q.scenes.splice(n, 1); q.scenes.splice(to > n ? to - 1 : to, 0, s); });

  /* ---------- değişkenler, resimler, sesler ---------- */
  const addVar = (name) => edit((q) => { const v = { id: uid('v'), name: P.uniqueName(q.vars, name || 'Değişken'), value: 0 }; q.vars.push(v); return v; });
  const removeVar = (id) => edit((q) => { q.vars = q.vars.filter((v) => v.id !== id); P.forget(q, 'var', id); });
  const addImage = (def) => edit((q) => { const id = uid('r'); q.images = { ...q.images, [id]: def }; return id; });
  const addSound = (def) => edit((q) => { const id = uid('z'); q.sounds = { ...q.sounds, [id]: def }; return id; });
  const removeSound = (id) => edit((q) => { const { [id]: _, ...rest } = q.sounds; q.sounds = rest; P.forget(q, 'sound', id); for (const s of q.scenes) if (s.music === id) s.music = ''; });
  /** Resimden nesne kurar. */
  const imageType = (def, imageId) => {
    const k = Math.min(1, 160 / Math.max(def.w, def.h)), t = { id: uid('t'), lib: '', name: P.uniqueName(p.types, (def.name || 'Resim').slice(0, 30)), kind: 'image', image: imageId, w: Math.max(8, Math.round(def.w * k)), h: Math.max(8, Math.round(def.h * k)), color: '', role: 'diger', hud: false, body: { kind: 'none' }, behaviors: [], scripts: [] };
    p.types.push(t);
    return t;
  };

  /* ---------- editörde gösterilecek değerler ---------- */
  /** Yazılardaki {Puan} gibi göndermeleri ilk değerleriyle doldurur. */
  const fill = (text) => String(text ?? '').replace(/\{([^{}]+)\}/g, (all, n) => {
    const key = n.trim().toLocaleLowerCase('tr'), v = p.vars.find((x) => x.name.toLocaleLowerCase('tr') === key);
    return v ? OM.ui.fmt(v.value) || String(v.value) : key === 'süre' ? '0:00' : key === 'sahne' ? scene().name : all;
  });
  /** Yazı kutusunun enini yazıya göre ayarlar. */
  const fitText = (t, it) => {
    const src = it && it.text !== undefined ? it : t, L = OM.look.of(t, { ...it, w: undefined }), w = Math.max(16, Math.round(OM.look.textWidth({ ...L, rows: OM.look.rowsOf(L.text) }, fill(L.text))));
    if (it) { const old = it.w || t.w; it.w = w; if (t.align === 'left') it.x = Math.round(it.x + (w - old) / 2); else if (t.align === 'right') it.x = Math.round(it.x - (w - old) / 2); } else src.w = w;
  };

  return {
    on, emit, edit, begin, commit, cancel, undo, redo, open,
    get p() { return p; }, get scene() { return scene(); }, get sel() { return sel; }, get typeId() { return typeId; }, get view() { return view; }, get owner() { return owner; },
    get canUndo() { return past.length > 0; }, get canRedo() { return future.length > 0; }, get busy() { return !!gesture; }, get canPaste() { return !!clip; },
    type, item, typeOf, picked, select, selectType, setScene, setView,
    typeFor, place, putItem, duplicate, remove, order, copy, paste, split, patch, addBehavior, removeBehavior, steerOf,
    addScene, copyScene, removeScene, moveScene, addVar, removeVar, addImage, addSound, removeSound, imageType, fill, fitText,
  };
});
