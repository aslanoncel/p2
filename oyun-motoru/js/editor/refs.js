/*
 * Göndermeler: davranış ayarlarında ve bloklarda seçilen şeylerin (nesne, değişken, sahne,
 * ses, tuş...) seçenek listeleri ve küçük resimleri. Seçici her yerde aynı görünsün diye tek yerde.
 */
OM.editor('refs', function (OM) {
  'use strict';
  const { ui, doc } = OM;
  const ROLE = { '@oyuncu': 'Oyuncu', '@dusman': 'Düşman', '@esya': 'Eşya', '@mermi': 'Mermi', '@zemin': 'Zemin' };
  const ROLE_ICON = { '@hepsi': 'layers', '@oyuncu': 'run', '@dusman': 'hazard', '@esya': 'collect', '@mermi': 'shoot', '@zemin': 'ladder', '@ben': 'star', '@oteki': 'hand', '@imlec': 'pointer' };

  /** Türün (ya da kopyanın) çıkartma görünümlü küçük resmi. */
  const thumb = (type, size = 28, item) => {
    const L = OM.look.of(type, item), dpr = Math.min(window.devicePixelRatio || 1, 2) > 1 ? 2 : 1.5, cv = OM.art.makeCanvas(size * dpr, size * dpr), c = cv.getContext('2d'), def = L.kind === 'sprite' ? OM.art.defs[L.sprite] : null;
    if (def && def.stretch) [L.w, L.h] = def.thumb || [Math.min(L.w, 110), Math.min(L.h, 70)];
    const text = L.kind === 'text' ? doc.fill(L.text) : '';
    if (L.kind === 'text') L.w = OM.look.textWidth(L, text);
    const room = size - (size > 40 ? 12 : 5), k = Math.min(room / L.w, room / L.h, 2.4);
    c.scale(dpr, dpr); c.translate(size / 2, size / 2); c.scale(k, k);
    OM.look.draw(c, L, { scale: k * dpr, images: doc.p.images, text, edge: L.kind === 'text' ? 'dark' : 'white' });
    cv.style.width = cv.style.height = size + 'px'; cv.className = 'thumb';
    return cv;
  };
  const libThumb = (id, size) => {
    if (id[0] === '@' || id.startsWith('emoji:')) return thumb({ body: {}, behaviors: [], ...OM.library.create(id, { project: { types: [], vars: doc.p.vars }, scene: doc.scene }).type }, size);
    const cv = OM.art.thumb(id, size, { dpr: Math.min(window.devicePixelRatio || 1, 2) > 1 ? 2 : 1.5, pad: size > 40 ? 12 : 5 });
    cv.className = 'thumb';
    return cv;
  };
  const bgThumb = (spec, w = 96) => {
    const cv = OM.art.makeCanvas(w * 1.5, w * 1.5 * 0.5625), c = cv.getContext('2d'), k = cv.width / 960;
    c.scale(k, k); OM.backgrounds.draw(c, spec, 960, 540, 0, 0, 0, k);
    cv.style.width = w + 'px'; cv.style.height = Math.round(w * 0.5625) + 'px'; cv.className = 'thumb bg';
    return cv;
  };
  /** Sahnenin açılıştaki görüntüsü; oyunun kendi çizimiyle. */
  const sceneThumb = (project, sceneId, w) => {
    const { w: W, h: H } = project.screen, dpr = 1.5, cv = OM.art.makeCanvas(w * dpr, (w * dpr * H) / W), k = cv.width / W;
    const g = new OM.game.Game({ ...project, start: sceneId || project.start });
    g.fade = 0; const c = cv.getContext('2d'); c.scale(k, k); g.draw(c, k, 1);
    cv.className = 'thumb scene';
    return cv;
  };

  const typeOptions = (list = doc.p.types, near) => list.map((t) => ({ value: t.id, label: near ? near(t.name) : t.name, thumb: () => thumb(t, 28) }));
  const whoOptions = () => [{ value: '@hepsi', label: 'Her şey', icon: 'layers' }, ...Object.entries(ROLE).map(([value, label]) => ({ value, label: value === '@zemin' || value === '@oyuncu' ? label : `${label} (hepsi)`, icon: ROLE_ICON[value] }))];
  const own = () => doc.p.types.filter((t) => !t.hud);

  /**
   * Seçenek grupları. ctx: { none: boş seçeneğin adı, type: kuralın sahibi }
   * Kütüphaneden bir şey seçilirse değer "lib:kimlik" olur; settle() onu gerçek türe çevirir.
   */
  const groups = (slot, ctx = {}) => {
    switch (slot) {
      case 'who': return [{ options: whoOptions() }, { label: 'Oyunumdaki nesneler', options: typeOptions(own()) }];
      case 'obj': return [
        { options: [{ value: '@ben', label: 'kendim', icon: 'star' }, { value: '@oteki', label: 'temas edilen', icon: 'hand' }, { value: '@oyuncu', label: 'oyuncu', icon: 'run' }, { value: '@imlec', label: 'imleç', icon: 'pointer' }, { value: '@dusman', label: 'en yakın düşman', icon: 'hazard' }, { value: '@esya', label: 'en yakın eşya', icon: 'collect' }] },
        { label: 'En yakındaki', options: typeOptions(own()) }];
      case 'type': return [
        { options: ctx.none ? [{ value: '', label: ctx.none, icon: 'close' }] : [] }, { label: 'Oyunumdaki nesneler', options: typeOptions(own()) },
        ...OM.library.tabs.filter(([id]) => ['hero', 'enemy', 'item', 'gear', 'ground'].includes(id)).map(([, label, ids]) => ({ label: `Kütüphane: ${label}`, options: ids.map((id) => ({ value: 'lib:' + id, label: OM.library.nameOf(id), thumb: () => libThumb(id, 28) })) }))];
      case 'var': return [{ options: [...(ctx.none ? [{ value: '', label: ctx.none, icon: 'close' }] : []), ...doc.p.vars.map((v) => ({ value: v.id, label: v.name }))] }];
      case 'scene': return [
        { options: [{ value: '@sonraki', label: 'Sonraki sahneye geç', icon: 'right' }, { value: '@bastan', label: 'Bu sahneyi baştan başlat', icon: 'restart' }, { value: '@ilk', label: 'Oyunun başına dön', icon: 'home' }, { value: '@kazan', label: 'Oyunu kazan', icon: 'goal' }, { value: '@kaybet', label: 'Oyunu kaybet', icon: 'close' }] },
        { label: 'Sahneler', options: doc.p.scenes.map((s) => ({ value: s.id, label: s.name, icon: 'scenes' })) }];
      case 'sound': return [
        { options: [{ value: '', label: 'Sessiz', icon: 'mute' }] }, { label: 'Eklediklerim', options: Object.entries(doc.p.sounds).map(([value, s]) => ({ value, label: s.name, icon: 'music' })) },
        { label: 'Hazır sesler', options: Object.entries(OM.audio.sounds).map(([value, s]) => ({ value, label: s.name, icon: 'sound' })) }];
      case 'music': return [
        { options: [{ value: '', label: 'Müzik yok', icon: 'mute' }] }, { label: 'Eklediklerim', options: Object.entries(doc.p.sounds).map(([value, s]) => ({ value, label: s.name, icon: 'music' })) },
        { label: 'Hazır müzikler', options: Object.entries(OM.audio.songs).map(([value, s]) => ({ value, label: s.name, icon: 'music' })) }];
      case 'key': return [{ options: OM.input.keys.map(([value]) => ({ value, label: OM.input.names[value] })) }];
      case 'fx': return [{ options: Object.entries(OM.particles.kinds).map(([value, k]) => ({ value, label: k.name })) }];
      case 'bg': return [{ options: OM.backgrounds.order.map((id) => ({ value: id, label: OM.backgrounds.defs[id].name, thumb: () => bgThumb({ id }, ctx.big ? 96 : 40) })) }];
      case 'sprite': return [
        { label: 'Eklediğim resimler', options: Object.entries(doc.p.images).map(([value, d]) => ({ value, label: d.name || 'Resim', thumb: () => thumb({ kind: 'image', image: value, w: d.w, h: d.h }, 28) })) },
        ...OM.library.tabs.filter(([id]) => id !== 'ui' && id !== 'emoji').map(([, label, ids]) => ({ label, options: ids.filter((id) => !OM.art.defs[id].ghost).map((id) => ({ value: id, label: OM.library.nameOf(id), thumb: () => libThumb(id, 28) })) }))];
      case 'beh': return [{ options: (ctx.type ? ctx.type.behaviors.map((b) => b.id) : OM.behaviors.order).map((id) => ({ value: id, label: OM.behaviors.defs[id].name, icon: OM.behaviors.defs[id].icon })) }];
      default: return [{ options: (ctx.options || []).map(([value, label]) => ({ value, label })) }];
    }
  };
  const find = (slot, value, ctx) => { for (const g of groups(slot, ctx)) for (const o of g.options) if (o.value === value) return o; return null; };
  /** Kütüphaneden seçilen parçayı oyuna ekler ve tür kimliğini verir. Bir edit() içinden çağrılmalı. */
  const settle = (value) => (typeof value === 'string' && value.startsWith('lib:') ? doc.typeFor(value.slice(4)).id : value);
  /** Seçilen sesi dinletir. */
  const hear = (slot, value) => {
    const a = OM.actions.audio(); a.unlock();
    if (slot === 'sound') a.play(value, (doc.p.sounds[value] || {}).src);
    if (slot === 'music') { a.music(value, (doc.p.sounds[value] || {}).src); clearTimeout(hear.t); hear.t = setTimeout(() => a.stopMusic(), 6000); }
  };
  /** Seçici altındaki ek işler: yeni değişken, ses dosyası ekle. */
  const footer = (slot, pick) => {
    if (slot === 'var') return [{ icon: 'plus', label: 'Yeni değişken…', fn: async () => { const name = await ui.ask('Yeni değişken', '', { yes: 'Ekle' }); if (name) pick(doc.addVar(name).id); } }];
    if (slot === 'sound' || slot === 'music') return [{ icon: 'upload', label: 'Ses dosyası ekle…', fn: () => OM.files.pickSound((id) => pick(id)) }];
    if (slot === 'sprite') return [{ icon: 'upload', label: 'Resim ekle…', fn: () => OM.files.pickImage((id) => pick(id)) }];
    return null;
  };

  /** Bir türe eklenebilecek davranışlar, gruplarıyla. */
  const behaviorGroups = (type) => OM.behaviors.groups.map(([id, label]) => ({
    label, options: OM.behaviors.order.filter((b) => OM.behaviors.defs[b].group === id && !(type && (type.behaviors.some((x) => x.id === b) || !OM.actions.fits(type, b)))).map((b) => ({ value: b, label: OM.behaviors.defs[b].name, icon: OM.behaviors.defs[b].icon, note: OM.behaviors.defs[b].hint })),
  }));

  return { thumb, libThumb, bgThumb, sceneThumb, groups, find, settle, hear, footer, behaviorGroups, ROLE };
});
