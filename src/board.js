// Draws a grid of LEDs. Text is set in a 16-dot font and turned into lit and unlit dots.
(function (root) {
  'use strict';
  const H = 16;
  const COLORS = { amber: [255, 170, 38], green: [70, 235, 110], red: [255, 58, 42], blue: [40, 104, 235], white: [255, 246, 224], off: [0, 0, 0] };
  const CLASSIC = { ...COLORS, blue: COLORS.green, white: COLORS.amber };
  const KIND = { local: ['green'], rapid: ['blue', 'white'], express: ['amber', 'off'], limited: ['red', 'white'], out: ['white'] };

  class Board {
    constructor(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.small = document.createElement('canvas'); this.sctx = this.small.getContext('2d');
      this.layer = document.createElement('canvas'); this.lctx = this.layer.getContext('2d');
      this.pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      this.cache = new Map(); this.glyphs = new Map(); this.rows = []; this.shown = []; this.classic = false;
      this.still = matchMedia('(prefers-reduced-motion: reduce)');
    }
    resize(width, height, dpr) {
      const w = Math.max(1, Math.round(width * dpr)), h = Math.max(1, Math.round(height * dpr));
      const narrow = width < 1000, pitch = Math.max(1, Math.floor(w / (width < 700 ? 176 : narrow ? 260 : 400))); // narrow: two lines for each train
      this.pitch = pitch; this.W = Math.floor(w / pitch); this.H = Math.max(48, Math.floor(h / pitch)); this.narrow = narrow;
      this.canvas.width = this.W * pitch; this.canvas.height = this.H * pitch;
      this.scale = pitch / dpr;
      this.canvas.style.width = `${this.W * this.scale}px`; this.canvas.style.height = `${this.H * this.scale}px`;
      this.small.width = this.W; this.small.height = this.H;
      this.layer.width = this.canvas.width; this.layer.height = this.canvas.height;
      this.image = this.sctx.createImageData(this.W, this.H); this.px = new Uint32Array(this.image.data.buffer); this.before = new Uint32Array(this.px.length).fill(1);
      const dot = (style) => { const t = document.createElement('canvas'); t.width = t.height = pitch; const c = t.getContext('2d'); c.fillStyle = style; if (pitch < 3) { c.globalAlpha = 0.6; c.fillRect(0, 0, pitch, pitch); c.globalAlpha = 1; c.fillRect(0, 0, 1, 1); } else { c.beginPath(); c.arc(pitch / 2, pitch / 2, pitch * 0.43, 0, 7); c.fill(); } return this.ctx.createPattern(t, 'repeat'); };
      this.mask = dot('#fff'); this.dark = dot('#17150f');
      // columns: type, time, destination, track, remarks
      const W = this.W, M = narrow ? 3 : 6;
      if (narrow) { this.lineHeight = 44; this.cols = { kind: [M, 66], time: [M + 74, 40], note: [M + 118, W - M * 2 - 118], name: [M, W - M * 2], place: null }; }
      else { const note = 80, place = 80, g = 10; this.lineHeight = 25; const n = M + 66 + g + 40 + g; this.cols = { kind: [M, 66], time: [M + 66 + g, 40], name: [n, W - M - note - g - place - g - n], place: [W - M - note - g - place, place], note: [W - M - note, note] }; }
      const room = this.H - 30;
      this.count = Math.max(1, Math.min(12, Math.floor(room / this.lineHeight)));
      this.lineHeight = Math.min(this.lineHeight + 9, Math.floor(room / this.count));
      this.shown = [];
    }
    // font: the file made by scripts/dots.py, unpacked
    letters(font) {
      const v = new DataView(font.buffer, font.byteOffset), n = v.getUint32(0, true);
      let at = 4 + n * 4;
      for (let k = 0; k < n; k++) {
        const c = v.getUint32(4 + k * 4, true), wide = c >>> 31, w = wide ? 16 : 8, bits = new Uint8Array(w * H);
        for (let j = 0; j < H; j++) { const row = wide ? font[at++] << 8 | font[at++] : font[at++]; for (let i = 0; i < w; i++) bits[j * w + i] = row >> (w - 1 - i) & 1; }
        this.glyphs.set(String.fromCodePoint(c & 0x7fffffff), { w, bits });
      }
    }
    // Anything the font lacks (emoji, Hangul…) is drawn small with a system font and rounded to dots.
    glyph(ch) {
      let g = this.glyphs.get(ch);
      if (g) return g;
      const c = this.pen, S = 4, font = `600 ${13 * S}px sans-serif`;
      c.font = font;
      const w = Math.max(0, Math.min(18, Math.round(c.measureText(ch).width / S) + 1)), bits = new Uint8Array(w * H);
      if (w > 1) {
        c.canvas.width = w * S; c.canvas.height = H * S; c.font = font; c.fillStyle = '#fff'; c.fillText(ch, 0, 13 * S);
        const d = c.getImageData(0, 0, w * S, H * S).data;
        for (let j = 0; j < H; j++) for (let i = 0; i < w; i++) { let sum = 0; for (let k = 0; k < S * S; k++) sum += d[((j * S + (k >> 2)) * w * S + i * S + (k & 3)) * 4 + 3]; bits[j * w + i] = sum > 118 * S * S ? 1 : 0; }
      }
      this.glyphs.set(ch, g = { w, bits });
      return g;
    }
    text(s) {
      let t = this.cache.get(s);
      if (t) return t;
      if (this.cache.size > 600) this.cache.clear();
      const gs = [...s.slice(0, 600)].map((ch) => this.glyph(ch)), w = gs.reduce((n, g) => n + g.w, 0) || 1, bits = new Uint8Array(w * H);
      let x = 0;
      for (const g of gs) { for (let j = 0; j < H; j++) bits.set(g.bits.subarray(j * g.w, (j + 1) * g.w), j * w + x); x += g.w; }
      this.cache.set(s, t = { w, bits });
      return t;
    }
    color(name) { const [r, g, b] = (this.classic ? CLASSIC : COLORS)[name]; return (255 << 24 | b << 16 | g << 8 | r) >>> 0; }
    put(t, x, y, color, x0, x1) {
      const c = this.color(color), { W, px } = this;
      for (let i = Math.max(0, x0 - x); i < t.w && x + i < x1; i++) for (let j = 0; j < H; j++) if (t.bits[j * t.w + i]) { const at = (y + j) * W + x + i; if (at >= 0 && at < px.length) px[at] = c; }
    }
    fill(x, y, w, h, color) { const c = this.color(color); for (let j = Math.max(0, y); j < Math.min(this.H, y + h); j++) this.px.fill(c, j * this.W + x, j * this.W + x + w); }
    // A cell scrolls when its text is too long, as the real ones do.
    cell(s, [x, w], y, color, now, { right, center } = {}) {
      if (!s) return;
      const t = this.text(s);
      if (t.w <= w) return this.put(t, x + (right ? w - t.w : center ? (w - t.w) >> 1 : 0), y, color, x, x + w);
      if (this.still.matches) return this.put(t, x, y, color, x, x + w);
      const loop = t.w + 40, wait = 2.5, time = now % (wait + loop / 32), off = Math.max(0, Math.floor((time - wait) * 32));
      this.put(t, x - off, y, color, x, x + w);
      this.put(t, x - off + loop, y, color, x, x + w);
    }

    // rows: [{ id, kind, label, time, name, place, note, noteColor, blink, dim }]; line: running text
    draw(now, rows, line) {
      const { px, W } = this;
      if (!px) return;
      px.fill(0);
      const steady = this.still.matches, on = steady || now % 1 < 0.62;
      rows.slice(0, this.count).forEach((r, i) => {
        const sig = r.id;
        if (this.shown[i]?.sig !== sig) this.shown[i] = { sig, at: now + (steady ? 0 : 0.12 + i * 0.07) }; // goes dark for an instant when it changes
        if (now < this.shown[i].at) return;
        const top = 4 + i * this.lineHeight, y = top + (((this.narrow ? this.lineHeight - 36 : this.lineHeight - H) / 2) | 0), c = this.cols, [color, ink] = KIND[r.kind], since = now - this.shown[i].at;
        if (ink) this.fill(c.kind[0], y - 1, c.kind[1], H + 2, color); 
        this.cell(r.label, [c.kind[0] + 1, c.kind[1] - 2], y, ink ? (this.classic ? 'off' : ink) : color, now, { center: true });
        this.cell(r.time, c.time, y, 'amber', now);
        const nameY = this.narrow ? y + 19 : y;
        let name = c.name;
        if (this.narrow && r.place) { const w = Math.min(72, this.text(r.place).w); this.cell(r.place, [c.name[0] + c.name[1] - w, w], nameY, 'green', since); name = [c.name[0], c.name[1] - w - 8]; }
        this.cell(r.name, name, nameY, 'white', since);
        if (c.place) this.cell(r.place, c.place, y, 'green', since);
        if (!r.blink || on) this.cell(r.note, c.note, y, r.noteColor, now, { right: true });
      });
      this.shown.length = Math.min(this.shown.length, rows.length);
      this.fill(0, this.H - 24, W, 1, 'green');
      if (line) {
        const t = this.text(line.text), y = this.H - 20;
        if (steady) this.put(t, 6, y, 'amber', 0, W); else this.put(t, W - Math.floor((now - line.at) * 62), y, 'amber', 0, W);
      }
      // only the strip that changed is painted again, which most of the time is the running text
      const { before } = this;
      let top = 0, end = px.length - 1;
      while (top < px.length && px[top] === before[top]) top++;
      if (top === px.length) return;
      while (px[end] === before[end]) end--;
      before.set(px);
      top = Math.max(0, Math.floor(top / W) - 2); end = Math.min(this.H, Math.floor(end / W) + 3);
      this.sctx.putImageData(this.image, 0, 0);
      const { ctx, lctx, pitch } = this, w = W * pitch, y = top * pitch, h = (end - top) * pitch;
      lctx.globalCompositeOperation = 'source-over'; lctx.clearRect(0, y, w, h); lctx.imageSmoothingEnabled = false; lctx.drawImage(this.small, 0, top, W, end - top, 0, y, w, h);
      lctx.globalCompositeOperation = 'destination-in'; lctx.save(); lctx.beginPath(); lctx.rect(0, y, w, h); lctx.clip(); lctx.fillStyle = this.mask; lctx.fillRect(0, y, w, h); lctx.restore();
      ctx.save(); ctx.beginPath(); ctx.rect(0, y, w, h); ctx.clip();
      ctx.fillStyle = '#070706'; ctx.fillRect(0, y, w, h); ctx.fillStyle = this.dark; ctx.fillRect(0, y, w, h);
      ctx.drawImage(this.layer, 0, y, w, h, 0, y, w, h);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.28; ctx.imageSmoothingEnabled = true; ctx.drawImage(this.small, 0, 0, w, this.H * pitch);
      ctx.restore();
    }
    lineLasts(text) { return this.still.matches ? 9 : (this.W + this.text(text).w) / 62; }
    rowAt(y) { const i = Math.floor((y / this.scale - 4) / this.lineHeight); return i >= 0 && i < this.count ? i : -1; }
  }
  root.Board = Board;
})(window);
