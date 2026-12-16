import { Component, useCallback, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ExternalLink, Info, RefreshCw } from "lucide-react";
import { Header, type PageTab } from "./components/Header";
import { TxModal } from "./components/TxModal";
import { I18nProvider, useI18n } from "./lib/i18n";
import { AppProvider, useApp } from "./lib/useProtocolData";
import { OverviewPage } from "./pages/OverviewPage";
import { EarnVaultPage } from "./pages/EarnVaultPage";
import { MarketsPage, type ActionTab } from "./pages/MarketsPage";
import { PortfolioPage } from "./pages/PortfolioPage";
import { RiskMonitorPage } from "./pages/RiskMonitorPage";
import { StoragePoolPage } from "./pages/StoragePoolPage";
import { DocsPage } from "./pages/DocsPage";

function AppShell() {
  const { t } = useI18n();
  const { liveOnChain, initialSyncDone, lastTxHash, net } = useApp();
  const [tab, setTab] = useState<PageTab>("overview");
  const [marketIntent, setMarketIntent] = useState<{ marketId?: string; tab?: ActionTab } | null>(null);

  const openMarket = useCallback((marketId: string, actionTab?: ActionTab) => {
    setMarketIntent({ marketId, tab: actionTab });
    setTab("markets");
  }, []);

  const clearMarketIntent = useCallback(() => {
    setMarketIntent(null);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <Header tab={tab} setTab={setTab} />

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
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

        {tab === "overview" && (
          <OverviewPage onNavigate={setTab} onOpenMarket={(id) => openMarket(id)} />
        )}
        {tab === "earn" && <EarnVaultPage />}
        {tab === "markets" && (
          <MarketsPage
            initialMarketId={marketIntent?.marketId}
            initialTab={marketIntent?.tab}
            onConsumedIntent={clearMarketIntent}
          />
        )}
        {tab === "portfolio" && (
          <PortfolioPage onOpenMarket={openMarket} onOpenEarn={() => setTab("earn")} />
        )}
        {tab === "storage" && <StoragePoolPage onOpenMarket={openMarket} />}
        {tab === "risk" && <RiskMonitorPage />}
        {tab === "docs" && <DocsPage />}
      </main>

      <footer className="border-t border-slate-100 bg-slate-50/50 py-6 text-center text-xs text-slate-500">
        {t.common.footerTagline}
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
export default App;
