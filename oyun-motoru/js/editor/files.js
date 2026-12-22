/*
 * Dosyalar: kendiliğinden kayıt, proje dosyası, tek dosyalık oyun, resim ve ses ekleme.
 *
 * Kayıt yeri tarayıcıdır (IndexedDB; olmazsa localStorage; o da olmazsa yalnızca bellek).
 * Sayfa claude.ai'de açıldıysa oyunlar ayrıca kişinin yalnızca kendisinin gördüğü
 * alanına da yazılır; başka bir cihazdan açınca kaldığı yerden sürer.
 */
OM.editor('files', function (OM) {
  'use strict';
  const { ui, doc, refs } = OM;
  const { toast } = ui;
  const NAME = 'oyun-tezgahi';

  /* ================= tarayıcı deposu ================= */
  const wrap = (req) => new Promise((ok, no) => { req.onsuccess = () => ok(req.result); req.onerror = () => no(req.error); });
  const idb = async () => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('liste', { keyPath: 'id' }); req.result.createObjectStore('oyunlar', { keyPath: 'id' }); };
    const db = await Promise.race([wrap(req), new Promise((_, no) => setTimeout(() => no(new Error('IndexedDB yanıt vermedi')), 3000))]);
    const run = (mode, fn) => { const t = db.transaction(['liste', 'oyunlar'], mode); const r = fn(t.objectStore('liste'), t.objectStore('oyunlar')); return new Promise((ok, no) => { t.oncomplete = () => ok(r); t.onerror = t.onabort = () => no(t.error); }); };
    return {
      kind: 'idb',
      put: (rec, info) => run('readwrite', (a, b) => { a.put(info); b.put(rec); }),
      get: (id) => wrap(db.transaction('oyunlar').objectStore('oyunlar').get(id)),
      all: () => wrap(db.transaction('liste').objectStore('liste').getAll()),
      del: (id) => run('readwrite', (a, b) => { a.delete(id); b.delete(id); }),
    };
  };
  const web = () => {
    const L = NAME + '/liste', K = (id) => `${NAME}/oyun/${id}`, list = () => JSON.parse(localStorage.getItem(L) || '[]');
    localStorage.setItem(NAME + '/dene', '1'); localStorage.removeItem(NAME + '/dene');
    return {
      kind: 'web',
      async put(rec, info) { localStorage.setItem(K(rec.id), JSON.stringify(rec)); localStorage.setItem(L, JSON.stringify([...list().filter((x) => x.id !== rec.id), info])); },
      async get(id) { const s = localStorage.getItem(K(id)); return s ? JSON.parse(s) : undefined; }, async all() { return list(); },
      async del(id) { localStorage.removeItem(K(id)); localStorage.setItem(L, JSON.stringify(list().filter((x) => x.id !== id))); },
    };
  };
  const ram = () => { const m = new Map(); return { kind: 'ram', async put(rec, info) { m.set(rec.id, { rec, info }); }, async get(id) { return (m.get(id) || {}).rec; }, async all() { return [...m.values()].map((x) => x.info); }, async del(id) { m.delete(id); } }; };
  let store = null;
  const ready = (async () => { try { store = await idb(); } catch { try { store = web(); } catch { store = ram(); } } return store; })();

  /* ================= claude.ai'deki özel alan ================= */
  const inClaude = typeof window !== 'undefined' && !!(window.claude && typeof window.claude.use === 'function');
  const use = (name) => (inClaude ? window.claude.use(name).catch(() => null) : Promise.resolve(null));
  let saver;                                            // undefined: henüz bilinmiyor, null: yok
  use('downloads').then((v) => { saver = v; });
  const CLOUD_MAX = 235000;                             // belge sınırı 256 KiB
  const cloud = (async () => {
    const [db, user] = await Promise.all([use('db'), use('user')]);
    const id = db && user ? await user.id() : null;
    if (!id) return null;
    const col = db.collection('data/users/' + id);
    let busy = Promise.resolve(), last = '';
    return {
      /** Bir belgeye aynı anda tek yazı gider; değişmeyen içerik yeniden yazılmaz. */
      put(rec, info) {
        const json = JSON.stringify(rec.project), size = new Blob([json]).size;
        if (size > CLOUD_MAX) return Promise.reject(Object.assign(new Error('buluta sığmıyor'), { code: 'too_big' }));
        if (json === last) return busy;
        busy = busy.catch(() => {}).then(() => col.doc(rec.id).set({ name: info.name, time: info.time, json })).then(() => { last = json; });
        return busy;
      },
      async all() { const s = await col.get(); return s.docs.map((d) => ({ id: d.id, name: String(d.data().name || 'Oyun'), time: Number(d.data().time) || 0, cloud: true })); },
      /** sure: yalnızca sunucunun yanıtı sayılır; önbellekteki "yok" ya da eski hal yanıltır. */
      async get(pid, sure) {
        const d = await col.doc(pid).get();
        if (sure && d.metadata && d.metadata.fromCache) throw new Error('sunucudan yanıt gelmedi');
        return d.exists ? { id: pid, project: JSON.parse(d.data().json), time: Number(d.data().time) || 0 } : undefined;
      },
      del: (pid) => col.doc(pid).delete(),
    };
  })().catch(() => null);
  const soon = (p, ms) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(undefined), ms))]);

  /* ================= kendiliğinden kayıt ================= */
  let timer = 0, cloudTimer = 0, dirty = false, state = 'saved', saving = null, warned = false;
  const heard = [];
  const setState = (s) => { state = s; heard.forEach((f) => f(s)); };
  const info = (p, time = Date.now()) => { let thumb = ''; try { thumb = refs.sceneThumb(p, p.start, 128).toDataURL('image/webp', 0.7); } catch { /* küçük resim olmasa da kayıt sürer */ } return { id: p.id, name: p.name, time, thumb }; };

  /* Aynı oyun başka cihazda ilerlemiş olabilir. Buradan buluta ilk yazmadan önce bakılır; oradaki hal
     açtığımızdan yeniyse ayrı bir oyun olarak saklanır, kimsenin emeği silinmez. */
  const origin = new Map(), checked = new Map(), gone = new Set();
  const newer = (far, id) => !!far && far.time > (origin.get(id) || 0) + 1500;
  const guard = (c, id) => {
    if (!checked.has(id)) checked.set(id, (async () => {
      const far = await c.get(id, true);
      if (!newer(far, id)) return;
      const p = OM.project.normalize(far.project); p.id = OM.util.uid('p'); p.name += ' (öbür cihaz)';
      await store.put({ id: p.id, time: far.time, project: p }, info(p, far.time));
      toast(`Bu oyunu başka bir cihazda da değiştirmişsin. O hali “${p.name}” adıyla Oyunlarım’da duruyor.`, { time: 10000 });
    })().catch((e) => { checked.delete(id); throw e; }));
    return checked.get(id);
  };
  /** bad: tarayıcı saklayamadıysa nedeni ('ram' ya da 'failed'); o zaman tek kopya buluttakidir. */
  const sync = async (rec, row, bad, tries) => {
    const c = await cloud;
    if (!c) { if (!dirty && bad) setState(bad); return; }
    try { await guard(c, rec.id); await c.put(rec, row); if (!dirty && doc.p.id === rec.id) setState('cloud'); } catch (e) {
      if (!dirty && bad) setState('failed');
      if (e.code !== 'too_big') { if (tries < 5) { clearTimeout(cloudTimer); cloudTimer = setTimeout(() => sync(rec, row, bad, tries + 1), 4000 * (tries + 1)); } } else if (!warned) { warned = true; toast('Resim ve sesler yüzünden oyun, başka cihazlardan açılacak kadar küçük değil. Bu tarayıcıda kayıtlı; yedek için “Projeyi dosyaya kaydet”i kullan.', { time: 9000 }); }
    }
  };
  /** Bağlantı kopmuş olabilir (site verileri temizlendi, tarayıcı depoyu kapattı): bir kez yeniden açıp dener. */
  const keep = async (rec, row) => {
    try { await store.put(rec, row); } catch (e) { if (store.kind !== 'idb') throw e; store = await idb(); await store.put(rec, row); }
  };
  const save = async () => {
    clearTimeout(timer);
    if (!dirty) return;
    dirty = false; setState('saving');
    const p = doc.p, row = info(p), rec = { id: p.id, time: row.time, project: JSON.parse(JSON.stringify(p)) };
    await ready;
    let bad = '';
    try { await keep(rec, row); if (store.kind === 'ram') bad = 'ram'; } catch (e) { console.warn('Kayıt:', e); bad = 'failed'; }
    if (!dirty) setState(!bad ? 'saved' : inClaude ? 'saving' : bad);   // bulutun sonucu belli olana dek "kaydedildi" deme
    clearTimeout(cloudTimer); cloudTimer = setTimeout(() => sync(rec, row, bad, 0), 2500);
  };
  const touch = () => { dirty = true; if (state !== 'saving') setState('saving'); clearTimeout(timer); timer = setTimeout(() => { saving = save(); }, 700); };
  let quiet = false;                                    // yeni açılan proje değişmiş sayılmaz
  doc.on('open', () => { quiet = true; warned = false; });
  doc.on('change', () => { if (quiet) { quiet = false; return; } touch(); });

  /** Kayıtlı oyunlar, en yenisi başta. İki yerde de varsa yeni olanı geçerlidir. */
  const list = async (wait = 0) => {
    await ready;
    const map = new Map();
    for (const r of await store.all().catch(() => [])) map.set(r.id, { ...r });
    const c = await soon(cloud, wait || 1), more = c ? await soon(c.all().catch(() => []), wait || 6000) : [];
    for (const r of more || []) { if (gone.has(r.id)) continue; const h = map.get(r.id); if (!h || r.time > h.time + 1500) map.set(r.id, { ...h, ...r, fromCloud: true }); }
    return [...map.values()].sort((a, b) => b.time - a.time);
  };
  const load = async (row) => {
    await ready;
    const near = await store.get(row.id).catch(() => null);
    let far = null;
    if (row.fromCloud) { const c = await cloud; far = c && (await c.get(row.id).catch(() => null)); }
    if (far && near && near.time >= far.time) far = null;      // buluttan eski bir hal geldiyse yereldeki geçerlidir
    const rec = far || near;
    if (!rec) throw new Error('Bu oyun artık kayıtlı değil.');
    const p = OM.project.normalize(rec.project);
    origin.set(p.id, rec.time || row.time || 0);
    if (far) await store.put({ id: p.id, time: rec.time, project: p }, info(p, rec.time)).catch(() => {});
    doc.open(p);
  };
  /** Açılışta: oyunun başka cihazdaki daha yeni hali varsa ve burada henüz bir şey değişmediyse onu açar. */
  const catchUp = async () => {
    const id = doc.p.id, c = await cloud; if (!c) return;
    const far = await c.get(id).catch(() => null), busy = document.documentElement.classList.contains('playing') || document.querySelector('dialog[open]');
    if (!newer(far, id) || doc.p.id !== id || doc.canUndo || dirty || busy) return;      // değiştirildiyse guard() öbür hali saklar
    await load({ id, fromCloud: true }); toast('Oyunun başka bir cihazda kaydettiğin daha yeni hali açıldı.', { time: 6000 });
  };
  const drop = async (id) => { gone.add(id); await ready; await store.del(id).catch(() => {}); cloud.then((c) => c && c.del(id)).catch(() => {}); };
  /** Açık oyunun yerine yenisini koyar; eskisi önce kaydedilir. */
  const start = async (project, o = {}) => { if (dirty) await save(); doc.open(project); if (o.save !== false) touch(); };

  /* Aynı oyun iki sekmede açıksa son kaydeden ötekini ezer; söyle. */
  if (typeof window !== 'undefined') try {
    const line = new BroadcastChannel(NAME), warn = () => toast('Bu oyun başka bir sekmede de açık. Birbirini ezmesin diye birini kapat.', { kind: 'warn', time: 9000 });
    line.onmessage = (e) => { if (!doc.p || !e.data || e.data.id !== doc.p.id) return; warn(); if (e.data.ask) line.postMessage({ id: doc.p.id }); };
    doc.on('open', () => line.postMessage({ id: doc.p.id, ask: true }));
  } catch { /* tarayıcı desteklemiyor */ }

  /* ================= dosya indirme ================= */
  const slug = (s) => s.toLocaleLowerCase('tr').replace(/[ıİ]/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'oyun';
  const download = async (filename, data, type) => {
    if (inClaude) {
      const cap = saver === undefined ? await soon(use('downloads'), 8000) : saver;
      if (!cap) { toast('Bu görünümde dosya kaydedilemiyor. Sayfayı bilgisayarındaki bir tarayıcıda, kendi hesabınla açınca olur.', { time: 8000 }); return false; }
      try { await cap.save({ filename, data }); return true; } catch (e) {
        if (e && e.code !== 'declined') toast(e.code === 'rate_limited' ? 'Bir kaydetme penceresi zaten açık.' : e.code === 'host_unavailable' ? 'Bu uygulama dosya kaydedemiyor; sayfayı tarayıcıda aç.' : 'Dosya kaydedilemedi. Biraz sonra yeniden dene.');
        return false;
      }
    }
    const url = URL.createObjectURL(new Blob([data], { type })), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
    return true;
  };

  /* ================= dışa aktarma ================= */
  /** Oyunda hiç kullanılmayan resim ve sesleri ayıklar. */
  const slim = (p) => {
    const text = JSON.stringify({ ...p, images: 0, sounds: 0 }), keep = (o) => Object.fromEntries(Object.entries(o).filter(([id]) => text.includes(`"${id}"`)));
    return { ...p, images: keep(p.images), sounds: keep(p.sounds) };
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  /** Tek dosyalık oyun: motor, proje, resimler ve yazı tipleri içindedir; internet istemez. */
  const html = (project) => {
    const p = slim(project), json = JSON.stringify(p).replace(/</g, '\\u003c');
    const hero = p.types.find((t) => t.role === 'oyuncu') || p.types[0];
    let mark = '';
    try { if (hero && typeof document !== 'undefined') mark = `\n<link rel="icon" href="${refs.thumb(hero, 32).toDataURL('image/png')}">`; } catch { /* simgesiz de olur */ }
    const engine = OM.engineSource().replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
    return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.name)}</title>${mark}
<style>html,body{margin:0;height:100%;overflow:hidden;background:#101c2a}#oyun{position:fixed;inset:0}</style>
</head>
<body>
<div id="oyun"></div>
<noscript>Bu oyun için JavaScript gerekli.</noscript>
<script type="application/json" id="proje">${json}</script>
<script>
/* Oyun Tezgâhı ile yapıldı. Motor: Oyun Tezgâhı ${OM.version} (MIT). Yazı tipleri: Rubik, Pixelify Sans (SIL OFL 1.1). */
${engine}
</script>
<script>OM.player.run(JSON.parse(document.getElementById('proje').textContent));</script>
</body>
</html>
`;
  };
  const exportGame = async () => {
    if (!doc.p.scenes.some((s) => s.items.length)) { toast('Oyun henüz boş. Önce sahneye bir şeyler koy.'); return; }
    if (await download(slug(doc.p.name) + '.html', html(doc.p), 'text/html')) toast('Oyun hazır. Tek dosya: çift tıklayınca açılır, kime istersen gönderebilirsin.', { time: 7000 });
  };
  const exportProject = async () => { if (await download(slug(doc.p.name) + '.oyun.json', JSON.stringify(doc.p), 'application/json')) toast('Proje dosyası kaydedildi. “Dosyadan aç” ile kaldığın yerden sürdürürsün.'); };

  /* ================= dosya okuma ================= */
  const pickFile = (accept) => new Promise((ok) => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.style.display = 'none';
    i.addEventListener('change', () => { ok(i.files[0] || null); i.remove(); }); i.addEventListener('cancel', () => { ok(null); i.remove(); });
    document.body.append(i); i.click();
  });
  const read = (file, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Dosya okunamadı.')); r[how](file); });

  const parse = (text) => {
    let raw;
    if (/^\s*</.test(text)) { const el = new DOMParser().parseFromString(text, 'text/html').getElementById('proje'); if (!el) throw new Error('Bu HTML dosyası Oyun Tezgâhı ile yapılmamış.'); raw = JSON.parse(el.textContent); } else { try { raw = JSON.parse(text); } catch { throw new Error('Bu dosya okunamadı: proje dosyası değil.'); } }
    return OM.project.normalize(raw);
  };
  const openFile = async (file) => {
    file = file || (await pickFile('.json,.html,application/json,text/html'));
    if (!file) return false;
    try {
      const p = parse(await read(file, 'readAsText'));
      const have = (await list()).find((r) => r.id === p.id);
      if (have || p.id === doc.p.id) p.id = OM.util.uid('p');       // eldeki kaydın üstüne yazma, yanına koy
      await start(p); toast(`“${p.name}” açıldı.`);
      return true;
    } catch (e) { toast(e.message, { kind: 'warn', time: 7000 }); return false; }
  };

  /* ================= resim ve ses ================= */
  const bare = (name) => name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 30) || 'Resim';
  /** Resmi küçültür, saydam kenarlarını kırpar; küçük piksel resimlerini olduğu gibi bırakır. */
  const readImage = async (file) => {
    const src = await read(file, 'readAsDataURL'), im = new Image();
    im.src = src;
    try { await im.decode(); } catch { throw new Error('Bu resim açılamadı. PNG, JPG, WebP ya da SVG dene.'); }
    const nw = im.naturalWidth || 256, nh = im.naturalHeight || 256, svg = /svg/.test(file.type), pixel = !svg && Math.max(nw, nh) <= 96, k = svg ? 512 / Math.max(nw, nh) : Math.min(1, 640 / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * k)), h = Math.max(1, Math.round(nh * k)), cv = OM.art.makeCanvas(w, h), c = cv.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h).data; let l = w, r = -1, t = h, b = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; b = y; }
    if (r < 0) throw new Error('Bu resim bütünüyle saydam.');
    const cw = r - l + 1, ch = b - t + 1, out = OM.art.makeCanvas(cw, ch); out.getContext('2d').drawImage(cv, l, t, cw, ch, 0, 0, cw, ch);
    let url = pixel ? out.toDataURL('image/png') : out.toDataURL('image/webp', 0.88);
    if (!pixel && !url.startsWith('data:image/webp')) url = out.toDataURL('image/png');
    return { src: url, w: cw, h: ch, pixel, name: bare(file.name) };
  };
  const pickImage = async (cb, file) => {
    file = file || (await pickFile('image/*'));
    if (!file) return;
    try { const def = await readImage(file); OM.look.image(def); await soon(OM.look.preload({ images: { x: def } }), 3000); doc.edit(() => cb(doc.addImage(def))); } catch (e) { toast(e.message, { kind: 'warn' }); }
  };
  /** Resimden nesne yapıp sahneye koyar. at: dünya noktası */
  const placeImage = (id, at) => {
    const t = doc.imageType(doc.p.images[id], id), [x, y] = at || OM.stage.center(), it = doc.place({ type: t.id }, x, y);
    OM.stage.pulse(it); toast(`“${t.name}” sahnede. Üstüne bir davranış bırak ki bir işe yarasın.`);
  };
  const pickSound = async (cb, file) => {
    file = file || (await pickFile('audio/*'));
    if (!file) return;
    if (file.size > 3e6) { toast('Bu ses 3 MB’tan büyük. Daha kısa ya da MP3 olarak sıkıştırılmış bir dosya seç.', { kind: 'warn' }); return; }
    try {
      let src = await read(file, 'readAsDataURL');
      if (!src.startsWith('data:audio/')) src = src.replace(/^data:[^;,]*/, 'data:audio/mpeg');
      const id = doc.addSound({ src, name: bare(file.name) }); cb(id);
    } catch (e) { toast(e.message, { kind: 'warn' }); }
  };

  /** Sayfaya bırakılan dosyalar: resim sahneye konur, ses listeye eklenir, proje açılır. */
  const acceptDrops = (root) => {
    const has = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
    root.addEventListener('dragover', (e) => { if (has(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    root.addEventListener('drop', async (e) => {
      if (!has(e)) return;
      e.preventDefault();
      const cv = OM.stage.canvas.getBoundingClientRect(), on = e.clientX > cv.left && e.clientX < cv.right && e.clientY > cv.top && e.clientY < cv.bottom, at = on ? OM.stage.toWorld(e.clientX - cv.left, e.clientY - cv.top) : null;
      let n = 0;
      for (const f of [...e.dataTransfer.files].slice(0, 12)) {
        if (/^image\//.test(f.type)) { const q = at && [at[0] + n * 40, at[1] + n * 20]; n++; await pickImage((id) => placeImage(id, q), f); } else if (/^audio\//.test(f.type)) await pickSound(() => toast(`“${bare(f.name)}” sesler listesine eklendi.`), f); else if (/\.(json|html?)$/i.test(f.name)) { await openFile(f); break; } else toast(`“${f.name}” eklenemiyor. Resim, ses ya da proje dosyası bırakabilirsin.`, { kind: 'warn' });
      }
    });
  };

  if (typeof window !== 'undefined') { window.addEventListener('beforeunload', (e) => { if ((state === 'failed' || state === 'ram') && doc.canUndo) e.preventDefault(); }); window.addEventListener('pagehide', () => { if (dirty) save(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && dirty) save(); }); }

  return {
    use, list, load, catchUp, drop, start, save, get state() { return state; }, get inClaude() { return inClaude; }, onstate: (f) => { heard.push(f); f(state); }, get pending() { return saving; },
    html, slim, slug, parse, exportGame, exportProject, openFile, pickImage, placeImage, pickSound, acceptDrops, readImage,
  };
});
