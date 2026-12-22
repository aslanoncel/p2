/* Editörün ekransız kısmı: proje biçimi, belge komutları, geri alma, kütüphane ve dışa aktarma. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { OM, run, B } = require('./helper.js');

const said = [];                                        // ui.toast'a gidenler
for (const f of ['project', 'library', 'templates']) require(`../js/editor/${f}.js`);
OM.ui = { fmt: (v) => String(v), toast: (text) => { said.push(text); return { isConnected: false }; } };
OM.refs = { sceneThumb() { throw new Error('ekran yok'); }, thumb() { throw new Error('ekran yok'); } };
for (const f of ['doc', 'files']) require(`../js/editor/${f}.js`);
const { doc, project: P, files } = OM;

const plain = (o) => JSON.parse(JSON.stringify(o));
const fresh = (name = 'Deneme') => { doc.open(P.blank(name)); return doc.p; };
const byLib = (lib) => doc.p.types.find((t) => t.lib === lib);

/* ================= proje biçimi ================= */
test('boş proje doğrulamadan değişmeden geçer', () => {
  const p = P.blank('Boş');
  assert.deepEqual(plain(P.normalize(p)), plain(p));
});

test('yabancı ya da bozuk dosya anlaşılır bir hatayla geri çevrilir', () => {
  for (const bad of [null, 5, 'yazı', {}, { format: 'baska', scenes: [{}] }, { format: P.FORMAT }, { format: P.FORMAT, scenes: [] }]) assert.throws(() => P.normalize(bad), /Oyun Tezgâhı projesi değil/);
  assert.throws(() => P.normalize({ ...P.blank(), version: 2 }), /daha yeni bir sürümle/);
});

test('eksik alanlar tamamlanır, tanınmayan parçalar ayıklanır', () => {
  const p = P.normalize({
    format: P.FORMAT, start: 'yok',
    images: { a: { src: 'data:image/png;base64,AA' }, b: { src: 'https://ornek.com/x.png' } },
    sounds: { c: { src: 'javascript:1' } },
    types: [{ id: 't1', behaviors: [{ id: 'patrol' }, { id: 'uydurma' }] }, null, { name: 'kimliksiz' }],
    scenes: [{ items: [{ type: 't1', x: '12,5', y: 'abc' }, { type: 'olmayan', x: 1, y: 1 }], world: { w: 5, h: 9e9 }, bg: { id: 'yok' } }],
  });
  assert.deepEqual(Object.keys(p.images), ['a']);
  assert.deepEqual(p.sounds, {});
  assert.deepEqual(p.types.map((t) => t.behaviors.map((b) => b.id)), [['patrol']]);
  const s = p.scenes[0];
  assert.equal(s.items.length, 1);
  assert.equal(s.items[0].x, 12.5); assert.equal(s.items[0].y, 0); assert.ok(s.items[0].id);
  assert.deepEqual(s.world, { w: 960, h: 20000 });
  assert.equal(s.bg.id, 'gunduz');
  assert.equal(p.start, s.id);
});

test('aynı ad ikinci kez verilince numaralanır; Türkçe büyük küçük harf ayrı sayılmaz', () => {
  const list = [{ name: 'Işık' }, { name: 'Kedi' }, { name: 'Kedi 2' }];
  assert.equal(P.uniqueName(list, 'ışık'), 'ışık 2');
  assert.equal(P.uniqueName(list, 'Kedi'), 'Kedi 3');
  assert.equal(P.uniqueName(list, 'Kuş'), 'Kuş');
});

test('silinen nesneye bakan bütün bloklar ve davranışlar boşaltılır', () => {
  const p = fresh();
  const cat = doc.typeOf(doc.place('cat', 100, 100)), coin = doc.typeOf(doc.place('coin', 200, 100));
  const spawner = doc.typeOf(doc.place('slime', 300, 100)); doc.addBehavior(spawner.id, 'spawner');
  doc.edit(() => {
    cat.scripts.push(B('touch', { who: coin.id }, [B('ifelse', { c: B('has', { type: coin.id }) }, [B('destroy', { o: coin.id })], [B('spawn', { type: coin.id, o: '@ben' })])]));
    spawner.behaviors.find((b) => b.id === 'spawner').p.type = coin.id;
  });
  const uses = JSON.stringify(p).split(coin.id).length - 1; assert.ok(uses >= 7, `${uses} gönderme`);
  P.removeType(p, coin.id);
  assert.equal(JSON.stringify(p).includes(coin.id), false);
  assert.equal(p.scenes[0].items.length, 2);
  assert.deepEqual(plain(P.normalize(p)), plain(p));
});

test('değişken adı değişince yazılardaki göndermeler de değişir', () => {
  const p = fresh();
  const it = doc.place('@score', 80, 70), t = doc.typeOf(it);
  doc.edit(() => { it.text = 'Toplam {puan}'; });
  P.renameVar(p, 'puan', 'Yıldız');
  assert.equal(it.text, 'Toplam {Yıldız}');
  assert.match(t.text, /\{Yıldız\}/);
});

/* ================= kütüphane ================= */
test('kütüphanedeki her parça konabilir, doğrulamadan geçer ve oyunda hatasız çalışır', () => {
  for (const [, , items] of OM.library.tabs) {
    for (const id of items) {
      const p = fresh();
      const it = doc.place(id, 400, 200);
      assert.ok(doc.typeOf(it), id);
      assert.deepEqual(plain(P.normalize(p)), plain(p), id);
      const g = new OM.game.Game(P.normalize(p), { strict: true });
      run(g, 0.5);
    }
  }
});

test('aynı parça ikinci kez konunca yeni nesne değil kopya olur; davranışı değişmişse yenisi kurulur', () => {
  fresh();
  doc.place('coin', 10, 10); doc.place('coin', 50, 10);
  assert.equal(doc.p.types.filter((t) => t.lib === 'coin').length, 1);
  doc.removeBehavior(byLib('coin').id, 'collect');
  doc.place('coin', 90, 10);
  assert.equal(doc.p.types.filter((t) => t.lib === 'coin').length, 2);
});

test('yerçekimsiz sahnede kahraman zıplamaz, dört yöne yürür', () => {
  fresh();
  doc.edit((p, s) => { s.gravity = 0; });
  const ids = doc.typeOf(doc.place('cat', 100, 100)).behaviors.map((b) => b.id);
  assert.ok(ids.includes('topdown')); assert.ok(!ids.includes('platformer'));
});

/* ================= belge ve geri alma ================= */
test('her düzenleme tek adımda geri alınır, yinelenir', () => {
  fresh();
  const at0 = JSON.stringify(doc.p);
  doc.place('cat', 100, 100);
  const at1 = JSON.stringify(doc.p);
  doc.duplicate(); doc.patch({ alpha: 0.5 });
  const at3 = JSON.stringify(doc.p);
  doc.undo(); doc.undo(); assert.equal(JSON.stringify(doc.p), at1);
  doc.undo(); assert.equal(JSON.stringify(doc.p), at0); assert.equal(doc.canUndo, false); assert.equal(doc.undo(), false);
  while (doc.redo()); assert.equal(JSON.stringify(doc.p), at3);
});

test('iç içe düzenlemeler tek geri alma adımıdır', () => {
  fresh();
  doc.edit(() => { doc.place('cat', 1, 1); doc.place('coin', 2, 2); doc.addVar('Süre'); });
  assert.equal(doc.scene.items.length, 2);
  doc.undo();
  assert.equal(doc.scene.items.length, 0); assert.equal(doc.p.vars.length, 2); assert.equal(doc.canUndo, false);
});

test('düzenleme hata verirse sonraki düzenlemeler yine ayrı adımdır', () => {
  fresh();
  assert.throws(() => doc.edit(() => { throw new Error('bilerek'); }));
  doc.place('cat', 1, 1); doc.place('coin', 2, 2);
  doc.undo();
  assert.equal(doc.scene.items.length, 1);
});

test('sürükleme boyunca yapılan değişiklikler bir adımda toplanır; vazgeçince eskiye döner', () => {
  fresh();
  const id = doc.place('cat', 100, 100).id;
  doc.begin(); for (let i = 1; i <= 20; i++) doc.patch({ x: 100 + i }); doc.commit();
  assert.equal(doc.item(id).x, 120);
  doc.undo(); assert.equal(doc.item(id).x, 100); doc.redo();
  doc.begin(); doc.patch({ x: 999 }); doc.cancel();
  assert.equal(doc.item(id).x, 120);
  doc.begin(); doc.commit();                            // hiçbir şey değişmedi: adım yazılmaz
  doc.undo(); assert.equal(doc.item(id).x, 100);
});

test('aynı alana art arda yazmak tek adımdır', () => {
  fresh();
  const id = doc.place('cat', 100, 100).id;
  for (const x of [1, 12, 123]) doc.patch({ x }, 'x');
  assert.equal(doc.item(id).x, 123);
  doc.undo(); assert.equal(doc.item(id).x, 100);
});

test('kopyala yapıştır: silinmiş nesneyi de geri getirir, her seferinde biraz kaydırır', () => {
  const p = fresh();
  const it = doc.place('slime', 200, 200), tid = it.type;
  doc.copy(); doc.edit(() => { P.removeType(p, tid); doc.select([]); });
  doc.paste(); doc.paste();
  assert.deepEqual(doc.scene.items.map((i) => [i.x, i.y]), [[224, 224], [248, 248]]);
  assert.equal(doc.p.types.filter((t) => t.id === tid).length, 1);
  assert.equal(new Set(doc.scene.items.map((i) => i.id)).size, 2);
});

test('ayrılan kopya ötekilerden bağımsızdır', () => {
  fresh();
  doc.place('slime', 100, 100); const b = doc.place('slime', 300, 100).id;
  doc.select(b); const t = doc.split();
  assert.equal(doc.typeOf(doc.item(b)).id, t.id);
  doc.removeBehavior(t.id, 'patrol');
  assert.ok(byLib('slime').behaviors.some((x) => x.id === 'patrol'));
  assert.notEqual(t.name, byLib('slime').name);
});

test('öne ve arkaya alma sırayı bozmaz', () => {
  fresh();
  const ids = [1, 2, 3, 4].map((n) => doc.place('coin', n * 50, 50).id), seq = () => doc.scene.items.map((i) => ids.indexOf(i.id) + 1).join('');
  doc.select(ids[1]);
  doc.order(1); assert.equal(seq(), '1324');
  doc.order('top'); assert.equal(seq(), '1342');
  doc.order(1); assert.equal(seq(), '1342');
  doc.order('bottom'); assert.equal(seq(), '2134');
  doc.select([ids[0], ids[2]]); doc.order(-1); assert.equal(seq(), '1324');
});

test('ikinci yürüme davranışı birincinin yerine geçer', () => {
  fresh();
  const t = doc.typeOf(doc.place('cat', 100, 100));
  assert.equal(doc.addBehavior(t.id, 'platformer').had, true);
  assert.equal(doc.addBehavior(t.id, 'topdown').replaced, OM.behaviors.defs.platformer.name);
  assert.deepEqual(t.behaviors.filter((b) => ['platformer', 'topdown'].includes(b.id)).map((b) => b.id), ['topdown']);
});

test('sahne silinince başlangıç ve ona giden kapılar düzeltilir; son sahne silinemez', () => {
  const p = fresh(), first = p.scenes[0].id;
  const s2 = doc.addScene();
  assert.equal(doc.scene.id, s2.id);
  doc.edit((q) => { q.scenes[1].scripts.push(B('start', {}, [B('scene', { s: first })])); });
  assert.ok(JSON.stringify(doc.p.scenes[1]).includes(first));
  doc.removeScene(first);
  assert.equal(doc.p.start, s2.id); assert.equal(JSON.stringify(doc.p).includes(first), false);
  doc.removeScene(s2.id); assert.equal(doc.p.scenes.length, 1);
});

test('çoğaltılan sahnenin kopyaları kendi kimliğini alır', () => {
  fresh();
  doc.place('cat', 100, 100); doc.copyScene(doc.scene.id);
  const ids = doc.p.scenes.flatMap((s) => s.items.map((i) => i.id));
  assert.equal(ids.length, 2); assert.equal(new Set(ids).size, 2);
  assert.notEqual(doc.p.scenes[0].name, doc.p.scenes[1].name);
});

test('geri alma, büyük resimleri metne çevirip çoğaltmaz', () => {
  fresh();
  const def = { src: 'data:image/png;base64,' + 'A'.repeat(1000), w: 10, h: 10, name: 'Resim' };
  const id = doc.addImage(def);
  doc.edit((p, s) => { const t = doc.imageType(def, id); doc.putItem(t, 5, 5); });
  doc.undo(); assert.equal(doc.p.images[id], def);      // aynı nesne: kopyası değil
  doc.undo(); assert.deepEqual(doc.p.images, {});
  doc.redo(); assert.equal(doc.p.images[id], def);
});

/* ================= dışa aktarma ================= */
const page = (p) => {
  const html = files.html(p), scripts = [...html.matchAll(/<script(?: type="([^"]+)")?[^>]*>([\s\S]*?)<\/script>/g)];
  return { html, data: scripts.find((s) => s[1]), code: scripts.filter((s) => !s[1]) };
};

test('dışa aktarılan sayfa kendi kendine yeter: dış istek yok, betikler tek parça', () => {
  const p = P.normalize(OM.templates.list[0].make()), { html, data, code } = page(p);
  assert.equal(code.length, 2);
  assert.deepEqual(plain(P.normalize(JSON.parse(data[2]))).scenes, plain(p).scenes);
  assert.doesNotMatch(html, /(?:src|href)="https?:/); assert.doesNotMatch(html, /@import|fetch\(|XMLHttpRequest|importScripts/);
  for (const c of code) { assert.doesNotMatch(c[2], /<\/script|<!--/i); new (require('node:vm').Script)(c[2]); }
});

test('oyunun içindeki yazılar dışa aktarılan sayfayı bozamaz', () => {
  const p = fresh('</title><script>alert(1)</script>');
  const it = doc.place('@text', 100, 100);
  doc.edit(() => { it.text = '</script><script>alert(2)</script><!-- '; });
  const { html, data, code } = page(p);
  assert.equal(code.length, 2); assert.doesNotMatch(html, /<script>alert/);
  assert.equal(JSON.parse(data[2]).scenes[0].items[0].text, it.text);
});

test('dışa aktarılan motor, editör olmadan tek başına çalışır', () => {
  const vm = require('node:vm'), p = P.normalize(OM.templates.list[0].make());
  const box = vm.createContext({ console, performance, setTimeout, clearTimeout, atob, btoa, TextDecoder, TextEncoder });
  vm.runInContext(OM.engineSource(), box);
  const out = vm.runInContext(`(() => { const g = new OM.game.Game(${JSON.stringify(p)}, { strict: true }); for (let i = 0; i < 120; i++) g.step(); return [Object.keys(OM).includes('project'), g.things.length, OM.version]; })()`, box);
  assert.equal(out[0], false); assert.ok(out[1] > 5); assert.equal(out[2], OM.version);
});

test('kullanılmayan resim ve sesler oyuna konmaz', () => {
  const p = fresh();
  const def = (n) => ({ src: 'data:image/png;base64,AA', w: 8, h: 8, name: n }), a = doc.addImage(def('a')), b = doc.addImage(def('b')), z = doc.addSound({ src: 'data:audio/mpeg;base64,AA', name: 'z' }), y = doc.addSound({ src: 'data:audio/mpeg;base64,BB', name: 'y' });
  doc.edit((q, s) => { doc.putItem(doc.imageType(q.images[a], a), 5, 5); s.music = z; });
  const s = files.slim(doc.p);
  assert.deepEqual(Object.keys(s.images), [a]); assert.deepEqual(Object.keys(s.sounds), [z]);
  assert.ok(doc.p.images[b] && doc.p.sounds[y]); assert.ok(p);
});

test('dosya adı Türkçe harflerden arındırılır', () => {
  assert.equal(files.slug('Işık Şövalyesi: Çöl & Göl'), 'isik-sovalyesi-col-gol');
  assert.equal(files.slug('İĞÜ'), 'igu');
  assert.equal(files.slug('???'), 'oyun');
});

test('proje dosyası yazılıp okununca aynı kalır; bozuk metin anlaşılır hata verir', () => {
  for (const t of OM.templates.list) { const p = P.normalize(t.make()); assert.deepEqual(plain(files.parse(JSON.stringify(p))), plain(p), t.id); }
  assert.throws(() => files.parse('merhaba'), /proje dosyası değil/);
  assert.throws(() => files.parse('{"a":1}'), /Oyun Tezgâhı projesi değil/);
});
