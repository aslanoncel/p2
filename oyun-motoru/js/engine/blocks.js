/*
 * Bloklar: "kurallar"ın yapı taşları. Tanım tek yerdedir; editör cümleyi ve yuvaları,
 * oyun ise çalıştırma işlevini buradan alır.
 *
 *   Bir blok: { op, a: { yuva: değer | blok }, b: [iç bloklar], e: ["değilse" blokları] }
 *   Bir kural, başında olay bloğu (hat) olan bir bloktur.
 *
 * Biçimler: hat (olay), do (iş), wrap (içine blok alır), wrap2 (eğer/değilse),
 *           end (altına blok gelmez), val (değer), bool (koşul).
 * Üreteç (function*) ile yazılanlar oyunu durdurmadan bekleyebilir.
 */
OM.engine('blocks', function (OM) {
  'use strict';
  const { num, rand, DEG, TAU, clamp } = OM.util;
  const defs = {}, order = [];

  /* Beyaz yazı 4,5:1 karşıtlığı tutar; olaylar açık sarıdır, yazısı koyu. */
  const cats = [
    ['olay', 'Olaylar', '#ffc233'], ['hareket', 'Hareket', '#2a6fd0'], ['gorunum', 'Görünüm', '#8549d6'],
    ['ses', 'Ses', '#bd3a82'], ['kontrol', 'Kontrol', '#c2500e'], ['nesne', 'Nesne', '#13805a'],
    ['oyun', 'Oyun', '#cf322c'], ['degisken', 'Değişken', '#9a5a0c'], ['deger', 'Değerler', '#0f7787'], ['kosul', 'Koşullar', '#41791f'],
  ];

  const CMP = [['>', '>'], ['<', '<'], ['=', '='], ['≥', '≥'], ['≤', '≤'], ['≠', '≠']];
  const PROPS = [['x', 'x konumu'], ['y', 'y konumu'], ['hiz', 'hızı'], ['vx', 'yatay hızı'], ['vy', 'dikey hızı'], ['aci', 'açısı'], ['w', 'eni'], ['h', 'boyu'], ['can', 'canı']];

  const add = (op, cat, shape, text, args, run, o = {}) => {
    const gen = !!run && Object.prototype.toString.call(run) === '[object GeneratorFunction]';
    defs[op] = { op, cat, shape, text, args: args || {}, run, gen, ...o };
    order.push(op);
  };

  const compare = (a, op, b) => {
    const x = typeof a === 'number' ? a : num(a, NaN), y = typeof b === 'number' ? b : num(b, NaN);
    const n = Number.isFinite(x) && Number.isFinite(y), p = n ? x : String(a).toLocaleLowerCase('tr'), q = n ? y : String(b).toLocaleLowerCase('tr');
    switch (op) {
      case '>': return p > q; case '<': return p < q; case '≥': return p >= q; case '≤': return p <= q;
      case '≠': return p !== q; default: return p === q;
    }
  };

  /* ================= Olaylar =================
   * poll(c, a, st, dt): her adımda bakılır, true dönerse kural başlar.
   * match(c, a): fire() ile gelen olay bu kurala uyuyor mu?
   * mode: skip → çalışıyorsa yenisini başlatma, restart → baştan başlat, yoksa yan yana çalışır. */
  add('start', 'olay', 'hat', 'başlayınca');
  add('tick', 'olay', 'hat', 'sürekli', null, null, { poll: () => true, mode: 'skip' });
  add('every', 'olay', 'hat', 'her {s} saniyede bir', { s: ['num', 1] }, null, {
    mode: 'skip',
    poll(c, a, st, dt) { st.t = (st.t || 0) + dt; if (st.t < Math.max(num(a.s), 0.017) - 1e-6) return false; st.t = 0; return true; },
  });
  add('key', 'olay', 'hat', 'tuşa basınca: {key}', { key: ['key', 'space'] }, null, { mode: 'restart', poll: (c, a) => c.g.input.wasPressed(a.key) });
  add('keyup', 'olay', 'hat', 'tuş bırakılınca: {key}', { key: ['key', 'space'] }, null, { mode: 'restart', poll: (c, a) => c.g.input.wasReleased(a.key) });
  add('click', 'olay', 'hat', 'bana tıklanınca', null, null, { mode: 'restart', poll: (c) => c.g.pointer.pressed && c.self.visible && c.self.hit(...c.g.pointerFor(c.self), 4) });
  add('tap', 'olay', 'hat', 'ekrana dokununca', null, null, { mode: 'restart', poll: (c) => c.g.pointer.pressed });
  add('touch', 'olay', 'hat', '{who} ile temas edince', { who: ['who', '@oyuncu'] }, null, { match: (c, a) => c.other && c.other.is(a.who) });
  add('leave', 'olay', 'hat', '{who} ile temas bitince', { who: ['who', '@oyuncu'] }, null, { match: (c, a) => c.other && c.other.is(a.who) });
  const edge = (test) => (c, a, st, dt) => { const now = !!test(c, a, st, dt), go = now && !st.on; st.on = now; return go; };
  add('varis', 'olay', 'hat', '{v} {op} {n} olunca', { v: ['var', 'puan'], op: ['choice', '≥', CMP], n: ['num', 10] }, null, {
    mode: 'skip', poll: edge((c, a) => compare(c.g.getVar(a.v, c.self), a.op, a.n)),
  });
  add('cond', 'olay', 'hat', '{c} doğru olunca', { c: ['bool', null] }, null, { mode: 'skip', poll: edge((c, a) => a.c) });
  add('none', 'olay', 'hat', 'sahnede hiç kalmayınca: {type}', { type: ['type', ''] }, null, {
    mode: 'skip',
    poll(c, a, st) { const n = a.type ? c.g.find(a.type).length : 0; const go = !!st.had && n === 0; st.had = n > 0; return go; },
  });
  add('hurt', 'olay', 'hat', 'zarar görünce', null, null, { match: () => true });
  add('dead', 'olay', 'hat', 'canım bitince', null, null, { match: () => true });
  add('outside', 'olay', 'hat', 'ekrandan çıkınca', null, null, { mode: 'skip', poll: edge((c) => !c.g.onScreen(c.self, 0)) });
  add('msg', 'olay', 'hat', 'haber gelince: {m}', { m: ['msg', 'haber'] }, null, { match: (c, a) => c.msg === a.m });

  /* ================= Hareket ================= */
  add('move', 'hareket', 'do', 'sağa {x}, aşağı {y} git', { x: ['num', 10], y: ['num', 0] }, (c, a) => c.self.moveTo(c.self.x + a.x, c.self.y + a.y, true));
  add('goto', 'hareket', 'do', 'şu noktaya git: x {x} y {y}', { x: ['num', 480], y: ['num', 270] }, (c, a) => c.self.moveTo(a.x, a.y));
  add('gotoObj', 'hareket', 'do', 'yanına git: {o}', { o: ['obj', '@oyuncu'] }, (c, a) => { if (a.o) c.self.moveTo(a.o.x, a.o.y); });
  add('glide', 'hareket', 'do', '{s} saniyede şuraya kay: x {x} y {y}', { s: ['num', 1], x: ['num', 480], y: ['num', 270] }, function* (c, a, g) {
    const t = c.self, x = t.x, y = t.y, n = Math.max(1, Math.round(a.s / g.dt));
    for (let i = 1; i <= n; i++) {
      const u = i / n, k = u * u * (3 - 2 * u);
      t.vx = (x + (a.x - x) * k - t.x) / g.dt; t.vy = (y + (a.y - y) * k - t.y) / g.dt;
      yield;
    }
    t.vx = t.vy = 0;
  });
  add('vx', 'hareket', 'do', 'yatay hızım {v} olsun', { v: ['num', 200] }, (c, a) => { c.self.vx = a.v; });
  add('vy', 'hareket', 'do', 'dikey hızım {v} olsun', { v: ['num', -400] }, (c, a) => { if (a.v < 0) c.self.launch(a.v); else c.self.vy = a.v; });
  add('toward', 'hareket', 'do', 'ona doğru ilerle: {o} hız {v}', { o: ['obj', '@oyuncu'], v: ['num', 150] }, (c, a) => {
    if (!a.o || a.o === c.self) return;
    const dx = a.o.x - c.self.x, dy = a.o.y - c.self.y, d = Math.hypot(dx, dy);
    c.self.vx = d > 3 ? (dx / d) * a.v : 0; c.self.vy = d > 3 ? (dy / d) * a.v : 0;
  });
  add('forward', 'hareket', 'do', 'baktığım yöne ilerle, hız {v}', { v: ['num', 200] }, (c, a, g) => { const d = g.direction(c.self, 'bakis') * DEG; c.self.vx = Math.cos(d) * a.v; c.self.vy = Math.sin(d) * a.v; });
  add('jump', 'hareket', 'do', '{h} piksel zıpla', { h: ['num', 120] }, (c, a) => c.self.launch(-c.self.leap(a.h)));
  add('halt', 'hareket', 'do', 'dur', null, (c) => { c.self.vx = c.self.vy = 0; });
  add('turn', 'hareket', 'do', '{d} derece dön', { d: ['num', 15] }, (c, a) => { c.self.angle += a.d; });
  add('angle', 'hareket', 'do', 'açım {d} derece olsun', { d: ['num', 0] }, (c, a) => { c.self.angle = a.d; });
  add('look', 'hareket', 'do', 'ona dön: {o}', { o: ['obj', '@imlec'] }, (c, a) => { if (a.o && a.o !== c.self) c.self.angle = Math.atan2(a.o.y - c.self.y, a.o.x - c.self.x) / DEG - c.self.heading; });
  add('flip', 'hareket', 'do', 'yüzünü çevir: {d}', { d: ['choice', 'ters', [['sag', 'sağa'], ['sol', 'sola'], ['ters', 'tersine']]] }, (c, a) => { c.self.flip = a.d === 'ters' ? !c.self.flip : a.d === 'sol'; });
  add('weight', 'hareket', 'do', 'yerçekimim {n} kat olsun', { n: ['num', 1] }, (c, a) => c.self.setWeight(a.n));

  /* ================= Görünüm ================= */
  add('say', 'gorunum', 'do', 'söyle: {t} {s} saniye', { t: ['str', 'Merhaba!'], s: ['num', 2] }, (c, a) => c.self.say(a.t, a.s));
  add('show', 'gorunum', 'do', 'görün', null, (c) => { c.self.visible = true; });
  add('hide', 'gorunum', 'do', 'gizlen', null, (c) => { c.self.visible = false; });
  add('skin', 'gorunum', 'do', 'görünüşüm şu olsun: {s}', { s: ['sprite', 'cat'] }, (c, a) => c.self.setSprite(a.s));
  add('color', 'gorunum', 'do', 'rengim {c} olsun', { c: ['color', '#22b06a'] }, (c, a) => { c.self.color = a.c; });
  add('size', 'gorunum', 'do', 'boyum yüzde {n} olsun', { n: ['num', 150] }, (c, a) => c.self.setSize(a.n / 100));
  add('alpha', 'gorunum', 'do', 'görünürlüğüm yüzde {n} olsun', { n: ['num', 50] }, (c, a) => { c.self.alpha = clamp(a.n / 100, 0, 1); });
  add('text', 'gorunum', 'do', 'yazım şu olsun: {t}', { t: ['str', 'Merhaba'] }, (c, a) => { c.self.text = String(a.t); });
  add('fx', 'gorunum', 'do', 'efekt çıkar: {fx}', { fx: ['fx', 'patlama'] }, (c, a, g) => g.effect(a.fx, c.self.x, c.self.y, a.fx === 'parca' ? c.self.color : ''));
  add('blink', 'gorunum', 'do', '{s} saniye yanıp sön', { s: ['num', 1] }, (c, a) => { c.self.blink = a.s; });
  add('shake', 'gorunum', 'do', 'ekranı salla, şiddet {n}', { n: ['num', 10] }, (c, a, g) => { g.cam.shake = Math.max(g.cam.shake, a.n); });
  add('bg', 'gorunum', 'do', 'arka plan şu olsun: {b}', { b: ['bg', 'gece'] }, (c, a, g) => { g.bg = { id: a.b }; });

  /* ================= Ses ================= */
  add('sound', 'ses', 'do', 'ses çal: {s}', { s: ['sound', 'altin'] }, (c, a, g) => g.sound(a.s));
  add('music', 'ses', 'do', 'müzik çal: {m}', { m: ['music', 'neseli'] }, (c, a, g) => g.music(a.m));
  add('quiet', 'ses', 'do', 'müziği sustur', null, (c, a, g) => g.music(''));

  /* ================= Kontrol ================= */
  add('wait', 'kontrol', 'do', '{s} saniye bekle', { s: ['num', 1] }, function* (c, a, g) { for (let t = a.s; t > 1e-6; t -= g.dt) yield; });
  add('waitfor', 'kontrol', 'do', '{c} olana kadar bekle', { c: ['bool', null] }, function* (c, a, g, ev) { while (!ev('c')) yield; }, { live: true });
  add('if', 'kontrol', 'wrap', 'eğer {c} ise', { c: ['bool', null] }, function* (c, a, g, ev, b, run) { if (ev('c')) yield* run(b.b); }, { live: true });
  add('ifelse', 'kontrol', 'wrap2', 'eğer {c} ise', { c: ['bool', null] }, function* (c, a, g, ev, b, run) { yield* run(ev('c') ? b.b : b.e); }, { live: true, mid: 'değilse' });
  add('repeat', 'kontrol', 'wrap', '{n} kez tekrarla', { n: ['num', 10] }, function* (c, a, g, ev, b, run) { for (let i = Math.round(a.n); i > 0 && !c.done; i--) { yield* run(b.b); yield; } });
  add('forever', 'kontrol', 'wrap', 'hep tekrarla', null, function* (c, a, g, ev, b, run) { while (!c.done) { yield* run(b.b); yield; } }, { last: true });
  add('until', 'kontrol', 'wrap', '{c} olana kadar tekrarla', { c: ['bool', null] }, function* (c, a, g, ev, b, run) { while (!c.done && !ev('c')) { yield* run(b.b); yield; } }, { live: true });
  add('each', 'kontrol', 'wrap', 'her biri için: {type}', { type: ['who', '@dusman'] }, function* (c, a, g, ev, b, run) {
    const keep = c.other;
    for (const o of g.find(a.type)) { if (c.done) break; if (!o.gone) { c.other = o; yield* run(b.b); } }
    c.other = keep;
  }, { note: 'İçerideki “temas edilen”, sıradaki nesnedir.' });
  add('send', 'kontrol', 'do', 'haber yolla: {m}', { m: ['msg', 'haber'] }, (c, a, g) => g.broadcast(a.m));
  add('stop', 'kontrol', 'end', 'bu kuralı bitir', null, (c) => { c.done = true; });

  /* ================= Nesne ================= */
  add('spawn', 'nesne', 'do', 'oluştur: {type} yeri: {o}', { type: ['type', ''], o: ['obj', '@ben'] }, (c, a, g) => { if (a.o) g.spawn(a.type, a.o.x, a.o.y); });
  add('spawnAt', 'nesne', 'do', 'oluştur: {type} x {x} y {y}', { type: ['type', ''], x: ['num', 480], y: ['num', 100] }, (c, a, g) => g.spawn(a.type, a.x, a.y));
  add('destroy', 'nesne', 'do', 'yok et: {o}', { o: ['obj', '@ben'] }, (c, a) => { if (a.o && a.o.destroy) a.o.destroy(); });
  add('damage', 'nesne', 'do', 'zarar ver: {o} {n} can', { o: ['obj', '@oteki'], n: ['num', 1] }, (c, a) => { if (a.o && a.o.hurt) a.o.hurt(a.n, c.self); });
  add('setprop', 'nesne', 'do', '{o} {p} {n} olsun', { o: ['obj', '@oteki'], p: ['choice', 'x', PROPS], n: ['num', 0] }, (c, a) => { if (a.o && a.o.setProp) a.o.setProp(a.p, a.n); });
  add('beh', 'nesne', 'do', 'davranışım {on}: {b}', { on: ['choice', 'dursun', [['dursun', 'dursun'], ['calissin', 'çalışsın']]], b: ['beh', 'patrol'] }, (c, a) => { const b = c.self.get(a.b); if (b) { b.on = a.on === 'calissin'; if (!b.on) { c.self.vx = 0; if (c.self.body.type !== 2) c.self.vy = 0; } } });

  /* ================= Oyun ================= */
  add('scene', 'oyun', 'end', 'sahneye geç: {s}', { s: ['scene', '@sonraki'] }, (c, a, g) => g.goTo(a.s));
  add('win', 'oyun', 'end', 'oyunu kazan', null, (c, a, g) => g.finish(true));
  add('lose', 'oyun', 'end', 'oyunu kaybet', null, (c, a, g) => g.finish(false));
  add('cam', 'oyun', 'do', 'kamera izlesin: {o}', { o: ['obj', '@ben'] }, (c, a, g) => { if (a.o && a.o.body) g.cam.target = a.o; });
  add('pull', 'oyun', 'do', 'dünyanın yerçekimi {n} olsun', { n: ['num', 1] }, (c, a, g) => { g.world.gravity = a.n * 1800; });
  add('slow', 'oyun', 'do', 'zaman yüzde {n} hızda aksın', { n: ['num', 50] }, (c, a, g) => { g.speed = clamp(a.n / 100, 0.05, 4); });

  /* ================= Değişken ================= */
  add('set', 'degisken', 'do', '{v} şu olsun: {n}', { v: ['var', 'puan'], n: ['any', 0] }, (c, a, g) => g.setVar(a.v, a.n, c.self));
  add('add', 'degisken', 'do', '{v} şu kadar artsın: {n}', { v: ['var', 'puan'], n: ['num', 1] }, (c, a, g) => g.addVar(a.v, a.n, c.self));
  add('var', 'degisken', 'val', '{v}', { v: ['var', 'puan'] }, (c, a, g) => g.getVar(a.v, c.self));

  /* ================= Değerler ================= */
  add('math', 'deger', 'val', '{a} {op} {b}', { a: ['num', 1], op: ['choice', '+', [['+', '+'], ['-', '−'], ['*', '×'], ['/', '÷'], ['%', 'kalan'], ['min', 'küçüğü'], ['max', 'büyüğü']]], b: ['num', 1] }, (c, { a, op, b }) => {
    switch (op) { case '-': return a - b; case '*': return a * b; case '/': return b ? a / b : 0; case '%': return b ? ((a % b) + b) % b : 0; case 'min': return Math.min(a, b); case 'max': return Math.max(a, b); default: return a + b; }
  });
  add('rand', 'deger', 'val', '{a} ile {b} arası rastgele', { a: ['num', 1], b: ['num', 10] }, (c, { a, b }) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    return Number.isInteger(a) && Number.isInteger(b) ? Math.floor(rand(lo, hi + 1)) : rand(lo, hi);
  });
  add('prop', 'deger', 'val', '{o} {p}', { o: ['obj', '@ben'], p: ['choice', 'x', PROPS] }, (c, a) => (a.o ? (a.o.getProp ? a.o.getProp(a.p) : num(a.o[a.p])) : 0));
  add('dist', 'deger', 'val', 'uzaklık: {o}', { o: ['obj', '@oyuncu'] }, (c, a) => (a.o ? Math.hypot(a.o.x - c.self.x, a.o.y - c.self.y) : 1e6));
  add('count', 'deger', 'val', 'kaç tane var: {type}', { type: ['who', '@dusman'] }, (c, a, g) => g.find(a.type).length);
  add('fn', 'deger', 'val', '{f} {a}', { f: ['choice', 'yuvarla', [['yuvarla', 'yuvarla'], ['taban', 'aşağı yuvarla'], ['mutlak', 'mutlak değer'], ['kok', 'karekök'], ['sin', 'sinüs'], ['cos', 'kosinüs']]], a: ['num', 1.5] }, (c, { f, a }) => {
    switch (f) { case 'taban': return Math.floor(a); case 'mutlak': return Math.abs(a); case 'kok': return Math.sqrt(Math.max(a, 0)); case 'sin': return Math.sin(a * DEG); case 'cos': return Math.cos(a * DEG); default: return Math.round(a); }
  });
  add('join', 'deger', 'val', 'birleştir: {a} {b}', { a: ['str', 'Puan: '], b: ['str', ''] }, (c, a, g) => g.show(a.a) + g.show(a.b));
  add('time', 'deger', 'val', 'sahnede geçen saniye', null, (c, a, g) => g.time);

  /* ================= Koşullar ================= */
  add('cmp', 'kosul', 'bool', '{a} {op} {b}', { a: ['any', 0], op: ['choice', '>', CMP], b: ['any', 10] }, (c, a) => compare(a.a, a.op, a.b));
  add('and', 'kosul', 'bool', '{a} ve {b}', { a: ['bool', null], b: ['bool', null] }, (c, a) => a.a && a.b);
  add('or', 'kosul', 'bool', '{a} veya {b}', { a: ['bool', null], b: ['bool', null] }, (c, a) => a.a || a.b);
  add('not', 'kosul', 'bool', '{a} değil', { a: ['bool', null] }, (c, a) => !a.a);
  add('down', 'kosul', 'bool', 'tuş basılı: {key}', { key: ['key', 'space'] }, (c, a, g) => g.input.isDown(a.key));
  add('pdown', 'kosul', 'bool', 'ekrana basılıyor', null, (c, a, g) => g.pointer.down);
  add('touching', 'kosul', 'bool', 'temas var: {who}', { who: ['who', '@oyuncu'] }, (c, a) => { for (const o of c.self.touching) if (o.is(a.who)) return true; return false; });
  add('near', 'kosul', 'bool', '{o} {n} pikselden yakın', { o: ['obj', '@oyuncu'], n: ['num', 200] }, (c, a) => !!a.o && Math.hypot(a.o.x - c.self.x, a.o.y - c.self.y) < a.n);
  add('ground', 'kosul', 'bool', 'yere basıyorum', null, (c) => !!c.self.body.ground);
  add('chance', 'kosul', 'bool', 'yüzde {n} olasılıkla', { n: ['num', 50] }, (c, a) => rand(0, 100) < a.n);
  add('has', 'kosul', 'bool', 'toplandı: {type}', { type: ['type', ''] }, (c, a, g) => (g.bag[a.type] || 0) > 0);

  /* ================= yorumlayıcı ================= */
  const isBlock = (v) => v !== null && typeof v === 'object' && !!v.op;

  /** Yuvadaki değeri, yuvanın türüne göre hesaplar. */
  const read = (c, type, v) => {
    if (isBlock(v)) {
      const d = defs[v.op];
      v = d && d.run ? d.run(c, readAll(c, d, v), c.g) : 0;
    }
    switch (type) {
      case 'num': return num(v);
      case 'str': return typeof v === 'string' ? c.g.fill(v, c.self) : c.g.show(v ?? '');
      case 'any': return typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v.replace(',', '.'))) ? num(v) : v ?? 0;
      case 'bool': return !!v;
      case 'obj': return c.g.refer(c, v);
      default: return v;
    }
  };
  const readAll = (c, d, b) => {
    const out = {};
    for (const k in d.args) out[k] = read(c, d.args[k][0], b.a && b.a[k] !== undefined ? b.a[k] : d.args[k][1]);
    return out;
  };

  function* exec(c, list) {
    const g = c.g;
    for (const b of list || []) {
      if (c.done) return;
      if (--g.fuel < 0) { yield; }                   // aşırı iş: kalanını sonraki adıma bırak
      const d = defs[b.op];
      if (!d || !d.run) continue;
      const a = d.live ? null : readAll(c, d, b);
      if (d.gen) yield* d.run(c, a, g, (k) => read(c, d.args[k][0], b.a && b.a[k] !== undefined ? b.a[k] : d.args[k][1]), b, (l) => exec(c, l));
      else d.run(c, a, g);
    }
  }

  /** Paletten sürüklenen yeni blok. */
  const create = (op) => {
    const d = defs[op], a = {};
    for (const k in d.args) a[k] = d.args[k][1];
    const b = { op, a };
    if (d.shape === 'hat' || d.shape === 'wrap' || d.shape === 'wrap2') b.b = [];
    if (d.shape === 'wrap2') b.e = [];
    return b;
  };

  return { defs, order, cats, create, exec, read, readAll, isBlock, compare };
});
