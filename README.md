# QR Studio — Offline Privacy-First QR Code Generator

A 100% client-side, zero-dependency QR code generator built with semantic HTML5, WCAG AA CSS3, and modular Vanilla JavaScript. Every QR code is encoded locally in the browser—never sent to external APIs.

---

## Features

- **100% Offline Client-Side Encoder:** Pure-JS QR Code Model 2 (Byte mode, Reed-Solomon ECC) rendering crisp SVGs and rasterized PNG downloads with zero network calls.
- **Multiple Payload Types:** Website URLs (strict `http://` / `https://` allowlist), Plain Text, and Wi-Fi credentials (`WPA`/`WEP`/Open).
- **Customization & Export:** Choose `200px`, `300px`, or `400px`, customize foreground/background colors, and download as **PNG** or **SVG**.
- **Safe Local History (Max 20):** View/reload, download, or delete history items stored under `qrHistory` in `localStorage`, rendered strictly via `textContent` and `DOMParser` (zero `innerHTML` or inline `onclick`).
- **Accessible UX:** WCAG AA button/card contrast, `aria-expanded` / `aria-controls` mobile nav, `:focus-visible` outlines, inline validation, and in-app clear confirmation.

---

## Project Structure

```text
.
├── index.html                  # Semantic UI, payload forms, preview, history & metadata
├── styles.css                  # Responsive WCAG AA styling
├── script.js                   # DOM controller & shared PNG/SVG download helper
├── src/
│   ├── qrEngine.js             # Offline QR matrix encoder, URL validator & SVG renderer
│   └── qrHistory.js            # Resilient localStorage history store (max 20)
├── tests/
│   └── qr.test.mjs             # Automated Node.js unit & security hygiene tests
├── docs/ARCHITECTURE.md
├── .github/workflows/ci.yml
├── package.json
└── LICENSE
```

---

## Running Locally & Testing

```bash
git clone https://github.com/HarryMofoka/QR-code-generator.git
cd QR-code-generator
npm run serve

# Syntax check & unit tests
npm run lint
npm test
```

## License

Licensed under the [MIT License](LICENSE).
