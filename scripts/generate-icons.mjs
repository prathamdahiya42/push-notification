// Zero-dependency PNG icon generator for PingBox PWA icons.
// Generates crisp indigo gradient rounded-square icons with a white bell silhouette.
import fs from "fs";
import path from "path";
import zlib from "zlib";

const PUBLIC_DIR = path.join(process.cwd(), "public");
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter none
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function insideRoundedRect(x, y, size, radius) {
  const half = size / 2;
  const dx = Math.abs(x - half) - (half - radius);
  const dy = Math.abs(y - half) - (half - radius);
  if (dx <= 0 || dy <= 0) return dx <= radius && dy <= radius;
  return dx * dx + dy * dy <= radius * radius;
}

function insideBell(nx, ny) {
  // Normalized coordinates [-1, 1]
  // Top knob
  if (Math.hypot(nx, ny + 0.56) < 0.09) return true;
  // Upper dome
  if (ny >= -0.50 && ny <= -0.10) {
    const t = (ny + 0.50) / 0.40;
    const halfW = 0.08 + 0.28 * Math.sqrt(Math.max(0, t));
    if (Math.abs(nx) <= halfW) return true;
  }
  // Body flare
  if (ny > -0.10 && ny <= 0.28) {
    const t = (ny + 0.10) / 0.38;
    const halfW = 0.36 + 0.13 * t * t;
    if (Math.abs(nx) <= halfW) return true;
  }
  // Bottom rim bar
  if (ny > 0.28 && ny <= 0.36 && Math.abs(nx) <= 0.54) {
    const dx = Math.max(0, Math.abs(nx) - 0.50);
    const dy = Math.max(0, Math.abs(ny - 0.32) - 0.0);
    if (Math.hypot(dx, dy) <= 0.045) return true;
  }
  // Clapper
  if (Math.hypot(nx, ny - 0.46) < 0.11) return true;
  return false;
}

function renderIcon(size, badgeOnly = false) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = badgeOnly ? 0 : size * 0.22;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = (x / (size - 1)) * 2 - 1;
      const ny = (y / (size - 1)) * 2 - 1;

      if (badgeOnly) {
        const bell = insideBell(nx * 1.15, ny * 1.15);
        buf[idx] = 255;
        buf[idx + 1] = 255;
        buf[idx + 2] = 255;
        buf[idx + 3] = bell ? 255 : 0;
        continue;
      }

      if (!insideRoundedRect(x + 0.5, y + 0.5, size, radius)) {
        buf[idx + 3] = 0;
        continue;
      }

      // Indigo -> violet subtle diagonal gradient
      const g = Math.min(1, Math.max(0, (x + y) / (2 * size)));
      let r = Math.round(79 + g * 50); // 4f -> 81
      let gr = Math.round(70 + g * 20); // 46 -> 5a
      let b = Math.round(229 + g * 18); // e5 -> f7

      // Soft top highlight glow
      const glow = Math.max(0, 1 - Math.hypot(nx + 0.3, ny + 0.5) * 0.9);
      r = Math.min(255, Math.round(r + glow * 28));
      gr = Math.min(255, Math.round(gr + glow * 32));
      b = Math.min(255, Math.round(b + glow * 16));

      // White bell silhouette + tiny notification dot
      const bell = insideBell(nx * 1.25, ny * 1.25 + 0.04);
      const dot = Math.hypot(nx - 0.36, ny + 0.36) < 0.14;
      if (bell) {
        r = 255;
        gr = 255;
        b = 255;
      } else if (dot) {
        r = 52; // emerald ping dot
        gr = 211;
        b = 153;
      }

      buf[idx] = r;
      buf[idx + 1] = gr;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }
  return encodePNG(size, size, buf);
}

const targets = [
  { file: "icon-192.png", size: 192, badge: false },
  { file: "icon-512.png", size: 512, badge: false },
  { file: "apple-touch-icon.png", size: 180, badge: false },
  { file: "icon-badge-96.png", size: 96, badge: true },
];

for (const t of targets) {
  const out = path.join(PUBLIC_DIR, t.file);
  fs.writeFileSync(out, renderIcon(t.size, t.badge));
  console.log(`Generated ${out} (${t.size}x${t.size})`);
}
