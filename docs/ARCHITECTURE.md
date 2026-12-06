# Architecture Overview — QR Studio

- `src/qrEngine.js` — Pure client-side QR Code Model 2 Byte-mode encoder (GF(256) Reed-Solomon error correction, finder/timing/alignment patterns, mask 0, SVG output) plus strict `http:`/`https:` URL validation.
- `src/qrHistory.js` — `QrHistoryStore` persisting up to 20 entries in `localStorage` (`qrHistory`) with schema and URL-protocol sanitization on hydration.
- `script.js` — XSS-safe controller (`textContent` + `DOMParser` for SVG, zero `innerHTML`/`onclick`), shared Canvas PNG + SVG download helper, inline validation, and in-app confirmation.
- `tests/qr.test.mjs` — Node.js `node:test` suite covering protocol allowlisting, QR matrix/SVG generation, 20-item history cap, tampered storage sanitization, and security hygiene.
