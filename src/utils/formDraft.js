// Unsaved admin forms survive moving to another section: they live in sessionStorage,
// so closing the tab drops them, and a draft untouched for a few hours expires.
const PREFIX = 'alpez:draft:';
export const DRAFT_TTL_MS = 3 * 60 * 60 * 1000;

export function readDraft(key, now = Date.now()) {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const { at, value } = JSON.parse(raw);
    if (!(now - at <= DRAFT_TTL_MS)) { sessionStorage.removeItem(PREFIX + key); return null; }
    return value ?? null;
  } catch { return null; }
}

export function writeDraft(key, value) {
  try { sessionStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), value })); } catch { /* storage full or blocked: the form still works */ }
}

/** Drops every draft whose key starts with `prefix` (all drafts when empty). */
export function clearDrafts(prefix = '') {
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(PREFIX + prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* nothing to clear */ }
}
