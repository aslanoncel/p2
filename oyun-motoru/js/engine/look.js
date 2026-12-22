/*
 * Görünüş: bir nesnenin ekrana nasıl çizileceği. Editör sahnesi ile oyun aynı işlevi
 * kullanır; tasarımda ne görünüyorsa oyunda da o görünür.
 *
 * Türler: sprite (yerleşik çizim ve şekiller), image (eklenen resim), emoji, text, hearts, bar.
 */
OM.engine('look', function (OM) {
  'use strict';
  const { shade, clamp, parse: rgb } = OM.util;
  const { rr, fill } = OM.art.brush;
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  let probe = null;
  const measure = (font, text) => {
    if (!probe) probe = typeof document === 'undefined' ? { measureText: (s) => ({ width: s.length * 0.56 * parseFloat(font.split(' ')[1]) }) } : OM.art.makeCanvas(8, 8).getContext('2d');
    probe.font = font;
    return probe.measureText(text).width;
  };
  const fontOf = (px, id) => `700 ${Math.round(px * 100) / 100}px ${OM.fonts.css(id)}`;
  const rowsOf = (text) => Math.max(1, String(text ?? '').split('\n').length);
  /** Yazı boyu kutunun yüksekliğinden gelir; rows, tasarımdaki satır sayısıdır. */
  const textPx = (L) => (L.h / (L.rows || 1)) * (L.plate ? 0.46 : 0.76);

  /** Tür + kopya → çizime hazır tanım. */
  const of = (type, item = {}) => ({
    kind: type.kind || 'sprite', sprite: type.sprite, image: type.image, emoji: type.emoji,
    w: item.w || type.w || 40, h: item.h || type.h || 40,
    color: item.color || type.color || '',
    text: item.text ?? type.text ?? '', rows: rowsOf(item.text ?? type.text),
    font: type.font, align: type.align || 'center', plate: type.plate || '',
    max: type.max || 3, edge: type.edge || 'dark',
  });

  /** Yazının kapladığı genişlik (düğmede iki yandan pay bırakır). */
  const textWidth = (L, text = L.text) => {
    const px = textPx(L), font = fontOf(px, L.font);
    return Math.max(...String(text).split('\n').map((s) => measure(font, s)), px * 0.5) + px * (L.plate ? 1.7 : 0.24);
  };

  const luminance = (color) => { const [r, g, b] = rgb(color); return (r * 0.299 + g * 0.587 + b * 0.114) / 255; };

  /* ---------- eklenen resimler ---------- */
  const images = new Map();
  const image = (def) => {
    if (!def || typeof Image === 'undefined') return null;
    let im = images.get(def.src);
    if (!im) { im = new Image(); im.src = def.src; images.set(def.src, im); }
    return im.complete && im.naturalWidth ? im : null;
  };
  /** Oyun başlamadan önce resimlerin çözülmesini bekler. */
  const preload = (project) => Promise.all(Object.values(project.images || {}).map((d) => {
    image(d);
    return images.get(d.src).decode?.().catch(() => {});
  }));

  /* ---------- türler ---------- */
  const drawText = (c, L, text) => {
    const px = textPx(L), lines = String(text).split('\n'), lh = L.h / (L.rows || 1) * (L.plate ? 0.6 : 1);
    if (L.plate) {
      const r = Math.min(L.h * 0.3, 18), drop = Math.max(2, L.h * 0.09);
      fill(c, shade(L.plate, -0.38), () => rr(c, -L.w / 2, -L.h / 2 + drop, L.w, L.h - drop / 2, r));
      fill(c, L.plate, () => rr(c, -L.w / 2, -L.h / 2, L.w, L.h - drop, r));
      fill(c, shade(L.plate, 0.22), () => rr(c, -L.w / 2 + r * 0.5, -L.h / 2 + L.h * 0.07, L.w - r, L.h * 0.09, L.h * 0.05));
    }
    c.font = fontOf(px, L.font); c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    c.textAlign = L.plate ? 'center' : L.align;
    const pad = px * 0.12;
    const x = L.plate || L.align === 'center' ? 0 : L.align === 'left' ? -L.w / 2 + pad : L.w / 2 - pad;
    const color = L.color || (L.plate ? (luminance(L.plate) > 0.62 ? '#1a2838' : '#ffffff') : '#ffffff');
    let y = -((lines.length - 1) * lh) / 2 + px * 0.35 - (L.plate ? L.h * 0.045 : 0);
    for (const s of lines) {
      if (!L.plate && L.edge !== 'none') { c.strokeStyle = luminance(color) > 0.35 ? OM.art.INK : '#ffffff'; c.lineWidth = px * 0.2; c.strokeText(s, x, y); }
      c.fillStyle = color; c.fillText(s, x, y);
      y += lh;
    }
  };

  const drawImage = (c, L, o) => {
    const def = o.images && o.images[L.image], im = image(def);
    if (!im) { c.fillStyle = 'rgba(120,140,160,.35)'; c.fillRect(-L.w / 2, -L.h / 2, L.w, L.h); return; }
    c.imageSmoothingEnabled = !def.pixel;
    c.drawImage(im, -L.w / 2, -L.h / 2, L.w, L.h);
    c.imageSmoothingEnabled = true;
  };

  const drawEmoji = (c, L, o) => {
    const s = OM.art.step(o.scale || 1), h = Math.round(L.h);
    const b = OM.art.remember(['emoji', L.emoji, h, s, o.edge].join('|'), () => {
      const src = OM.art.makeCanvas(h * 1.5 * s, h * 1.3 * s), g = src.getContext('2d');
      g.scale(s, s); g.font = `${h * 0.86}px ${EMOJI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#1a2838'; g.fillText(L.emoji, h * 0.75, h * 0.7);
      return o.edge === 'white' ? OM.art.outline(src, clamp(h * 0.06, 2, 6) * s, '#ffffff') : { canvas: src, pad: 0 };
    });
    const k = L.w / L.h, w = b.canvas.width / s, hh = b.canvas.height / s;
    c.drawImage(b.canvas, (-w / 2) * k, -hh / 2, w * k, hh);
  };

  const drawHearts = (c, L, o) => {
    const n = Math.max(1, Math.round(L.max)), each = L.w / n, size = Math.min(each * 0.9, L.h);
    const def = OM.art.defs[L.sprite] || OM.art.defs.heart, k = Math.min(size / def.w, size / def.h);
    for (let i = 0; i < n; i++) {
      c.save(); c.translate(-L.w / 2 + each * (i + 0.5), 0);
      const full = i < Math.round(o.value ?? n);
      if (!full) c.globalAlpha *= 0.42;
      OM.art.draw(c, def.id, def.w * k, def.h * k, { scale: o.scale, color: full ? L.color : '#3a4a60', edge: 'dark' });
      c.restore();
    }
  };

  /** Boyu eninden uzunsa aşağıdan yukarı dolar. */
  const drawBar = (c, L, o) => {
    const t = clamp((o.value ?? L.max * 0.7) / (L.max || 1), 0, 1), base = L.color || '#22b06a', thin = Math.min(L.w, L.h), r = thin / 2, m = Math.min(Math.max(2, thin * 0.16), thin / 3);
    const x = -L.w / 2 + m, y = -L.h / 2 + m, w = L.w - m * 2, h = L.h - m * 2, tall = h > w, n = (tall ? h : w) * t;
    fill(c, OM.art.INK, () => rr(c, -L.w / 2, -L.h / 2, L.w, L.h, r));
    fill(c, '#41536d', () => rr(c, x, y, w, h, r));
    if (n > 1) {
      c.save(); c.beginPath(); rr(c, x, y, w, h, r); c.clip();
      const band = (part) => (tall ? c.fillRect(x, y + h - n, w * part, n) : c.fillRect(x, y, n, h * part));
      c.fillStyle = base; band(1);
      c.fillStyle = shade(base, 0.35); band(0.36);
      c.restore();
    }
  };

  /** (0,0) merkezli çizer. o: { scale, state, f, text, value, images, edge } */
  const draw = (c, L, o = {}) => {
    if (L.kind === 'text') drawText(c, L, o.text ?? L.text);
    else if (L.kind === 'image') drawImage(c, L, o);
    else if (L.kind === 'emoji') drawEmoji(c, L, o);
    else if (L.kind === 'hearts') drawHearts(c, L, o);
    else if (L.kind === 'bar') drawBar(c, L, o);
    else OM.art.draw(c, L.sprite, L.w, L.h, { scale: o.scale, state: o.state, f: o.f, color: L.color, edge: o.edge || L.edge });
  };

  /** Sözcükleri bölmeden en çok `max` genişliğinde satırlara ayırır. */
  const wrap = (font, text, max) => {
    const out = [];
    for (const para of String(text).split('\n')) {
      let row = '';
      for (const word of para.split(' ')) {
        const t = row ? row + ' ' + word : word;
        if (row && measure(font, t) > max) { out.push(row); row = word; } else row = t;
      }
      out.push(row);
    }
    return out;
  };

  /** Konuşma balonu; (x,y) kuyruğun ucu. lo/hi: balonun taşmaması gereken yatay sınırlar. */
  const bubble = (c, x, y, text, lo, hi, top) => {
    const px = 17, font = fontOf(px, 'rubik').replace('700', '500'), rows = wrap(font, text, 250);
    const w = Math.max(44, ...rows.map((s) => measure(font, s))) + 26, h = rows.length * 22 + 16;
    const bx = clamp(x - w / 2, lo + 6, Math.max(hi - w - 6, lo + 6)), by = Math.max(y - h - 12, top + 6), tip = clamp(x, bx + 18, bx + w - 18);
    const trace = () => { rr(c, bx, by, w, h, 13); c.moveTo(tip - 8, by + h - 1); c.lineTo(tip, by + h + 11); c.lineTo(tip + 9, by + h - 1); c.closePath(); };
    c.beginPath(); trace(); c.strokeStyle = OM.art.INK; c.lineWidth = 5; c.lineJoin = 'round'; c.stroke();
    fill(c, '#ffffff', trace);
    c.font = font; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = OM.art.INK;
    rows.forEach((s, i) => c.fillText(s, bx + 13, by + 24 + i * 22));
  };

  return { of, draw, measure, textWidth, textPx, rowsOf, bubble, image, preload, luminance, wrap, fontOf };
});
