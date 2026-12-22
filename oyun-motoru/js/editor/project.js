/*
 * Proje: editörün düzenlediği ve oyunun çalıştırdığı düz JSON.
 *
 *   { format, version, id, name, screen, start, vars, types, images, sounds, scenes }
 *   tür   : { id, name, lib, kind, sprite|image|emoji|text, w, h, color, role, hud, body, behaviors, scripts }
 *   kopya : { id, type, x, y, w, h, rot, flip, alpha, color, text, p, lock, hidden }   (x,y merkez)
 *   sahne : { id, name, bg, world, gravity, music, items, scripts }   (items sırası = önde/arkada)
 *
 * Davranışlar, fizik ve kurallar türe aittir, bütün kopyalar paylaşır; konum, boy ve
 * renk kopyaya aittir.
 */
OM.editor('project', function (OM) {
  'use strict';
  const { uid, clone, num, clamp } = OM.util;
  const FORMAT = 'oyun-tezgahi';

  const scene = (name = 'Sahne 1', o = {}) => ({ id: uid('s'), name, bg: { id: 'gunduz' }, world: { w: 960, h: 540 }, gravity: 1, music: '', items: [], scripts: [], ...o });
  const blank = (name = 'Yeni oyun') => {
    const s = scene();
    return {
      format: FORMAT, version: 1, id: uid('p'), name, screen: { w: 960, h: 540 }, start: s.id,
      vars: [{ id: 'puan', name: 'Puan', value: 0 }, { id: 'can', name: 'Can', value: 3 }],
      types: [], images: {}, sounds: {}, scenes: [s],
    };
  };

  const uniqueName = (list, want) => {
    const names = new Set(list.map((x) => x.name.toLocaleLowerCase('tr')));
    if (!names.has(want.toLocaleLowerCase('tr'))) return want;
    const base = want.replace(/ \d+$/, '');
    let n = 2;
    while (names.has(`${base} ${n}`.toLocaleLowerCase('tr'))) n++;
    return `${base} ${n}`;
  };

  /** Bloklardaki her (tanım, argümanlar) çiftini gezer. */
  const eachBlock = (list, fn) => {
    for (const b of list || []) {
      if (!b || !b.op) continue;
      fn(b);
      for (const k in b.a || {}) if (OM.blocks.isBlock(b.a[k])) eachBlock([b.a[k]], fn);
      eachBlock(b.b, fn); eachBlock(b.e, fn);
    }
  };
  const allScripts = (p) => [...p.types.map((t) => t.scripts), ...p.scenes.map((s) => s.scripts)];

  /** kind: 'type' | 'var' | 'scene' | 'sound'. Silinen kimliğe bakan her ayarı boşaltır. */
  const forget = (p, kind, id) => {
    const like = { type: ['type', 'who', 'obj'], var: ['var'], scene: ['scene'], sound: ['sound'] }[kind];
    const blankOf = (slot) => (slot === 'obj' ? '@ben' : slot === 'who' ? '@hepsi' : slot === 'scene' ? '@sonraki' : '');
    for (const list of allScripts(p)) {
      eachBlock(list, (b) => { const d = OM.blocks.defs[b.op]; if (d) for (const k in d.args) if (like.includes(d.args[k][0]) && b.a && b.a[k] === id) b.a[k] = blankOf(d.args[k][0]); });
    }
    const clean = (id2, params) => { const d = OM.behaviors.defs[id2]; if (d && params) for (const [key, , slot, def] of d.params) if (like.includes(slot) && params[key] === id) params[key] = slot === 'who' ? def : slot === 'scene' ? '@sonraki' : ''; };
    for (const t of p.types) { for (const b of t.behaviors) clean(b.id, b.p); if (kind === 'var' && t.var === id) t.var = ''; }
    for (const s of p.scenes) for (const i of s.items) for (const b in i.p || {}) clean(b, i.p[b]);
  };

  const removeType = (p, id) => {
    p.types = p.types.filter((t) => t.id !== id);
    for (const s of p.scenes) s.items = s.items.filter((i) => i.type !== id);
    forget(p, 'type', id);
  };
  const countOf = (p, typeId) => p.scenes.reduce((n, s) => n + s.items.filter((i) => i.type === typeId).length, 0);

  /** Değişkenin adı değişince yazılardaki {Ad} göndermeleri de değişir. */
  const renameVar = (p, id, name) => {
    const v = p.vars.find((x) => x.id === id), from = v.name;
    v.name = name;
    const fix = (s) => (typeof s === 'string' ? s.replace(/\{([^{}]+)\}/g, (all, n) => (n.trim().toLocaleLowerCase('tr') === from.toLocaleLowerCase('tr') ? `{${name}}` : all)) : s);
    for (const t of p.types) { t.text = fix(t.text); for (const b of t.behaviors) for (const k in b.p || {}) b.p[k] = fix(b.p[k]); }
    for (const s of p.scenes) for (const i of s.items) { if (i.text !== undefined) i.text = fix(i.text); for (const b in i.p || {}) for (const k in i.p[b]) i.p[b][k] = fix(i.p[b][k]); }
    for (const list of allScripts(p)) eachBlock(list, (b) => { for (const k in b.a || {}) b.a[k] = fix(b.a[k]); });
  };

  /** Dosyadan gelen projeyi denetler, eksikleri tamamlar. Uygun değilse hata fırlatır. */
  const normalize = (raw) => {
    if (!raw || typeof raw !== 'object' || raw.format !== FORMAT || !Array.isArray(raw.scenes) || !raw.scenes.length) throw new Error('Bu dosya bir Oyun Tezgâhı projesi değil.');
    if (num(raw.version) > 1) throw new Error('Bu proje daha yeni bir sürümle yapılmış.');
    const p = clone(raw), str = (v, or) => (typeof v === 'string' && v ? v : or);
    p.version = 1; p.id = str(p.id, uid('p')); p.name = str(p.name, 'Oyun').slice(0, 80);
    p.screen = { w: clamp(num(p.screen && p.screen.w, 960), 200, 2000), h: clamp(num(p.screen && p.screen.h, 540), 200, 2000) };
    p.vars = (Array.isArray(p.vars) ? p.vars : []).filter((v) => v && v.id).map((v) => ({ ...v, name: str(v.name, 'Değişken') }));
    p.images = p.images && typeof p.images === 'object' ? p.images : {}; p.sounds = p.sounds && typeof p.sounds === 'object' ? p.sounds : {};
    for (const k in p.images) if (!/^data:image\//.test(p.images[k].src)) delete p.images[k];
    for (const k in p.sounds) if (!/^data:audio\//.test(p.sounds[k].src)) delete p.sounds[k];
    p.types = (Array.isArray(p.types) ? p.types : []).filter((t) => t && t.id).map((t) => ({
      ...t, name: str(t.name, 'Nesne'), kind: str(t.kind, 'sprite'), w: num(t.w, 40) || 40, h: num(t.h, 40) || 40, role: str(t.role, 'diger'),
      body: { kind: 'none', ...t.body }, behaviors: (t.behaviors || []).filter((b) => b && OM.behaviors.defs[b.id]).map((b) => ({ ...b, p: b.p || {} })), scripts: Array.isArray(t.scripts) ? t.scripts : [],
    }));
    const known = new Set(p.types.map((t) => t.id));
    p.scenes = p.scenes.map((s, i) => ({
      ...s, id: str(s.id, uid('s')), name: str(s.name, `Sahne ${i + 1}`), bg: s.bg && OM.backgrounds.defs[s.bg.id] ? s.bg : { id: 'gunduz' },
      world: { w: clamp(num(s.world && s.world.w, p.screen.w), p.screen.w, 20000), h: clamp(num(s.world && s.world.h, p.screen.h), p.screen.h, 20000) },
      gravity: num(s.gravity, 1), music: str(s.music, ''), scripts: Array.isArray(s.scripts) ? s.scripts : [],
      items: (Array.isArray(s.items) ? s.items : []).filter((it) => it && known.has(it.type)).map((it) => ({ ...it, id: str(it.id, uid('i')), x: num(it.x), y: num(it.y) })),
    }));
    if (!p.scenes.some((s) => s.id === p.start)) p.start = p.scenes[0].id;
    return p;
  };

  return { FORMAT, blank, scene, uniqueName, eachBlock, allScripts, forget, removeType, countOf, renameVar, normalize };
});
