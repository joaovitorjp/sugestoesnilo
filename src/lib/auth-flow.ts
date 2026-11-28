const DEFAULT_AFTER_LOGIN_PATH = "/painel";

/** Only same-origin absolute paths are accepted after authentication. */
export function sanitizeNextPath(value: unknown, fallback = DEFAULT_AFTER_LOGIN_PATH): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return fallback;
  }
  try {
    const parsed = new URL(value, "https://nilo.local");
    if (parsed.origin !== "https://nilo.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function normalizeAppOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("O endereço público do aplicativo deve usar HTTP ou HTTPS.");
  }
  return url.origin;
}

/** Uses the configured public domain when present, otherwise the domain being visited. */
export function getAppOrigin(): string {
  const configured = import.meta.env["VITE_APP_URL"]?.trim();
  if (configured) return normalizeAppOrigin(configured);
  if (typeof window === "undefined") {
    throw new Error("O endereço público só pode ser resolvido no navegador.");
  }
  return window.location.origin;
}

export function getAppUrl(path: string): string {
  const safePath = path.startsWith("/") ? path : `/${path}`;
  return `${getAppOrigin()}${safePath}`;
}
