/**
 * Generates the Answerify app icons without external dependencies:
 * - assets/icon.ico  (exe / installer icon, used by electron-builder)
 * - public/icon.png  (window + tray icon, copied into dist/renderer by Vite)
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Ink-blue rounded tile holding a white answer-sheet bubble marked with a blue "A"
// (A for Answerify, and for answer option A). Shapes are signed distance fields,
// supersampled for smooth edges.
const INK_TOP = [53, 87, 232]; // #3557E8
const INK_BOTTOM = [33, 64, 196]; // #2140C4

function sdRoundRect(x, y, cx, cy, half, r) {
  const qx = Math.abs(x - cx) - (half - r);
  const qy = Math.abs(y - cy) - (half - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(x, y, ax, ay, bx, by) {
  const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay;
  const h = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - dx * h, py - dy * h);
}

function drawIcon(size) {
  const px = Buffer.alloc(size * size * 4);
  const ss = 6;
  const c = size / 2;
  const half = size * 0.47;
  const radius = size * 0.22;
  const bubbleR = size * 0.32;
  const stroke = Math.max(size * 0.068, 1.35) / 2;
  const apex = [c, c - size * 0.165];
  const left = [c - size * 0.12, c + size * 0.15];
  const right = [c + size * 0.12, c + size * 0.15];
  const barY = c + size * 0.055;
  const barX = size * 0.075;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, cov = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const fx = x + (sx + 0.5) / ss;
          const fy = y + (sy + 0.5) / ss;
          if (sdRoundRect(fx, fy, c, c, half, radius) > 0) continue;
          const t = fy / size;
          let col = INK_TOP.map((v, i) => v + (INK_BOTTOM[i] - v) * t);
          if (Math.hypot(fx - c, fy - c) <= bubbleR) {
            const letter =
              Math.min(
                sdSegment(fx, fy, apex[0], apex[1], left[0], left[1]),
                sdSegment(fx, fy, apex[0], apex[1], right[0], right[1]),
                sdSegment(fx, fy, c - barX, barY, c + barX, barY)
              ) <= stroke;
            col = letter ? INK_BOTTOM : [255, 255, 255];
          }
          r += col[0]; g += col[1]; b += col[2]; cov++;
        }
      }
      const i = (y * size + x) * 4;
      if (cov > 0) {
        px[i] = Math.round(r / cov);
        px[i + 1] = Math.round(g / cov);
        px[i + 2] = Math.round(b / cov);
      }
      px[i + 3] = Math.round((cov / (ss * ss)) * 255);
    }
  }
  return encodePng(size, px);
}

function encodeIco(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // bpp
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'assets'), { recursive: true });
fs.mkdirSync(path.join(root, 'public'), { recursive: true });

const sizes = [16, 24, 32, 48, 64, 128, 256];
const pngs = sizes.map((size) => ({ size, data: drawIcon(size) }));
fs.writeFileSync(path.join(root, 'assets', 'icon.ico'), encodeIco(pngs));
fs.writeFileSync(path.join(root, 'assets', 'icon.png'), pngs.find((p) => p.size === 256).data);
fs.writeFileSync(path.join(root, 'public', 'icon.png'), pngs.find((p) => p.size === 64).data);
console.log('Icons written to assets/ and public/');
