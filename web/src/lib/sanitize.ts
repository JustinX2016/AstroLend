const CTRL_BIDI_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u200e-\u200f\u202a-\u202e\u2066-\u2069]/g;
const SAFE_PKG_RE = /^gno\.land\/[pr](\/[A-Za-z0-9_.\-]+)+$/;

export function sanitizeDisplayText(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw.replace(CTRL_BIDI_RE, "").trim();
}

export function buildExplorerRealmUrl(gnowebUrl: string, pkgPath: string | undefined | null): string | null {
  const cleanPkg = (pkgPath ?? "").trim();
  if (!SAFE_PKG_RE.test(cleanPkg)) return null;
  try {
    const base = new URL(gnowebUrl);
    if (base.protocol !== "https:" && base.protocol !== "http:") return null;
    const rel = cleanPkg.replace(/^gno\.land/, "");
    return `${base.origin}${rel}`;
  } catch {
    return null;
  }
}

export function parseAstroBoardPayload(raw: string): { category: string; title: string; body: string } | null {
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    if (obj && typeof obj === "object" && ("category" in obj || "title" in obj || "body" in obj)) {
      return {
        category: sanitizeDisplayText(typeof obj.category === "string" ? obj.category : ""),
        title: sanitizeDisplayText(typeof obj.title === "string" ? obj.title : ""),
        body: sanitizeDisplayText(typeof obj.body === "string" ? obj.body : ""),
      };
    }
  } catch {
    // plain text payload
  }
  return null;
}
