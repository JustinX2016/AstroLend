import { useCallback, useEffect, useState, type MouseEvent } from "react";

export type PageTab = "overview" | "earn" | "markets" | "storage" | "portfolio" | "risk" | "docs";
export type DocsTab = "overview" | "guides" | "storage" | "economics" | "security" | "dev";

export interface AppRoute {
  tab: PageTab;
  docsTab: DocsTab;
  marketId?: string;
  marketTab?: string;
  unknown?: boolean;
}

export const TAB_PATHS: Record<PageTab, string> = {
  overview: "/",
  earn: "/earn",
  markets: "/markets",
  storage: "/storage",
  portfolio: "/portfolio",
  risk: "/risk",
  docs: "/docs",
};

const VALID_DOCS_TABS: ReadonlySet<DocsTab> = new Set<DocsTab>([
  "overview",
  "guides",
  "storage",
  "economics",
  "security",
  "dev",
]);

const PAGE_TITLES: Record<PageTab, string> = {
  overview: "AstroLend — Modular Gno.land Lending & Storage Market",
  earn: "AstroLend — Earn Prime Vault (alAUSD)",
  markets: "AstroLend — Lending Markets & 1-Click Leverage",
  storage: "AstroLend — Gno Storage Pool & Market",
  portfolio: "AstroLend — Portfolio & Positions",
  risk: "AstroLend — Risk Monitor & Proof-of-Reserve",
  docs: "AstroLend — Protocol Documentation & SDK",
};

const DOCS_TITLES: Record<DocsTab, string> = {
  overview: "AstroLend Docs — Platform & 3-Layer Architecture",
  guides: "AstroLend Docs — Step-by-Step User Guides",
  storage: "AstroLend Docs — Storage Pool & Storage Market",
  economics: "AstroLend Docs — Markets, IRM & Revenue Model",
  security: "AstroLend Docs — Security, Governance & Roadmap",
  dev: "AstroLend Docs — Developer Realms & TypeScript SDK",
};

export function buildRouteUrl(
  tab: PageTab,
  opts?: { docsTab?: DocsTab; marketId?: string; marketTab?: string }
): string {
  if (tab === "docs") {
    const dt = opts?.docsTab ?? "overview";
    return dt !== "overview" && VALID_DOCS_TABS.has(dt) ? `/docs/${dt}` : "/docs";
  }
  if (tab === "markets" && (opts?.marketId || opts?.marketTab)) {
    const params = new URLSearchParams();
    if (opts.marketId) params.set("market", opts.marketId);
    if (opts.marketTab) params.set("tab", opts.marketTab);
    return `/markets?${params.toString()}`;
  }
  return TAB_PATHS[tab];
}

export function parseLocation(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(search);

  if (clean === "/") return { tab: "overview", docsTab: "overview" };
  if (clean === "/earn") return { tab: "earn", docsTab: "overview" };
  if (clean === "/markets") {
    const marketId = params.get("market") || undefined;
    const marketTab = params.get("tab") || undefined;
    return { tab: "markets", docsTab: "overview", marketId, marketTab };
  }
  if (clean === "/storage") return { tab: "storage", docsTab: "overview" };
  if (clean === "/portfolio") return { tab: "portfolio", docsTab: "overview" };
  if (clean === "/risk") return { tab: "risk", docsTab: "overview" };
  if (clean === "/docs") return { tab: "docs", docsTab: "overview" };

  if (clean.startsWith("/docs/")) {
    const sub = clean.slice("/docs/".length) as DocsTab;
    if (VALID_DOCS_TABS.has(sub)) {
      return { tab: "docs", docsTab: sub };
    }
    return { tab: "docs", docsTab: "overview", unknown: true };
  }

  return { tab: "overview", docsTab: "overview", unknown: true };
}

export function shouldInterceptClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  if (e.defaultPrevented) return false;
  if (e.button !== 0) return false;
  if (e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return false;
  const target = e.currentTarget.getAttribute("target");
  if (target && target !== "_self") return false;
  return true;
}

export function useAppRouter() {
  const readCurrent = (): AppRoute => {
    if (typeof window === "undefined") return { tab: "overview", docsTab: "overview" };
    return parseLocation(window.location.pathname, window.location.search);
  };

  const [route, setRoute] = useState<AppRoute>(readCurrent);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (route.unknown) {
      const canonical = buildRouteUrl(route.tab, { docsTab: route.docsTab });
      window.history.replaceState(null, "", canonical);
      setRoute({ tab: route.tab, docsTab: route.docsTab });
    }
  }, [route.unknown, route.tab, route.docsTab]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.title = route.tab === "docs" ? DOCS_TITLES[route.docsTab] : PAGE_TITLES[route.tab];
  }, [route.tab, route.docsTab]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      setRoute(parseLocation(window.location.pathname, window.location.search));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback(
    (tab: PageTab, opts?: { docsTab?: DocsTab; marketId?: string; marketTab?: string }) => {
      const nextUrl = buildRouteUrl(tab, opts);
      if (typeof window !== "undefined") {
        const currentUrl = window.location.pathname + window.location.search;
        if (currentUrl !== nextUrl) {
          window.history.pushState(null, "", nextUrl);
        }
      }
      setRoute({
        tab,
        docsTab: tab === "docs" ? (opts?.docsTab ?? "overview") : "overview",
        marketId: tab === "markets" ? opts?.marketId : undefined,
        marketTab: tab === "markets" ? opts?.marketTab : undefined,
      });
    },
    []
  );

  const replaceRoute = useCallback(
    (tab: PageTab, opts?: { docsTab?: DocsTab; marketId?: string; marketTab?: string }) => {
      const nextUrl = buildRouteUrl(tab, opts);
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", nextUrl);
      }
      setRoute({
        tab,
        docsTab: tab === "docs" ? (opts?.docsTab ?? "overview") : "overview",
        marketId: tab === "markets" ? opts?.marketId : undefined,
        marketTab: tab === "markets" ? opts?.marketTab : undefined,
      });
    },
    []
  );

  return { route, navigate, replaceRoute };
}
