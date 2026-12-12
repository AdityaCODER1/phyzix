import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUTPUT_DIR = path.resolve(process.cwd(), 'public/icons');
fs.mkdirSync(OUTPUT_DIR, { recursive: true });

// Precompute CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n += 1) {
  let c = n;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBytes = Buffer.alloc(4);
  lenBytes.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBytes = Buffer.alloc(4);
  crcBytes.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBytes, typeBytes, data, crcBytes]);
}

function encodePng(width, height, rgba) {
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
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // Filter type 0 (None)
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distToRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
    Math.min(Math.max(qx, qy), 0) -
    r
  );
}

function blendPixel(buf, idx, r, g, b, alpha) {
  const a = clamp(alpha, 0, 1);
  if (a <= 0) return;
  const inv = 1 - a;
  buf[idx] = Math.round(buf[idx] * inv + r * a);
  buf[idx + 1] = Math.round(buf[idx + 1] * inv + g * a);
  buf[idx + 2] = Math.round(buf[idx + 2] * inv + b * a);
  buf[idx + 3] = 255;
}

/**
 * Renders a crisp OLED-black Phyzix monogram:
 * - Elevated dark graphite inner frame (for non-maskable icons) or edge-to-edge OLED canvas (maskable)
 * - Geometric physics Phi ring + central vertical axis
 * - Color-coded FBD force vector arrows (Blue #0A84FF upward/vertical, Amber #FF9F0A angled vector, Teal #64D2FF orbit accent)
 */
function renderPhyzixIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size * 0.5;
  const cy = size * 0.5;
  // Safe zone for Android adaptive maskable icons is central ~66% diameter
  const scale = maskable ? size * 0.31 : size * 0.38;
  const aa = Math.max(1.2, size / 220);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      // Pure OLED black base (#000000)
      rgba[idx] = 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = 0;
      rgba[idx + 3] = 255;

      // Subtle OLED elevated squircle plate
      const plateHalf = maskable ? size * 0.44 : size * 0.455;
      const plateRadius = size * 0.21;
      const dPlate = distToRoundedBox(x, y, cx, cy, plateHalf, plateHalf, plateRadius);
      if (dPlate < aa) {
        const alpha = 1 - smoothstep(-aa, aa, dPlate);
        // Subtle vertical depth from #16181D to #0B0C0F (no purple)
        const gy = y / size;
        const pr = Math.round(22 - gy * 10);
        const pg = Math.round(24 - gy * 11);
        const pb = Math.round(29 - gy * 12);
        blendPixel(rgba, idx, pr, pg, pb, maskable ? alpha * 0.55 : alpha);
      }

      // Crisp 1.5px hairline border on standard icons
      if (!maskable) {
        const borderDist = Math.abs(dPlate);
        const borderW = Math.max(1.4, size * 0.008);
        if (borderDist < borderW + aa) {
          const bAlpha = (1 - smoothstep(borderW - aa, borderW + aa, borderDist)) * 0.14;
          blendPixel(rgba, idx, 255, 255, 255, bAlpha);
        }
      }

      // Normalized coords centered at (0,0), unit = scale
      const nx = (x - cx) / scale;
      const ny = (y - cy) / scale;
      const aaNorm = aa / scale;

      // Subtle coordinate crosshairs (thin dark-slate guides)
      const dAxisX = distToSegment(nx, ny, -0.95, 0, 0.95, 0);
      const dAxisY = distToSegment(nx, ny, 0, -0.95, 0, 0.95);
      const axisMin = Math.min(dAxisX, dAxisY);
      if (axisMin < 0.018 + aaNorm) {
        const aAlpha = (1 - smoothstep(0.018 - aaNorm, 0.018 + aaNorm, axisMin)) * 0.16;
        blendPixel(rgba, idx, 142, 152, 170, aAlpha);
      }

      // Primary Phi ring (crisp white-silver)
      const ringRadius = 0.56;
      const ringStroke = 0.095;
      const dRing = Math.abs(Math.hypot(nx, ny) - ringRadius);
      if (dRing < ringStroke + aaNorm) {
        const rAlpha = 1 - smoothstep(ringStroke - aaNorm, ringStroke + aaNorm, dRing);
        blendPixel(rgba, idx, 245, 247, 250, rAlpha);
      }

      // Vertical Phi stem + upward Normal vector arrowhead in iOS Blue (#0A84FF)
      const stemStroke = 0.082;
      const dStem = distToSegment(nx, ny, 0, -0.82, 0, 0.88);
      const dArrowL = distToSegment(nx, ny, 0, -0.88, -0.21, -0.64);
      const dArrowR = distToSegment(nx, ny, 0, -0.88, 0.21, -0.64);
      const dBlue = Math.min(dStem, dArrowL, dArrowR);
      if (dBlue < stemStroke + aaNorm) {
        const bAlpha = 1 - smoothstep(stemStroke - aaNorm, stemStroke + aaNorm, dBlue);
        blendPixel(rgba, idx, 10, 132, 255, bAlpha);
      }

      // Angled Resultant Force Vector in Amber (#FF9F0A)
      const vecStroke = 0.064;
      const vx1 = 0.1;
      const vy1 = 0.1;
      const vx2 = 0.78;
      const vy2 = -0.58;
      const dVec = distToSegment(nx, ny, vx1, vy1, vx2, vy2);
      const dVecH1 = distToSegment(nx, ny, vx2, vy2, vx2 - 0.22, vy2 + 0.04);
      const dVecH2 = distToSegment(nx, ny, vx2, vy2, vx2 - 0.04, vy2 + 0.22);
      const dAmber = Math.min(dVec, dVecH1, dVecH2);
      if (dAmber < vecStroke + aaNorm) {
        const amAlpha = 1 - smoothstep(vecStroke - aaNorm, vecStroke + aaNorm, dAmber);
        blendPixel(rgba, idx, 255, 159, 10, amAlpha);
      }

      // Origin mass dot in Teal (#64D2FF) with white core
      const dDot = Math.hypot(nx, ny);
      if (dDot < 0.13 + aaNorm) {
        const dotAlpha = 1 - smoothstep(0.13 - aaNorm, 0.13 + aaNorm, dDot);
        blendPixel(rgba, idx, 100, 210, 255, dotAlpha);
      }
      if (dDot < 0.055 + aaNorm) {
        const coreAlpha = 1 - smoothstep(0.055 - aaNorm, 0.055 + aaNorm, dDot);
        blendPixel(rgba, idx, 255, 255, 255, coreAlpha);
      }
    }
  }

  return encodePng(size, size, rgba);
}

const targets = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
];

for (const target of targets) {
  const png = renderPhyzixIcon(target.size, target.maskable);
  const outPath = path.join(OUTPUT_DIR, target.name);
  fs.writeFileSync(outPath, png);
  console.log(`Generated ${outPath} (${png.length} bytes)`);
}
