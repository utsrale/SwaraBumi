export function loadStorage(key, fallback) {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return fallback;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveStorage(key, value) {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSessionCache(key, maxAgeMs = 300000) {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) {
      return null;
    }
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > maxAgeMs
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

export function saveSessionCache(key, data) {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) {
      return false;
    }
    window.sessionStorage.setItem(
      key,
      JSON.stringify({ savedAt: Date.now(), data })
    );
    return true;
  } catch {
    return false;
  }
}

export function loadTimedStorage(key, maxAgeMs = 3600000) {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed.savedAt !== "number" ||
      Date.now() - parsed.savedAt > maxAgeMs
    ) {
      window.localStorage.removeItem(key);
      return null;
    }
    return {
      data: parsed.data ?? null,
      savedAt: parsed.savedAt,
      ageMs: Math.max(0, Date.now() - parsed.savedAt),
    };
  } catch {
    return null;
  }
}

export function saveTimedStorage(key, data) {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(
      key,
      JSON.stringify({ savedAt: Date.now(), data })
    );
    return true;
  } catch {
    return false;
  }
}
