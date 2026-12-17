import { useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, CheckCircle2, ChevronDown, ChevronUp, Clock, ExternalLink, HelpCircle, ShieldCheck, Sparkles } from "lucide-react";
import {
  borrowRateToAprBps,
  formatBpsPct,
  formatUnits,
  formatUsd8,
  parseUnits,
  projectedVaultApyBps,
  supplyAprBps,
  toAssetsDown,
  toSharesDown,
  utilizationBps,
} from "@astrolend/sdk";
import { ProductGuideModal } from "../components/ProductGuides";
import { Badge, Card, StatTile, cx } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { DAPP_METRICS_COPY } from "../lib/i18n/dappMetricsCopy";
import { USER_GUIDES } from "../lib/i18n/userGuidesData";
import { useApp } from "../lib/useProtocolData";
import { useUserMetrics } from "../lib/useUserMetrics";

export function EarnVaultPage({ onOpenGuides }: { onOpenGuides?: () => void } = {}) {
  const { t, locale } = useI18n();
  const { vault, markets, balances, client, requestTx } = useApp();
  const metrics = useUserMetrics();
  const copy = DAPP_METRICS_COPY[locale] ?? DAPP_METRICS_COPY.en;
  const guideCopy = USER_GUIDES[locale] ?? USER_GUIDES.en;
  const [mode, setMode] = useState<"deposit" | "withdraw">("deposit");
  const [amountStr, setAmountStr] = useState("100");
  const [isMaxWithdraw, setIsMaxWithdraw] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  if (!vault) return null;

  const supplyApyByMkt: Record<string, number> = {};
  const labelByMkt: Record<string, string> = {};
  for (const m of markets) {
    const util = utilizationBps(m.totalSupplyAssets, m.totalBorrowAssets);
    const bApr = borrowRateToAprBps(m.borrowRatePerSecWad);
    supplyApyByMkt[m.marketId] = supplyAprBps(bApr, util, m.feeBps);
    labelByMkt[m.marketId] = `${m.collAsset.toUpperCase()} / ${m.loanAsset.toUpperCase()}`;
  }

  const netApyBps = projectedVaultApyBps(
    vault.allocations.map((a) => ({
      allocatedAssets: a.allocatedAssets,
      supplyAprBps: supplyApyByMkt[a.marketId] ?? 0,
    })),
    vault.totalAssets,
    vault.mgmtFeeBps,
    vault.perfFeeBps
  );

  const sharePrice = toAssetsDown(1_000_000_000n, vault.totalAssets, vault.totalSupply);
  const myVaultValue = toAssetsDown(balances.alAusd, vault.totalAssets, vault.totalSupply);
  const vaultTvlUsd8 = metrics.toUsd8(vault.totalAssets, 6, metrics.ausdPx);
  const myEstAnnualAusd = (myVaultValue * BigInt(netApyBps)) / 10_000n;
  const myEstMonthlyUsd8 = metrics.vaultAnnualYieldUsd8 / 12n;
  const visibleAllocations = vault.allocations.filter(
    (alloc) => alloc.enabled || alloc.allocatedAssets > 0n || alloc.capAssets > 0n
  );

  let parsedAmt = 0n;
  let estOut = 0n;
  let parseValid = true;
  try {
    parsedAmt = amountStr.trim() ? parseUnits(amountStr, mode === "deposit" ? 6 : 9) : 0n;
    estOut =
      mode === "deposit"
        ? toSharesDown(parsedAmt, vault.totalAssets, vault.totalSupply)
        : toAssetsDown(parsedAmt, vault.totalAssets, vault.totalSupply);
  } catch {
    parseValid = false;
  }
  const estDepositAnnualAusd =
    mode === "deposit" && parseValid && parsedAmt > 0n
      ? (parsedAmt * BigInt(netApyBps)) / 10_000n
      : 0n;

  const onSubmit = () => {
    setErrMsg(null);
    if (!parseValid || parsedAmt <= 0n) {
      setErrMsg("Enter a valid positive amount.");
      return;
    }
    if (mode === "deposit") {
      requestTx({
        title: t.earn.depositBtn,
        summary: [
          { label: t.earn.amountLabel, value: `${formatUnits(parsedAmt, 6, 2)} aUSD` },
          { label: t.earn.youReceive, value: `${formatUnits(estOut, 9, 4)} alAUSD` },
          { label: t.earn.projectedApy, value: formatBpsPct(netApyBps) },
        ],
        build: (caller) =>
          client.buildVaultDepositTx({
            caller,
            assets: parsedAmt,
            minShares: (estOut * 99n) / 100n,
          }),
      });
    } else {
      const sharesToBurn = isMaxWithdraw && balances.alAusd > 0n ? balances.alAusd : parsedAmt;
      const recvEst = toAssetsDown(sharesToBurn, vault.totalAssets, vault.totalSupply);
      requestTx({
        title: t.earn.withdrawBtn,
        summary: [
          { label: t.earn.amountLabel, value: `${formatUnits(sharesToBurn, 9, 4)} alAUSD` },
          { label: t.earn.youReceive, value: `${formatUnits(recvEst, 6, 2)} aUSD` },
        ],
        build: (caller) =>
          client.buildVaultWithdrawTx({
            caller,
            shares: sharesToBurn,
          }),
      });
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="info">
            <Sparkles size={12} /> {t.earn.badge}
          </Badge>
          <h1 className="mt-3 text-3xl font-extrabold text-slate-900">{t.earn.title}</h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">{t.earn.subtitle}</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="btn-ghost text-xs"
          >
            <HelpCircle size={14} className="text-[#0B63F6]" /> {guideCopy.guideBtnLabel}
          </button>
          <a
            href="https://stable.astroteam.site"
            target="_blank"
            rel="noreferrer"
            className="btn-ghost text-xs"
          >
            {t.earn.mintAusdBtn} <ExternalLink size={13} />
          </a>
        </div>
      </div>

      {/* Prominent Vault KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          tone="brand"
          label={copy.vaultTvlLabel}
          value={`${formatUnits(vault.totalAssets, 6, 2)} aUSD`}
          sub={formatUsd8(vaultTvlUsd8)}
        />
        <StatTile
          tone="ok"
          label={t.earn.projectedApy}
          value={formatBpsPct(netApyBps)}
          sub={`${visibleAllocations.length} ${t.overview.kpiMarkets.toLowerCase()}`}
        />
        {balances.alAusd > 0n ? (
          <StatTile
            tone="ok"
            label={copy.yourEarningsCardTitle}
            highlight={`+${formatUsd8(metrics.vaultAnnualYieldUsd8)} ${copy.perYear}`}
            value={`${formatUnits(myVaultValue, 6, 2)} aUSD`}
            sub={`+${formatUnits(myEstAnnualAusd, 6, 2)} aUSD ${copy.perYear} · ~${formatUsd8(myEstMonthlyUsd8)} ${copy.perMonth}`}
          />
        ) : (
          <StatTile
            label={t.earn.shareRate}
            value={`${formatUnits(sharePrice, 6, 4)} aUSD`}
            sub="1 alAUSD · ERC-4626 share index"
          />
        )}
        <StatTile
          label={t.earn.idleLabel}
          value={`${formatUnits(vault.idleAssets, 6, 2)} aUSD`}
          sub="100% liquid buffer"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[420px_1fr]">
        {/* Deposit / Withdraw Card */}
        <Card className="h-fit">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode("deposit")}
              className={cx(
                "flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition",
                mode === "deposit" ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600"
              )}
            >
              <ArrowDownCircle size={15} /> {t.earn.depositTab}
            </button>
            <button
              type="button"
              onClick={() => setMode("withdraw")}
              className={cx(
                "flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition",
                mode === "withdraw" ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600"
              )}
            >
              <ArrowUpCircle size={15} /> {t.earn.withdrawTab}
            </button>
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-slate-500">
                <span className="label">{t.earn.amountLabel}</span>
                <span className="num">
                  {t.earn.walletBal}:{" "}
                  {mode === "deposit"
                    ? `${formatUnits(balances.ausd, 6, 2)} aUSD`
                    : `${formatUnits(balances.alAusd, 9, 4)} alAUSD`}
                </span>
              </div>
              <div className="input-shell">
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountStr}
                  onChange={(e) => {
                    setIsMaxWithdraw(false);
                    setAmountStr(e.target.value);
                  }}
                  className="input-bare"
                  placeholder="0.00"
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsMaxWithdraw(mode === "withdraw");
                    setAmountStr(
                      mode === "deposit"
                        ? formatUnits(balances.ausd, 6, 6).replace(/,/g, "")
                        : formatUnits(balances.alAusd, 9, 9).replace(/,/g, "")
                    );
                  }}
                  className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-bold text-[#0B63F6] hover:bg-[#DBEAFE]"
                >
                  {t.common.max}
                </button>
                <span className="text-xs font-bold text-slate-700">
                  {mode === "deposit" ? "aUSD" : "alAUSD"}
                </span>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">{t.earn.projectedApy}</span>
                <span className="num font-bold text-emerald-600">{formatBpsPct(netApyBps)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">{t.earn.shareRate}</span>
                <span className="num text-slate-800">1 alAUSD = {formatUnits(sharePrice, 6, 4)} aUSD</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">{t.earn.youReceive}</span>
                <span className="num font-semibold text-slate-900">
                  {formatUnits(estOut, mode === "deposit" ? 9 : 6, 4)} {mode === "deposit" ? "alAUSD" : "aUSD"}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#DBEAFE] pt-2">
                <span className="text-slate-600">{t.earn.vaultBal}</span>
                <span className="num font-semibold text-[#1D4ED8]">{formatUnits(myVaultValue, 6, 2)} aUSD</span>
              </div>
              {estDepositAnnualAusd > 0n && (
                <div className="flex justify-between">
                  <span className="text-slate-600">{copy.estAnnualYield}</span>
                  <span className="num font-bold text-emerald-600">
                    +{formatUnits(estDepositAnnualAusd, 6, 2)} aUSD {copy.perYear}
                  </span>
                </div>
              )}
            </div>

            {errMsg && <div className="text-xs font-medium text-rose-600">{errMsg}</div>}

            <button type="button" onClick={onSubmit} className="btn-primary w-full py-3">
              {mode === "deposit" ? t.earn.depositBtn : t.earn.withdrawBtn}
            </button>
          </div>
        </Card>

        {/* Right Side: Live Allocations + Safety */}
        <div className="space-y-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{t.earn.allocTitle}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{t.earn.allocSubtitle}</p>
              </div>
              <div className="text-right">
                <div className="label">{t.earn.idleLabel}</div>
                <div className="num text-base font-bold text-slate-900">
                  {formatUnits(vault.idleAssets, 6, 2)} aUSD
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              {visibleAllocations.map((alloc) => {
                const capPct =
                  alloc.capAssets > 0n
                    ? Math.min(100, Number((alloc.allocatedAssets * 100n) / alloc.capAssets))
                    : 0;
                const sharePct =
                  vault.totalAssets > 0n
                    ? Number((alloc.allocatedAssets * 1000n) / vault.totalAssets) / 10
                    : 0;
                const apy = supplyApyByMkt[alloc.marketId] ?? 0;
                return (
                  <div key={alloc.key} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">
                          {labelByMkt[alloc.marketId] ?? alloc.marketId}
                        </span>
                        <Badge tone="info">{sharePct.toFixed(1)}% {t.earn.weightLabel}</Badge>
                      </div>
                      <span className="num text-sm font-bold text-emerald-600">
                        {formatBpsPct(apy)} APR
                      </span>
                    </div>

                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-linear-to-r from-[#0B63F6] to-[#60A5FA]"
                        style={{ width: `${capPct}%` }}
                      />
                    </div>

                    <div className="mt-2 flex justify-between text-xs text-slate-500">
                      <span>
                        {t.earn.allocatedLabel}:{" "}
                        <strong className="num text-slate-800">{formatUnits(alloc.allocatedAssets, 6, 2)} aUSD</strong>
                      </span>
                      <span>
                        {t.earn.capLabel}:{" "}
                        <strong className="num text-slate-800">{formatUnits(alloc.capAssets, 6, 0)} aUSD</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          <Card>
            <button
              type="button"
              onClick={() => setSafetyOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck size={18} className="text-[#0B63F6]" />
                <h2 className="text-base font-bold text-slate-900">{t.earn.safetyTitle}</h2>
                <span className="num rounded-lg bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {Math.round(vault.timelockSec / 3600)}h {t.earn.timelockLabel} · {formatBpsPct(vault.mgmtFeeBps)} Mgmt · {formatBpsPct(vault.perfFeeBps)} Perf
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B63F6]">
                {copy.vaultDetails}
                {safetyOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </span>
            </button>

            {safetyOpen && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <Clock size={13} /> {t.earn.timelockLabel}
                    </div>
                    <div className="num mt-1 text-lg font-bold text-slate-900">
                      {Math.round(vault.timelockSec / 3600)}h
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-xs font-semibold text-slate-500">{t.earn.mgmtFeeLabel}</div>
                    <div className="num mt-1 text-lg font-bold text-slate-900">
                      {formatBpsPct(vault.mgmtFeeBps)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="text-xs font-semibold text-slate-500">{t.earn.perfFeeLabel}</div>
                    <div className="num mt-1 text-lg font-bold text-slate-900">
                      {formatBpsPct(vault.perfFeeBps)}
                    </div>
                  </div>
                </div>

                <ul className="mt-4 space-y-2 text-xs leading-relaxed text-slate-600">
                  {t.earn.safetyBullets.map((b) => (
                    <li key={b} className="flex items-start gap-2">
                      <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>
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
