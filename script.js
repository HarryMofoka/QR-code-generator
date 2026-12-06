import { buildQrPayload, renderQrSvg } from "./src/qrEngine.js";
import { QrHistoryStore } from "./src/qrHistory.js";

/**
 * QR Studio UI Controller:
 * - 100% client-side SVG/Canvas QR generation (zero third-party API calls)
 * - XSS-safe DOM construction (textContent + addEventListener, zero innerHTML/onclick)
 * - Shared PNG/SVG download helper, inline validation, in-app clear confirmation, and history reload
 */

const historyStore = new QrHistoryStore();

const generatorSection = document.getElementById("generator");
const qrForm = document.getElementById("qrForm");
const payloadMode = document.getElementById("payloadMode");
const standardInputGroup = document.getElementById("standardInputGroup");
const wifiInputGroup = document.getElementById("wifiInputGroup");
const payloadLabel = document.getElementById("payloadLabel");
const payloadInput = document.getElementById("payloadInput");
const wifiSsid = document.getElementById("wifiSsid");
const wifiPassword = document.getElementById("wifiPassword");
const wifiAuth = document.getElementById("wifiAuth");
const sizeSelect = document.getElementById("sizeSelect");
const fgColorInput = document.getElementById("fgColor");
const bgColorInput = document.getElementById("bgColor");
const formError = document.getElementById("formError");

const qrResult = document.getElementById("qrResult");
const loadingIndicator = document.getElementById("loadingIndicator");
const qrPreview = document.getElementById("qrPreview");
const qrPayloadCaption = document.getElementById("qrPayloadCaption");
const downloadPngBtn = document.getElementById("downloadPngBtn");
const downloadSvgBtn = document.getElementById("downloadSvgBtn");
const copyPayloadBtn = document.getElementById("copyPayloadBtn");

const historyGrid = document.getElementById("historyGrid");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const confirmClearBtn = document.getElementById("confirmClearBtn");
const cancelClearBtn = document.getElementById("cancelClearBtn");
const hamburger = document.getElementById("hamburger");
const navMenu = document.getElementById("navMenu");
const toastEl = document.getElementById("toast");

let activeEntry = null;
let activeSvg = "";
let toastTimer = null;

function showToast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

/**
 * Safely parse an SVG string into a DOM node via DOMParser (no innerHTML).
 */
function parseSvgElement(svgMarkup) {
  const doc = new DOMParser().parseFromString(svgMarkup, "image/svg+xml");
  return doc.documentElement;
}

/**
 * Shared download helper supporting both SVG and rasterized Canvas PNG exports.
 */
async function downloadQrCode(entry, format = "png") {
  const svgMarkup = renderQrSvg(entry.payload, {
    size: entry.size,
    fgColor: entry.fgColor,
    bgColor: entry.bgColor,
  });
  const stamp = Date.now();

  if (format === "svg") {
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-code-${stamp}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Downloaded SVG");
    return;
  }

  const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = svgUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = entry.size;
    canvas.height = entry.size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, entry.size, entry.size);
    const pngUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `qr-code-${stamp}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast("Downloaded PNG");
  } catch {
    showToast("Failed to export PNG image");
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function displayPreview(entry) {
  activeEntry = entry;
  activeSvg = renderQrSvg(entry.payload, {
    size: entry.size,
    fgColor: entry.fgColor,
    bgColor: entry.bgColor,
  });
  qrPreview.replaceChildren(parseSvgElement(activeSvg));
  qrPayloadCaption.textContent = `${entry.payload} (${entry.size}×${entry.size}px)`;
  qrResult.hidden = false;
  generatorSection.classList.remove("single-col");
}

function renderHistory() {
  const items = historyStore.load();
  historyGrid.replaceChildren();

  if (items.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-meta";
    empty.textContent = "No QR codes generated yet.";
    historyGrid.appendChild(empty);
    return;
  }

  items.forEach((item) => {
    const card = document.createElement("article");
    card.className = "history-item";

    const thumb = document.createElement("div");
    thumb.className = "history-thumb";
    try {
      const thumbSvg = renderQrSvg(item.payload, {
        size: 110,
        fgColor: item.fgColor,
        bgColor: item.bgColor,
      });
      thumb.appendChild(parseSvgElement(thumbSvg));
    } catch {
      thumb.textContent = "Preview unavailable";
    }

    const payloadEl = document.createElement("p");
    payloadEl.className = "history-payload";
    payloadEl.textContent = item.payload;

    const metaEl = document.createElement("p");
    metaEl.className = "history-meta";
    metaEl.textContent = `${item.mode.toUpperCase()} · ${item.size}px · ${new Date(item.createdAt).toLocaleDateString()}`;

    const actions = document.createElement("div");
    actions.className = "history-actions";

    const viewBtn = document.createElement("button");
    viewBtn.type = "button";
    viewBtn.className = "btn btn-ghost";
    viewBtn.textContent = "View";
    viewBtn.addEventListener("click", () => {
      displayPreview(item);
      showToast("Loaded QR code into preview");
    });

    const dlBtn = document.createElement("button");
    dlBtn.type = "button";
    dlBtn.className = "btn btn-primary";
    dlBtn.textContent = "PNG";
    dlBtn.addEventListener("click", () => downloadQrCode(item, "png"));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-danger";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => {
      historyStore.remove(item.id);
      renderHistory();
      showToast("Deleted history item");
    });

    actions.append(viewBtn, dlBtn, delBtn);
    card.append(thumb, payloadEl, metaEl, actions);
    historyGrid.appendChild(card);
  });
}

payloadMode.addEventListener("change", () => {
  const mode = payloadMode.value;
  const isWifi = mode === "wifi";
  standardInputGroup.hidden = isWifi;
  wifiInputGroup.hidden = !isWifi;
  payloadInput.required = !isWifi;
  wifiSsid.required = isWifi;
  if (mode === "url") {
    payloadLabel.textContent = "Website URL";
    payloadInput.placeholder = "https://example.com";
  } else if (mode === "text") {
    payloadLabel.textContent = "Plain Text";
    payloadInput.placeholder = "Enter any short text message...";
  }
});

qrForm.addEventListener("submit", (e) => {
  e.preventDefault();
  formError.hidden = true;
  loadingIndicator.hidden = false;

  try {
    const mode = payloadMode.value;
    const payload = buildQrPayload({
      mode,
      value: payloadInput.value,
      wifiSsid: wifiSsid.value,
      wifiPassword: wifiPassword.value,
      wifiAuth: wifiAuth.value,
    });

    const entry = {
      mode,
      payload,
      size: Number(sizeSelect.value) || 300,
      fgColor: fgColorInput.value || "#0f172a",
      bgColor: bgColorInput.value || "#ffffff",
    };

    // Validate encoding before saving to history
    displayPreview(entry);
    historyStore.add(entry);
    renderHistory();
    showToast("QR code generated offline");
  } catch (err) {
    formError.textContent = err.message;
    formError.hidden = false;
  } finally {
    loadingIndicator.hidden = true;
  }
});

downloadPngBtn.addEventListener("click", () => activeEntry && downloadQrCode(activeEntry, "png"));
downloadSvgBtn.addEventListener("click", () => activeEntry && downloadQrCode(activeEntry, "svg"));
copyPayloadBtn.addEventListener("click", async () => {
  if (!activeEntry) return;
  try {
    await navigator.clipboard.writeText(activeEntry.payload);
    showToast("Copied payload to clipboard");
  } catch {
    showToast("Clipboard unavailable");
  }
});

clearHistoryBtn.addEventListener("click", () => {
  clearHistoryBtn.hidden = true;
  confirmClearBtn.hidden = false;
  cancelClearBtn.hidden = false;
});

cancelClearBtn.addEventListener("click", () => {
  clearHistoryBtn.hidden = false;
  confirmClearBtn.hidden = true;
  cancelClearBtn.hidden = true;
});

confirmClearBtn.addEventListener("click", () => {
  historyStore.clear();
  clearHistoryBtn.hidden = false;
  confirmClearBtn.hidden = true;
  cancelClearBtn.hidden = true;
  renderHistory();
  showToast("History cleared");
});

hamburger.addEventListener("click", () => {
  const next = !navMenu.classList.contains("open");
  navMenu.classList.toggle("open", next);
  hamburger.setAttribute("aria-expanded", String(next));
});

renderHistory();
