import { validateHttpUrl } from "./qrEngine.js";

/**
 * Resilient localStorage history manager (capped at 20 items).
 * Sanitizes URL protocols on hydration so tampered storage can never inject unsafe schemes.
 */

export const HISTORY_KEY = "qrHistory";
export const MAX_HISTORY = 20;

function getDefaultStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    return null;
  }
  return null;
}

export class QrHistoryStore {
  constructor(storage = getDefaultStorage()) {
    this.storage = storage;
  }

  load() {
    if (!this.storage) return [];
    try {
      const parsed = JSON.parse(this.storage.getItem(HISTORY_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      const clean = [];
      for (const item of parsed) {
        if (!item || typeof item !== "object") continue;
        const mode = ["url", "text", "wifi"].includes(item.mode) ? item.mode : "url";
        const payload = String(item.payload ?? item.url ?? "").trim();
        if (!payload) continue;
        if (mode === "url") {
          try {
            validateHttpUrl(payload);
          } catch {
            continue;
          }
        }
        clean.push({
          id: typeof item.id === "string" ? item.id : `qr-${Date.now()}-${clean.length}`,
          mode,
          payload,
          size: [200, 300, 400].includes(Number(item.size)) ? Number(item.size) : 300,
          fgColor: /^#[0-9A-Fa-f]{6}$/.test(item.fgColor) ? item.fgColor : "#0f172a",
          bgColor: /^#[0-9A-Fa-f]{6}$/.test(item.bgColor) ? item.bgColor : "#ffffff",
          createdAt: item.createdAt || new Date().toISOString(),
        });
      }
      return clean.slice(0, MAX_HISTORY);
    } catch {
      return [];
    }
  }

  save(items) {
    if (!this.storage) return;
    try {
      this.storage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
    } catch {
      // Ignore storage quota errors
    }
  }

  add(entry) {
    const list = this.load();
    const record = {
      id: `qr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      mode: entry.mode || "url",
      payload: entry.payload,
      size: Number(entry.size) || 300,
      fgColor: entry.fgColor || "#0f172a",
      bgColor: entry.bgColor || "#ffffff",
      createdAt: new Date().toISOString(),
    };
    const next = [record, ...list].slice(0, MAX_HISTORY);
    this.save(next);
    return record;
  }

  remove(id) {
    const next = this.load().filter((item) => item.id !== id);
    this.save(next);
    return next;
  }

  clear() {
    this.save([]);
  }
}
