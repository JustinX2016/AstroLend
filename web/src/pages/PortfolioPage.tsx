import { useCallback, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  Eye,
  HardDrive,
  HelpCircle,
  Layers,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  Zap,
} from "lucide-react";
import {
  formatBpsPct,
  formatUnits,
  formatUsd8,
  isGnoAddress,
  isLeverageSupportedMarket,
} from "@astrolend/sdk";
import { ProductGuideModal } from "../components/ProductGuides";
import { Badge, Card, StatTile, shortAddr } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { DAPP_METRICS_COPY } from "../lib/i18n/dappMetricsCopy";
import { USER_GUIDES } from "../lib/i18n/userGuidesData";
import { useApp } from "../lib/useProtocolData";
import { useUserMetrics } from "../lib/useUserMetrics";
import type { ActionTab } from "./MarketsPage";

export function PortfolioPage({
  onOpenMarket,
  onOpenEarn,
  onOpenStorage,
  onOpenGuides,
}: {
  onOpenMarket: (marketId: string, tab?: ActionTab) => void;
  onOpenEarn: () => void;
  onOpenStorage?: () => void;
  onOpenGuides?: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = DAPP_METRICS_COPY[locale] ?? DAPP_METRICS_COPY.en;
  const guideCopy = USER_GUIDES[locale] ?? USER_GUIDES.en;
  const {
    net,
    client,
    adena,
    positions,
    balances,
    stGnotPendingYield,
    watchAddr,
    setWatchAddr,
    txHistory,
    clearTxHistory,
    requestTx,
    routerActive,
  } = useApp();
  const metrics = useUserMetrics();

  const [watchInput, setWatchInput] = useState(watchAddr ?? "");
  const [watchErr, setWatchErr] = useState<string | null>(null);
  const [watchLoading, setWatchLoading] = useState(false);
  const [showZeroBalances, setShowZeroBalances] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const loadWatchAddress = useCallback(
    async (addr: string) => {
      const clean = addr.trim();
      if (!isGnoAddress(clean)) {
        setWatchErr(t.portfolio.invalidAddr);
        return;
      }
      setWatchErr(null);
      setWatchLoading(true);
      try {
        await setWatchAddr(clean);
        setWatchInput(clean);
      } catch (e) {
        setWatchErr((e as Error).message);
      } finally {
        setWatchLoading(false);
      }
    },
    [setWatchAddr, t.portfolio.invalidAddr]
  );

  const { effectiveAddr, priceOf, toUsd8, ausdPx } = metrics;
  const activeBalances = balances;

  const walletTiles = [
    { symbol: "GNOT", amount: activeBalances.ugnot, decimals: 6, usd8: toUsd8(activeBalances.ugnot, 6, priceOf("GNOT/USD")) },
    { symbol: "stGNOT", amount: activeBalances.stgnot ?? 0n, decimals: 9, usd8: toUsd8(activeBalances.stgnot ?? 0n, 9, metrics.stGnotPriceUsd8) },
    { symbol: "aUSD", amount: activeBalances.ausd, decimals: 6, usd8: toUsd8(activeBalances.ausd, 6, ausdPx) },
    { symbol: "alAUSD", amount: activeBalances.alAusd, decimals: 9, usd8: metrics.vaultUnderlyingUsd8 },
    { symbol: "wETH", amount: activeBalances.weth, decimals: 8, usd8: toUsd8(activeBalances.weth, 8, priceOf("ETH/USD")) },
    { symbol: "sALP", amount: activeBalances.salp, decimals: 6, usd8: toUsd8(activeBalances.salp, 6, priceOf("SALP/USD")) },
    { symbol: "ALP", amount: activeBalances.alp, decimals: 6, usd8: toUsd8(activeBalances.alp, 6, priceOf("ALP/USD")) },
    { symbol: "ALLP", amount: activeBalances.allp, decimals: 6, usd8: toUsd8(activeBalances.allp, 6, priceOf("ALLP/USD")) },
  ];
  const nonZeroWalletCount = walletTiles.filter((w) => w.amount > 0n).length;
  const visibleWalletTiles = showZeroBalances ? walletTiles : walletTiles.filter((w) => w.amount > 0n);

  const hasStorageEarning =
    metrics.storageStakedGnot > 0n || activeBalances.stgnot > 0n || metrics.claimableYieldAusd > 0n;
  const hasAnyEarningRow =
    activeBalances.alAusd > 0n || metrics.directSupplyRows.length > 0 || hasStorageEarning;
  const netWorthDisplay = metrics.netWorthUsd8 > 0n ? formatUsd8(metrics.netWorthUsd8) : "$0.00";
  const hasPos = Object.keys(positions).length > 0;

  return (
    <div className="space-y-8 pb-16">
      {/* Header & Watch Mode Bar */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={watchAddr ? "warn" : "info"}>
              {watchAddr ? (
                <>
                  <Eye size={12} /> {t.portfolio.watchModeBadge}: {shortAddr(watchAddr)}
                </>
              ) : (
                <>
                  <ShieldCheck size={12} /> {net.chainId}
                </>
              )}
            </Badge>
            {effectiveAddr && !watchAddr && (
              <Badge tone="ok">
                <Wallet size={12} /> {shortAddr(effectiveAddr)}
              </Badge>
            )}
          </div>
          <h1 className="mt-3 text-3xl font-extrabold text-slate-900">{t.portfolio.title}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{t.portfolio.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5">
            <input
              type="text"
              value={watchInput}
              onChange={(e) => {
                setWatchInput(e.target.value);
                setWatchErr(null);
              }}
              placeholder={t.portfolio.watchInputPlaceholder}
              className="w-52 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none sm:w-64"
            />
            <button
              type="button"
              disabled={watchLoading || !watchInput.trim()}
              onClick={() => void loadWatchAddress(watchInput)}
              className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-semibold text-[#0B63F6] transition hover:bg-[#DBEAFE] disabled:opacity-50"
            >
              {t.portfolio.watchBtn}
            </button>
          </div>

          {watchAddr ? (
            <button
              type="button"
              onClick={() => {
                setWatchErr(null);
                void setWatchAddr(null);
              }}
              className="btn-ghost px-3 py-2 text-xs"
            >
              {t.portfolio.exitWatchBtn}
            </button>
          ) : (
            <button
              type="button"
              disabled={watchLoading}
              onClick={() => void loadWatchAddress(net.namespace)}
              className="btn-ghost px-3 py-2 text-xs"
            >
              <Eye size={14} className="text-[#0B63F6]" /> {t.portfolio.previewDemoBtn}
            </button>
          )}
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="btn-ghost px-3 py-2 text-xs"
          >
            <HelpCircle size={14} className="text-[#0B63F6]" /> {guideCopy.guideBtnLabel}
          </button>
        </div>
      </div>

      {watchErr && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <AlertTriangle size={15} /> {watchErr}
        </div>
      )}

      {!effectiveAddr && (
        <Card className="border-[#BFDBFE] bg-[#F4F8FF]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-sm text-[#1E3A8A]">
              <Wallet size={18} className="shrink-0 text-[#0B63F6]" />
              <span>{t.portfolio.connectPrompt}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void adena.connect()} className="btn-primary text-xs">
                <Wallet size={14} /> {t.common.connectWallet}
              </button>
              <button
                type="button"
                onClick={() => void loadWatchAddress(net.namespace)}
                className="btn-ghost text-xs"
              >
                <Eye size={14} className="text-[#0B63F6]" /> {t.portfolio.previewDemoBtn}
              </button>
            </div>
          </div>
        </Card>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          tone="brand"
          label={t.portfolio.kpiNetWorth}
          highlight={`Net APY ${formatBpsPct(metrics.netPortfolioApyBps)}`}
          value={netWorthDisplay}
          sub={hasPos || metrics.totalEarningUsd8 > 0n ? `${t.portfolio.netPortfolioApy}: ${formatBpsPct(metrics.netPortfolioApyBps)}` : undefined}
        />
        <StatTile
          tone="ok"
          label={copy.earningValue}
          highlight={metrics.totalEstAnnualYieldUsd8 > 0n ? `+${formatUsd8(metrics.totalEstAnnualYieldUsd8)} ${copy.perYear}` : undefined}
          value={formatUsd8(metrics.totalEarningUsd8)}
          sub={
            metrics.claimableYieldAusd > 0n
              ? `${copy.claimableYield}: +${formatUnits(metrics.claimableYieldAusd, 6, 4)} aUSD`
              : metrics.totalEstAnnualYieldUsd8 > 0n
                ? `~${formatUsd8(metrics.totalEstAnnualYieldUsd8 / 12n)} ${copy.perMonth}`
                : t.portfolio.kpiTotalSupplied
          }
        />
        <StatTile
          tone={metrics.totalDebtUsd8 > 0n ? "danger" : "default"}
          label={t.portfolio.kpiTotalDebt}
          highlight={metrics.annualBorrowCostUsd8 > 0n ? `-${formatUsd8(metrics.annualBorrowCostUsd8)} ${copy.perYear}` : undefined}
          value={formatUsd8(metrics.totalDebtUsd8)}
          sub={
            metrics.totalDebtUsd8 > 0n
              ? `${metrics.activeDebtCount} active position(s)`
              : copy.debtFree
          }
        />
        <StatTile
          tone={
            !Number.isFinite(metrics.lowestHf) || metrics.lowestHf >= 1.35
              ? "ok"
              : metrics.lowestHf >= 1.05
                ? "warn"
                : "danger"
          }
          label={t.portfolio.kpiLowestHf}
          value={Number.isFinite(metrics.lowestHf) ? metrics.lowestHf.toFixed(2) : "∞"}
          sub={
            !Number.isFinite(metrics.lowestHf) || metrics.lowestHf >= 1.35
              ? t.common.healthy
              : metrics.lowestHf >= 1.05
                ? t.common.caution
                : t.common.danger
          }
        />
      </div>

      {/* Active Collateral & Leveraged Positions */}
      <Card>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Zap size={18} className="text-[#0B63F6]" />
            <h2 className="text-lg font-bold text-slate-900">{t.portfolio.borrowPositionsTitle}</h2>
          </div>
          <Badge tone={metrics.activeDebtCount > 0 ? "danger" : "info"}>{metrics.borrowRows.length}</Badge>
        </div>

        {metrics.borrowRows.length === 0 ? (
          <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-xs text-slate-500">
            {t.portfolio.borrowPositionsEmpty}
          </p>
        ) : (
          <div className="mt-5 space-y-4">
            {metrics.borrowRows.map((row) => {
              const m = row.market;
              const hfTone =
                row.pos.borrowShares === 0n || row.hfNum >= 1.35
                  ? "ok"
                  : !Number.isFinite(row.hfNum)
                    ? "muted"
                    : row.hfNum >= 1.05
                      ? "warn"
                      : "danger";
              return (
                <div
                  key={m.marketId}
                  className="rounded-2xl border border-slate-200 bg-[#F8FAFF]/70 p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-slate-900">
                        {m.collAsset.toUpperCase()} / {m.loanAsset.toUpperCase()}
                      </span>
                      <Badge tone="muted">LLTV {(m.lltvBps / 100).toFixed(0)}%</Badge>
                      {m.collKind === 2 && <Badge tone="info">AstroPerp LP</Badge>}
                      {m.loanAsset === "ausd" && !isLeverageSupportedMarket(m) && (
                        <Badge tone="info">
                          {m.collAsset.toLowerCase().startsWith("stgnot") ? "Self-Repaying stGNOT" : "Self-Repaying LP"}
                        </Badge>
                      )}
                      {row.estLev && row.estLev > 1.05 && (
                        <Badge tone="info">{row.estLev.toFixed(2)}x</Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-500">{t.markets.healthFactor}:</span>
                      <Badge tone={hfTone}>
                        <span className="num font-bold">
                          {row.pos.borrowShares === 0n
                            ? "∞"
                            : Number.isFinite(row.hfNum)
                              ? row.hfNum.toFixed(2)
                              : "—"}
                        </span>
                      </Badge>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-4">
                    <div>
                      <div className="label">{t.portfolio.collateralCol}</div>
                      <div className="num mt-1 text-base font-bold text-slate-900">
                        {formatUnits(row.pos.collateral, m.collDecimals, 4)} {m.collAsset.toUpperCase()}
                      </div>
                      <div className="num text-xs text-slate-500">{formatUsd8(row.collUsd8)}</div>
                    </div>

                    <div>
                      <div className="label">{t.portfolio.debtCol}</div>
                      <div className={`num mt-1 text-lg font-extrabold ${row.debtAssets > 0n ? "text-rose-700" : "text-slate-900"}`}>
                        {formatUnits(row.debtAssets, m.loanDecimals, 2)} {m.loanAsset.toUpperCase()}
                      </div>
                      <div className="num text-xs font-medium text-rose-600">
                        {formatUsd8(row.debtUsd8)} · {formatBpsPct(row.borrowAprBps)} APR
                        {row.estAnnualCostUsd8 > 0n ? ` · -${formatUsd8(row.estAnnualCostUsd8)} ${copy.perYear}` : ""}
                      </div>
                    </div>

                    <div>
                      <div className="label">{t.portfolio.liqBufferCol}</div>
                      <div className="num mt-1 text-base font-bold text-slate-900">
                        {row.liqPxUsd8 > 0n ? formatUsd8(row.liqPxUsd8, 4) : "—"}
                      </div>
                      <div className="num text-xs text-slate-500">
                        {row.collPx > 0n ? `${t.markets.oraclePriceTag}: ${formatUsd8(row.collPx, 4)}` : ""}
                        {row.bufferPct !== null ? ` (${row.bufferPct >= 0 ? "+" : ""}${row.bufferPct.toFixed(1)}%)` : ""}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      {row.pos.borrowShares > 0n && m.collAsset === "stgnot" && stGnotPendingYield > 0n && !watchAddr && (
                        <button
                          type="button"
                          onClick={() =>
                            requestTx({
                              title: t.storagePool.suite.harvestStgnotBtn,
                              summary: [
                                { label: t.portfolio.collateralCol, value: `${m.collAsset.toUpperCase()} -> ${m.loanAsset.toUpperCase()}` },
                                { label: t.storagePool.suite.stGnotPendingBorrowYield, value: `${formatUnits(stGnotPendingYield, 6, 4)} aUSD` },
                              ],
                              build: (caller) => client.buildStGnotHarvestRepayTx({ caller, marketId: m.marketId, borrower: caller }),
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700"
                        >
                          {t.storagePool.suite.harvestStgnotBtn}
                        </button>
                      )}
                      {row.pos.borrowShares > 0n && m.loanAsset === "ausd" && isLeverageSupportedMarket(m) && (
                        <button
                          type="button"
                          disabled={!routerActive}
                          onClick={() => onOpenMarket(m.marketId, "deleverage")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0B63F6] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-50"
                        >
                          <Zap size={12} /> {t.portfolio.quickUnwind}
                        </button>
                      )}
                      {row.pos.borrowShares > 0n && (
                        <button
                          type="button"
                          onClick={() => onOpenMarket(m.marketId, "repay")}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#BFDBFE] hover:text-[#0B63F6]"
                        >
                          {t.portfolio.quickRepay}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenMarket(m.marketId, "collateral")}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#BFDBFE] hover:text-[#0B63F6]"
                      >
                        {t.portfolio.quickAddColl}
                      </button>
                      {m.loanAsset === "ausd" && isLeverageSupportedMarket(m) && (
                        <button
                          type="button"
                          onClick={() => onOpenMarket(m.marketId, "leverage")}
                          className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-semibold text-[#0B63F6] hover:bg-[#DBEAFE]"
                        >
                          {t.portfolio.quickLoop}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Earning Vaults & Direct Supplies */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers size={18} className="text-[#0B63F6]" />
            <h2 className="text-lg font-bold text-slate-900">{t.portfolio.earningTitle}</h2>
          </div>
          {metrics.totalEstAnnualYieldUsd8 > 0n && (
            <Badge tone="ok">
              +{formatUsd8(metrics.totalEstAnnualYieldUsd8)} {copy.perYear}
            </Badge>
          )}
        </div>

        {!hasAnyEarningRow ? (
          <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-center text-xs text-slate-500">
            {t.portfolio.earningEmpty}
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {activeBalances.alAusd > 0n && (
              <div className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="font-bold text-slate-900">{t.portfolio.primeVaultRow}</div>
                  <div className="num mt-0.5 text-xs text-slate-500">
                    {formatUnits(activeBalances.alAusd, 9, 4)} alAUSD → {formatUnits(metrics.vaultUnderlyingAusd, 6, 2)} aUSD (
                    {formatUsd8(metrics.vaultUnderlyingUsd8)})
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <Badge tone="ok">{formatBpsPct(metrics.vaultApyBps)} APY</Badge>
                    <div className="num mt-0.5 text-[11px] font-bold text-emerald-700">
                      +{formatUsd8(metrics.vaultAnnualYieldUsd8)} {copy.perYear}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenEarn}
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    {t.portfolio.manageVaultBtn} <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            )}

            {hasStorageEarning && (
              <div className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <HardDrive size={15} className="text-[#0B63F6]" />
                    <span>{copy.storageRowLabel}</span>
                  </div>
                  <div className="num mt-0.5 text-xs text-slate-500">
                    {formatUnits(metrics.storageStakedGnot, 6, 2)} GNOT ({formatUsd8(metrics.storageStakedUsd8)})
                    {metrics.claimableYieldAusd > 0n && (
                      <span className="ml-2 font-bold text-emerald-700">
                        · {copy.claimableYield}: +{formatUnits(metrics.claimableYieldAusd, 6, 4)} aUSD
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <Badge tone="ok">
                      <Sparkles size={11} /> {formatBpsPct(metrics.storageNetAprBps)} Net APR
                    </Badge>
                    {metrics.storageAnnualYieldUsd8 > 0n && (
                      <div className="num mt-0.5 text-[11px] font-bold text-emerald-700">
                        +{formatUsd8(metrics.storageAnnualYieldUsd8)} {copy.perYear}
                      </div>
                    )}
                  </div>
                  {onOpenStorage && (
                    <button
                      type="button"
                      onClick={onOpenStorage}
                      className="btn-ghost px-3 py-1.5 text-xs"
                    >
                      {t.portfolio.manageMarketBtn} <ArrowUpRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            )}

            {metrics.directSupplyRows.map((row) => (
              <div
                key={row.market.marketId}
                className="flex flex-wrap items-center justify-between gap-4 p-4"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {t.portfolio.directSupplyRow} · {row.market.collAsset.toUpperCase()} /{" "}
                    {row.market.loanAsset.toUpperCase()}
                  </div>
                  <div className="num mt-0.5 text-xs text-slate-500">
                    {formatUnits(row.assets, row.market.loanDecimals, 4)} {row.market.loanAsset.toUpperCase()} (
                    {formatUsd8(row.usd8)})
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="text-right">
                    <Badge tone="ok">{formatBpsPct(row.aprBps)} APR</Badge>
                    <div className="num mt-0.5 text-[11px] font-bold text-emerald-700">
                      +{formatUsd8(row.estAnnualUsd8)} {copy.perYear}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenMarket(row.market.marketId, "withdraw")}
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    {t.portfolio.manageMarketBtn} <ArrowUpRight size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Wallet Balances & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet size={18} className="text-[#0B63F6]" />
              <h2 className="text-lg font-bold text-slate-900">{t.portfolio.walletAssetsTitle}</h2>
            </div>
            {nonZeroWalletCount < walletTiles.length && (
              <button
                type="button"
                onClick={() => setShowZeroBalances((v) => !v)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:border-[#BFDBFE] hover:text-[#0B63F6]"
              >
                {showZeroBalances ? copy.hideZeroBalances : `${copy.showZeroBalances} (${walletTiles.length})`}
              </button>
            )}
          </div>
          {visibleWalletTiles.length === 0 ? (
            <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500">
              {copy.noNonZeroBalances}
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {visibleWalletTiles.map((w) => (
                <div key={w.symbol} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="label">{w.symbol}</div>
                  <div className="num mt-1 text-base font-bold text-slate-900">
                    {formatUnits(w.amount, w.decimals, w.decimals === 8 ? 4 : 2)}
                  </div>
                  <div className="num mt-0.5 text-xs text-slate-500">{formatUsd8(w.usd8)}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-[#0B63F6]" />
              <h2 className="text-lg font-bold text-slate-900">{t.portfolio.activityTitle}</h2>
            </div>
            {txHistory.length > 0 && (
              <button
                type="button"
                onClick={clearTxHistory}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <Trash2 size={12} /> {t.portfolio.clearHistory}
              </button>
            )}
          </div>

          {txHistory.length === 0 ? (
            <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500">
              {t.portfolio.activityEmpty}
            </p>
          ) : (
            <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {txHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFF] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">{item.title}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                      <Clock size={11} /> {new Date(item.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  {item.summary.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {item.summary.slice(0, 3).map((s) => (
                        <span
                          key={s.label}
                          className="rounded-md bg-white px-2 py-0.5 text-[11px] text-slate-600"
                        >
                          {s.label}: <strong className="num text-slate-800">{s.value}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                  {item.hash && (
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="num">TX: {shortAddr(item.hash)}</span>
                      <a
                        href={`${net.gnowebUrl}/r/${net.namespace}/${net.prefix}/core_v1`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0B63F6] hover:underline"
                      >
                        {t.common.viewExplorer} <ArrowUpRight size={11} />
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <ProductGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        initialProduct="vault"
        onOpenFullGuides={onOpenGuides}
      />
    </div>
  );
}
