/*
 * Uçtan uca denemeler: editörü gerçek tarayıcıda, gerçek fare ve dokunuşla kullanır.
 *
 *   npm run e2e              hepsi (aynı anda üç deneme)
 *   npm run e2e -- telefon   yalnızca adı geçenler
 *
 * Sayfa file:// ile, yani çift tıklanmış gibi açılır; sunucu gerekmez. Playwright
 * projenin bağımlılığı değildir: yoksa `npm i --no-save playwright` ve
 * `npx playwright install chromium` yeter.
 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium;
try { ({ chromium } = require('playwright')); } catch { console.error('Playwright bulunamadı: npm i --no-save playwright && npx playwright install chromium'); process.exit(2); }

const PAGE = pathToFileURL(path.join(__dirname, '../index.html')).href;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oyun-tezgahi-'));

/* ================= yardımcılar ================= */
const listen = (page, errs, tag) => {
  page.on('pageerror', (e) => errs.push(`${tag}: ${e.stack || e}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`${tag}: ${m.text()}`); });
};

/** Editörü açar. phone: 390 piksellik dokunmatik ekran. */
const editor = async (browser, { phone = false } = {}) => {
  const c = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1360, height: 820 }, acceptDownloads: true, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
  const p = await c.newPage(), errs = [];
  p.setDefaultTimeout(8000); listen(p, errs, 'editör');
  const ready = () => p.waitForSelector('#app.ready');
  await p.goto(PAGE); await ready();
  const k = {
    p, c, errs, ready, wait: (ms) => p.waitForTimeout(ms),
    /** sahne noktasını ekrana çevirir */
    world: (x, y) => p.evaluate(([a, b]) => { const r = OM.stage.canvas.getBoundingClientRect(), v = OM.stage.toView(a, b); return { x: r.left + v[0], y: r.top + v[1] }; }, [x, y]),
    async at(el, fx = 0.5, fy = 0.5) {
      if (el.x !== undefined) return el;
      const l = typeof el === 'string' ? p.locator(el).first() : el;
      await l.scrollIntoViewIfNeeded();
      const r = await l.boundingBox();
      return { x: r.x + r.width * fx, y: r.y + r.height * fy };
    },
    /** Gerçek fareyle ya da parmakla sürükler. hold: parmağın kıpırdamadan bekleme süresi */
    async drag(a, b, { fx, fy, hold = 340 } = {}) {
      const s = await k.at(a, fx, fy), t = await k.at(b), n = 12;
      if (phone) {
        const cdp = (k.cdp = k.cdp || (await c.newCDPSession(p))), send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
        await send('touchStart', [{ x: s.x, y: s.y, id: 1 }]); await k.wait(hold);
        for (let i = 1; i <= n; i++) { await send('touchMove', [{ x: s.x + (t.x - s.x) * i / n, y: s.y + (t.y - s.y) * i / n, id: 1 }]); await k.wait(16); }
        await send('touchEnd', []);
      } else {
        await p.mouse.move(s.x, s.y); await p.mouse.down();
        await p.mouse.move(s.x + (t.x - s.x) * 0.1, s.y + (t.y - s.y) * 0.1); await p.mouse.move(t.x, t.y, { steps: n }); await p.mouse.up();
      }
      await k.wait(150);
    },
    /** Boş bir oyun açar, istenen parçaları koyar. */
    blank: async (...libs) => { if (await p.locator('dialog[open]').count()) await p.keyboard.press('Escape'); await p.evaluate((ids) => { OM.doc.open(OM.project.blank('Deneme')); for (const id of ids) OM.stage.add(id); }, libs); await k.wait(150); },
    names: () => p.evaluate(() => OM.doc.scene.items.map((i) => OM.doc.typeOf(i).name)),
    item: (name) => p.evaluate((n) => { const i = OM.doc.scene.items.find((x) => OM.doc.typeOf(x).name === n), t = i && OM.doc.typeOf(i); return i && { x: i.x, y: i.y, w: i.w || t.w, h: i.h || t.h, rot: i.rot || 0, beh: t.behaviors.map((b) => b.id) }; }, name),
    /** Açık nesnenin kuralları, kısa yazıyla: touch[say if(cmp)[move]] */
    rules: () => p.evaluate(() => { const w = (l) => l.map((b) => b.op + (b.a.c ? `(${b.a.c.op})` : '') + (b.b ? `[${w(b.b)}]` : '')).join(' '); return w(OM.doc.type(OM.doc.owner).scripts); }),
    hero: () => p.evaluate(() => { const g = OM.app.player.game, t = g.things.find((x) => x.role === 'oyuncu'); return { x: t.x, y: t.y, mode: OM.app.player.mode }; }),
  };
  return k;
};

/* ================= denemeler ================= */
const tests = {
  async 'masaustu: sürükle, davranış bırak, oyna'(b) {
    const k = await editor(b), { p } = k;
    await p.locator('.gcard', { hasText: 'Boş: koş' }).click(); await k.wait(300);
    const tab = (name) => p.locator('.dock.left [role=tab]', { hasText: name }).click();
    const part = async (cat, name) => { await p.locator('.parts .mark', { hasText: cat }).click(); await k.wait(350); return p.locator('.parts .cat', { has: p.locator('h3', { hasText: cat }) }).locator('.tile', { hasText: name }).first(); };
    await k.drag(await part('Zemin', 'Çimen zemin'), await k.world(480, 510));
    await k.drag(await part('Kahraman', 'Van kedisi'), await k.world(200, 440));
    await k.drag(await part('Düzenek', 'Sandık'), await k.world(600, 440));
    assert.deepEqual(await k.names(), ['Çimen zemin', 'Van kedisi', 'Sandık']);
    assert.equal((await k.item('Çimen zemin')).w, 960, 'tabana bırakılan ilk zemin ekrana döşenmedi');

    await tab('Davranışlar'); await k.wait(200);
    const box = await k.item('Sandık');
    await k.drag(p.locator('.dock.left .tabbody button, .dock.left .tabbody [data-beh]').filter({ hasText: 'Devriye gez' }).first(), await k.world(box.x, box.y));
    assert.deepEqual((await k.item('Sandık')).beh, ['patrol']);
    await p.keyboard.press('Control+z'); assert.deepEqual((await k.item('Sandık')).beh, []);

    // sahnede taşı, köşesinden büyüt, geri al
    const cat = await k.item('Van kedisi');
    await k.drag(await k.world(cat.x, cat.y), await k.world(cat.x + 120, cat.y));
    assert.ok(Math.abs((await k.item('Van kedisi')).x - cat.x - 120) < 12);
    const now = await k.item('Van kedisi');
    await k.drag(await k.world(now.x + now.w / 2, now.y + now.h / 2), await k.world(now.x + now.w / 2 + 60, now.y + now.h / 2 + 60));
    assert.ok((await k.item('Van kedisi')).w > now.w + 20);
    await p.keyboard.press('Control+z'); assert.equal((await k.item('Van kedisi')).w, now.w);

    await p.locator('.btn.go').click(); await k.wait(500);
    const from = await k.hero(); await p.keyboard.down('ArrowRight'); await k.wait(500); await p.keyboard.up('ArrowRight');
    const to = await k.hero(); assert.ok(to.x > from.x + 40, `kahraman yürümedi: ${JSON.stringify([from, to, await p.evaluate(() => [document.activeElement.className, OM.app.player.game.things.map((t) => [t.type.name, Math.round(t.x), Math.round(t.y)]).join(' ')])])}`);
    await p.locator('.playbar .btn').first().click(); await k.wait(200);
    assert.equal(await p.evaluate(() => [!!OM.app.player, document.querySelectorAll('[inert]').length].join()), 'false,0');
    return k;
  },

  async 'kurallar: blok taşı, sil, yaz, dokunarak ekle'(b) {
    const k = await editor(b), { p } = k;
    await k.blank('grass', 'cat', 'coin');
    await p.evaluate(() => {
      const B = (op, a, body) => { const n = OM.blocks.create(op); Object.assign(n.a, a); if (body) n.b = body; return n; }, t = OM.doc.p.types.find((x) => x.name === 'Altın');
      OM.doc.edit(() => { t.scripts = [B('touch', {}, [B('say'), B('if', { c: B('cmp') }, [B('move')]), B('sound')]), B('key', {}, [B('wait')])]; });
      OM.doc.selectType(t.id); OM.doc.setView('kurallar');
    });
    await k.wait(350);
    const blk = (n, i = 0) => p.locator('.rbody .blk.c-' + n).nth(i), box = (l) => l.boundingBox();
    assert.equal(await k.rules(), 'touch[say if(cmp)[move] sound] key[wait]');
    const m = await box(blk('hareket')); await k.drag(blk('gorunum'), { x: m.x + 30, y: m.y + m.height + 14 }, { fx: 0.06, fy: 0.4 });
    assert.equal(await k.rules(), 'touch[if(cmp)[move say] sound] key[wait]');
    const w = await box(p.locator('.rule').nth(1).locator('.blk.c-kontrol')); await k.drag(blk('ses'), { x: w.x + 20, y: w.y + w.height + 10 }, { fx: 0.1, fy: 0.4 });
    assert.equal(await k.rules(), 'touch[if(cmp)[move say]] key[wait sound]');
    await k.drag(p.locator('.rbody .bool').first(), '.blocks .shelf', { fx: 0.05 });
    assert.equal(await k.rules(), 'touch[if[move say]] key[wait sound]');
    await p.keyboard.press('Control+z'); await k.wait(120);
    assert.equal(await k.rules(), 'touch[if(cmp)[move say]] key[wait sound]');
    // sayı yazarken odak kaçmaz, Türkçe virgül kabul edilir
    await p.locator('.rule').nth(1).locator('.c-kontrol input').first().click(); await p.keyboard.type('2,5'); await k.wait(250);
    assert.equal(await p.evaluate(() => document.activeElement.tagName + document.activeElement.value), 'INPUT2,5');
    assert.equal(await p.evaluate(() => OM.doc.type(OM.doc.owner).scripts[1].b[0].a.s), 2.5);
    await p.keyboard.press('Tab'); await p.keyboard.press('Escape');
    // boş yere bırakılan blok kendi kuralını açar
    const tail = await box(p.locator('.rtail')); await k.drag('.pblk[data-op="jump"]', { x: tail.x + 200, y: tail.y + 160 }, { fx: 0.1 });
    assert.equal(await k.rules(), 'touch[if(cmp)[move say]] key[wait sound] start[jump]');
    return k;
  },

  async 'indir: altı örnek de tek dosya olarak açılır ve başlar'(b) {
    const k = await editor(b), { p, c, errs } = k;
    await p.keyboard.press('Escape');
    const [d] = await Promise.all([p.waitForEvent('download'), p.locator('.export').click()]);
    assert.equal(d.suggestedFilename(), 'kapadokya-kosusu.html');
    const pages = await p.evaluate(() => OM.templates.list.map((t) => [t.id, OM.files.html(t.make())]));
    assert.equal(pages.length, 6);
    await Promise.all(pages.map(async ([id, html], i) => {
      const f = path.join(tmp, id + '.html'), q = await c.newPage(), asked = [];
      fs.writeFileSync(f, html); listen(q, errs, id);
      q.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && r.url() !== pathToFileURL(f).href) asked.push(r.url()); });
      await q.goto(pathToFileURL(f).href); await q.waitForSelector('.omp-card');
      if (i % 2) await q.mouse.click(20, 400); else await q.keyboard.press('Enter');
      await q.waitForFunction(() => !document.querySelector('.omp-card') || !document.querySelector('.omp-card').offsetParent);
      await q.keyboard.press('Space'); await q.waitForTimeout(500);
      assert.deepEqual(asked, [], `${id} dışarıdan bir şey istedi`);
      await q.close();
    }));
    return k;
  },

  async 'kayit: sayfa yenilenince sürer, dosyadan açılır, silinir'(b) {
    const k = await editor(b), { p } = k;
    await k.blank('grass', 'cat');
    await p.locator('.in.title').fill('Işık Oyunu'); await p.keyboard.press('Enter');
    await p.waitForFunction(() => OM.files.state === 'saved');
    const file = path.join(tmp, 'proje.oyun.json'), menu = async (t) => { await p.locator('.brand').click(); return p.locator('[role=menuitem]', { hasText: t }); };
    const save = await menu('Projeyi dosyaya'), [d] = await Promise.all([p.waitForEvent('download'), save.click()]);
    assert.equal(d.suggestedFilename(), 'isik-oyunu.oyun.json'); await d.saveAs(file);
    await p.reload(); await k.ready();
    assert.deepEqual([await p.evaluate(() => OM.doc.p.name), await k.names()], ['Işık Oyunu', ['Çimen zemin', 'Van kedisi']]);
    const open = await menu('Dosyadan aç'), [fc] = await Promise.all([p.waitForEvent('filechooser'), open.click()]);
    await fc.setFiles(file); await p.waitForFunction(() => [...document.querySelectorAll('.toast span')].some((t) => /açıldı/.test(t.textContent)));
    await p.waitForFunction(() => OM.files.state === 'saved'); await k.wait(200);
    await (await menu('Oyunlarım')).click(); await p.waitForSelector('.gcell');
    assert.equal(await p.locator('.gcell').count(), 2);
    await p.locator('.gcell', { hasNotText: 'açık' }).locator('button').last().click();
    await p.locator('dialog[open]').last().locator('button', { hasText: 'Sil' }).click(); await k.wait(300);
    assert.equal(await p.locator('.gcell').count(), 1);
    return k;
  },

  async 'dolu: telefonda kayıt olmazsa söyler, dosyaya kaydettirir, düzelince susar'(b) {
    const k = await editor(b, { phone: true }), { p } = k, loud = () => p.locator('.alarm').isVisible();
    await k.blank('grass'); await p.waitForFunction(() => OM.files.state === 'saved'); assert.equal(await loud(), false);
    await p.evaluate(() => { const real = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = () => { throw new DOMException('dolu', 'QuotaExceededError'); }; window.__duzelt = () => { IDBObjectStore.prototype.put = real; }; OM.stage.add('cat'); });
    await p.waitForFunction(() => OM.files.state === 'failed'); assert.equal(await loud(), true, 'uyarı düğmesi görünmüyor');
    const note = p.locator('.toast', { hasText: 'kaydedilemedi' }); await note.waitFor();
    const [d] = await Promise.all([p.waitForEvent('download'), note.locator('button', { hasText: 'Dosyaya kaydet' }).tap()]);
    assert.equal(d.suggestedFilename(), 'deneme.oyun.json');
    await p.evaluate(() => { window.__duzelt(); OM.stage.add('coin'); });
    await p.waitForFunction(() => OM.files.state === 'saved'); assert.equal(await loud(), false);
    // depo bağlantısı bir kez koparsa yeniden açılır, kimse fark etmez
    await p.evaluate(() => { const real = IDBDatabase.prototype.transaction; IDBDatabase.prototype.transaction = function () { IDBDatabase.prototype.transaction = real; throw new DOMException('kapandı', 'InvalidStateError'); }; OM.stage.add('coin'); });
    await k.wait(100); await p.waitForFunction(() => OM.files.state === 'saved'); assert.equal(await loud(), false);
    await p.reload(); await k.ready(); assert.equal((await k.names()).length, 4, 'bağlantı kopunca son değişiklik kaydolmadı');
    return k;
  },
  async 'telefon: parmakla sürükle, taşı, kural kur, oyna'(b) {
    const k = await editor(b, { phone: true }), { p } = k;
    await k.blank();
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'sayfa yana taşıyor');
    const part = async (cat, name) => { await p.locator('.parts .mark', { hasText: cat }).tap(); await k.wait(450); return p.locator('.parts .cat', { has: p.locator('h3', { hasText: cat }) }).locator('.tile', { hasText: name }).first(); };
    await (await part('Zemin', 'Çimen zemin')).tap(); await k.wait(200);
    await k.drag(await part('Kahraman', 'Van kedisi'), await k.world(300, 430));
    assert.deepEqual(await k.names(), ['Çimen zemin', 'Van kedisi']);
    // seçili küçük nesne ortasından tutulunca boyu değişmez, yeri değişir
    const cat = await k.item('Van kedisi'), a = await k.world(cat.x, cat.y);
    await k.drag(a, { x: a.x + 70, y: a.y - 20 }, { hold: 30 });
    const now = await k.item('Van kedisi'); assert.ok(now.x > cat.x + 80); assert.equal(now.w, cat.w);
    await p.keyboard.press('Control+z');
    await p.locator('.views button', { hasText: 'Kurallar' }).tap(); await k.wait(350);
    await p.locator('.recipes .btn').first().tap(); await k.wait(300);
    assert.notEqual(await k.rules(), '');
    await p.locator('.btn.go').tap(); await k.wait(700);
    assert.equal((await p.locator('.playbox').boundingBox()).width, 390, 'oyun telefonda tam ekran değil');
    const from = await k.hero(), right = await k.at('.omp-key[aria-label="Sağ"]'), cdp = await k.c.newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...right, id: 1 }] }); await k.wait(500); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.ok((await k.hero()).x > from.x + 20, 'ekrandaki sağ düğmesi yürütmedi');
    await p.locator('.playbar .btn').first().tap(); await k.wait(200);
    assert.equal(await p.evaluate(() => !!OM.app.player), false);
    return k;
  },

  async 'cizim: her parça uç boylarda da hatasız çizilir'(b) {
    const k = await editor(b), { p } = k;
    await p.keyboard.press('Escape');
    const bad = await p.evaluate(() => {
      const out = [], c = OM.art.makeCanvas(300, 300).getContext('2d');
      for (const [, , ids] of OM.library.tabs) for (const id of ids) for (const [w, h] of [[1, 1], [2, 240], [240, 2], [30, 200], [200, 30]]) {
        const p0 = OM.project.blank(), { type } = OM.library.create(id, { project: p0, scene: p0.scenes[0] }), L = OM.look.of(type, { type: type.id, x: 0, y: 0, w, h });
        for (const value of [undefined, 0, 1, -5, 1e9]) try { c.save(); OM.look.draw(c, L, { scale: 1, value }); } catch (e) { out.push(`${id} ${w}×${h}: ${e.message}`); } finally { c.restore(); }
      }
      return out.slice(0, 5);
    });
    assert.deepEqual(bad, []);
    return k;
  },

  async 'rastgele: binlerce karışık işlem, geri al, yinele, oynat'(b) {
    const k = await editor(b), { p } = k;
    await p.keyboard.press('Escape');
    const out = await p.evaluate(async (ms) => {
      const { doc, stage, actions, library, behaviors, blocks, templates } = OM, bad = [], t0 = performance.now();
      const random = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const libs = library.tabs.flatMap(([, , ids]) => ids), ops = blocks.order, shape = (o) => blocks.defs[o].shape;
      let total = 0, seed = 0;
      while (performance.now() - t0 < ms) {
        const R = random(++seed * 7919), pick = (a) => a[Math.floor(R() * a.length)];
        doc.open(seed % 3 ? OM.project.blank('R' + seed) : pick(templates.list).make());
        const first = JSON.stringify(doc.p), type = () => pick(doc.p.types), one = (fn) => { const i = pick(doc.scene.items); if (i) { doc.select(i.id); fn(i); } };
        const block = (depth = 0) => {
          const x = blocks.create(pick(ops.filter((o) => !['hat', 'val', 'bool'].includes(shape(o)))));
          if (x.b && depth < 2 && R() < 0.7) x.b.push(block(depth + 1));
          for (const s in blocks.defs[x.op].args) { const kind = blocks.defs[x.op].args[s][0]; if ((kind === 'bool' || ['num', 'str', 'any'].includes(kind)) && R() < 0.5) x.a[s] = blocks.create(pick(ops.filter((o) => shape(o) === (kind === 'bool' ? 'bool' : 'val')))); else if (kind === 'type' && doc.p.types.length) x.a[s] = type().id; }
          return x;
        };
        const cmds = [
          () => stage.add(pick(libs)), () => stage.add(pick(libs)), () => one(() => doc.patch((q) => ({ x: q.x + 17, y: q.y - 9 }))), () => one(() => doc.patch({ w: 20 + Math.round(R() * 200), h: 20 + Math.round(R() * 200) })),
          () => one(() => doc.duplicate(30, 0)), () => doc.select(doc.scene.items.map((i) => i.id)), () => one(() => doc.remove()), () => one(() => doc.split()), () => one(() => doc.order(pick(['top', 'bottom', 1, -1]))), () => one(() => { doc.copy(); doc.paste(); }),
          () => { if (type()) actions.addBehavior(type().id, pick(Object.keys(behaviors.defs))); }, () => { const t = type(); if (t && t.behaviors.length) doc.removeBehavior(t.id, pick(t.behaviors).id); }, () => { const t = type(); if (t && R() < 0.4) actions.removeType(t.id); },
          () => doc.addScene(), () => doc.copyScene(doc.scene.id), () => { if (doc.p.scenes.length > 1) doc.removeScene(doc.scene.id); }, () => doc.setScene(pick(doc.p.scenes).id), () => doc.addVar('d'), () => actions.setGravity(pick([0, 0.4, 1])), () => doc.setView(pick(['kurallar', 'sahne'])),
          () => { const t = type(), list = !t || R() < 0.3 ? doc.scene.scripts : t.scripts; doc.edit(() => { const r = blocks.create(pick(ops.filter((o) => shape(o) === 'hat'))); r.b = [block(), block()]; list.push(r); }); },
        ];
        let n = 0;
        try { for (; n < 60; n++) { pick(cmds)(); total++; if (n % 20 === 0) await new Promise((r) => requestAnimationFrame(r)); } } catch (e) { bad.push(`tohum ${seed}, işlem ${n}: ${e.stack}`); continue; }
        const last = JSON.stringify(doc.p);
        while (doc.undo()); if (JSON.stringify(doc.p) !== first) bad.push(`tohum ${seed}: geri alma başa dönmedi`);
        while (doc.redo()); if (JSON.stringify(doc.p) !== last) bad.push(`tohum ${seed}: yineleme sona varmadı`);
        if (JSON.stringify(OM.project.normalize(JSON.parse(last))) !== last) bad.push(`tohum ${seed}: doğrulama projeyi değiştirdi`);
        try { const g = new OM.game.Game(JSON.parse(last), { onError: (e) => bad.push(`tohum ${seed}, oyun: ${e.stack}`) }); for (let f = 0; f < 150; f++) { if (f % 30 === 10) g.input.press(pick(['left', 'right', 'space', 'up'])); if (f % 30 === 25) g.input.releaseAll(); g.step(); } g.draw(OM.art.makeCanvas(480, 270).getContext('2d'), 0.5, 1, {}); } catch (e) { bad.push(`tohum ${seed}, oyun çöktü: ${e.stack}`); }
      }
      return { total, seed, bad: bad.slice(0, 5) };
    }, 12000);
    assert.deepEqual(out.bad, []); assert.ok(out.total > 200, 'çok az işlem yapıldı');
    k.note = `${out.seed} oyun, ${out.total} işlem`;
    return k;
  },
};

/* ================= koşturucu ================= */
(async () => {
  const want = process.argv.slice(2), queue = Object.entries(tests).filter(([n]) => !want.length || want.some((w) => n.startsWith(w)));
  if (!queue.length) { console.error('Böyle bir deneme yok. Olanlar: ' + Object.keys(tests).map((n) => n.split(':')[0]).join(', ')); process.exit(2); }
  const browser = await chromium.launch();
  let failed = 0;
  const work = async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      const at = Date.now();
      try {
        const k = await t[1](browser);
        assert.deepEqual(k.errs, [], 'konsolda hata var');
        console.log(`✔ ${t[0]} (${((Date.now() - at) / 1000).toFixed(1)} sn${k.note ? ', ' + k.note : ''})`); await k.c.close();
      } catch (e) { failed++; console.log(`✘ ${t[0]}\n${e.stack}`); }
    }
  };
  await Promise.all([work(), work(), work()]);
  await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(failed ? `${failed} deneme başarısız` : 'Hepsi geçti');
  process.exit(failed ? 1 : 0);
})();
