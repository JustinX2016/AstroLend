import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Compass,
  Globe,
  HardDrive,
  Menu,
  RefreshCw,
  ShieldCheck,
  X,
  Wallet,
} from "lucide-react";
import { BrandMark } from "./BrandMark";
import { cx, shortAddr } from "./ui";
import { useI18n, type Locale } from "../lib/i18n";
import { USER_GUIDES } from "../lib/i18n/userGuidesData";
import { buildRouteUrl, shouldInterceptClick, type DocsTab, type PageTab } from "../lib/router";
import { useApp } from "../lib/useProtocolData";

export type { PageTab, DocsTab };

interface HeaderProps {
  tab: PageTab;
  docsTab?: DocsTab;
  onNavigate: (tab: PageTab, opts?: { docsTab?: DocsTab }) => void;
}

export function Header({ tab, docsTab, onNavigate }: HeaderProps) {
  const { t, locale, setLocale, locales } = useI18n();
  const guidesCopy = USER_GUIDES[locale] ?? USER_GUIDES.en;
  const { networkId, setNetworkId, adena, net, liveOnChain, initialSyncDone, loading, refresh } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMoreOpen(false);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const wrongNet = adena.connected && adena.chainId && adena.chainId !== net.chainId;
  const versionTag = net.prefix.includes("beta")
    ? "Beta"
    : net.prefix === "astrolend_v3"
    ? "v3"
    : net.prefix === "astrolend_v2"
    ? "v2"
    : "v1";

  const go = (targetTab: PageTab, opts?: { docsTab?: DocsTab }) => {
    setMoreOpen(false);
    setMobileOpen(false);
    onNavigate(targetTab, opts);
  };

  const primaryItems: Array<{ id: PageTab; label: string; icon?: typeof HardDrive }> = [
    { id: "earn", label: t.nav.earn },
    { id: "markets", label: t.nav.markets },
    { id: "storage", label: t.nav.storageShort, icon: HardDrive },
    { id: "portfolio", label: t.nav.portfolio },
  ];

  const isMoreActive = tab === "risk" || tab === "docs";

  const statusDotClass = liveOnChain
    ? "bg-emerald-500"
    : initialSyncDone
    ? "bg-[#0B63F6]"
    : "bg-slate-400";

  const activeNetworkLiveLabel =
    net.id === "mainnet" ? t.common.liveOnOnyx : "Live on Onyx-1";

  const statusTitle = liveOnChain
    ? `${activeNetworkLiveLabel} · ${t.common.refresh}`
    : initialSyncDone
    ? `${t.common.previewMode} · ${t.common.refresh}`
    : t.common.syncing;

  const switchNetworkLabel = t.common.switchNetwork.replace(/onyx-1|gnoland-1/gi, net.chainId);

  const mobileLinks: Array<{ key: string; tab: PageTab; docsTab?: DocsTab; label: string }> = [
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
    <header className="sticky top-0 z-40 border-b border-slate-200/90 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
        {/* Left: Compact Brand + Desktop Pill Navigation */}
        <div className="flex items-center gap-4 lg:gap-6">
          <a
            href={buildRouteUrl("overview")}
            onClick={(e) => {
              if (!shouldInterceptClick(e)) return;
              e.preventDefault();
              go("overview");
            }}
            className="flex items-center gap-2 text-left"
          >
            <BrandMark size={30} />
            <span className="text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">AstroLend</span>
            <span className="hidden rounded-md bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8] sm:inline">
              {versionTag}
            </span>
          </a>

          {/* Center Pill Bar: 4 primary routes + More dropdown */}
          <nav className="hidden items-center gap-0.5 rounded-full border border-slate-200/85 bg-slate-50/90 p-1 lg:flex">
            {primaryItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <a
                  key={item.id}
                  href={buildRouteUrl(item.id)}
                  onClick={(e) => {
                    if (!shouldInterceptClick(e)) return;
                    e.preventDefault();
                    go(item.id);
                  }}
                  className={cx(
                    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition",
                    active
                      ? "bg-white text-[#0B63F6] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  )}
                >
                  {Icon && <Icon size={13} />}
                  {item.label}
                </a>
              );
            })}

            <div className="relative" ref={moreRef}>
              <button
                type="button"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
                className={cx(
                  "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition",
                  isMoreActive || moreOpen
                    ? "bg-white text-[#0B63F6] shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <span>{t.nav.more}</span>
                <ChevronDown size={13} className={cx("transition-transform", moreOpen && "rotate-180")} />
              </button>

              {moreOpen && (
                <div className="fade-up absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-900/8">
                  <a
                    href={buildRouteUrl("risk")}
                    onClick={(e) => {
                      if (!shouldInterceptClick(e)) return;
                      e.preventDefault();
                      go("risk");
                    }}
                    className={cx(
                      "flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition",
                      tab === "risk" ? "bg-[#EFF6FF] text-[#0B63F6]" : "hover:bg-slate-50"
                    )}
                  >
                    <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{t.nav.risk}</div>
                      <div className="text-[11px] leading-snug text-slate-500">{t.nav.riskDesc}</div>
                    </div>
                  </a>

                  <a
                    href={buildRouteUrl("docs", { docsTab: "guides" })}
                    onClick={(e) => {
                      if (!shouldInterceptClick(e)) return;
                      e.preventDefault();
                      go("docs", { docsTab: "guides" });
                    }}
                    className={cx(
                      "mt-1 flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition",
                      tab === "docs" && docsTab === "guides" ? "bg-[#EFF6FF] text-[#0B63F6]" : "hover:bg-slate-50"
                    )}
                  >
                    <Compass size={16} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{guidesCopy.tabLabel}</div>
                      <div className="text-[11px] leading-snug text-slate-500">{guidesCopy.navDesc}</div>
                    </div>
                  </a>

                  <a
                    href={buildRouteUrl("docs", { docsTab: "overview" })}
                    onClick={(e) => {
                      if (!shouldInterceptClick(e)) return;
                      e.preventDefault();
                      go("docs", { docsTab: "overview" });
                    }}
                    className={cx(
                      "mt-1 flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition",
                      tab === "docs" && docsTab !== "storage" && docsTab !== "guides"
                        ? "bg-[#EFF6FF] text-[#0B63F6]"
                        : "hover:bg-slate-50"
                    )}
                  >
                    <BookOpen size={16} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{t.nav.docs}</div>
                      <div className="text-[11px] leading-snug text-slate-500">{t.nav.docsDesc}</div>
                    </div>
                  </a>

                  <a
                    href={buildRouteUrl("docs", { docsTab: "storage" })}
                    onClick={(e) => {
                      if (!shouldInterceptClick(e)) return;
                      e.preventDefault();
                      go("docs", { docsTab: "storage" });
                    }}
                    className={cx(
                      "mt-1 flex items-start gap-2.5 rounded-xl px-3 py-2.5 transition",
                      tab === "docs" && docsTab === "storage" ? "bg-[#EFF6FF] text-[#0B63F6]" : "hover:bg-slate-50"
                    )}
                  >
                    <HardDrive size={16} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                    <div>
                      <div className="text-xs font-bold text-slate-900">{t.nav.storageDocs}</div>
                      <div className="text-[11px] leading-snug text-slate-500">{t.nav.storageDocsDesc}</div>
                    </div>
                  </a>
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* Right: Network Switcher+Status+Refresh, Language, Wallet, Mobile Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          <div
            title={statusTitle}
            className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-[#BFDBFE] sm:inline-flex"
          >
            <span className={cx("h-2 w-2 shrink-0 rounded-full", statusDotClass)} />
            <select
              aria-label="Network"
              value={networkId === "local" ? "mainnet" : networkId}
              onChange={(e) => setNetworkId(e.target.value as "mainnet" | "onyx")}
              className="num bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="mainnet">gnoland-1 (Mainnet)</option>
              <option value="onyx">onyx-1 (Testnet)</option>
            </select>
            <button
              type="button"
              aria-label={t.common.refresh}
              onClick={() => void refresh()}
              className="rounded-full p-0.5 text-slate-400 transition hover:text-[#0B63F6]"
            >
              <RefreshCw size={12} className={cx(loading && "animate-spin text-[#0B63F6]")} />
            </button>
          </div>

          <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1.5">
            <Globe size={13} className="hidden text-slate-400 sm:block" />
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
              className="btn-danger px-3 py-1.5 text-xs"
            >
              {switchNetworkLabel}
            </button>
          ) : adena.connected ? (
            <button
              type="button"
              onClick={adena.disconnect}
              className="btn-ghost px-3 py-1.5 text-xs"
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
              className="btn-primary shrink-0 whitespace-nowrap px-3 py-1.5 text-xs sm:px-3.5"
            >
              <Wallet size={14} />
              {t.common.connectWallet}
            </button>
          )}

          <button
            type="button"
            aria-label="Toggle Menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 hover:border-[#BFDBFE] hover:text-[#0B63F6] lg:hidden"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Mobile Collapsible Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="grid grid-cols-2 gap-1.5">
            {mobileLinks.map((item) => {
              const active =
                item.tab === "docs"
                  ? tab === "docs" && (docsTab ?? "overview") === (item.docsTab ?? "overview")
                  : tab === item.tab;
              return (
                <a
                  key={item.key}
                  href={buildRouteUrl(item.tab, { docsTab: item.docsTab })}
                  onClick={(e) => {
                    if (!shouldInterceptClick(e)) return;
                    e.preventDefault();
                    go(item.tab, { docsTab: item.docsTab });
                  }}
                  className={cx(
                    "rounded-xl px-3 py-2 text-xs font-semibold transition",
                    active ? "bg-[#EFF6FF] text-[#0B63F6]" : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className={cx("h-2 w-2 rounded-full", statusDotClass)} />
              <select
                aria-label="Mobile Network"
                value={networkId === "local" ? "mainnet" : networkId}
                onChange={(e) => setNetworkId(e.target.value as "mainnet" | "onyx")}
                className="num bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
              >
                <option value="mainnet">gnoland-1 (Mainnet)</option>
                <option value="onyx">onyx-1 (Testnet)</option>
              </select>
              <span className="hidden xs:inline">· {liveOnChain ? activeNetworkLiveLabel : t.common.previewMode}</span>
            </span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-1 font-semibold text-[#0B63F6]"
            >
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> {t.common.refresh}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
