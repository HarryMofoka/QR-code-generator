/**
 * Privacy-first, 100% offline QR Code generator (pure JavaScript, zero external APIs).
 * Implements standard QR Code Model 2 (Byte mode, Level L, Versions 1-6) with
 * GF(256) Reed-Solomon error correction, finder/timing/alignment patterns, mask 0,
 * and crisp SVG output.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsEncode(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return Array.from(res.slice(data.length));
}

// Version 1..6 (EC Level L, single block for v1-v5, 2 blocks for v6)
const VERSIONS = [
  { version: 1, size: 21, dataBytes: 19, ecBytes: 7, align: [] },
  { version: 2, size: 25, dataBytes: 34, ecBytes: 10, align: [18] },
  { version: 3, size: 29, dataBytes: 55, ecBytes: 15, align: [22] },
  { version: 4, size: 33, dataBytes: 80, ecBytes: 20, align: [26] },
  { version: 5, size: 37, dataBytes: 108, ecBytes: 26, align: [30] },
];

/**
 * Validate HTTP(S) URLs strictly, rejecting javascript:, data:, file:, etc.
 */
export function validateHttpUrl(raw) {
  const cleaned = String(raw ?? "").trim();
  if (!cleaned) {
    throw new Error("Please enter a URL.");
  }
  let parsed;
  try {
    parsed = new URL(cleaned);
  } catch {
    throw new Error("Please enter a valid URL starting with https:// or http://.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are allowed.");
  }
  return parsed.href;
}

/**
 * Build payload string for URL, plain text, or Wi-Fi credentials.
 */
export function buildQrPayload({ mode = "url", value = "", wifiSsid = "", wifiPassword = "", wifiAuth = "WPA" }) {
  if (mode === "url") {
    return validateHttpUrl(value);
  }
  if (mode === "wifi") {
    const ssid = String(wifiSsid ?? "").trim();
    if (!ssid) throw new Error("Wi-Fi network name (SSID) is required.");
    const esc = (s) => String(s ?? "").replace(/([\\;,:"])/g, "\\$1");
    return `WIFI:T:${wifiAuth};S:${esc(ssid)};P:${esc(wifiPassword)};;`;
  }
  const text = String(value ?? "").trim();
  if (!text) throw new Error("Please enter text to encode.");
  return text;
}

/**
 * Generate a boolean 2D QR matrix for any UTF-8 payload up to 106 bytes.
 */
export function generateQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(String(text)));
  const spec = VERSIONS.find((v) => bytes.length + 2 <= v.dataBytes);
  if (!spec) {
    throw new Error("Payload is too long for offline QR encoder (max 106 bytes).");
  }

  // Build bit stream: 0100 (Byte mode) + 8-bit length + bytes + terminator + pad
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  bytes.forEach((b) => pushBits(b, 8));
  for (let i = 0; i < 4 && bits.length < spec.dataBytes * 8; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | bits[i + b];
    data.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (data.length < spec.dataBytes) {
    data.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  const ec = rsEncode(data, spec.ecBytes);
  const codewords = [...data, ...ec];

  const { size } = spec;
  const grid = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const setModule = (r, c, val, isFunc = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = val;
    if (isFunc) reserved[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(top + r, left + c, inside && (border || center));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setModule(6, i, i % 2 === 0);
    setModule(i, 6, i % 2 === 0);
  }

  // Alignment pattern for v2..v5
  for (const pos of spec.align) {
    for (let r = -2; r <= 2; r += 1) {
      for (let c = -2; c <= 2; c += 1) {
        const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        setModule(pos + r, pos + c, dark);
      }
    }
  }

  // Dark module & reserve format info strips
  setModule(size - 8, 8, true);
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }

  // Place data bits in upward/downward 2-column zig-zag with mask 0 ((r + c) % 2 === 0)
  const allBits = [];
  codewords.forEach((cw) => {
    for (let i = 7; i >= 0; i -= 1) allBits.push((cw >> i) & 1);
  });

  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = col - dx;
        if (!reserved[r][c]) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx] : 0;
          bitIdx += 1;
          grid[r][c] = Boolean(bit ^ (((r + c) % 2 === 0) ? 1 : 0));
        }
      }
    }
    upward = !upward;
  }

  // Format information for EC Level L (01) + Mask 0 (000) => 111011111000100
  const fmtBits = "111011111000100";
  const topLeftCoords = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const otherCoords = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i += 1) {
    const val = fmtBits[i] === "1";
    const [r1, c1] = topLeftCoords[i];
    const [r2, c2] = otherCoords[i];
    grid[r1][c1] = val;
    grid[r2][c2] = val;
  }

  return grid;
}

/**
 * Render a QR matrix into a standalone SVG string with quiet zone.
 */
export function renderQrSvg(text, { size = 300, fgColor = "#0f172a", bgColor = "#ffffff" } = {}) {
  const matrix = generateQrMatrix(text);
  const quiet = 4;
  const dim = matrix.length + quiet * 2;
  const rects = [];
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix.length; c += 1) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${size}" height="${size}" shape-rendering="crispEdges">` +
    `<rect width="${dim}" height="${dim}" fill="${bgColor}"/>` +
    `<g fill="${fgColor}">${rects.join("")}</g>` +
    `</svg>`
  );
}
