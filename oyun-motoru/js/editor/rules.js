/*
 * Kurallar: "şu olunca bunu yap" cümleleri. Bloklar soldan sürüklenir, cümledeki boşluklara
 * değerler ve koşullar bırakılır. Ekrandaki her blok, belgedeki listesini ve sırasını bilir;
 * taşıma doğrudan o listelerde yapılır, sonra görünüm yeniden kurulur.
 */
OM.editor('rules', function (OM) {
  'use strict';
  const { clone, num, clamp } = OM.util;
  const { ui, doc, refs, actions } = OM;
  const { h, icon, tool, btn, drag, ghost, lazy, railed } = ui;
  const BL = OM.blocks;
  const COLOR = Object.fromEntries(BL.cats.map(([id, , c]) => [id, c]));
  const isVal = (d) => d.shape === 'val' || d.shape === 'bool';
  /** Yuva bu biçimdeki bloğu alır mı? */
  const takes = (type, shape) => (shape === 'bool' ? type === 'bool' : shape === 'val' && (type === 'num' || type === 'str' || type === 'any'));

  /* Sahnenin kendisi görünmez: konumu, rengi, teması olmaz. O bloklar sahne kurallarında gizlenir. */
  const BODY = new Set(['click', 'touch', 'leave', 'hurt', 'dead', 'outside', 'say', 'show', 'hide', 'skin', 'color', 'size', 'alpha', 'text', 'blink', 'fx', 'touching', 'ground', 'near', 'dist', 'beh', ...BL.order.filter((op) => BL.defs[op].cat === 'hareket')]);
  const onScene = () => doc.owner === '@sahne' || !doc.type(doc.owner);
  const ownerType = () => (onScene() ? null : doc.type(doc.owner));
  const scripts = () => (onScene() ? doc.scene.scripts : ownerType().scripts);

  let picked = null;                       // seçili blok (belgedeki nesnenin kendisi)
  let waiting = null, hintToast = null;    // dokunarak yerleştirilmeyi bekleyen değer ve ipucu

  /* ================= hazır kurallar ================= */
  const K = (op, a = {}, b) => { const n = BL.create(op); Object.assign(n.a, a); if (b) n.b = b; return n; };
  const RECIPES = {
    nesne: [
      ['Oyuncu değince puan ver, yok ol', () => K('touch', {}, [K('add', { v: 'puan', n: 1 }), K('fx', { fx: 'pirilti' }), K('sound', { s: 'altin' }), K('destroy')])],
      ['Tıklanınca patla', () => K('click', {}, [K('fx', { fx: 'patlama' }), K('sound', { s: 'patlama' }), K('destroy')])],
      ['İki saniyede bir zıpla', () => K('every', { s: 2 }, [K('jump', { h: 120 })])],
      ['Oyuncu yaklaşınca konuş', () => K('cond', { c: K('near', { n: 160 }) }, [K('say', { t: 'Merhaba!', s: 2 })])],
      ['Zarar görünce yanıp sön', () => K('hurt', {}, [K('blink', { s: 0.6 }), K('sound', { s: 'vurus' })])],
      ['Yenilince yerine altın bırak', () => K('dead', {}, [K('spawn', { type: 'lib:coin', o: '@ben' })])],
    ],
    sahne: [
      ['Puan 10 olunca oyunu kazan', () => K('varis', { v: 'puan', op: '≥', n: 10 }, [K('win')])],
      ['Düşman kalmayınca sonraki sahne', () => K('cond', { c: K('cmp', { a: K('count', { type: '@dusman' }), op: '=', b: 0 }) }, [K('wait', { s: 1 }), K('scene', { s: '@sonraki' })])],
      ['60 saniye dolunca kaybet', () => K('start', {}, [K('wait', { s: 60 }), K('lose')])],
      ['Gökten altın yağdır', () => K('every', { s: 2 }, [K('spawnAt', { type: 'lib:coin', x: K('rand', { a: 40, b: 920 }), y: 40 })])],
      ['Boşluğa basınca zaman yavaşlasın', () => K('key', { key: 'space' }, [K('slow', { n: 40 }), K('wait', { s: 2 }), K('slow', { n: 100 })])],
    ],
  };
  /** Hazır kuraldaki "lib:coin" gibi göndermeleri oyundaki gerçek nesneye bağlar. */
  const bind = (rule) => { OM.project.eachBlock([rule], (b) => { for (const k in b.a) b.a[k] = refs.settle(b.a[k]); }); if (!doc.p.vars.some((v) => v.id === 'puan')) { const v = doc.p.vars[0]; OM.project.eachBlock([rule], (b) => { if (b.a.v === 'puan') b.a.v = v ? v.id : ''; }); } return rule; };

  /* ================= blok çizimi ================= */
  const parts = (text) => text.split(/(\{\w+\})/).map((s) => s.trim()).filter(Boolean);
  const valueOf = (b, key, def) => (b.a && b.a[key] !== undefined ? b.a[key] : def[1]);
  const SIGNED = new Set(['move', 'goto', 'glide', 'vx', 'vy', 'turn', 'angle', 'setprop', 'add', 'math', 'rand', 'weight', 'pull', 'fn', 'jump']);

  /** Cümledeki boşluk. live: düzenlenebilir mi (palette resim gibi durur). */
  const slot = (b, key, def, path, live) => {
    const [type, , opts] = def, v = valueOf(b, key, def), at = { a: b.a, key, type, dflt: def[1] };
    if (BL.isBlock(v)) { const n = h('span', { class: 'slot full t-' + type }, block(v, { slot: at }, path, live)); n.at = at; return n; }
    if (type === 'bool') { const n = h(live ? 'button' : 'span', { class: 'slot hole', type: live ? 'button' : undefined, title: live ? 'Bir koşul seç ya da buraya bırak' : undefined, 'aria-label': 'Boş koşul', 'data-p': path, onclick: live ? () => fillHole(n, at) : undefined }); n.at = at; return n; }
    if (type === 'num' || type === 'str' || type === 'any') {
      const show = typeof v === 'number' ? ui.fmt(v) : String(v ?? '');
      if (!live) return h('span', { class: 'slot lit t-' + type }, show || '\u00a0');
      const n = h('input', { class: 'slot lit t-' + type, type: 'text', autocomplete: 'off', spellcheck: false, maxlength: '200', 'data-p': path, 'aria-label': BL.defs[b.op].text.replace(/[{}]/g, ''), inputmode: type === 'num' && !SIGNED.has(b.op) ? 'decimal' : 'text' });
      n.value = show; n.at = at;
      const fit = () => { n.style.width = Math.min(Math.max(n.value.length + 0.6, 1.8), 24) + 'ch'; };
      const take = () => { const s = n.value.trim(), q = Number(s.replace(',', '.')); return type === 'num' ? (s === '' || !Number.isFinite(q) ? null : q) : type === 'any' && s !== '' && Number.isFinite(q) ? q : n.value; };
      n.addEventListener('input', () => { fit(); const t = take(); if (t !== null) { doc.edit(() => { b.a[key] = t; }, 'slot' + path); shown = signature(); } });
      n.addEventListener('blur', () => { if (take() === null) { n.value = ui.fmt(num(b.a[key], num(def[1]))); fit(); } });
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter') n.blur(); if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && type === 'num') { e.preventDefault(); const q = num(b.a[key]) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1); n.value = ui.fmt(q); n.dispatchEvent(new Event('input')); } });
      n.addEventListener('focus', () => n.select());
      n.addEventListener('pointerdown', (e) => { if (waiting && takes(type, 'val')) { e.preventDefault(); placeWaiting(at); } });
      fit();
      return n;
    }
    const ctx = { options: opts, type: ownerType(), none: '' };
    const label = type === 'msg' ? v : type === 'color' ? '' : (refs.find(type, v, ctx) || {}).label || (v ? 'silinmiş' : 'seç');
    const n = h(live ? 'button' : 'span', { class: 'slot pick t-' + type + (v ? '' : ' unset'), type: live ? 'button' : undefined, 'data-p': path, 'aria-haspopup': live ? 'listbox' : undefined, style: type === 'color' ? { '--dot': v } : undefined, 'aria-label': type === 'color' ? 'Renk' : undefined },
      type === 'type' && doc.type(v) ? h('span', { class: 'th' }, refs.thumb(doc.type(v), 20)) : null, label ? h('span', null, label) : null, live && type !== 'color' ? icon('down', 'chev') : null);
    n.at = at;
    if (!live) return n;
    const set = (x) => { doc.edit(() => { b.a[key] = refs.settle(x); }); refs.hear(type, x); };
    n.addEventListener('click', () => {
      if (waiting) return;
      if (type === 'color') return ui.palette(n, v, set);
      if (type === 'msg') { const all = new Set(['haber']); for (const list of OM.project.allScripts(doc.p)) OM.project.eachBlock(list, (q) => { const d = BL.defs[q.op]; for (const k in (d || {}).args) if (d.args[k][0] === 'msg' && q.a[k]) all.add(q.a[k]); }); return ui.chooser(n, { label: 'Haber', value: v, groups: [{ options: [...all].map((m) => ({ value: m, label: m, icon: 'talk' })) }], pick: set, footer: [{ icon: 'plus', label: 'Yeni haber…', fn: async () => { const m = await ui.ask('Haberin adı', '', { yes: 'Ekle', text: 'Bir kural haber yollar, başka kurallar onu bekler.' }); if (m) set(m); } }] }); }
      return ui.chooser(n, { label: 'Seç', value: v, groups: refs.groups(type, ctx), footer: refs.footer(type, set), pick: set });
    });
    return n;
  };

  /** at: { list, i } (dizideki yeri) ya da { slot } (değerin durduğu boşluk) */
  function block(b, at, path, live) {
    const d = BL.defs[b.op];
    if (!d) return h('div', { class: 'blk do', style: { '--c': '#6f7f93' } }, h('div', { class: 'ln' }, `Bilinmeyen blok: ${b.op}`));
    b.a = b.a || {};
    const line = (text) => h('div', { class: 'ln' }, parts(text).flatMap((w) => (w[0] === '{' ? slot(b, w.slice(1, -1), d.args[w.slice(1, -1)], path + '/' + w.slice(1, -1), live) : w.split(' ').map((q) => h('span', { class: 'w' }, q)))));
    const n = h(isVal(d) ? 'span' : 'div', { class: `blk ${d.shape} c-${d.cat}` + (d.last ? ' last' : ''), style: { '--c': COLOR[d.cat] }, title: d.note }, line(d.text));
    n.block = b; n.at = at; n.dataset.b = path;
    if (live && picked === b) n.classList.add('sel');
    if (d.shape === 'wrap' || d.shape === 'wrap2') {
      n.append(listOf(b, 'b', path, live));
      if (d.shape === 'wrap2') n.append(h('div', { class: 'ln else' }, d.mid.split(' ').map((q) => h('span', { class: 'w' }, q))), listOf(b, 'e', path, live));
      n.append(h('div', { class: 'ln base' }));
    }
    return n;
  }
  const listOf = (b, key, path, live) => {
    if (!b[key]) b[key] = [];
    const list = b[key], el = h('div', { class: 'list' }, list.map((q, i) => block(q, { list, i }, `${path}/${key}${i}`, live)));
    el.list = list; el.dataset.empty = 'buraya blok bırak';
    return el;
  };

  /* ================= görünüm ================= */
  const head = h('div', { class: 'rhead' }), body = h('div', { class: 'rbody', tabIndex: 0, 'aria-label': 'Kurallar' }), view = h('section', { class: 'rules', 'aria-label': 'Kurallar' }, head, body), bar = h('div', { class: 'insert', hidden: true });
  let shown = '';
  const signature = () => JSON.stringify([doc.owner, onScene() ? doc.scene.id : '', scripts(), doc.p.types.map((t) => [t.id, t.name, t.sprite, t.color, t.image]), doc.p.vars.map((v) => v.id + v.name), doc.p.scenes.map((s) => s.id + s.name), Object.keys(doc.p.sounds)]);

  const drawHead = () => {
    const t = ownerType(), d = picked && BL.defs[picked.op];
    const who = h('button', { type: 'button', class: 'in pickbtn owner', 'aria-haspopup': 'listbox', title: 'Kimin kuralları?', onclick: () => ui.chooser(who, { label: 'Kimin kuralları?', value: doc.owner, groups: [{ options: [{ value: '@sahne', label: `Sahne: ${doc.scene.name}`, icon: 'scenes' }] }, { label: 'Nesneler', options: doc.p.types.map((q) => ({ value: q.id, label: q.name + (q.scripts.length ? `  (${q.scripts.length})` : ''), thumb: () => refs.thumb(q, 28) })) }], pick: (id) => { if (id === '@sahne') { doc.select([]); doc.setView('kurallar', '@sahne'); } else doc.selectType(id); } }) },
      t ? h('span', { class: 'th' }, refs.thumb(t, 28)) : icon('scenes'), h('span', null, t ? t.name : doc.scene.name), icon('down', 'chev'));
    const add = btn('Kural ekle', (e) => ui.chooser(e.currentTarget, { label: 'Yeni kural', groups: [{ label: 'Ne olunca?', options: BL.order.filter((op) => BL.defs[op].shape === 'hat' && !(onScene() && BODY.has(op))).map((op) => ({ value: op, label: plain(BL.create(op)), color: COLOR.olay })) }, { label: 'Hazır kurallar', options: recipes().map(([name], i) => ({ value: '#' + i, label: name, icon: 'wand' })) }], pick: (v) => (v[0] === '#' ? addRecipe(recipes()[Number(v.slice(1))]) : addRule(BL.create(v))) }), { icon: 'plus', class: 'main' });
    head.replaceChildren(who, add, h('div', { class: 'rtools', role: 'toolbar', 'aria-label': 'Seçili blok' }, picked && d ? [
      d.shape === 'hat' ? tool(picked.off ? 'eyeoff' : 'eye', picked.off ? 'Kuralı aç' : 'Kuralı kapat', toggleRule, { class: picked.off ? 'set' : '' }) : null,
      isVal(d) ? null : tool('up', 'Yukarı taşı', () => shift(-1), { key: 'Alt ↑' }), isVal(d) ? null : tool('down', 'Aşağı taşı', () => shift(1), { key: 'Alt ↓' }),
      isVal(d) ? null : tool('copy', 'Çoğalt', copy, { key: 'Ctrl D' }), tool('trash', 'Sil', remove, { key: 'Del' })] : null));
  };
  const recipes = () => RECIPES[onScene() ? 'sahne' : 'nesne'];
  /** Bloğun düz yazı hali: "her 1 saniyede bir". */
  const plain = (b) => parts(BL.defs[b.op].text).map((w) => { if (w[0] !== '{') return w; const k = w.slice(1, -1), def = BL.defs[b.op].args[k], v = valueOf(b, k, def); return BL.isBlock(v) ? plain(v) : ['num', 'str', 'any', 'msg'].includes(def[0]) ? (typeof v === 'number' ? ui.fmt(v) : String(v)) : def[0] === 'bool' ? '…' : (refs.find(def[0], v, { options: def[2] }) || { label: '…' }).label; }).join(' ').replace(' ,', ',');

  const draw = () => {
    const list = scripts(), t = ownerType(), keep = document.activeElement && body.contains(document.activeElement) ? document.activeElement.dataset.p : null, y = body.scrollTop;
    if (picked && !exists(picked)) picked = null;
    drawHead();
    const n = t ? OM.project.countOf(doc.p, t.id) : 0;
    const note = h('p', { class: 'hint rnote' }, t ? (n > 1 ? `Bu kurallar ${t.name} nesnesinin ${n} kopyasında ayrı ayrı çalışır.` : `Bu kurallar ${t.name} için çalışır. “kendim”, kuralın sahibidir.`) : 'Sahnenin kuralları tek bir nesneye bağlı değildir: kazanma koşulu, süre, düşman dalgaları için.');
    if (list.length) body.replaceChildren(note, ...list.map((r, i) => rule(r, i, list)), tail);
    else {
      body.replaceChildren(note, h('div', { class: 'rempty' }, h('h3', null, 'Henüz kural yok'), h('p', null, 'Kural bir cümledir: “', h('b', null, 'şu olunca'), ' bunu yap”. Bir blok sürükle ya da hazır bir kuralla başla, sonra içini değiştir.'), h('div', { class: 'recipes' }, recipes().map((r) => btn(r[0], () => addRecipe(r), { icon: 'wand' })))), tail);
    }
    body.scrollTop = y;
    if (keep) { const f = body.querySelector(`[data-p="${CSS.escape(keep)}"]`); if (f) f.focus({ preventScroll: true }); }
    shown = signature();
  };
  const tail = h('div', { class: 'rtail' });
  const rule = (r, i, list) => {
    const n = h('article', { class: 'rule' + (r.off ? ' off' : '') }, block(r, { list, i }, String(i), true), listOf(r, 'b', String(i), true));
    n.rule = r;
    return n;
  };
  const exists = (b) => { let ok = false; OM.project.eachBlock(scripts(), (q) => { ok = ok || q === b; }); return ok; };
  const refresh = () => { if (doc.view !== 'kurallar') return; if (signature() !== shown) draw(); };
  doc.on('change open scene view select', lazy(refresh));
  doc.on('open view', () => { picked = null; stopWaiting(); shown = ''; });

  /* ================= işlemler ================= */
  const select = (b) => { if (picked === b) return; picked = b; for (const n of body.querySelectorAll('.blk.sel')) n.classList.remove('sel'); const el = b && find(b); if (el) el.classList.add('sel'); drawHead(); };
  const find = (b) => [...body.querySelectorAll('.blk')].find((n) => n.block === b);
  /** Bloğun belgede durduğu yer. */
  const where = (b, list = scripts()) => {
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      if (q === b) return { list, i };
      const inA = (o) => { for (const k in o.a) { const v = o.a[k]; if (v === b) return { slot: { a: o.a, key: k, dflt: BL.defs[o.op].args[k][1] } }; if (BL.isBlock(v)) { const r = inA(v); if (r) return r; } } return null; };
      const r = inA(q) || (q.b && where(b, q.b)) || (q.e && where(b, q.e));
      if (r) return r;
    }
    return null;
  };
  const detach = (at) => { if (at.slot) at.slot.a[at.slot.key] = clone(at.slot.dflt); else at.list.splice(at.i, 1); };
  const remove = () => { const at = picked && where(picked); if (!at) return; const next = at.list ? at.list[at.i + 1] || at.list[at.i - 1] : null; doc.edit(() => detach(at)); picked = null; draw(); if (next) select(next); };
  const copy = () => { const at = picked && where(picked); if (!at || !at.list) return; const c = clone(picked); doc.edit(() => at.list.splice(at.i + 1, 0, c)); picked = c; draw(); };
  const shift = (d) => { const at = picked && where(picked); if (!at || !at.list) return; const j = at.i + d; if (j < 0 || j >= at.list.length) return; const b = picked; doc.edit(() => { at.list.splice(at.i, 1); at.list.splice(j, 0, b); }); picked = b; draw(); const el = find(b); if (el) el.scrollIntoView({ block: 'nearest' }); };
  const toggleRule = () => { const r = picked; doc.edit(() => { if (r.off) delete r.off; else r.off = true; }); draw(); };
  const addRule = (r) => { doc.edit(() => scripts().push(r)); picked = r; draw(); const el = find(r); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
  const addRecipe = ([, make]) => doc.edit(() => addRule(bind(make())));

  /** Boş koşula dokununca hazır koşullar listelenir. */
  const fillHole = (el, at) => {
    if (waiting) { if (takes('bool', BL.defs[waiting.op].shape)) placeWaiting(at); return; }
    ui.chooser(el, { label: 'Koşul', groups: [{ options: BL.order.filter((op) => BL.defs[op].shape === 'bool' && !(onScene() && BODY.has(op))).map((op) => ({ value: op, label: plain(BL.create(op)), color: COLOR.kosul })) }], pick: (op) => { doc.edit(() => { at.a[at.key] = BL.create(op); }); draw(); } });
  };

  /* Dokunarak ekleme: iş blokları seçili bloğun ardına, değerler seçilecek boşluğa gider. */
  const tap = (op) => {
    const d = BL.defs[op], b = BL.create(op);
    if (d.shape === 'hat') return addRule(b);
    if (isVal(d)) {
      if (!body.querySelector('.slot')) return ui.toast(d.shape === 'bool' ? 'Koşullar “eğer” gibi blokların altıgen boşluğuna girer. Önce öyle bir blok ekle.' : 'Değerler başka bir bloğun sayı kutusuna girer. Önce bir blok ekle.');
      waiting = b; view.dataset.want = d.shape;
      if (hintToast) hintToast.remove();
      hintToast = ui.toast(d.shape === 'bool' ? 'Şimdi altıgen bir boşluğa dokun.' : 'Şimdi bir sayı ya da yazı kutusuna dokun.', { action: 'Vazgeç', fn: stopWaiting, time: 20000 });
      return undefined;
    }
    const at = picked && where(picked);
    let to = null;
    if (at && at.list) { const pd = BL.defs[picked.op]; to = pd.shape === 'hat' || ((pd.shape === 'wrap' || pd.shape === 'wrap2') && !picked.b.length) ? [picked.b, picked.b.length] : [at.list, at.i + 1]; }
    if (!to) { const last = scripts()[scripts().length - 1]; if (last) to = [last.b, last.b.length]; }
    if (!to) { const r = BL.create('start'); r.b.push(b); addRule(r); return select(b); }
    // Altına blok gelmeyen bir bloğun ardına düşerse hemen önüne konur.
    while (to[1] > 0 && closes(to[0][to[1] - 1])) to[1]--;
    if (closes(b)) to[1] = to[0].length && closes(to[0][to[0].length - 1]) ? to[0].length - 1 : to[0].length;
    doc.edit(() => to[0].splice(to[1], 0, b)); picked = b; draw();
    const el = find(b); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return undefined;
  };
  const closes = (b) => { const d = BL.defs[b.op]; return !!d && (d.shape === 'end' || !!d.last); };
  const placeWaiting = (at) => { const b = waiting; stopWaiting(); doc.edit(() => { at.a[at.key] = b; }); picked = b; draw(); };
  function stopWaiting() { waiting = null; if (hintToast) hintToast.remove(); hintToast = null; delete view.dataset.want; }

  /* ================= sürükleme ================= */
  /** b: taşınan blok; el: tutulan öğe; from: belgedeki yeri (paletten geliyorsa null) */
  const carry = (e, b, el, from) => {
    const d = BL.defs[b.op], r = el.getBoundingClientRect(), dx = Math.min(e.clientX - r.left, 180), dy = Math.min(e.clientY - r.top, 40), touch = e.pointerType === 'touch', lift = touch ? 26 : 0;
    let g, to = null, last = null, aimed = null, raf = 0, armed = false;
    const clear = () => { bar.hidden = true; if (aimed) aimed.classList.remove('aim'); aimed = null; view.classList.remove('fresh'); document.documentElement.classList.remove('drop-trash'); };
    /** İmlecin altındaki en uygun yer: { list, i } | { slot } | 'new' | 'trash' */
    const seek = (x, y) => {
      clear();
      const under = document.elementFromPoint(x, y), dock = under && under.closest('.dock');
      if (dock) { if (from) { document.documentElement.classList.add('drop-trash'); return 'trash'; } return null; }
      const box = body.getBoundingClientRect(), top = y - dy - lift, left = x - dx;
      if (x < box.left - 20 || x > box.right + 20 || y < box.top - 60 || y > box.bottom + 40) return null;
      if (isVal(d)) {
        let best = null, far = 46;
        for (const s of body.querySelectorAll('.slot')) {
          if (!s.at || !takes(s.at.type, d.shape) || el.contains(s) || (from && from.slot && from.slot.a === s.at.a && from.slot.key === s.at.key)) continue;
          const q = s.getBoundingClientRect(), px = left + 14, py = top + 12, near = Math.hypot(Math.max(q.left - px, px - q.right, 0), Math.max(q.top - py, py - q.bottom, 0)) + (s.classList.contains('full') ? 6 : 0);
          const on = Math.hypot(Math.max(q.left - x, x - q.right, 0), Math.max(q.top - (y - lift), y - lift - q.bottom, 0)), m = Math.min(near, on);
          if (m < far || (m === far && best && best.contains(s))) { far = m; best = s; }
        }
        if (best) { aimed = best; best.classList.add('aim'); return { slot: best.at }; }
        return null;
      }
      if (d.shape === 'hat') {
        const cards = [...body.querySelectorAll('.rule')].filter((c) => !c.contains(el) || !from);
        let i = cards.findIndex((c) => { const q = c.getBoundingClientRect(); return top < q.top + q.height / 2; }); if (i < 0) i = cards.length;
        const list = scripts(), ref = cards[i], prev = cards[i - 1], yy = ref ? ref.getBoundingClientRect().top - 9 : prev ? prev.getBoundingClientRect().bottom + 7 : box.top + 60;
        put(box.left + 14, yy, Math.min(box.width - 28, 460));
        return { list, i: ref ? list.indexOf(ref.rule) : list.length };
      }
      let best = null, far = 64;
      for (const l of body.querySelectorAll('.list')) {
        if (from && el.contains(l)) continue;
        const q = l.getBoundingClientRect(), kids = [...l.children].filter((c) => c.block), n = l.list.length, side = left < q.left - 10 ? (q.left - 10 - left) * 0.7 : left > q.left + 300 ? (left - q.left - 300) * 0.5 : 0;
        for (let i = 0; i <= n; i++) {
          if (i > 0 && closes(l.list[i - 1]) && l.list[i - 1] !== b) break;
          if (closes(b) && i < n && !(from && from.list === l.list && from.i === n - 1 && i === n - 1)) continue;
          const yy = i < n ? kids[i].getBoundingClientRect().top : n ? kids[n - 1].getBoundingClientRect().bottom : q.top + 2, m = Math.abs(top - yy) + side;
          if (m < far) { far = m; best = { list: l.list, i, x: q.left, y: yy, w: Math.max(Math.min(q.width, 260), 120) }; }
        }
      }
      if (best) { put(best.x, best.y - 2, best.w); return best; }
      view.classList.add('fresh');
      return 'new';
    };
    const put = (x, y, w) => { const o = view.getBoundingClientRect(); bar.hidden = false; bar.style.transform = `translate(${Math.round(x - o.left)}px, ${Math.round(y - o.top)}px)`; bar.style.width = w + 'px'; };
    // Kenarda beklerken liste kayar; paletten gelen blok önce listenin içine girmiş olmalı.
    const scroll = () => {
      raf = 0; if (!last) return;
      const q = body.getBoundingClientRect(), [x, y] = last;
      if (x < q.left || x > q.right || y < q.top - 30 || y > q.bottom + 30) return;
      if (y > q.top + 44 && y < q.bottom - 44) armed = true;
      const v = !armed ? 0 : y < q.top + 40 ? (y - q.top - 40) / 5 : y > q.bottom - 40 ? (y - q.bottom + 40) / 5 : 0, was = body.scrollTop;
      if (v) { body.scrollTop += clamp(v, -11, 11); if (body.scrollTop !== was) to = seek(x, y); }
      raf = requestAnimationFrame(scroll);
    };
    drag(e, {
      cursor: 'grabbing', hold: 240,
      start() {
        stopWaiting(); ui.closePop(); if (document.activeElement && body.contains(document.activeElement)) document.activeElement.blur();
        const look = block(clone(b), {}, 'g', false);
        g = ghost(d.shape === 'hat' && from ? h('div', { class: 'rule' }, look, listOf(clone(b), 'b', 'g', false)) : look, -dx, -dy - lift); g.el.classList.add('blockghost');
        if (from) (d.shape === 'hat' ? el.closest('.rule') : el).classList.add('lift');
      },
      move(x, y) { last = [x, y]; g.move(x, y); to = seek(x, y); if (!raf) raf = requestAnimationFrame(scroll); },
      drop() {
        if (!to) { if (!from && isVal(d)) ui.toast(d.shape === 'bool' ? 'Koşulu altıgen bir boşluğun üstüne bırak.' : 'Değeri bir sayı ya da yazı kutusunun üstüne bırak.'); return; }
        if (to === 'trash') { doc.edit(() => detach(from)); picked = null; draw(); return; }
        if (from && to.list && to.list === from.list && (to.i === from.i || to.i === from.i + 1)) return;
        doc.edit(() => {
          if (from) { detach(from); if (to.list && to.list === from.list && to.i > from.i) to.i--; }
          if (to === 'new') { const s = BL.create('start'); s.b.push(b); scripts().push(s); } else if (to.slot) to.slot.a[to.slot.key] = b; else to.list.splice(to.i, 0, b);
        });
        picked = b; draw(); actions.audio().unlock(); actions.audio().play('tik');
      },
      end() { cancelAnimationFrame(raf); last = null; g.el.remove(); clear(); for (const n of body.querySelectorAll('.lift')) n.classList.remove('lift'); },
    });
  };

  /** Tıklanan yerdeki blok: kuralın boş yerine basmak kuralın kendisini tutar. */
  const blockAt = (t) => { const el = t.closest('.blk'); if (el) return el; const r = t.closest('.rule'); return r ? r.querySelector('.blk') : null; };
  body.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const el = e.target instanceof Element && body.contains(e.target) ? blockAt(e.target) : null;
    if (!el || !el.block) { if (waiting) stopWaiting(); select(null); return; }
    if (e.target.closest('input')) { select(el.block); return; }
    const from = where(el.block);
    if (from) carry(e, el.block, el, from);
  });
  body.addEventListener('click', (e) => { const el = blockAt(e.target); if (el && el.block && !waiting) select(el.block); });
  body.addEventListener('contextmenu', (e) => {
    const el = blockAt(e.target); if (!el || !el.block || e.target.closest('input')) return;
    e.preventDefault(); select(el.block); const d = BL.defs[el.block.op];
    ui.menu({ x: e.clientX, y: e.clientY }, [isVal(d) ? null : { icon: 'copy', label: 'Çoğalt', key: 'Ctrl D', fn: copy }, d.shape === 'hat' ? { icon: el.block.off ? 'eye' : 'eyeoff', label: el.block.off ? 'Kuralı aç' : 'Kuralı kapat', fn: toggleRule } : null, { icon: 'trash', label: d.shape === 'hat' ? 'Kuralı sil' : 'Sil', key: 'Del', danger: true, fn: remove }]);
  });
  /** Klavye: true dönerse tuş kullanıldı. */
  const key = (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape') { if (waiting) stopWaiting(); else if (picked) select(null); else return false; return true; }
    if (!picked) { if (e.key === 'ArrowDown' && body.querySelector('.blk')) { select(body.querySelector('.blk').block); return true; } return false; }
    if (e.key === 'Delete' || e.key === 'Backspace') { remove(); return true; }
    if (mod && e.key.toLowerCase() === 'd') { copy(); return true; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const dir = e.key === 'ArrowUp' ? -1 : 1;
      if (e.altKey) { shift(dir); return true; }
      const all = [...body.querySelectorAll('.blk')].filter((n) => !isVal(BL.defs[n.block.op])), i = all.findIndex((n) => n.block === picked), n = all[i + dir];
      if (n) { select(n.block); n.scrollIntoView({ block: 'nearest' }); }
      return true;
    }
    if (e.key === 'Enter') { const el = find(picked), s = el && el.querySelector('input.slot, button.slot'); if (s) { s.focus(); return true; } }
    return false;
  };

  /* ================= palet ================= */
  const palette = (() => {
    const secs = BL.cats.map(([id, label, color]) => ({ id, label, mark: h('i', { class: 'cdot', style: { background: color } }), el: h('section', { class: 'cat', 'data-cat': id }, h('h3', null, label)) }));
    const P = railed('blocks', secs, null);
    let was = '';
    const refresh = () => {
      const sig = JSON.stringify([onScene(), doc.p.vars.map((v) => v.id + v.name), doc.p.types.map((t) => t.id + t.name)]);
      if (sig === was) return;
      was = sig;
      for (const s of secs) {
        const ops = BL.order.filter((op) => BL.defs[op].cat === s.id && !(onScene() && BODY.has(op)));
        s.el.hidden = !ops.length; P.marks[secs.indexOf(s)].hidden = !ops.length;
        s.el.replaceChildren(h('h3', null, s.label), ...ops.map((op) => {
          const b = BL.create(op);
          for (const k in b.a) if (BL.defs[op].args[k][0] === 'var' && !doc.p.vars.some((v) => v.id === b.a[k])) b.a[k] = (doc.p.vars[0] || {}).id || '';
          const item = h('div', { class: 'pblk', role: 'button', tabIndex: 0, 'data-op': op, 'aria-label': plain(b), onclick: () => tap(op), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(op); } } }, block(b, {}, 'p', false));
          item.addEventListener('pointerdown', (e) => { const fresh = BL.create(op); Object.assign(fresh.a, clone(b.a)); carry(e, fresh, item.firstChild, null); });
          return item;
        }));
      }
    };
    doc.on('change open scene view select', lazy(() => { if (doc.view === 'kurallar') refresh(); }));
    return { ...P, refresh };
  })();

  view.append(bar);
  return { view, palette, draw, key, tap, select, plain, get waiting() { return waiting; }, get picked() { return picked; } };
});
