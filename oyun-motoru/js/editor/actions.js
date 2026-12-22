/*
 * Eylemler: belge komutlarını kullanıcıya anlatarak yapanlar. "Kapının anahtarı da eklendi",
 * "puanı ekranda göster" gibi yol gösteren bildirimler buradan çıkar.
 */
OM.editor('actions', function (OM) {
  'use strict';
  const { ui, doc } = OM;
  const { toast } = ui;

  let player = null;
  const audio = () => (player = player || new OM.audio.Audio());

  const told = new Set();       // her öğüt, açık projede bir kez verilir
  const once = (key, fn) => { if (told.has(key)) return; told.add(key); fn(); };

  /* Bazı bildirimler zamanla boşa düşer: "Geri al" yalnızca son işlem için doğrudur, öneri de
     söylediği yapılınca gereksizdir. Böyleleri belge değişince kendiliğinden kalkar. */
  let notes = [];
  const note = (el, stale) => { notes.push([el, stale]); };
  doc.on('change', () => { notes = notes.filter(([el, stale]) => { if (el.isConnected && stale()) el.remove(); return el.isConnected; }); });
  doc.on('open', () => { for (const [el] of notes) el.remove(); notes = []; told.clear(); });
  const undoable = (text) => note(toast(text, { action: 'Geri al', fn: doc.undo }), () => true);
  const offer = (key, done, text, o) => once(key, () => note(toast(text, o), done));

  const hasLib = (lib) => doc.p.types.some((t) => t.lib === lib && doc.p.scenes.some((s) => s.items.some((i) => i.type === t.id)));
  const showsVar = (id) => { const v = doc.p.vars.find((x) => x.id === id); return !v || doc.scene.items.some((i) => { const t = doc.typeOf(i); return t.var === id || (t.kind === 'text' && String(i.text ?? t.text).toLocaleLowerCase('tr').includes(`{${v.name.toLocaleLowerCase('tr')}}`)); }); };

  const used = (id) => doc.p.scenes.some((s) => s.items.some((i) => i.type === id)), lives = () => { const v = doc.p.vars.find((q) => q.id === 'can'); return v ? v.value : 3; };

  /** Yeni konan parçanın eksiğini söyler. */
  const advise = (type) => {
    const beh = (id) => type.behaviors.find((b) => b.id === id);
    if (beh('lock') && beh('lock').p.key) { const key = doc.type(beh('lock').p.key); if (key && !used(key.id)) return offer('key', () => used(key.id), `${type.name}, “${key.name}” ister. Onu da sahneye koyalım mı?`, { action: 'Koy', fn: () => OM.stage.add({ type: key.id }) }); }
    if (beh('teleport') && doc.scene.items.filter((i) => i.type === type.id).length === 1 && !beh('teleport').p.to) return once('portal', () => toast('Portal çiftle çalışır: bir tane daha bırak, giren ötekinden çıkar.'));
    if (beh('collect') && beh('collect').p.var !== '' && !showsVar(beh('collect').p.var || 'puan')) return offer('score', () => showsVar(beh('collect') ? beh('collect').p.var || 'puan' : 'puan'), 'Puanı ekranda göstermek ister misin?', { action: 'Göster', fn: () => OM.stage.add('@score') });
    if (beh('health') && type.role === 'oyuncu' && !showsVar('can')) return offer('hearts', () => showsVar('can'), `${type.name} ${lives()} canla başlar. Kalpleri ekrana koyalım mı?`, { action: 'Koy', fn: () => OM.stage.add('@hearts') });
    if (beh('sling') === undefined && type.sprite === 'slingshot') return once('sling', () => toast('Fırlatmak için sapanın üstüne bir top koy ve ona “Çek ve fırlat” davranışını ver.'));
    if (beh('spawner') && !beh('spawner').p.type) return once('spawner', () => toast('Üreticinin ne çıkaracağını Özellikler’den seç.'));
    return undefined;
  };

  const addBehavior = (tid, id) => {
    const type = doc.type(tid), def = OM.behaviors.defs[id];
    if (!type) return toast('Önce sahneden bir nesne seç, sonra davranışa dokun.');
    if (!fits(type, id)) return toast(`“${type.name}” ekrana sabit bir arayüz parçası; bu davranış ona uymaz.`);
    const r = doc.addBehavior(tid, id);
    if (!r) return undefined;
    if (r.had) return toast(`${type.name} zaten “${def.name}” davranışını taşıyor.`);
    const n = OM.project.countOf(doc.p, tid), many = n > 1 ? ` (${n} kopyasına birden)` : '';
    let text = r.replaced ? `“${def.name}”, “${r.replaced}” davranışının yerine geçti.` : `${type.name}: “${def.name}” eklendi${many}.`;
    if (r.also.length) text += ` ${r.also.map((t) => t.name).join(', ')} de Oyunumda listesine kondu.`;
    undoable(text);
    OM.panels.reveal(id);
    return r;
  };

  const remove = () => { const n = doc.remove(); if (n) undoable(n > 1 ? `${n} kopya silindi.` : 'Silindi.'); };
  const removeType = (id) => {
    const t = doc.type(id), n = OM.project.countOf(doc.p, id);
    doc.edit((p) => { OM.project.removeType(p, id); doc.select([]); });
    undoable(n ? `${t.name} ve ${n} kopyası silindi.` : `${t.name} silindi.`);
  };
  const removeScene = (id) => { const s = doc.p.scenes.find((x) => x.id === id); doc.removeScene(id); undoable(`${s.name} silindi.`); };
  const split = () => { const t = doc.split(); toast(`Artık ayrı bir nesne: “${t.name}”. Değişiklikler yalnızca onu etkiler.`); };

  /** Yerçekimi değişince zıplayan kahraman işe yaramaz (ya da tersi); düzeltmeyi önerir. */
  const setGravity = (v) => {
    const was = doc.scene.gravity;
    doc.edit((p, s) => { s.gravity = v; }, 'gravity');
    if ((was === 0) === (v === 0)) return;
    const from = v === 0 ? 'platformer' : 'topdown', to = v === 0 ? 'topdown' : 'platformer';
    const t = doc.scene.items.map(doc.typeOf).find((x) => x.behaviors.some((b) => b.id === from));
    if (t) toast(v === 0 ? `Yerçekimi kalktı. ${t.name} dört yöne yürüsün mü?` : `Yerçekimi geldi. ${t.name} koşup zıplasın mı?`, { action: 'Evet', fn: () => doc.edit(() => { doc.addBehavior(t.id, to); if (v) delete t.body.gravity; }) });
  };

  /** Arayüz parçaları fizik dünyasında değildir; onlara yalnızca bunlar yakışır. */
  const HUD = ['button', 'bob', 'spin', 'oscillate', 'lifetime'];
  const fits = (type, id) => (type.hud ? HUD.includes(id) : true);

  /** Nesnenin görünüşünü değiştirir; boyunu korur, en-boy oranını yeni görsele uydurur. */
  const setSprite = (t, id) => doc.edit((p) => {
    const def = OM.art.defs[id], im = p.images[id];
    if (def) {
      if (!def.stretch) t.w = Math.max(6, Math.round((t.h * def.w) / def.h));
      else if (t.kind !== 'sprite' || !(OM.art.defs[t.sprite] || {}).stretch) { t.w = def.w; t.h = def.h; }
      t.kind = 'sprite'; t.sprite = id; t.color = def.color || ''; delete t.image;
    } else if (im) { t.kind = 'image'; t.image = id; t.color = ''; t.w = Math.max(6, Math.round((t.h * im.w) / im.h)); delete t.sprite; } else return;
    for (const s of p.scenes) for (const i of s.items) if (i.type === t.id) { delete i.color; if (!(def && def.stretch) && i.h) i.w = Math.max(6, Math.round((i.h * t.w) / t.h)); }
  });
  /** Ekrana sabitlenen parçanın konumu artık ekranın köşesinden ölçülür. */
  const setHud = (t, on) => doc.edit((p) => {
    t.hud = on;
    const F = OM.stage.frame(), { w, h } = p.screen;
    for (const s of p.scenes) for (const i of s.items) {
      if (i.type !== t.id) continue;
      const f = s === doc.scene ? F : { x: 0, y: 0 };
      if (on) { i.x = OM.util.clamp(i.x - f.x, 10, w - 10); i.y = OM.util.clamp(i.y - f.y, 10, h - 10); } else { i.x += f.x; i.y += f.y; }
    }
    if (on) t.behaviors = t.behaviors.filter((b) => HUD.includes(b.id));
  });

  /** Seçili kopyaları hizalar ya da aralarını eşitler. */
  const align = (how) => doc.edit(() => {
    const F = OM.stage.frame(), list = doc.picked().map((i) => ({ i, b: OM.stage.boxOf(i, F) }));
    if (list.length < 2) return;
    const L = Math.min(...list.map((q) => q.b.l)), R = Math.max(...list.map((q) => q.b.r)), T = Math.min(...list.map((q) => q.b.t)), B = Math.max(...list.map((q) => q.b.b));
    if (how === 'dx' || how === 'dy') {
      const [lo, hi, k] = how === 'dx' ? ['l', 'r', 'x'] : ['t', 'b', 'y'];
      list.sort((p, q) => p.b[lo] + p.b[hi] - q.b[lo] - q.b[hi]);
      const room = (how === 'dx' ? R - L : B - T) - list.reduce((n, q) => n + q.b[hi] - q.b[lo], 0), gap = room / (list.length - 1);
      let at = how === 'dx' ? L : T;
      for (const q of list) { q.i[k] = Math.round(q.i[k] + at - q.b[lo]); at += q.b[hi] - q.b[lo] + gap; }
      return;
    }
    for (const { i, b } of list) {
      const dx = { l: L - b.l, r: R - b.r, cx: (L + R - b.l - b.r) / 2 }[how], dy = { t: T - b.t, b: B - b.b, cy: (T + B - b.t - b.b) / 2 }[how];
      if (dx !== undefined) i.x = Math.round(i.x + dx); if (dy !== undefined) i.y = Math.round(i.y + dy);
    }
  });

  const undo = () => { if (!doc.undo()) toast('Geri alınacak bir şey yok.', { time: 1600 }); };
  const redo = () => { if (!doc.redo()) toast('Yinelenecek bir şey yok.', { time: 1600 }); };

  return { audio, advise, fits, setSprite, setHud, align, addBehavior, remove, removeType, removeScene, split, setGravity, undo, redo, undoable, once, showsVar, hasLib };
});
