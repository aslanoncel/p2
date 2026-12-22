/*
 * Örnek oyunlar. Hepsi editördeki parçalarla kurulmuş sıradan projelerdir; açılınca
 * her şeyi değiştirilebilir. Yerleşimler, birimi piksel olan (x,y) merkezleridir.
 */
OM.editor('templates', function (OM) {
  'use strict';
  const { uid } = OM.util;
  const { blank, scene } = OM.project;

  const B = (op, a = {}, b, e) => ({ op, a, ...(b ? { b } : {}), ...(e ? { e } : {}) });
  const V = (v) => B('var', { v });
  const cmp = (a, op, b) => B('cmp', { a, op, b });

  const kit = (name) => {
    const p = blank(name), T = {};
    p.scenes = [];
    const k = {
      p, T,
      /** Kütüphane parçasından tür: k.type('kedi', 'cat', { name, beh: {…}, … }) */
      type(key, lib, o = {}, flat = false) {
        const { type, also } = OM.library.create(lib, { project: p, scene: { gravity: flat ? 0 : 1 } });
        for (const a of also) { p.types.push(a); T[a.lib] = a; }
        const { beh, body, drop, ...rest } = o;
        Object.assign(type, rest); Object.assign(type.body, body);
        type.behaviors = type.behaviors.filter((b) => !(drop || []).includes(b.id));
        for (const id in beh) { const have = type.behaviors.find((b) => b.id === id); if (have) Object.assign(have.p, beh[id]); else type.behaviors.push({ id, on: true, p: beh[id] }); }
        p.types.push(type); T[key] = type;
        return type;
      },
      scene(sceneName, o) {
        const s = scene(sceneName, o);
        p.scenes.push(s); p.start = p.scenes[0].id;
        /** put('altin', x, y, ek) */
        s.put = (key, x, y, e) => { s.items.push({ id: uid('i'), type: T[key].id, x, y, ...e }); return s; };
        s.row = (key, x, y, n, dx, dy = 0, e) => { for (let i = 0; i < n; i++) s.put(key, x + dx * i, y + dy * i, e); return s; };
        /** Üst yüzeyi y'de olan zemin. */
        s.ground = (key, x0, x1, y, h = 60) => s.put(key, (x0 + x1) / 2, y + h / 2, { w: x1 - x0, h });
        return s;
      },
      done() { for (const s of p.scenes) { delete s.put; delete s.row; delete s.ground; } return p; },
    };
    return k;
  };

  /* ---------- 1. Koş ve zıpla ---------- */
  const platform = () => {
    const k = kit('Kapadokya Koşusu');
    k.type('balon2', 'hotair', { name: 'Uzak balon', beh: { parallax: { k: 45 }, bob: { n: 220, speed: 40 } } });
    k.type('baca', 'chimney'); k.type('agac', 'tree'); k.type('cali', 'bush'); k.type('cicek', 'flower'); k.type('ev', 'house'); k.type('lamba', 'lamp'); k.type('kaktus', 'cactus');
    k.type('toprak', 'sand', { name: 'Toprak zemin' }); k.type('tahta', 'wood'); k.type('bulut', 'cloudPlat');
    k.type('asansor', 'metal', { name: 'Hareketli platform', beh: { oscillate: { dx: 200, dy: 0, time: 5 } } });
    k.type('tugla', 'brick'); k.type('sandik', 'crate', { body: { rotates: false } }); k.type('yay', 'spring', { beh: { trampoline: { jump: 290 } } });
    k.type('diken', 'spikes'); k.type('tabela', 'sign'); k.type('nokta', 'checkpoint'); k.type('bayrak', 'flag'); k.type('kapi', 'door'); k.type('hazine', 'chest'); k.type('merdiven', 'ladder'); k.type('su', 'water');
    k.type('altin', 'coin'); k.type('simit', 'simit'); k.type('elmas', 'gem'); k.type('kalp', 'heart');
    k.type('balcik', 'slime'); k.type('kirpi', 'hedgehog'); k.type('yarasa', 'bat');
    k.type('kedi', 'cat', { name: 'Kedi' });
    k.type('kalpler', '@hearts'); k.type('puan', '@score');

    const hud = (s) => s.put('kalpler', 82, 34).put('puan', 86, 76, { w: 130 });
    const talk = (text) => ({ p: { talk: { text } } });

    const a = k.scene('Vadi', { bg: { id: 'kapadokya' }, world: { w: 3560, h: 540 }, music: 'anadolu' });
    a.put('balon2', 640, 120, { color: '#e2412f' }).put('balon2', 1240, 90, { color: '#2f7de1', w: 70, h: 98 }).put('balon2', 1900, 130, { color: '#f2a71b' }).put('balon2', 2700, 100, { color: '#8a5cf0', w: 74, h: 104 });
    a.put('baca', 110, 397).put('baca', 1130, 400, { flip: true }).put('baca', 2210, 397).put('baca', 3100, 397, { flip: true }).put('agac', 480, 409).put('kaktus', 1560, 438).put('agac', 2830, 409).put('ev', 3330, 402).put('lamba', 3210, 426);
    a.ground('toprak', 0, 900, 480).ground('toprak', 1040, 1700, 480).ground('toprak', 2100, 3560, 480);
    a.put('cali', 330, 454).put('cicek', 420, 456).put('cicek', 1100, 456, { color: '#ffd23f' }).put('cali', 2480, 454).put('cicek', 2960, 456);
    a.put('tabela', 250, 450, talk('Ok tuşlarıyla koş, boşlukla zıpla. Altınları topla!'));
    a.put('altin', 372, 400).put('altin', 420, 370).put('altin', 468, 370).put('altin', 516, 400);
    a.put('tahta', 670, 368).row('altin', 622, 330, 3, 48);
    a.put('balcik', 790, 458);
    a.put('altin', 926, 380).put('altin', 970, 356).put('altin', 1014, 380);
    a.put('diken', 1290, 464).put('altin', 1250, 350).put('altin', 1290, 330).put('altin', 1330, 350);
    a.put('sandik', 1430, 452).put('yay', 1520, 461).put('bulut', 1640, 226).put('elmas', 1610, 180).put('altin', 1660, 180);
    a.put('asansor', 1800, 494).row('altin', 1810, 420, 4, 60);
    a.put('nokta', 2170, 447);
    a.put('tabela', 2300, 450, talk('Düşmanların üstüne zıpla. Kirpiye dikkat, o batar!'));
    a.put('balcik', 2440, 458).row('tugla', 2592, 332, 3, 76).put('kalp', 2668, 292).put('kirpi', 2720, 457);
    a.put('tahta', 2900, 372).row('altin', 2852, 334, 3, 48).put('yarasa', 3060, 372, { p: { patrol: { dist: 120 } } });
    a.put('simit', 3130, 440).put('bayrak', 3470, 436);
    a.put('kedi', 80, 440); hud(a);

    const b = k.scene('Yeraltı şehri', { bg: { id: 'magara' }, world: { w: 2520, h: 720 }, music: 'gergin' });
    k.type('kaya', 'stone', { name: 'Kaya zemin' }); k.type('mesale', 'torch'); k.type('testere', 'saw', { beh: { oscillate: { dx: 190, dy: 0, time: 3.2 } } }); k.type('kristal', 'crystal'); k.type('hayalet', 'ghost', { beh: { chase: { speed: 78, range: 300 } } });
    b.ground('kaya', 0, 620, 640, 80).ground('kaya', 620, 980, 690, 30).ground('kaya', 980, 1560, 640, 80).ground('kaya', 1700, 2520, 640, 80);
    b.put('su', 800, 662, { w: 360, h: 70 });
    b.ground('kaya', 1040, 1560, 380, 40);
    b.put('mesale', 180, 540).put('mesale', 560, 540).put('mesale', 1120, 540).put('mesale', 1480, 540).put('mesale', 1860, 540).put('mesale', 2300, 540).put('mesale', 1300, 300).put('kristal', 420, 612).put('kristal', 1820, 612, { color: '#38c6d9' });
    b.put('tabela', 250, 610, talk('Kapı kilitli. Anahtar yukarıda olmalı: merdivene yukarı tuşuyla tırman.'));
    b.put('tahta', 720, 560, { w: 110 }).put('tahta', 890, 520, { w: 110 }).put('altin', 720, 520).put('altin', 890, 480).row('altin', 700, 640, 4, 60);
    b.put('merdiven', 1012, 510, { h: 264 });
    b.put('kirpi', 1300, 617).row('altin', 1160, 600, 3, 60).put('testere', 1180, 352).row('altin', 1150, 330, 4, 70).put('key', 1500, 345);
    b.put('hayalet', 1420, 520).put('nokta', 1520, 607).put('tahta', 1630, 610, { w: 90 });
    b.put('hazine', 1960, 614).put('balcik', 2080, 618).put('balcik', 2200, 618).put('kapi', 2420, 598, { p: { goal: { to: '@kazan' } } });
    b.put('kedi', 80, 600); hud(b);
    return k.done();
  };

  /* ---------- 2. Uzay ---------- */
  const space = () => {
    const k = kit('Yıldız Avcısı'), p = k.p;
    p.vars.push({ id: 'rekor', name: 'Rekor', value: 0, keep: true });
    k.type('kalp', 'heart', { beh: { velocity: { dir: 'asagi', speed: 110 }, bounds: { mode: 'yok' } } }, true);
    const drop = B('if', { c: B('chance', { n: 8 }) }, [B('spawn', { type: k.T.kalp.id, o: '@ben' })]);
    k.type('tas', 'meteor', { scripts: [B('dead', {}, [B('add', { v: 'puan', n: 10 }), drop])] }, true);
    k.type('hizli', 'meteor', { name: 'Hızlı göktaşı', color: '#b5583c', w: 42, h: 42, beh: { velocity: { dir: 'asagi', speed: 300 }, spin: { speed: 200 } }, scripts: [B('dead', {}, [B('add', { v: 'puan', n: 20 })])] }, true);
    k.type('atis', 'fireball', { name: 'UFO ateşi', beh: { hazard: { who: '@oyuncu' }, lifetime: { time: 4 } } }, true);
    k.type('ufo', 'ufo', { beh: { patrol: { speed: 130 }, shoot: { type: k.T.atis.id, key: 'auto', dir: 'oyuncu', every: 1.7, speed: 260, sound: 'ates' }, bob: {} }, scripts: [B('dead', {}, [B('add', { v: 'puan', n: 50 })])] }, true);
    k.type('tasB', 'zone', { name: 'Göktaşı üreticisi', beh: { spawner: { type: k.T.tas.id, every: 0.95, max: 14, rise: 45 } } });
    k.type('hizliB', 'zone', { name: 'Hızlı taş üreticisi', beh: { spawner: { type: k.T.hizli.id, every: 3.2, max: 6, rise: 60 } } });
    k.type('gemi', 'ship', { name: 'Gemi', beh: { shoot: { every: 0.24, speed: 720 }, topdown: { speed: 360 } } }, true);
    k.type('gezegen', 'planet'); k.type('ay', 'moon');
    k.type('kalpler', '@hearts'); k.type('puan', '@score'); k.type('rekor', '@score', { name: 'Rekor yazısı', text: 'Rekor: {Rekor}', color: '#ffe066' });
    const s = k.scene('Uzay', {
      bg: { id: 'uzay' }, gravity: 0, music: 'uzay',
      scripts: [
        B('every', { s: 12 }, [B('if', { c: cmp(B('count', { type: k.T.ufo.id }), '<', 2) }, [B('spawnAt', { type: k.T.ufo.id, x: B('rand', { a: 150, b: 810 }), y: 110 })])]),
        B('tick', {}, [B('if', { c: cmp(V('puan'), '>', V('rekor')) }, [B('set', { v: 'rekor', n: V('puan') })])]),
      ],
    });
    s.put('gezegen', 780, 130, { alpha: 0.85 }).put('ay', 150, 210, { w: 54, h: 54, alpha: 0.8 });
    s.put('tasB', 480, -50, { w: 860, h: 30 }).put('hizliB', 480, -90, { w: 860, h: 30 });
    s.put('gemi', 480, 460).put('kalpler', 82, 34).put('puan', 86, 76, { w: 130 }).put('rekor', 96, 112, { w: 150, h: 32 });
    return k.done();
  };

  /* ---------- 3. Tuğla kırma ---------- */
  const bricks = () => {
    const k = kit('Tuğla Kır');
    k.type('duvar', 'metal', { name: 'Duvar', color: '#5b6f8f' });
    k.type('tugla', 'brick', {}, true); k.type('sert', 'brick', { name: 'Sert tuğla', color: '#8b97a9', beh: { breakable: { hits: 2, n: 30 } } }, true);
    k.type('raket', 'paddle', { name: 'Raket' });
    const ball = k.type('top', 'ball', { name: 'Top', w: 26, h: 26, color: '#ffc62e', drop: ['bounds'], beh: { ball: { speed: 430, rise: 1, wait: true, angle: -65 } } }, true);
    ball.scripts = [B('outside', {}, [
      B('add', { v: 'can', n: -1 }),
      B('ifelse', { c: cmp(V('can'), '≤', 0) }, [B('lose')], [B('sound', { s: 'vurus' }), B('spawn', { type: ball.id, o: '@oyuncu' })]),
      B('destroy', { o: '@ben' }),
    ])];
    k.type('kalpler', '@hearts'); k.type('puan', '@score'); k.type('bilgi', '@text', { name: 'Bilgi yazısı', text: 'Boşluk ya da dokunuş: topu yolla', h: 32 });
    k.T.bilgi.behaviors.push({ id: 'lifetime', on: true, p: { time: 4, fade: true } });
    const s = k.scene('Duvar', { bg: { id: 'gece' }, gravity: 0, music: 'neseli', scripts: [B('none', { type: k.T.tugla.id }, [B('win')])] });
    s.put('duvar', 10, 270, { w: 20, h: 540 }).put('duvar', 950, 270, { w: 20, h: 540 }).put('duvar', 480, 52, { w: 960, h: 16 });
    const colors = ['#e2412f', '#ff8a2b', '#ffc62e', '#22b06a', '#2f7de1'];
    colors.forEach((color, r) => { for (let i = 0; i < 10; i++) { const hard = r === 0 && i % 3 === 0; s.put(hard ? 'sert' : 'tugla', 125 + i * 79, 98 + r * 34, hard ? {} : { color }); } });
    s.put('bilgi', 480, 360, { w: 420 }).put('raket', 480, 500).put('top', 480, 470);
    s.put('kalpler', 82, 24, { h: 32, w: 108 }).put('puan', 850, 24, { w: 130, h: 34 });
    return k.done();
  };

  /* ---------- 4. Tepeden bakış: labirent ---------- */
  const MAP = [
    '########################',
    '#......#.....#.........#',
    '#.@....#..e..#..###.e..#',
    '#......#.....#....#....#',
    '###.####..#..####.#.####',
    '#.........#.......#....#',
    '#..e...h..#....e..#..h.#',
    '####.######..###..##...#',
    '#.......#....#.#.......#',
    '#..###..#..e.#.#..####.#',
    '#..#.......###.#..#..#.#',
    '#..#..h.#......#..#k.#.#',
    '#..#....#..#...#..##...#',
    '#.....e.#..#.......e...#',
    '####D####..####.####.###',
    '#.......#..............#',
    '#.F.....#...h.....e....#',
    '#.......#............c.#',
    '########################',
  ];
  const maze = () => {
    const k = kit('Hayaletli Köşk'), U = 60;
    k.type('duvar', 'stone', { name: 'Duvar', color: '#6f6a9a' }); k.type('mesale', 'torch');
    k.type('elmas', 'gem', { beh: { collect: { n: 10 } } }); k.type('kalp', 'heart'); k.type('kapi', 'door', { name: 'Kapı', drop: ['goal'], w: 60, h: 60, beh: {} });
    k.type('hayalet', 'ghost', { beh: { wander: { speed: 55, r: 170 }, chase: { speed: 78, range: 190 } } });
    k.type('bayrak', 'flag', { beh: { goal: { to: '@kazan', need: k.T.elmas.id } } });
    k.type('kasif', 'explorer', { name: 'Kâşif', w: 46, h: 56, beh: { topdown: { speed: 215 } } }, true);
    k.type('kalpler', '@hearts'); k.type('puan', '@score', { text: 'Puan: {Puan}' }); k.type('tabela', 'sign');
    const s = k.scene('Köşk', { bg: { id: 'dosemeler', color: '#a9a3cf' }, gravity: 0, music: 'macera', world: { w: MAP[0].length * U, h: MAP.length * U } });
    const wall = (x, y) => MAP[y] && MAP[y][x] === '#';
    // Yan yana duvar karelerini uzun parçalarda birleştir; kalanları dikey topla.
    const used = new Set();
    MAP.forEach((row, y) => { for (let x = 0; x < row.length; x++) { if (!wall(x, y) || used.has(x + ',' + y)) continue; let n = 1; while (wall(x + n, y) && !used.has(x + n + ',' + y)) n++; if (n > 1) { for (let i = 0; i < n; i++) used.add(x + i + ',' + y); s.put('duvar', (x + n / 2) * U, (y + 0.5) * U, { w: n * U, h: U }); x += n - 1; } } });
    for (let x = 0; x < MAP[0].length; x++) for (let y = 0; y < MAP.length; y++) { if (!wall(x, y) || used.has(x + ',' + y)) continue; let n = 1; while (wall(x, y + n) && !used.has(x + ',' + (y + n))) n++; for (let i = 0; i < n; i++) used.add(x + ',' + (y + i)); s.put('duvar', (x + 0.5) * U, (y + n / 2) * U, { w: U, h: n * U }); }
    const at = { e: 'elmas', h: 'hayalet', k: 'key', D: 'kapi', F: 'bayrak', c: 'kalp' };
    let start = [150, 150];
    MAP.forEach((row, y) => [...row].forEach((ch, x) => { const px = (x + 0.5) * U, py = (y + 0.5) * U; if (ch === '@') start = [px, py]; else if (at[ch]) s.put(at[ch], px, py - (ch === 'F' ? 12 : 0)); }));
    s.put('tabela', 270, 110, { p: { talk: { text: 'Elmasları topla, anahtarı bul, bayrağa ulaş. Hayaletlere görünme!' } } });
    s.put('kasif', ...start).put('kalpler', 82, 34).put('puan', 86, 76, { w: 130 });
    return k.done();
  };

  /* ---------- 5. Tek tuşla uçuş ---------- */
  const balloon = () => {
    const k = kit('Balon Turu'), p = k.p;
    p.vars = p.vars.filter((v) => v.id !== 'can');
    p.vars.push({ id: 'rekor', name: 'Rekor', value: 0, keep: true }, { id: 'yer', name: 'Geçit yeri', value: 270 });
    const flow = { velocity: { dir: 'sol', speed: 210 }, bounds: { mode: 'yok' } };
    k.type('baca', 'chimney', { w: 118, h: 300, role: 'dusman', body: { kind: 'sensor' }, beh: { ...flow, hazard: {} } });
    k.type('firtina', 'cloud', { name: 'Fırtına bulutu', w: 150, h: 90, color: '#5d6b86', role: 'dusman', body: { kind: 'sensor', shape: 'circle' }, beh: { ...flow, hazard: {}, bob: {} } });
    k.type('yildiz', 'starItem', { name: 'Yıldız', beh: { ...flow, collect: { n: 1 } } });
    k.type('balon', 'hotair', { name: 'Balon', w: 62, h: 87, role: 'oyuncu', body: { kind: 'dynamic', gravity: 0.55, shape: 'circle' }, beh: { flap: { jump: 62, tilt: false } } });
    k.type('cimen', 'grass', { role: 'dusman', beh: { hazard: {} } });
    k.type('puan', '@score', { name: 'Puan yazısı', text: '{Puan}', align: 'center', h: 84 }); k.type('rekor', '@score', { name: 'Rekor yazısı', text: 'Rekor: {Rekor}', color: '#ffe066' });
    k.type('bilgi', '@text', { name: 'Bilgi yazısı', text: 'Boşluk ya da dokunuş: yüksel', h: 34 }); k.T.bilgi.behaviors.push({ id: 'lifetime', on: true, p: { time: 3, fade: true } });
    const gate = (type, x, y) => B('spawnAt', { type: k.T[type].id, x, y: B('math', { a: V('yer'), op: '+', b: y }) });
    const s = k.scene('Gökyüzü', {
      bg: { id: 'kapadokya' }, music: 'sakin',
      scripts: [
        B('every', { s: 1.9 }, [
          B('set', { v: 'yer', n: B('rand', { a: 170, b: 330 }) }),
          gate('baca', 1040, 250), gate('firtina', 1040, -160), gate('yildiz', 1040, 0),
          B('if', { c: cmp(V('yer'), '>', 240) }, [gate('firtina', 1050, -235)]),
        ]),
        B('tick', {}, [B('if', { c: cmp(V('puan'), '>', V('rekor')) }, [B('set', { v: 'rekor', n: V('puan') })])]),
      ],
    });
    s.put('balon', 250, 240).put('cimen', 480, 525, { w: 960, h: 40 }).put('puan', 480, 62, { w: 60 }).put('rekor', 91, 30, { w: 140, h: 32 }).put('bilgi', 480, 420, { w: 420 });
    return k.done();
  };

  /* ---------- 6. Fizik: sapan ---------- */
  const sling = () => {
    const k = kit('Sapan Ustası'), p = k.p;
    p.vars = [{ id: 'puan', name: 'Puan', value: 0 }, { id: 'atis', name: 'Atış', value: 5 }];
    k.type('cimen', 'grass'); k.type('agac', 'tree'); k.type('cali', 'bush'); k.type('bulut', 'cloud');
    k.type('kutu', 'crate', { body: { friction: 0.7 } });
    k.type('kalas', 'box', { name: 'Kalas', color: '#c98b4a', w: 150, h: 20, role: 'diger', body: { kind: 'dynamic', rotates: true, friction: 0.7 } });
    k.type('fici', 'barrel');
    const slime = k.type('hedef', 'slime', { name: 'Balçık', w: 52, h: 38, body: { kind: 'dynamic', friction: 0.8 }, drop: ['patrol', 'hazard'], beh: { breakable: { by: '@hepsi', force: 170, n: 100 } } });
    slime.role = 'diger';
    k.type('sapan', 'slingshot'); k.type('top', 'ball', { name: 'Top', w: 40, h: 40, body: { bounce: 0.3, friction: 0.6, density: 4 }, beh: { sling: { power: 10, max: 125, var: 'atis' } } });
    k.T.top.role = 'oyuncu';
    k.type('puan', '@score'); k.type('atislar', '@score', { name: 'Atış yazısı', text: 'Atış: {Atış}', color: '#ffe066' });
    k.type('bilgi', '@text', { name: 'Bilgi yazısı', text: 'Topu tut, geriye çek, bırak', h: 32 }); k.T.bilgi.behaviors.push({ id: 'lifetime', on: true, p: { time: 6, fade: true } });
    const rules = () => [
      B('none', { type: slime.id }, [B('wait', { s: 0.8 }), B('scene', { s: '@sonraki' })]),
      B('varis', { v: 'atis', op: '≤', n: 0 }, [B('wait', { s: 7.5 }), B('if', { c: cmp(B('count', { type: slime.id }), '>', 0) }, [B('lose')])]),
      B('start', {}, [B('set', { v: 'atis', n: 5 })]),
    ];
    const base = (name, bg) => {
      const s = k.scene(name, { bg: { id: bg }, music: 'neseli', scripts: rules() });
      s.put('bulut', 300, 90, { alpha: 0.9 }).put('bulut', 640, 60, { w: 100, h: 54, alpha: 0.8 }).put('agac', 60, 409).put('cali', 360, 454);
      s.ground('cimen', 0, 960, 480).put('sapan', 190, 434).put('top', 190, 392);
      s.put('puan', 86, 30, { w: 130 }).put('atislar', 81, 68, { w: 120, h: 34 });
      return s;
    };
    const a = base('Kule', 'gunduz');
    a.put('kutu', 660, 452).put('kutu', 790, 452).put('kalas', 725, 414).put('hedef', 725, 461).put('kutu', 690, 376).put('kutu', 760, 376).put('kalas', 725, 338).put('hedef', 725, 309).put('bilgi', 480, 150, { w: 400 });
    const b = base('Kale', 'kar');
    b.put('fici', 600, 451).put('fici', 700, 451).put('kalas', 650, 412).put('hedef', 650, 383).put('kutu', 780, 452).put('kutu', 780, 396).put('kutu', 780, 340).put('hedef', 780, 293).put('hedef', 865, 461).put('kutu', 920, 452).put('kutu', 920, 396);
    return k.done();
  };

  const list = [
    { id: 'platform', name: 'Kapadokya Koşusu', kind: 'Koş ve zıpla', make: platform },
    { id: 'space', name: 'Yıldız Avcısı', kind: 'Uzay savaşı', make: space },
    { id: 'bricks', name: 'Tuğla Kır', kind: 'Raket ve top', make: bricks },
    { id: 'maze', name: 'Hayaletli Köşk', kind: 'Tepeden labirent', make: maze },
    { id: 'balloon', name: 'Balon Turu', kind: 'Tek tuşla uçuş', make: balloon },
    { id: 'sling', name: 'Sapan Ustası', kind: 'Fizik bulmacası', make: sling },
  ];
  return { list };
});
