import { Component, useCallback, useEffect, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Info, RefreshCw } from "lucide-react";
import { Header } from "./components/Header";
import { TxModal } from "./components/TxModal";
import { UserPositionBar } from "./components/UserPositionBar";
import { I18nProvider, useI18n } from "./lib/i18n";
import { USER_GUIDES } from "./lib/i18n/userGuidesData";
import { buildRouteUrl, shouldInterceptClick, useAppRouter, type DocsTab, type PageTab } from "./lib/router";
import { AppProvider, useApp } from "./lib/useProtocolData";
import { OverviewPage } from "./pages/OverviewPage";
import { EarnVaultPage } from "./pages/EarnVaultPage";
import { MarketsPage, type ActionTab } from "./pages/MarketsPage";
import { PortfolioPage } from "./pages/PortfolioPage";
import { RiskMonitorPage } from "./pages/RiskMonitorPage";
import { StoragePoolPage } from "./pages/StoragePoolPage";
import { DocsPage } from "./pages/DocsPage";

const VALID_MARKET_TABS: ReadonlySet<ActionTab> = new Set<ActionTab>([
  "collateral",
  "withdrawColl",
  "borrow",
  "repay",
  "leverage",
  "deleverage",
]);

function AppShell() {
  const { t, locale } = useI18n();
  const guidesCopy = USER_GUIDES[locale] ?? USER_GUIDES.en;
  const { liveOnChain, initialSyncDone, lastTxHash, net, manifestError } = useApp();
  const { route, navigate } = useAppRouter();

  const openMarket = useCallback(
    (marketId: string, actionTab?: ActionTab) => {
      navigate("markets", { marketId, marketTab: actionTab });
    },
    [navigate]
  );

  const clearMarketIntent = useCallback(() => {
    // Keep URL shareable while clearing only once handled locally inside MarketsPage.
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route.tab, route.docsTab]);

  const parsedActionTab: ActionTab | undefined =
    route.marketTab && VALID_MARKET_TABS.has(route.marketTab as ActionTab)
      ? (route.marketTab as ActionTab)
      : undefined;

  const footerLinks: Array<{ key: string; tab: PageTab; docsTab?: DocsTab; label: string }> = [
    { key: "overview", tab: "overview", label: t.nav.overview },
    { key: "earn", tab: "earn", label: t.nav.earn },
    { key: "markets", tab: "markets", label: t.nav.markets },
    { key: "storage", tab: "storage", label: t.nav.storagePool },
    { key: "portfolio", tab: "portfolio", label: t.nav.portfolio },
    { key: "risk", tab: "risk", label: t.nav.risk },
    { key: "docs_guides", tab: "docs", docsTab: "guides", label: guidesCopy.tabLabel },
    { key: "docs", tab: "docs", docsTab: "overview", label: t.nav.docs },
    { key: "docs_storage", tab: "docs", docsTab: "storage", label: t.nav.storageDocs },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <Header tab={route.tab} docsTab={route.docsTab} onNavigate={navigate} />

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {manifestError && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            <AlertTriangle size={16} className="shrink-0 text-amber-600" />
            <span>{manifestError}</span>
          </div>
        )}

        {initialSyncDone && !liveOnChain && (
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-[#BFDBFE] bg-[#F4F8FF] px-4 py-3 text-xs font-medium text-[#1E3A8A]">
            <Info size={16} className="shrink-0 text-[#0B63F6]" />
            <span>{t.common.previewBanner}</span>
          </div>
        )}

        {lastTxHash && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600" />
              <span>
                {t.common.txSubmitted}: <span className="num font-semibold">{lastTxHash}</span>
              </span>
            </div>
            <a
              href={`${net.gnowebUrl}/r/${net.namespace}/${net.prefix}/core_v1`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
            >
              {t.common.viewExplorer} <ExternalLink size={12} />
            </a>
          </div>
        )}

        {(route.tab === "earn" || route.tab === "markets" || route.tab === "storage") && (
          <UserPositionBar onOpenPortfolio={() => navigate("portfolio")} />
        )}

        {route.tab === "overview" && (
          <OverviewPage onNavigate={navigate} onOpenMarket={(id) => openMarket(id)} />
        )}
        {route.tab === "earn" && (
          <EarnVaultPage onOpenGuides={() => navigate("docs", { docsTab: "guides" })} />
        )}
        {route.tab === "markets" && (
          <MarketsPage
            initialMarketId={route.marketId}
            initialTab={parsedActionTab}
            onConsumedIntent={clearMarketIntent}
            onOpenGuides={() => navigate("docs", { docsTab: "guides" })}
          />
        )}
        {route.tab === "portfolio" && (
          <PortfolioPage
            onOpenMarket={openMarket}
            onOpenEarn={() => navigate("earn")}
            onOpenStorage={() => navigate("storage")}
            onOpenGuides={() => navigate("docs", { docsTab: "guides" })}
          />
        )}
        {route.tab === "storage" && (
          <StoragePoolPage
            onOpenMarket={openMarket}
            onOpenDocs={() => navigate("docs", { docsTab: "storage" })}
            onOpenGuides={() => navigate("docs", { docsTab: "guides" })}
          />
        )}
        {route.tab === "risk" && <RiskMonitorPage />}
        {route.tab === "docs" && (
          <DocsPage
            activeTab={route.docsTab}
            onSelectTab={(dt) => navigate("docs", { docsTab: dt })}
            onNavigate={navigate}
          />
        )}
      </main>

      <footer className="border-t border-slate-100 bg-slate-50/50 py-7 text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <span>{t.common.footerTagline}</span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            {footerLinks.map((lnk) => (
              <a
                key={lnk.key}
                href={buildRouteUrl(lnk.tab, { docsTab: lnk.docsTab })}
                onClick={(e) => {
                  if (!shouldInterceptClick(e)) return;
                  e.preventDefault();
                  navigate(lnk.tab, { docsTab: lnk.docsTab });
                }}
                className="font-medium text-slate-600 transition hover:text-[#0B63F6]"
              >
                {lnk.label}
              </a>
            ))}
          </div>
        </div>
      </footer>

      <TxModal />
    </div>
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Unexpected rendering error" };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("AstroLend UI ErrorBoundary:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F8FF] p-6">
          <div className="card max-w-md p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <AlertTriangle size={24} />
            </div>
            <h1 className="mt-4 text-lg font-extrabold text-slate-900">Unable to render view</h1>
            <p className="mt-2 break-words text-xs text-slate-600">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary mt-5 w-full"
            >
              <RefreshCw size={14} /> Reload AstroLend
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <AppErrorBoundary>
      <I18nProvider>
        <AppProvider>
          <AppShell />
        </AppProvider>
      </I18nProvider>
    </AppErrorBoundary>
  );
}
