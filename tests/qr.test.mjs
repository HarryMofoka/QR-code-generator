import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildQrPayload, generateQrMatrix, renderQrSvg, validateHttpUrl } from "../src/qrEngine.js";
import { HISTORY_KEY, MAX_HISTORY, QrHistoryStore } from "../src/qrHistory.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test("validateHttpUrl enforces http/https allowlist and rejects javascript:/data:", () => {
  assert.equal(validateHttpUrl("https://example.com/path?a=1"), "https://example.com/path?a=1");
  assert.throws(() => validateHttpUrl("javascript:alert(1)"), /http:\/\/ and https:\/\//i);
  assert.throws(() => validateHttpUrl("data:text/html,<script>"), /http:\/\/ and https:\/\//i);
  assert.throws(() => validateHttpUrl("not-a-url"), /valid URL/i);
});

test("offline QR encoder generates valid matrix & SVG for URL, text, and Wi-Fi", () => {
  const wifi = buildQrPayload({ mode: "wifi", wifiSsid: "HomeNet", wifiPassword: "secret", wifiAuth: "WPA" });
  assert.equal(wifi, "WIFI:T:WPA;S:HomeNet;P:secret;;");

  const matrix = generateQrMatrix("https://github.com/HarryMofoka");
  assert.ok(matrix.length >= 21 && matrix.length === matrix[0].length);

  const svg = renderQrSvg("Hello QR", { size: 300, fgColor: "#1d4ed8", bgColor: "#ffffff" });
  assert.match(svg, /^<svg /);
  assert.match(svg, /fill="#1d4ed8"/);
});

test("QrHistoryStore enforces 20-item cap and strips tampered javascript: entries", () => {
  const tampered = JSON.stringify([
    { mode: "url", payload: "javascript:alert(1)" },
    { mode: "url", payload: "https://example.com/<script>" },
  ]);
  const storage = createMemoryStorage({ [HISTORY_KEY]: tampered });
  const store = new QrHistoryStore(storage);

  const loaded = store.load();
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].payload, "https://example.com/<script>");

  for (let i = 0; i < 25; i += 1) {
    store.add({ mode: "text", payload: `Item ${i}`, size: 300 });
  }
  assert.equal(store.load().length, MAX_HISTORY);
});

test("security & hygiene: no api.qrserver.com, no innerHTML, no inline onclick, no alert/confirm", () => {
  const js = fs.readFileSync(path.join(repoRoot, "script.js"), "utf8");
  const html = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");

  assert.equal(js.includes("api.qrserver.com"), false);
  assert.equal(js.includes(".innerHTML"), false);
  assert.equal(js.includes("onclick="), false);
  assert.equal(/\b(alert|confirm)\(/.test(js), false);
  assert.ok(html.includes('aria-controls="navMenu"'));
});
