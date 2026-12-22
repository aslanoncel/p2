/*
 * Paneller: Parçalar (kütüphane), Davranışlar, Özellikler, Katmanlar ve sahne şeridi.
 * Hepsi belgeyi dinler; belgeyi yalnızca doc ve actions üzerinden değiştirir.
 */
OM.editor('panels', function (OM) {
  'use strict';
    const { ui, doc, refs, stage, actions, library } = OM;
  const { h, icon, tool, btn, drag, ghost, form, section, fmt, lazy, see, railed } = ui;
  const HOLD = 260;

  /* ================= Parçalar ================= */
  /** ref: kütüphane kimliği ya da { type } */
  const dragPart = (e, ref) => {
    let t, g;
    const touch = e.pointerType === 'touch';
    drag(e, {
      cursor: 'grabbing', hold: HOLD,
      start() {
        if (doc.view !== 'sahne') return false;
        t = stage.typeOfRef(ref);
        g = ghost(typeof ref === 'string' ? refs.libThumb(ref, 72) : refs.thumb(t, 72), -36, touch ? -84 : -36);
        return undefined;
      },
      move(x, y, ev) { g.move(x, y); g.show(!stage.dragOver(t, x, y, { touch, free: ev.ctrlKey || ev.metaKey })); },
      drop() { stage.dropPart(ref); },
      end() { g.remove(); stage.dragOut(); },
    });
  };

  const parts = (() => {
    const tiles = [];
    const tile = (id) => {
      const emoji = id.startsWith('emoji:'), name = library.nameOf(id), pic = h('span', { class: 'pic' });
      const b = h('button', { type: 'button', class: 'tile' + (emoji ? ' emo' : ''), title: emoji ? undefined : `${name}: sahneye sürükle ya da dokun`, 'aria-label': emoji ? `Emoji ${name}` : name, onpointerdown: (e) => dragPart(e, id), onclick: () => stage.add(id) }, pic, emoji ? null : h('span', null, name));
      tiles.push([b, pic, id, name.toLocaleLowerCase('tr')]);
      return b;
    };
    const MARK = { hero: 'cat', ground: 'grass', enemy: 'slime', item: 'coin', gear: 'door', decor: 'tree' };
    const mark = (id) => (MARK[id] ? OM.art.thumb(MARK[id], 34, { dpr: 2, pad: 2 }) : icon({ ui: 'text', shape: 'shapes', emoji: 'smile', mine: 'star' }[id]));

    const mineGrid = h('div', { class: 'grid' }), mine = h('section', { class: 'cat', 'data-cat': 'mine' }, h('h3', null, 'Oyunumda'), mineGrid);
    const secs = [{ id: 'mine', label: 'Oyunumda', mark: mark('mine'), el: mine }, ...library.tabs.map(([id, label, ids]) => ({ id, label, mark: mark(id), el: h('section', { class: 'cat', 'data-cat': id }, h('h3', null, label), h('div', { class: 'grid' + (id === 'emoji' ? ' emos' : '') }, ids.map(tile))) }))];
    const find = h('input', { type: 'search', class: 'in find', placeholder: 'Parça ara', 'aria-label': 'Parça ara', autocomplete: 'off', spellcheck: false });
    const none = h('p', { class: 'hint', hidden: true }, 'Bu adla bir parça yok. Kendi resmini “Oyunumda” bölümünden ekleyebilirsin.');
    const P = railed('parts', secs, find);
    P.shelf.append(none);
    for (const [, pic, id] of tiles) see(P.shelf, pic, () => refs.libThumb(id, id.startsWith('emoji:') ? 34 : 62));
    find.addEventListener('input', () => {
      const q = find.value.trim().toLocaleLowerCase('tr'); let any = false;
      for (const [b, , , name] of tiles) { b.hidden = !!q && !name.includes(q); any = any || !b.hidden; }
      for (const s of secs) s.el.hidden = !!q && (s.el === mine || ![...s.el.querySelectorAll('.tile')].some((b) => !b.hidden));
      none.hidden = any; P.shelf.scrollTop = 0; P.shelf.scrollLeft = 0;
    });

    /* Oyundaki nesneler */
    let was = '';
    const refresh = () => {
      const list = doc.p.types, key = list.map((t) => [t.id, t.name, t.sprite, t.image, t.color, t.text, t.plate, t.max, t.emoji, OM.project.countOf(doc.p, t.id)].join()).join('|') + doc.p.id;
      if (key !== was) {
        was = key;
        const up = h('button', { type: 'button', class: 'tile add', title: 'Bilgisayarındaki ya da telefonundaki bir resmi parça yap', onclick: () => OM.files.pickImage((id) => OM.files.placeImage(id)) }, h('span', { class: 'pic' }, icon('image')), h('span', null, 'Resim ekle'));
        mineGrid.replaceChildren(...list.map((t) => {
          const n = OM.project.countOf(doc.p, t.id);
          return h('button', { type: 'button', class: 'tile', 'data-type': t.id, title: `${t.name}: dokun, ayarlarını aç; sürükle, bir kopya koy`, onpointerdown: (e) => dragPart(e, { type: t.id }), onclick: () => { doc.selectType(t.id); tabs.show('props'); } },
            h('span', { class: 'pic' }, refs.thumb(t, 62)), h('span', null, t.name), h('b', { class: 'badge' + (n ? '' : ' zero') }, String(n)));
        }), up);
      }
      for (const b of mineGrid.querySelectorAll('[data-type]')) b.setAttribute('aria-pressed', String(b.dataset.type === doc.typeId));
    };
    doc.on('change select open', lazy(refresh));
    return { ...P, refresh, focusSearch: () => find.focus() };
  })();

  /* ================= Davranışlar ================= */
  const dragBehavior = (e, id) => {
    let g; const def = OM.behaviors.defs[id], touch = e.pointerType === 'touch';
    drag(e, {
      cursor: 'grabbing', hold: HOLD,
      start() { g = ghost(h('div', { class: 'behghost' }, icon(def.icon), h('span', null, def.name)), 10, touch ? -62 : 8); document.documentElement.classList.add('drop-beh'); },
      move(x, y) { g.move(x, y); stage.aim(x, y); },
      drop(x, y) {
        const it = stage.unaim(), over = document.elementFromPoint(x, y);
        if (it) { if (!doc.sel.has(it.id)) doc.select(it.id); actions.addBehavior(it.type, id); } else if (over && over.closest('.props') && doc.typeId) actions.addBehavior(doc.typeId, id);
        else if (over && stage.el.contains(over)) ui.toast('Davranışı bir nesnenin tam üstüne bırak.');
      },
      end() { g.remove(); stage.unaim(); document.documentElement.classList.remove('drop-beh'); },
    });
  };
  const behs = (() => {
    const all = new Map(), hint = h('p', { class: 'hint' });
    const secs = OM.behaviors.groups.map(([id, label]) => ({
      id, label, mark: icon({ kontrol: 'run', hareket: 'patrol', etki: 'collect', uretim: 'shoot', dunya: 'camera' }[id]),
      el: h('section', { class: 'cat', 'data-cat': id }, h('h3', null, label), OM.behaviors.order.filter((b) => OM.behaviors.defs[b].group === id).map((b) => {
        const d = OM.behaviors.defs[b], n = h('button', { type: 'button', class: 'beh g-' + id, onpointerdown: (e) => dragBehavior(e, b), onclick: () => actions.addBehavior(doc.typeId, b) }, h('span', { class: 'bi' }, icon(d.icon)), h('span', { class: 'bt' }, h('b', null, d.name), h('small', null, d.hint)));
        all.set(b, n);
        return n;
      })),
    }));
    const P = railed('behs', secs, hint);
    const refresh = () => {
      const t = doc.type(doc.typeId);
      hint.replaceChildren(...(t ? [h('b', null, t.name), ' için bir davranışa dokun ya da onu sahnedeki nesnenin üstüne sürükle.'] : ['Bir davranışı sahnedeki nesnenin üstüne sürükle.']));
      for (const [id, n] of all) { const has = !!t && t.behaviors.some((b) => b.id === id); n.classList.toggle('has', has); n.hidden = !!t && !actions.fits(t, id); }
    };
    doc.on('change select open', lazy(refresh));
    return { ...P, refresh };
  })();

  /* ================= Özellikler ================= */
  const props = (() => {
    const el = h('div', { class: 'panel props' });
    let key = '', F = form(), openBeh = null;
    const copies = () => doc.picked(), T = () => doc.type(doc.typeId);
    /** Seçili kopyaların ortak değeri; farklıysa null. */
    const same = (fn) => { const l = copies(); if (!l.length) return undefined; const v = fn(l[0]); return l.every((i) => fn(i) === v) ? v : null; };
    /** Seçim, türün bütün kopyalarıysa değer türe yazılır: sonradan konanlar da öyle olsun. */
    const wide = () => { const t = T(), n = copies().length; return !n || n === OM.project.countOf(doc.p, t.id); };
    const look = (k, dflt) => ({
      get: () => { const t = T(), v = copies().length ? same((i) => i[k] ?? t[k] ?? dflt) : t[k] ?? dflt; return v; },
      set: (v) => doc.edit(() => { const t = T(); if (wide()) { t[k] = v; for (const i of copies()) delete i[k]; } else for (const i of copies()) i[k] = v; }, 'look' + k + doc.typeId + [...doc.sel].join()),
    });
    const typeField = (k, dflt) => ({ get: () => T()[k] ?? dflt, set: (v) => doc.edit(() => { T()[k] = v; }, 'type' + k + doc.typeId) });
    const bodyField = (k, dflt) => ({ get: () => T().body[k] ?? dflt, set: (v) => doc.edit(() => { T().body[k] = v; }, 'body' + k + doc.typeId) });

    /** Seçici alan: listeyi refs verir, kütüphaneden seçileni türe çevirir. */
    const pick = (label, slot, o, ctx = {}) => {
      const set = (v) => { doc.edit(() => o.set(refs.settle(v))); refs.hear(slot, v); F.sync(); };
      return F.pick(label, { get: o.get, set, options: () => refs.groups(slot, ctx), footer: () => refs.footer(slot, set), none: ctx.none, hint: o.hint, class: o.class });
    };

    /* ---------- davranış kartı ---------- */
    const card = (beh) => {
      const t = T(), def = OM.behaviors.defs[beh.id], many = OM.project.countOf(doc.p, t.id) > 1 && copies().length > 0;
      const cur = () => T().behaviors.find((b) => b.id === beh.id) || beh;
      const vals = () => OM.behaviors.resolve(cur(), copies()[0]);
      const rows = [], own = [];
      for (const [k, label, slot, , o = {}] of def.params) {
        const mk = `beh${t.id}${beh.id}${k}`;
        const get = () => (o.own && copies().length > 1 ? same((i) => OM.behaviors.resolve(cur(), i)[k]) : vals()[k]);
        const set = (v) => {
          if (o.own && copies().length) for (const i of copies()) { i.p = { ...i.p, [beh.id]: { ...(i.p || {})[beh.id], [k]: v } }; if (!many) { cur().p[k] = v; delete i.p[beh.id][k]; } } else cur().p[k] = v;
        };
        const put = (v) => doc.edit(() => set(v), mk + [...doc.sel].join());
        let row;
        if (slot === 'num') row = F.num(label, { get, set: put, ...o });
        else if (slot === 'bool') row = F.check(label, { get, set: put });
        else if (slot === 'text') row = F.text(label, { get, set: put, area: true });
        else if (slot === 'choice') row = F.pick(label, { get, set: put, options: o.options });
        else row = pick(label, slot, { get, set }, { none: o.none || (slot === 'var' ? 'Yok' : ''), type: t });
        if (o.when) F.onsync(() => { row.hidden = !o.when(vals()); });
        (o.own && many ? own : rows).push(row);
      }
      const sw = h('input', { type: 'checkbox', class: 'sw', 'aria-label': `${def.name}: açık`, title: 'Aç ya da kapat', onchange: () => doc.edit(() => { cur().on = sw.checked; }) });
      const fix = tip(t, beh);
      const d = h('details', { class: 'bcard g-' + def.group, 'data-beh': beh.id, open: openBeh === beh.id || opened.has(t.id + beh.id) },
        h('summary', null, h('span', { class: 'bi' }, icon(def.icon)), h('b', null, def.name), tool('trash', `${def.name} davranışını kaldır`, () => { doc.removeBehavior(t.id, beh.id); actions.undoable(`“${def.name}” kaldırıldı.`); }), sw, icon('down', 'chev')),
        h('div', { class: 'in-sec' }, h('p', { class: 'hint' }, def.hint), fix, rows, own.length ? [h('p', { class: 'only' }, 'Yalnızca bu kopya'), own] : null));
      F.onsync(() => { sw.checked = cur().on !== false; d.classList.toggle('off', cur().on === false); });
      sw.addEventListener('click', (e) => e.stopPropagation());
      d.addEventListener('toggle', () => { if (d.open) opened.add(t.id + beh.id); else opened.delete(t.id + beh.id); });
      return d;
    };
    const opened = new Set();
    /** Davranışın çalışması için eksik olan şeyi söyler. */
    const tip = (t, beh) => {
      const p = OM.behaviors.resolve(beh, copies()[0]), say = (text, label, fn) => h('p', { class: 'tip' }, text, label ? btn(label, fn) : null);
      if (beh.id === 'spawner' && !p.type) return say('Aşağıdan ne üreteceğini seç; seçmezsen bir şey çıkmaz.');
      if (beh.id === 'platformer' && doc.scene.gravity === 0) return say('Bu sahnede yerçekimi yok, zıplayan düşmez.', 'Yerçekimini aç', () => doc.edit((q, s) => { s.gravity = 1; }));
      if (beh.id === 'sling' && t.body.kind !== 'dynamic') return say('Fırlaması için fiziği “Hareketli” olmalı.', 'Düzelt', () => doc.edit(() => { t.body.kind = 'dynamic'; }));
      if ((beh.id === 'patrol' || beh.id === 'chase') && t.body.kind === 'static') return say('Zemin gibi sert duruyor; üstüne basılabilir.', '');
      return null;
    };

    /* ---------- nesne ---------- */
    const FIT = { dynamic: 'Yere düşer, itilir, çarpışır.', static: 'Yerinden oynamaz; üstüne basılır, önünü keser.', sensor: 'İçinden geçilir ama değdiği anlaşılır.', none: 'Yalnızca görünür; hiçbir şeye değmez.' };
    const header = (t, n) => {
      const pic = h('span', { class: 'bigpic' }), name = h('input', { class: 'in name', type: 'text', maxlength: '40', 'aria-label': 'Nesnenin adı', autocomplete: 'off', spellcheck: false });
      name.addEventListener('change', () => { const v = name.value.trim(); if (v && v !== T().name) doc.edit((p) => { T().name = ''; T().name = OM.project.uniqueName(p.types, v); }); name.value = T().name; });
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') name.blur(); });
      let drawn = '';
      F.onsync(() => { if (document.activeElement !== name) name.value = T().name; const k = JSON.stringify([T().sprite, T().image, T().color, T().text, T().plate, copies()[0] && [copies()[0].color, copies()[0].text]]); if (k !== drawn) { drawn = k; pic.replaceChildren(refs.thumb(T(), 48, copies()[0] && { color: copies()[0].color, text: copies()[0].text })); } });
      const all = OM.project.countOf(doc.p, t.id);
      return h('div', { class: 'phead' }, pic, h('div', { class: 'pname' }, name, h('small', null, n > 1 ? `${n} kopya seçili` : all > 1 ? `${all} kopyası var` : all ? 'Tek kopya' : 'Sahnede kopyası yok')),
        tool('dots', 'Nesneyle ilgili işler', (e) => ui.menu(e.currentTarget, [
          { icon: 'plus', label: 'Bir kopya daha koy', fn: () => stage.add({ type: t.id }) }, { icon: 'shapes', label: 'Bu sahnedeki bütün kopyalarını seç', fn: () => doc.select(doc.scene.items.filter((i) => i.type === t.id).map((i) => i.id)) },
          n && all > n ? { icon: 'split', label: 'Seçiliyi ayrı nesne yap', fn: actions.split } : null, '-', { icon: 'trash', label: all ? `Nesneyi ve ${all} kopyasını sil` : 'Nesneyi sil', danger: true, fn: () => actions.removeType(t.id) }], { end: true })));
    };

    const appearance = (t) => {
      const rows = [], colored = t.kind !== 'image' && t.kind !== 'emoji' && !(t.kind === 'sprite' && !(OM.art.defs[t.sprite] || {}).color);
      if (t.kind === 'text') {
        const text = look('text', ''), r = F.text('Yazı', { get: text.get, set: (v) => { text.set(v); refit(); }, area: true }), area = r.querySelector('textarea');
        rows.push(r, h('div', { class: 'row end' }, btn('Değişken göster', (e) => ui.chooser(e.currentTarget, { label: 'Yazıya eklenecek değer', groups: [{ options: [...doc.p.vars.map((v) => ({ value: v.name, label: v.name })), { value: 'süre', label: 'Geçen süre', icon: 'timer' }, { value: 'sahne', label: 'Sahnenin adı', icon: 'scenes' }] }], pick: (v) => { const a = area.selectionStart ?? area.value.length, s = area.value; text.set(s.slice(0, a) + `{${v}}` + s.slice(area.selectionEnd ?? a)); refit(); area.blur(); F.sync(); } }), { icon: 'plus' })));
        rows.push(F.pick('Yazı tipi', { get: () => T().font || 'rubik', set: (v) => { doc.edit(() => { T().font = v; }); refit(); }, options: Object.entries(OM.fonts.list).map(([id, f]) => [id, f.name]) }));
        if (!t.plate) rows.push(F.seg('Hiza', { ...typeField('align', 'center'), options: [['left', 'Sol'], ['center', 'Orta'], ['right', 'Sağ']] }), F.check('Kenar çizgisi', { get: () => (T().edge || 'dark') !== 'none', set: (v) => doc.edit(() => { T().edge = v ? 'dark' : 'none'; }) }));
        else rows.push(F.color('Düğme rengi', typeField('plate', '#ff4f2e')));
      }
      if (t.kind === 'hearts' || t.kind === 'bar') rows.push(pick('Neyi göstersin', 'var', { get: () => T().var, set: (v) => { T().var = v; } }), F.num(t.kind === 'hearts' ? 'Kalp sayısı' : 'Doluyken', { ...typeField('max', 3), min: 1, max: 1000 }));
      if (t.kind === 'sprite') rows.push(pick('Görünüş', 'sprite', { get: () => T().sprite, set: (v) => actions.setSprite(T(), v) }));
      if (t.kind === 'image') rows.push(pick('Görünüş', 'sprite', { get: () => T().image, set: (v) => actions.setSprite(T(), v) }), F.check('Pikselleri keskin göster', { get: () => !!(doc.p.images[T().image] || {}).pixel, set: (v) => doc.edit((p) => { p.images = { ...p.images, [T().image]: { ...p.images[T().image], pixel: v } }; }) }));
      if (colored) rows.push(F.color(t.kind === 'text' ? 'Yazı rengi' : 'Renk', { ...look('color', ''), base: t.kind === 'text' ? '#ffffff' : (OM.art.defs[t.sprite] || {}).color || t.color, reset: t.kind === 'sprite' ? 'Kendi rengi' : undefined, set: (v) => look('color').set(v || (t.kind === 'sprite' ? OM.art.defs[t.sprite].color : '')) }));
      if (['text', 'hearts', 'bar', 'sprite', 'image', 'emoji'].includes(t.kind) && !t.behaviors.some((b) => OM.behaviors.defs[b.id].control)) rows.push(F.check('Ekrana sabitle', { get: () => !!T().hud, set: (v) => actions.setHud(T(), v), hint: 'Kamera kayarken yerinde durur: puan, can ve düğmeler için.' }));
      return rows;
    };
    const refit = () => { const t = T(); if (t.kind !== 'text') return; doc.edit(() => { doc.fitText(t); for (const s of doc.p.scenes) for (const i of s.items) if (i.type === t.id) doc.fitText(t, i); }, 'look' + 'text' + doc.typeId + [...doc.sel].join()); };

    const physics = (t) => {
      const rows = [F.pick('Nasıl davransın', { get: () => T().body.kind, set: (v) => doc.edit(() => { T().body.kind = v; }), options: [['dynamic', 'Hareketli'], ['static', 'Sabit ve sert'], ['sensor', 'İçinden geçilir'], ['none', 'Fiziği yok']] }), h('p', { class: 'hint' }, FIT[t.body.kind])];
      const pc = (k, dflt) => ({ get: () => Math.round((T().body[k] ?? dflt) * 100), set: (v) => bodyField(k).set(v / 100), unit: '%', step: 10 });
      if (t.body.kind === 'dynamic') rows.push(F.num('Ağırlık', { ...pc('gravity', 1), min: -500, max: 1000, hint: 'Yerçekiminden ne kadar etkilensin. 0: havada asılı kalır.' }), F.num('Sekme', { ...pc('bounce', 0), min: 0, max: 100 }), F.check('Devrilip yuvarlansın', bodyField('rotates', false)));
      if (t.body.kind === 'dynamic' || t.body.kind === 'static') rows.push(F.num('Sürtünme', { ...pc('friction', (OM.art.defs[t.sprite] || {}).friction ?? 0.5), min: 0, max: 200 }));
      if (t.body.kind === 'static') rows.push(F.check('Alttan geçilsin', { ...bodyField('oneWay', false), hint: 'Oyuncu alttan zıplayıp üstüne çıkabilir.' }));
      if (t.body.kind !== 'none') rows.push(F.pick('Çarpışma şekli', { ...bodyField('shape', 'auto'), options: [['auto', 'Görünüşüne göre'], ['box', 'Dikdörtgen'], ['circle', 'Daire']] }));
      rows.unshift(F.pick('Görevi', { ...typeField('role', 'diger'), options: OM.game.ROLES, hint: 'Davranışlar kimi hedefleyeceğini buradan bilir.' }));
      return rows;
    };

    const place = (t, n) => {
      const patch = (o, k) => doc.patch(o, k), one = n === 1, rows = [];
      if (one) rows.push(h('div', { class: 'pair' }, F.num('x', { get: () => copies()[0] && copies()[0].x, set: (v) => patch({ x: v }, 'x'), min: -4000, max: 24000 }), F.num('y', { get: () => copies()[0] && copies()[0].y, set: (v) => patch({ y: v }, 'y'), min: -4000, max: 24000 })));
      const solidK = (i) => { const q = doc.typeOf(i), d = q.kind === 'sprite' ? OM.art.defs[q.sprite] : null; return !((d && d.stretch) || q.kind === 'bar'); };
      rows.push(h('div', { class: 'pair' },
        F.num('En', { get: () => same((i) => i.w || doc.typeOf(i).w), set: (v) => patch((i) => { const q = doc.typeOf(i), w = i.w || q.w, hh = i.h || q.h; return solidK(i) ? { w: v, h: Math.max(4, Math.round((hh * v) / w)) } : { w: v }; }, 'w'), min: 4, max: 20000 }),
        F.num('Boy', { get: () => same((i) => i.h || doc.typeOf(i).h), set: (v) => patch((i) => { const q = doc.typeOf(i), w = i.w || q.w, hh = i.h || q.h; return solidK(i) ? { h: v, w: Math.max(4, Math.round((w * v) / hh)) } : { h: v }; }, 'h'), min: 4, max: 20000 })));
      rows.push(h('div', { class: 'pair' }, F.num('Açı', { get: () => same((i) => i.rot || 0), set: (v) => patch({ rot: v ? ((v + 540) % 360) - 180 : undefined }, 'rot'), step: 5, unit: '°' }), F.num('Saydamlık', { get: () => { const v = same((i) => i.alpha ?? 1); return v === null ? null : Math.round((1 - v) * 100); }, set: (v) => patch({ alpha: v ? 1 - v / 100 : undefined }, 'alpha'), min: 0, max: 100, step: 5, unit: '%' })));
      rows.push(F.check('Ters baksın', { get: () => !!same((i) => !!i.flip), set: (v) => patch({ flip: v || undefined }) }), F.check('Oyun başlarken gizli', { get: () => !!same((i) => !!i.hidden), set: (v) => patch({ hidden: v || undefined }), hint: 'Bir kural onu “görün” bloğuyla ortaya çıkarabilir.' }));
      if (t && one && OM.project.countOf(doc.p, t.id) > 1 && t.kind !== 'text') {
        const b = btn('Boyunu ve rengini bütün kopyalara ver', () => { const i = copies()[0]; doc.edit((p) => { t.w = i.w || t.w; t.h = i.h || t.h; if (i.color) t.color = i.color; for (const s of p.scenes) for (const k of s.items) if (k.type === t.id) { delete k.w; delete k.h; delete k.color; } }); actions.undoable('Bütün kopyalar aynı boyda ve renkte.'); }, { class: 'wide' });
        F.onsync(() => { const i = copies()[0]; b.hidden = !i || !(i.w && i.w !== t.w || i.h && i.h !== t.h || i.color && i.color !== t.color) || !solidK(i); });
        rows.push(b);
      }
      return rows;
    };

    const align = () => h('div', { class: 'aligns' }, [['l', 'Sola hizala'], ['cx', 'Dikey eksende ortala'], ['r', 'Sağa hizala'], ['t', 'Üste hizala'], ['cy', 'Yatay eksende ortala'], ['b', 'Alta hizala'], ['dx', 'Yatayda eşit aralık'], ['dy', 'Dikeyde eşit aralık']].map(([k, label]) => tool('a-' + k, label, () => actions.align(k), { disabled: k[0] === 'd' && copies().length < 3 })));

    /* ---------- sahne ve oyun ayarları ---------- */
    const sceneRows = () => {
      const s = () => doc.scene, set = (k, key2) => (v) => doc.edit(() => { s()[k] = v; }, key2), bg = () => OM.backgrounds.defs[s().bg.id];
      const bgb = h('button', { type: 'button', class: 'bgpick', 'aria-label': 'Arka planı değiştir', onclick: () => ui.chooser(bgb, { label: 'Arka plan', value: s().bg.id, grid: true, groups: refs.groups('bg', { big: true }), pick: (id) => { doc.edit(() => { s().bg = { id, ...(OM.backgrounds.defs[id].color ? { color: OM.backgrounds.defs[id].color } : {}) }; }); } }) });
      let shown = '';
      F.onsync(() => { const k = JSON.stringify(s().bg); if (k !== shown) { shown = k; bgb.replaceChildren(refs.bgThumb(s().bg, 260), h('span', null, bg().name, icon('down', 'chev'))); } });
      return [
        F.text('Adı', { get: () => s().name, set: set('name'), lazy: true, max: 40 }), h('div', { class: 'row stack' }, h('span', { class: 'lab' }, 'Arka plan'), bgb),
        bg().color ? F.color('Zemin rengi', { get: () => s().bg.color || bg().color, set: (v) => doc.edit(() => { s().bg = { ...s().bg, color: v }; }, 'bgcolor') }) : null,
        F.seg('Yerçekimi', { get: () => s().gravity, set: actions.setGravity, options: [['1', 'Dünya'], ['0.35', 'Ay'], ['0', 'Yok']].map(([v, l, t]) => [Number(v), l, t]), hint: 'Yok: tepeden görünen oyunlar ve uzay için.' }),
        F.num('Gücü', { get: () => Math.round(s().gravity * 100), set: (v) => actions.setGravity(v / 100), min: -300, max: 500, step: 5, unit: '%' }),
        h('div', { class: 'pair' }, F.num('En', { get: () => s().world.w, set: (v) => doc.edit(() => { s().world = { ...s().world, w: v }; }, 'ww'), min: doc.p.screen.w, max: 20000, step: 20 }), F.num('Boy', { get: () => s().world.h, set: (v) => doc.edit(() => { s().world = { ...s().world, h: v }; }, 'wh'), min: doc.p.screen.h, max: 20000, step: 20 })),
        pick('Müzik', 'music', { get: () => s().music || '', set: (v) => { s().music = v; } }),
        h('div', { class: 'row end' }, btn(s().scripts.length ? `Sahnenin kuralları (${s().scripts.length})` : 'Sahneye kural ekle', () => doc.setView('kurallar', '@sahne'), { icon: 'rules' })),
      ];
    };
    const varRows = () => [
      h('p', { class: 'hint' }, 'Oyunun aklında tuttuğu sayılar. Yazılarda {Puan} gibi göster, kurallarda değiştir.'),
      doc.p.vars.map((v) => {
        const cur = () => doc.p.vars.find((x) => x.id === v.id) || v, name = F.text('', { get: () => cur().name, set: (s) => doc.edit((p) => { const others = p.vars.filter((x) => x.id !== v.id); OM.project.renameVar(p, v.id, OM.project.uniqueName(others, s.replace(/[{}]/g, ''))); }), lazy: true, max: 30 }), val = F.text('', { get: () => fmtVal(cur().value), set: (s) => doc.edit(() => { cur().value = readVal(s); }, 'var' + v.id) });
        name.querySelector('input').setAttribute('aria-label', 'Değişkenin adı'); val.querySelector('input').setAttribute('aria-label', `${v.name}: ilk değeri`);
        return h('div', { class: 'var' }, name, val, tool('dots', `${v.name}: seçenekler`, (e) => ui.menu(e.currentTarget, [
          { label: 'Oyun kapansa da saklansın', icon: 'lock', on: !!cur().keep, fn: () => doc.edit(() => { cur().keep = !cur().keep; }) }, { label: 'Her kopyada ayrı tutulsun', icon: 'split', on: !!cur().own, fn: () => doc.edit(() => { cur().own = !cur().own; }) }, '-',
          { icon: 'trash', label: 'Sil', danger: true, fn: () => { doc.removeVar(v.id); actions.undoable(`“${v.name}” silindi.`); } }], { end: true })));
      }),
      h('div', { class: 'row end' }, btn('Yeni değişken', async () => { const n = await ui.ask('Yeni değişken', '', { yes: 'Ekle', text: 'Adı ne olsun? Örneğin: Anahtar sayısı' }); if (n) doc.addVar(n.replace(/[{}]/g, '')); }, { icon: 'plus' })),
    ];
    const fmtVal = (v) => (typeof v === 'number' ? fmt(v) : String(v ?? ''));
    const readVal = (s) => { const q = s.trim().replace(',', '.'); return q !== '' && Number.isFinite(Number(q)) ? Number(q) : s; };

    /* ---------- kurulum ---------- */
    const build = () => {
      F = form();
      const t = T(), n = copies().length, out = [];
      if (n && !t) {
        out.push(h('div', { class: 'phead' }, h('span', { class: 'bigpic' }, icon('layers')), h('div', { class: 'pname' }, h('b', null, `${n} parça seçili`), h('small', null, 'Farklı nesneler; ortak ayarlar gösteriliyor'))), section('Hizala', align(), { key: 'align' }), section('Konum ve boy', place(null, n), { key: 'place' }));
      } else if (t) {
        out.push(header(t, n));
        if (!n) out.push(h('div', { class: 'row end pad' }, btn('Sahneye koy', () => stage.add({ type: t.id }), { icon: 'plus' })));
        if (n > 1) out.push(section('Hizala', align(), { key: 'align' }));
        const add = btn('Davranış ekle', (e) => ui.chooser(e.currentTarget, { label: 'Davranış ekle', search: true, groups: refs.behaviorGroups(T()), pick: (id) => actions.addBehavior(doc.typeId, id) }), { icon: 'plus', class: 'wide' });
        out.push(section('Davranışlar', [t.behaviors.length ? null : h('p', { class: 'hint' }, 'Davranış, nesneye ne yapacağını öğretir: yürü, zıpla, kovala, zarar ver…'), t.behaviors.filter((b) => OM.behaviors.defs[b.id]).map(card), add], { key: 'behs', badge: t.behaviors.length || undefined }));
        out.push(section('Kurallar', [h('p', { class: 'hint' }, t.scripts.length ? `${t.scripts.length} kuralı var.` : 'Davranışların yetmediği yerde: “şu olunca bunu yap”.'), btn(t.scripts.length ? 'Kuralları düzenle' : 'Kural yaz', () => doc.setView('kurallar', t.id), { icon: 'rules', class: 'wide' })], { key: 'rules', badge: t.scripts.length || undefined, closed: !t.scripts.length }));
        out.push(section('Görünüm', appearance(t), { key: 'look' }));
        if (n) out.push(section(n > 1 ? 'Seçili kopyalar' : OM.project.countOf(doc.p, t.id) > 1 ? 'Bu kopya' : 'Konum ve boy', place(t, n), { key: 'place' }));
        else out.push(section('Boy', h('div', { class: 'pair' }, F.num('En', { ...typeField('w', 40), min: 4, max: 20000 }), F.num('Boy', { ...typeField('h', 40), min: 4, max: 20000 })), { key: 'place' }));
        if (!t.hud) out.push(section('Fizik ve görev', physics(t), { key: 'physics', closed: true }));
      } else out.push(section('Sahne', sceneRows(), { key: 'scene' }), section('Değişkenler', varRows(), { key: 'vars', badge: doc.p.vars.length || undefined }));
      el.replaceChildren(...out);
    };
    const shape = () => {
      const t = T(), n = copies().length;
      if (n && !t) return 'mix' + [...doc.sel].join();
      if (t) return ['t', t.id, n, [...doc.sel].join(), t.kind, t.hud, t.plate ? 1 : 0, t.sprite, t.image, t.body.kind, t.scripts.length, OM.project.countOf(doc.p, t.id), t.behaviors.map((b) => b.id + (b.id === 'spawner' ? !!(b.p || {}).type : '')).join(), doc.scene.gravity === 0].join('|');
      return ['s', doc.p.id, doc.scene.id, doc.scene.bg.id, doc.scene.scripts.length, doc.p.vars.map((v) => v.id).join()].join('|');
    };
    let force = false;
    const refresh = () => {
      if (!el.isConnected || el.hidden || !el.offsetParent) { force = force || key !== shape(); return; }
      const k = shape();
      if (k !== key || force) { const keep = k.split('|').slice(0, 2).join() === key.split('|').slice(0, 2).join(), y = el.scrollTop; key = k; force = false; build(); el.scrollTop = keep ? y : 0; } else F.sync();
    };
    doc.on('change live select scene open', lazy(refresh));
    const reveal = (id) => { opened.add(doc.typeId + id); force = true; openBeh = id; requestAnimationFrame(() => { refresh(); openBeh = null; const c = el.querySelector(`[data-beh="${id}"]`); if (c && el.offsetParent) { c.open = true; c.scrollIntoView({ block: 'nearest' }); c.classList.add('fresh'); setTimeout(() => c.classList.remove('fresh'), 900); } }); };
    return { el, refresh, reveal, rebuild: () => { force = true; refresh(); } };
  })();

  /* ================= Katmanlar ================= */
  const layers = (() => {
    const list = h('div', { class: 'laylist' }), el = h('div', { class: 'panel layers' }, h('p', { class: 'hint' }, 'Üstteki önde durur. Sırayı değiştirmek için tutup sürükle.'), list);
    let was = '';
    const refresh = () => {
      if (!el.offsetParent) { was = ''; return; }
      const items = doc.scene.items.slice().reverse(), key = doc.scene.id + items.map((i) => { const t = doc.typeOf(i); return [i.id, t.name, t.sprite, i.color || t.color, i.text ?? t.text, !!i.lock, !!i.hidden].join(); }).join('|');
      if (key !== was) {
        was = key;
        const y = el.scrollTop;
        list.replaceChildren(...(items.length ? items.map(row) : [h('p', { class: 'empty' }, 'Bu sahne henüz boş.')]));
        el.scrollTop = y;
      }
      for (const n of list.children) if (n.dataset.id) n.setAttribute('aria-selected', String(doc.sel.has(n.dataset.id)));
    };
    const row = (i) => {
      const t = doc.typeOf(i), toggle = (k) => (e) => { e.stopPropagation(); doc.edit(() => { const q = doc.item(i.id); if (q[k]) delete q[k]; else q[k] = true; }); };
      const n = h('div', { class: 'lay', role: 'option', tabIndex: 0, 'data-id': i.id }, h('span', { class: 'th' }, refs.thumb(t, 30, { color: i.color, text: i.text })), h('span', { class: 'ln' }, t.kind === 'text' ? String(i.text ?? t.text).split('\n')[0] || t.name : t.name, t.hud ? h('small', null, 'ekranda sabit') : null),
        tool(i.hidden ? 'eyeoff' : 'eye', i.hidden ? 'Oyun başlarken görünsün' : 'Oyun başlarken gizli olsun', toggle('hidden'), { class: i.hidden ? 'set' : '' }), tool(i.lock ? 'lock' : 'unlock', i.lock ? 'Kilidi aç' : 'Kilitle', toggle('lock'), { class: i.lock ? 'set' : '' }));
      n.addEventListener('click', (e) => { if (e.target.closest('.tool')) return; doc.select(i.id, e.shiftKey || e.ctrlKey || e.metaKey ? 'toggle' : false); });
      n.addEventListener('keydown', (e) => { if (e.target === n && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); doc.select(i.id); } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const s = e.key === 'ArrowDown' ? n.nextElementSibling : n.previousElementSibling; if (s) { e.preventDefault(); s.focus(); } } });
      n.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!doc.sel.has(i.id)) doc.select(i.id); OM.stage.context({ x: e.clientX, y: e.clientY }); });
      n.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.tool')) return;
        let to = null; const line = h('div', { class: 'dropline' });
        drag(e, {
          cursor: 'grabbing', hold: HOLD, start() { if (!doc.sel.has(i.id)) doc.select(i.id); n.classList.add('lift'); },
          move(x, y) {
            const box = el.getBoundingClientRect(); if (y < box.top + 30) el.scrollTop -= 10; else if (y > box.bottom - 30) el.scrollTop += 10;
            const rows = [...list.querySelectorAll('.lay')]; to = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (to < 0) to = rows.length;
            if (rows[to]) rows[to].before(line); else list.append(line);
          },
          drop() { if (to !== null) doc.edit((p, s) => { const rev = s.items.slice().reverse(), mark = rev[to], mine = rev.filter((q) => doc.sel.has(q.id)), rest = rev.filter((q) => !doc.sel.has(q.id)); let at = mark ? rest.indexOf(mark) : rest.length; if (at < 0) { let k = to; while (rev[k] && doc.sel.has(rev[k].id)) k++; at = rev[k] ? rest.indexOf(rev[k]) : rest.length; } rest.splice(at, 0, ...mine); s.items = rest.reverse(); }); },
          end() { line.remove(); n.classList.remove('lift'); was = ''; refresh(); },
        });
      });
      return n;
    };
    doc.on('change select scene open', lazy(refresh));
    return { el, refresh };
  })();

  /* ================= sahne şeridi ================= */
  const scenes = (() => {
    const el = h('div', { class: 'strip', role: 'tablist', 'aria-label': 'Sahneler' }), pics = new Map();
    let was = '', timer = 0;
    const paint = (id) => { const slot = pics.get(id); if (!slot) return; try { slot.replaceChildren(refs.sceneThumb(doc.p, id, 116)); } catch (e) { console.error(e); } };
    const menu = (anchor, s) => ui.menu(anchor, [
      { icon: 'edit', label: 'Adını değiştir', fn: () => rename(s) }, { icon: 'copy', label: 'Çoğalt', fn: () => doc.copyScene(s.id) }, { icon: 'flag', label: 'Oyun bu sahneyle başlasın', disabled: doc.p.start === s.id, fn: () => doc.edit((p) => { p.start = s.id; }) },
      { icon: 'rules', label: 'Sahnenin kuralları', fn: () => { doc.setScene(s.id); doc.setView('kurallar', '@sahne'); } }, '-', { icon: 'trash', label: 'Sil', danger: true, disabled: doc.p.scenes.length < 2, fn: () => actions.removeScene(s.id) }]);
    const rename = async (s) => { const n = await ui.ask('Sahnenin adı', s.name, { max: 40 }); if (n) doc.edit((p) => { p.scenes.find((x) => x.id === s.id).name = OM.project.uniqueName(p.scenes.filter((x) => x.id !== s.id), n); }); };
    const card = (s, i) => {
      const pic = h('span', { class: 'spic' }); pics.set(s.id, pic);
      const b = h('div', { class: 'scard', role: 'tab', tabIndex: 0, 'data-scene': s.id, title: `${s.name}. Adını değiştirmek için çift tıkla` }, pic, h('span', { class: 'sname' }, h('i', null, String(i + 1)), h('span', null, s.name), doc.p.start === s.id ? icon('flag', 'st') : null), tool('dots', `${s.name}: seçenekler`, (e) => { e.stopPropagation(); menu(e.currentTarget, s); }));
      b.addEventListener('click', () => doc.setScene(s.id)); b.addEventListener('dblclick', () => rename(s));
      b.addEventListener('keydown', (e) => { if (e.target === b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); doc.setScene(s.id); } const d = { ArrowLeft: 'previousElementSibling', ArrowRight: 'nextElementSibling' }[e.key]; if (d && b[d]) { e.preventDefault(); b[d].focus(); } });
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); menu({ x: e.clientX, y: e.clientY }, s); });
      b.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.tool')) return;
        let to = null; const line = h('div', { class: 'dropbar' });
        drag(e, {
          cursor: 'grabbing', hold: HOLD, start() { b.classList.add('lift'); },
          move(x) { const c = [...el.querySelectorAll('.scard')]; to = c.findIndex((r) => { const q = r.getBoundingClientRect(); return x < q.left + q.width / 2; }); if (to < 0) to = c.length; (c[to] || el.querySelector('.sadd')).before(line); },
          drop() { if (to !== null) doc.moveScene(s.id, to); }, end() { line.remove(); b.classList.remove('lift'); },
        });
      });
      return b;
    };
    const refresh = () => {
      const p = doc.p, key = p.id + p.start + p.scenes.map((s) => s.id + s.name).join('|');
      if (key !== was) { was = key; pics.clear(); el.replaceChildren(...p.scenes.map(card), h('button', { type: 'button', class: 'sadd', title: 'Yeni sahne', onclick: () => doc.addScene() }, icon('plus'), h('span', null, 'Sahne ekle'))); if (el.offsetParent) for (const s of p.scenes) paint(s.id); }
      for (const b of el.querySelectorAll('.scard')) { const on = b.dataset.scene === doc.scene.id; if (on && b.getAttribute('aria-selected') !== 'true' && el.offsetParent) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); b.setAttribute('aria-selected', String(on)); }
      clearTimeout(timer); timer = setTimeout(() => { if (!doc.busy && el.offsetParent) paint(doc.scene.id); }, 350);
    };
    doc.on('change scene open', lazy(refresh));
    /** Dar ekranda şeridin yerine geçen seçici. */
    const pickOne = (anchor) => ui.chooser(anchor, { label: 'Sahneler', value: doc.scene.id, groups: [{ options: doc.p.scenes.map((s) => ({ value: s.id, label: s.name, icon: 'scenes' })) }], pick: doc.setScene, footer: [{ icon: 'plus', label: 'Sahne ekle', fn: () => doc.addScene() }, { icon: 'dots', label: 'Bu sahneyle ilgili işler…', fn: () => menu(anchor, doc.scene) }] });
    return { el, refresh, pickOne, repaint: () => { for (const s of doc.p.scenes) paint(s.id); } };
  })();

  /* ================= sekmeler ================= */
  /* Geniş ekranda iki yan panel; darda tek panelde dört sekme; telefonda alttan açılan panel. */
  const tabs = (() => {
    const NAME = { parts: ['Parçalar', 'parts'], behs: ['Davranışlar', 'wand'], props: ['Özellikler', 'gear'], layers: ['Katmanlar', 'layers'], blocks: ['Bloklar', 'rules'] };
    const left = h('aside', { class: 'dock left', 'aria-label': 'Parçalar ve davranışlar' }), right = h('aside', { class: 'dock right', 'aria-label': 'Özellikler' });
    const now = { left: 'parts', right: 'props', tight: 'parts' };
    let mode = 'wide', shut = false;
    const panel = (id) => ({ parts, behs, props, layers, blocks: OM.rules && OM.rules.palette })[id];
    const sets = () => (doc.view === 'kurallar' ? (mode === 'wide' ? [['blocks'], ['props', 'layers']] : [['blocks', 'props'], []]) : mode === 'wide' ? [['parts', 'behs'], ['props', 'layers']] : [['parts', 'behs', 'props', 'layers'], []]);
    const slot = (side) => (mode === 'wide' ? side : 'tight');
    const fill = (dock, side, ids) => {
      dock.hidden = !ids.length;
      if (!ids.length) { dock.replaceChildren(); return; }
      if (!ids.includes(now[slot(side)])) now[slot(side)] = ids[0];
      const cur = now[slot(side)];
      const bar = h('div', { class: 'tabs', role: 'tablist' }, ids.map((id) => h('button', { type: 'button', role: 'tab', class: 'tab', 'data-tab': id, 'aria-selected': String(id === cur && !shut), onclick: () => { if (mode === 'small' && now.tight === id && !shut) { shut = true; layout(); } else { shut = false; show(id, true); } } }, icon(NAME[id][1]), h('span', null, NAME[id][0]))));
      const body = h('div', { class: 'tabbody' }); body.append(panel(cur).el);
      dock.replaceChildren(bar, body); dock.dataset.tab = cur;
      if (panel(cur).refresh) requestAnimationFrame(panel(cur).refresh);
    };
    const layout = () => { document.documentElement.dataset.mode = mode; document.documentElement.classList.toggle('shut', shut && mode === 'small'); const [a, b] = sets(); fill(left, 'left', a); fill(right, 'right', b); };
    /** Sekmeyi açar. force yoksa telefonda kapalı paneli açmaz. */
    const show = (id, force) => { const [a, b] = sets(), side = a.includes(id) ? 'left' : b.includes(id) ? 'right' : null; if (!side) return; if (shut && !force) { now.tight = id; return layout(); } if (now[slot(side)] !== id || force) { now[slot(side)] = id; layout(); } };
    const visible = (id) => !!(panel(id) && panel(id).el.offsetParent);
    return { left, right, layout, show, visible, get mode() { return mode; }, setMode(m) { if (m === mode) return; mode = m; shut = false; layout(); } };
  })();
  doc.on('view', () => tabs.layout());
  /* Dar düzende sahnedeki parçaya dokunmak ayarlarını açar; kütüphaneden sürükleyip bırakmak açmaz. */
  const peek = () => { if (tabs.mode === 'tight' && doc.view === 'sahne') tabs.show('props'); };

  return { parts, behs, props, layers, scenes, tabs, peek, reveal: (id) => props.reveal(id) };
});
