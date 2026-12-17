import {
  ArrowRight,
  Blocks,
  BookOpen,
  CheckCircle2,
  Coins,
  Flame,
  HardDrive,
  Layers,
  Shield,
  Sliders,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  borrowRateToAprBps,
  collateralValueInLoan,
  formatBpsPct,
  formatUnits,
  formatUsd8,
  projectedVaultApyBps,
  supplyAprBps,
  utilizationBps,
} from "@astrolend/sdk";
import { Badge, Card, StatTile, cx } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { OVERVIEW_VISUALS } from "../lib/i18n/overviewVisuals";
import { STORAGE_DOCS } from "../lib/i18n/storageDocsData";
import { buildRouteUrl, shouldInterceptClick, type DocsTab, type PageTab } from "../lib/router";
import { useApp } from "../lib/useProtocolData";

const SPOTLIGHT_IMAGES = [
  "/images/feature-vault.webp",
  "/images/feature-loop.webp",
  "/images/feature-security.webp",
  "/images/feature-storage-sweeper.webp",
] as const;

const PILLAR_ICONS = [HardDrive, Coins, Flame, Users] as const;

export function OverviewPage({
  onNavigate,
  onOpenMarket,
}: {
  onNavigate: (tab: PageTab, opts?: { docsTab?: DocsTab }) => void;
  onOpenMarket?: (marketId: string) => void;
}) {
  const { t, locale } = useI18n();
  const {
    net,
    markets,
    vault,
    pricesUsd8,
    initialSyncDone,
    storageVault,
    storagePool,
    stGnotAdapter,
    storageGrants,
  } = useApp();
  const vis = OVERVIEW_VISUALS[locale] ?? OVERVIEW_VISUALS.en;
  const stCopy = (STORAGE_DOCS[locale] ?? STORAGE_DOCS.en).home;

  const priceOf = (feed: string) => pricesUsd8[feed] ?? 100_000_000n;

  let totalTvlUsd8 = 0n;
  let totalBorrowUsd8 = 0n;
  const supplyApyByMkt: Record<string, number> = {};

  for (const m of markets) {
    const px = priceOf(m.loanFeedId);
    totalTvlUsd8 += collateralValueInLoan(m.totalSupplyAssets, px, 100_000_000n, m.loanDecimals, 8);
    totalBorrowUsd8 += collateralValueInLoan(m.totalBorrowAssets, px, 100_000_000n, m.loanDecimals, 8);
    const util = utilizationBps(m.totalSupplyAssets, m.totalBorrowAssets);
    const bApr = borrowRateToAprBps(m.borrowRatePerSecWad);
    supplyApyByMkt[m.marketId] = supplyAprBps(bApr, util, m.feeBps);
  }

  const vaultApy = vault
    ? projectedVaultApyBps(
        vault.allocations.map((a) => ({
          allocatedAssets: a.allocatedAssets,
          supplyAprBps: supplyApyByMkt[a.marketId] ?? 0,
        })),
        vault.totalAssets,
        vault.mgmtFeeBps,
        vault.perfFeeBps
      )
    : 0;

  const activeStorage = storageVault ?? storagePool;
  const storageTvlGnot = activeStorage?.totalGnotAssets ?? 0n;
  const storageBytesBacked = activeStorage
    ? activeStorage.totalLeasedGnot / (activeStorage.storagePriceUgnot || 100n)
    : 0n;
  const storageRentApr = activeStorage?.rentAprBps ?? 0;
  const storageCollectedAusd = activeStorage?.totalRentCollectedAusd ?? 0n;
  const gnotPriceUsd8 = pricesUsd8["GNOT/USD"] ?? 0n;
  const stGnotNav =
    stGnotAdapter?.discountedNavUsd8 && stGnotAdapter.discountedNavUsd8 > 0n
      ? stGnotAdapter.discountedNavUsd8
      : pricesUsd8["STGNOT/USD"] && pricesUsd8["STGNOT/USD"] > 0n
        ? pricesUsd8["STGNOT/USD"]
        : gnotPriceUsd8 > 0n
          ? (gnotPriceUsd8 * 97n) / 100n
          : 0n;
  const activeLeases = activeStorage?.activeLeaseCount ?? 0;
  const grantPrograms = storageGrants?.programs.length ?? 0;
  const prunedItems = activeStorage?.totalPrunedItems ?? 0n;
  const bountiesPaidAusd = activeStorage?.totalBountiesPaidAusd ?? 0n;

  return (
    <div className="space-y-14 pb-16">
      {/* 1. Hero Section with Framed 3-Layer Visual */}
      <section className="relative overflow-hidden rounded-3xl border border-[#DBEAFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-6 sm:p-10 lg:p-11">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#0B63F6]/10 blur-3xl" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.12fr_1fr] lg:gap-10">
          <div>
            <Badge tone="info">
              <Sparkles size={12} /> {t.overview.badge}
            </Badge>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1]">
              {t.overview.title}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.overview.subtitle}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={buildRouteUrl("earn")}
                onClick={(e) => {
                  if (!shouldInterceptClick(e)) return;
                  e.preventDefault();
                  onNavigate("earn");
                }}
                className="btn-primary px-6 py-3"
              >
                <TrendingUp size={17} /> {t.overview.ctaEarn}
                <ArrowRight size={16} />
              </a>
              <a
                href={buildRouteUrl("markets")}
                onClick={(e) => {
                  if (!shouldInterceptClick(e)) return;
                  e.preventDefault();
                  onNavigate("markets");
                }}
                className="btn-ghost px-5 py-3"
              >
                <Coins size={17} /> {t.overview.ctaBorrow}
              </a>
              <a
                href={buildRouteUrl("storage")}
                onClick={(e) => {
                  if (!shouldInterceptClick(e)) return;
                  e.preventDefault();
                  onNavigate("storage");
                }}
                className="btn-ghost px-4 py-3"
              >
                <HardDrive size={16} className="text-[#0B63F6]" /> {t.nav.storageShort}
              </a>
              <a
                href={buildRouteUrl("portfolio")}
                onClick={(e) => {
                  if (!shouldInterceptClick(e)) return;
                  e.preventDefault();
                  onNavigate("portfolio");
                }}
                className="btn-ghost px-4 py-3"
              >
                <Wallet size={16} className="text-[#0B63F6]" /> {vis.ctaPortfolio}
              </a>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {vis.heroTrustPills.map((pill) => (
                <span
                  key={pill}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DBEAFE] bg-white/90 px-3 py-1 text-xs font-semibold text-slate-700"
                >
                  <CheckCircle2 size={13} className="text-emerald-600" /> {pill}
                </span>
              ))}
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#BFDBFE] bg-white shadow-[0_20px_50px_-24px_rgba(11,99,246,0.28)]">
            <div className="aspect-video w-full overflow-hidden bg-[#F4F8FF]">
              <img
                src="/images/hero-3layer.webp"
                alt={vis.heroCaptionTitle}
                className="h-full w-full object-cover transition duration-500 hover:scale-[1.02]"
              />
            </div>
            <div className="border-t border-[#DBEAFE] bg-white/95 px-5 py-3.5 backdrop-blur-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label text-[#0B63F6]">{vis.heroCaptionTag}</span>
                <Badge tone="ok">{net.prefix.includes("beta") ? "Beta" : net.prefix === "astrolend_v3" ? "v3" : net.prefix === "astrolend_v2" ? "v2" : "v1"} · {net.chainId}</Badge>
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">{vis.heroCaptionTitle}</div>
              <div className="text-xs text-slate-500">{vis.heroCaptionSub}</div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Protocol KPI Row */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile tone="brand" label={t.overview.kpiTvl} value={!initialSyncDone && markets.length === 0 ? "—" : formatUsd8(totalTvlUsd8)} sub={t.overview.kpiTvlSub} />
        <StatTile tone="default" label={t.overview.kpiBorrowed} value={!initialSyncDone && markets.length === 0 ? "—" : formatUsd8(totalBorrowUsd8)} sub={t.overview.kpiBorrowedSub} />
        <StatTile tone="ok" label={t.overview.kpiVaultApy} value={!initialSyncDone && markets.length === 0 ? "—" : formatBpsPct(vaultApy)} sub={t.overview.kpiVaultApySub} />
        <StatTile tone="brand" label={t.overview.kpiMarkets} value={!initialSyncDone && markets.length === 0 ? "—" : String(markets.length)} sub={t.overview.kpiMarketsSub} />
      </section>

      {/* 2b. Gno Storage Pool & Liquid Storage Market Showcase */}
      <section className="space-y-7 rounded-3xl border border-[#BFDBFE] bg-linear-to-b from-[#F8FAFF] to-white p-6 sm:p-8 lg:p-10">
        <div className="grid items-center gap-7 lg:grid-cols-[1.08fr_1fr] lg:gap-9">
          <div>
            <Badge tone="info">
              <HardDrive size={12} /> {stCopy.badge}
            </Badge>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {stCopy.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">{stCopy.subtitle}</p>

            <div className="mt-4 rounded-2xl border border-[#DBEAFE] bg-white/90 p-4">
              <div className="label text-[#0B63F6]">{stCopy.problemLabel}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">{stCopy.problemDesc}</p>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href={buildRouteUrl("storage")}
                onClick={(e) => {
                  if (!shouldInterceptClick(e)) return;
                  e.preventDefault();
                  onNavigate("storage");
                }}
                className="btn-primary px-5 py-2.5 text-sm"
              >
                <HardDrive size={15} /> {stCopy.ctaOpenMarket} <ArrowRight size={15} />
              </a>
              <a
                href={buildRouteUrl("docs", { docsTab: "storage" })}
                onClick={(e) => {
                  if (!shouldInterceptClick(e)) return;
                  e.preventDefault();
                  onNavigate("docs", { docsTab: "storage" });
                }}
                className="btn-ghost px-4 py-2.5 text-sm"
              >
                <BookOpen size={15} /> {stCopy.ctaReadDocs}
              </a>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border border-[#BFDBFE] bg-white shadow-[0_20px_50px_-24px_rgba(11,99,246,0.24)]">
            <div className="aspect-video w-full overflow-hidden bg-[#F4F8FF]">
              <img
                src="/images/feature-storage-market.webp"
                alt={stCopy.visualAlt}
                loading="lazy"
                className="h-full w-full object-cover transition duration-500 hover:scale-[1.02]"
              />
            </div>
            <div className="border-t border-[#DBEAFE] bg-white/95 px-5 py-3.5 backdrop-blur-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="label text-[#0B63F6]">{stCopy.visualTag}</span>
                <Badge tone="ok">
                  {activeStorage ? `${activeLeases} leases · ${formatBpsPct(storageRentApr)}` : "GnoVM · 4 Layers"}
                </Badge>
              </div>
              <div className="mt-1 text-sm font-bold text-slate-900">{stCopy.visualTitle}</div>
              <div className="text-xs text-slate-500">{stCopy.visualSub}</div>
            </div>
          </div>
        </div>

        {/* Live Storage Market KPI Strip */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#DBEAFE] bg-white p-4">
            <div className="label">{stCopy.kpiLiquidityLabel}</div>
            <div className="num mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
              {activeStorage ? `${formatUnits(storageTvlGnot, 6, 2)} GNOT` : "—"}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {activeStorage ? `${storageBytesBacked.toLocaleString()} bytes` : stCopy.kpiLiquiditySub}
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-white p-4">
            <div className="label">{stCopy.kpiAprLabel}</div>
            <div className="num mt-1 text-2xl font-extrabold tracking-tight text-emerald-600">
              {activeStorage ? formatBpsPct(storageRentApr) : "—"}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {activeStorage ? `${formatUnits(storageCollectedAusd, 6, 2)} aUSD` : stCopy.kpiAprSub}
            </div>
          </div>

          <div className="rounded-2xl border border-[#DBEAFE] bg-white p-4">
            <div className="label">{stCopy.kpiStgnotLabel}</div>
            <div className="num mt-1 text-2xl font-extrabold tracking-tight text-[#0B63F6]">
              {stGnotNav > 0n ? formatUsd8(stGnotNav, 4) : "—"}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {activeLeases} leases · {grantPrograms} DAO grants
            </div>
          </div>

          <div className="rounded-2xl border border-[#DBEAFE] bg-white p-4">
            <div className="label">{stCopy.kpiPrunedLabel}</div>
            <div className="num mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
              {activeStorage ? prunedItems.toString() : "—"}
            </div>
            <div className="mt-0.5 text-xs text-slate-500">
              {activeStorage ? `${formatUnits(bountiesPaidAusd, 6, 2)} aUSD bounties` : stCopy.kpiPrunedSub}
            </div>
          </div>
        </div>

        {/* 3-Step Workflow Row */}
        <div className="space-y-3">
          <div className="text-sm font-bold uppercase tracking-wider text-slate-700">{stCopy.flowTitle}</div>
          <div className="grid gap-4 md:grid-cols-3">
            {stCopy.steps.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-[#DBEAFE] bg-white p-4.5 transition hover:border-[#93C5FD]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="num grid h-7 w-7 place-items-center rounded-full bg-[#0B63F6] text-xs font-bold text-white">
                    {item.step}
                  </span>
                  <span className="rounded-md bg-[#F4F8FF] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                    {item.role}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-extrabold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 4 Modular Storage Market Pillars */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stCopy.pillars.map((pillar, idx) => {
            const Icon = PILLAR_ICONS[idx] ?? HardDrive;
            return (
              <div
                key={pillar.title}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4.5 transition hover:border-[#93C5FD]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#0B63F6]">
                      <Icon size={16} />
                    </span>
                    <span className="rounded-md bg-[#F4F8FF] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                      {pillar.badge}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-extrabold text-slate-900">{pillar.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{pillar.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Alternating Visual Feature Spotlights */}
      <section className="space-y-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{vis.spotlightsTitle}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{vis.spotlightsSubtitle}</p>
        </div>

        <div className="space-y-6">
          {vis.spotlights.map((spot, idx) => {
            const imgRight = idx % 2 === 1;
            const imgSrc = SPOTLIGHT_IMAGES[idx];
            return (
              <div
                key={spot.title}
                className="grid items-center gap-6 overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-[0_12px_36px_-22px_rgba(11,99,246,0.18)] sm:p-7 lg:grid-cols-2 lg:gap-10"
              >
                <div className={cx("overflow-hidden rounded-2xl border border-[#DBEAFE] bg-[#F4F8FF]", imgRight && "lg:order-2")}>
                  <div className="aspect-video w-full overflow-hidden">
                    <img
                      src={imgSrc}
                      alt={spot.imageAlt}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]"
                    />
                  </div>
                </div>

                <div className={cx("space-y-4", imgRight && "lg:order-1")}>
                  <Badge tone="info">{spot.badge}</Badge>
                  <h3 className="text-2xl font-extrabold tracking-tight text-slate-900">{spot.title}</h3>
                  <p className="text-sm leading-relaxed text-slate-600">{spot.desc}</p>
                  <ul className="space-y-2.5 pt-1">
                    {spot.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2">
                    <a
                      href={buildRouteUrl(spot.targetTab)}
                      onClick={(e) => {
                        if (!shouldInterceptClick(e)) return;
                        e.preventDefault();
                        onNavigate(spot.targetTab);
                      }}
                      className="btn-ghost px-5 py-2.5 text-sm"
                    >
                      {spot.cta} <ArrowRight size={15} />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Featured Launch Markets */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{t.overview.featuredTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{t.overview.featuredSubtitle}</p>
          </div>
          <a
            href={buildRouteUrl("markets")}
            onClick={(e) => {
              if (!shouldInterceptClick(e)) return;
              e.preventDefault();
              onNavigate("markets");
            }}
            className="btn-ghost text-xs"
          >
            {t.overview.ctaBorrow} <ArrowRight size={14} />
          </a>
        </div>
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F8FAFF] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">{t.markets.pair}</th>
                  <th className="px-5 py-3.5">{t.markets.lltv}</th>
                  <th className="px-5 py-3.5">{t.markets.totalSupply}</th>
                  <th className="px-5 py-3.5">{t.markets.utilization}</th>
                  <th className="px-5 py-3.5">{t.markets.supplyApr}</th>
                  <th className="px-5 py-3.5">{t.markets.borrowApr}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {markets
                  .filter((m) => !(m.supplyPaused && m.borrowPaused && m.totalSupplyAssets === 0n && m.totalBorrowAssets === 0n))
                  .map((m) => {
                  const util = utilizationBps(m.totalSupplyAssets, m.totalBorrowAssets);
                  const bApr = borrowRateToAprBps(m.borrowRatePerSecWad);
                  const sApr = supplyAprBps(bApr, util, m.feeBps);
                  const px = priceOf(m.loanFeedId);
                  const supUsd = collateralValueInLoan(m.totalSupplyAssets, px, 100_000_000n, m.loanDecimals, 8);
                  const isAstroLock = m.collAsset === "allp" || m.collAsset === "allp_v2";
                  const isStGnot = m.collAsset === "stgnot";
                  return (
                    <tr
                      key={m.marketId}
                      onClick={() => (onOpenMarket ? onOpenMarket(m.marketId) : onNavigate("markets"))}
                      className="cursor-pointer transition hover:bg-[#F4F8FF]/80"
                    >
                      <td className="px-5 py-4 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>
                            {m.collAsset.toUpperCase()} / {m.loanAsset.toUpperCase()}
                          </span>
                          {m.collKind === 2 && (
                            <Badge tone={isAstroLock || isStGnot ? "ok" : "info"}>
                              {isStGnot
                                ? "stGNOT Storage"
                                : isAstroLock
                                ? t.markets.selfRepayBadge
                                : t.markets.perpBadge}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="num px-5 py-4">{(m.lltvBps / 100).toFixed(0)}%</td>
                      <td className="num px-5 py-4">{formatUsd8(supUsd)}</td>
                      <td className="num px-5 py-4">{formatBpsPct(util, 1)}</td>
                      <td className="num px-5 py-4 font-semibold text-emerald-600">{formatBpsPct(sApr)}</td>
                      <td className="num px-5 py-4 text-[#1D4ED8]">{formatBpsPct(bApr)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 5. 3-Layer Architecture Detail */}
      <section className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t.overview.archTitle}</h2>
          <p className="mt-1 text-sm text-slate-600">{t.overview.archSubtitle}</p>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          <Card>
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#EFF6FF] text-[#0B63F6]">
              <Blocks size={20} />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">{t.overview.layer1Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.overview.layer1Desc}</p>
          </Card>
          <Card>
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#EFF6FF] text-[#0B63F6]">
              <Sliders size={20} />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">{t.overview.layer2Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.overview.layer2Desc}</p>
          </Card>
          <Card>
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#EFF6FF] text-[#0B63F6]">
              <Layers size={20} />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">{t.overview.layer3Title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.overview.layer3Desc}</p>
          </Card>
        </div>
      </section>

      {/* 6. Ecosystem Flywheel */}
      <section className="card p-6 sm:p-8">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t.overview.flywheelTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{t.overview.flywheelSubtitle}</p>
          </div>
          <Badge tone="info">GnoVM Composable Stack</Badge>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {t.overview.flywheelNodes.map((node, i) => (
            <div key={node.name} className="rounded-2xl border border-[#DBEAFE] bg-[#F4F8FF]/70 p-4">
              <div className="flex items-center justify-between">
                <span className="num grid h-6 w-6 place-items-center rounded-full bg-[#0B63F6] text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span className="text-[11px] font-semibold text-[#1D4ED8]">{node.role}</span>
              </div>
              <div className="mt-3 font-bold text-slate-900">{node.name}</div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{node.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Security Guarantees & Final CTA Banner */}
      <section className="grid gap-4 md:grid-cols-3">
        {t.overview.guarantees.map((g) => (
          <div key={g.title} className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5">
            <Shield size={20} className="mt-0.5 shrink-0 text-[#0B63F6]" />
            <div>
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                {g.title}
                <CheckCircle2 size={14} className="text-emerald-600" />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{g.desc}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="rounded-3xl border border-[#BFDBFE] bg-linear-to-r from-[#0B63F6] to-[#1D4ED8] p-7 text-white shadow-[0_20px_50px_-20px_rgba(11,99,246,0.5)] sm:p-9">
        <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{vis.bottomCtaTitle}</h2>
            <p className="mt-2 text-sm leading-relaxed text-blue-100">{vis.bottomCtaSubtitle}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={buildRouteUrl("portfolio")}
              onClick={(e) => {
                if (!shouldInterceptClick(e)) return;
                e.preventDefault();
                onNavigate("portfolio");
              }}
              className="btn border border-white bg-white px-5 py-3 text-sm font-bold text-[#0B63F6] shadow-md hover:bg-blue-50"
            >
              <Wallet size={16} /> {vis.bottomCtaPortfolio}
            </a>
            <a
              href={buildRouteUrl("docs")}
              onClick={(e) => {
                if (!shouldInterceptClick(e)) return;
                e.preventDefault();
                onNavigate("docs");
              }}
              className="btn border border-white/75 bg-blue-950/35 px-5 py-3 text-sm font-semibold text-white backdrop-blur-xs hover:bg-blue-950/55"
            >
              <BookOpen size={16} /> {vis.bottomCtaDocs}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
