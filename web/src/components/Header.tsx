import { Globe, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { Badge, cx, shortAddr } from "./ui";
import { useI18n, type Locale } from "../lib/i18n";
import { useApp } from "../lib/useProtocolData";

export type PageTab = "overview" | "earn" | "markets" | "storage" | "portfolio" | "risk" | "docs";

export function Header({ tab, setTab }: { tab: PageTab; setTab: (t: PageTab) => void }) {
  const { t, locale, setLocale, locales } = useI18n();
  const { adena, net, liveOnChain, initialSyncDone, loading, refresh } = useApp();

  const navItems: Array<{ id: PageTab; label: string }> = [
    { id: "overview", label: t.nav.overview },
    { id: "earn", label: t.nav.earn },
    { id: "markets", label: t.nav.markets },
    { id: "storage", label: t.nav.storagePool },
    { id: "portfolio", label: t.nav.portfolio },
    { id: "risk", label: t.nav.risk },
    { id: "docs", label: t.nav.docs },
  ];

  const wrongNet = adena.connected && adena.chainId && adena.chainId !== net.chainId;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-4 sm:px-6 sm:py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setTab("overview")}
            className="flex items-center gap-2 text-left sm:gap-2.5"
          >
            <BrandMark size={34} />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">AstroLend</span>
                <span className="hidden rounded-md bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8] sm:inline">
                  {net.prefix === "astrolend_v3" ? "v3" : net.prefix === "astrolend_v2" ? "v2" : "v1"}
                </span>
              </div>
              <div className="hidden whitespace-nowrap text-[11px] font-medium text-slate-500 xl:block">{t.nav.brandTagline}</div>
            </div>
          </button>

          <nav className="ml-2 hidden items-center gap-0.5 lg:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cx(
                  "whitespace-nowrap rounded-xl px-2.5 py-2 text-[13px] font-semibold transition xl:px-3 xl:text-sm",
                  tab === item.id
                    ? "bg-[#EFF6FF] text-[#0B63F6]"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-3">
          <div className="hidden whitespace-nowrap md:flex">
            <Badge tone={liveOnChain ? "ok" : initialSyncDone ? "info" : "muted"}>
              <ShieldCheck size={12} />
              {liveOnChain ? t.common.liveOnOnyx : initialSyncDone ? t.common.previewMode : t.common.syncing}
            </Badge>
          </div>

          <button
            type="button"
            onClick={() => void refresh()}
            title={t.common.refresh}
            className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:border-[#BFDBFE] hover:text-[#0B63F6] sm:p-2"
          >
            <RefreshCw size={15} className={loading ? "animate-spin text-[#0B63F6]" : ""} />
          </button>

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-1.5 py-1.5 sm:px-2">
            <Globe size={14} className="hidden text-slate-400 sm:block" />
            <select
              aria-label="Language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              {locales.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          {wrongNet ? (
            <button
              type="button"
              onClick={() => void adena.switchNetwork(net.chainId)}
              className="btn-danger px-3 py-2 text-xs"
            >
              {t.common.switchNetwork}
            </button>
          ) : adena.connected ? (
            <button
              type="button"
              onClick={adena.disconnect}
              className="btn-ghost px-3 py-2 text-xs"
              title={t.common.disconnect}
            >
              <Wallet size={14} className="text-[#0B63F6]" />
              <span className="num">{shortAddr(adena.address)}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void adena.connect()}
              disabled={adena.connecting}
              className="btn-primary shrink-0 whitespace-nowrap px-2.5 py-1.5 text-xs sm:px-3.5 sm:py-2 sm:text-sm"
            >
              <Wallet size={15} />
              {t.common.connectWallet}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Nav */}
      <div className="scrollbar-none flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-3 py-2 lg:hidden">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cx(
              "shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold",
              tab === item.id ? "bg-[#EFF6FF] text-[#0B63F6]" : "text-slate-600"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
    </header>
  );
}
