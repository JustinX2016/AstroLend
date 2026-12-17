import { ArrowUpRight, AlertTriangle, Sparkles, Wallet } from "lucide-react";
import { formatUnits, formatUsd8 } from "@astrolend/sdk";
import { Badge, shortAddr } from "./ui";
import { useI18n } from "../lib/i18n";
import { DAPP_METRICS_COPY } from "../lib/i18n/dappMetricsCopy";
import { useUserMetrics } from "../lib/useUserMetrics";
import { useApp } from "../lib/useProtocolData";

export function UserPositionBar({ onOpenPortfolio }: { onOpenPortfolio: () => void }) {
  const { locale } = useI18n();
  const { watchAddr } = useApp();
  const metrics = useUserMetrics();
  const copy = DAPP_METRICS_COPY[locale] ?? DAPP_METRICS_COPY.en;

  const hasEarnings = metrics.totalEarningUsd8 > 0n || metrics.claimableYieldAusd > 0n;
  const hasDebt = metrics.totalDebtUsd8 > 0n;

  if (!metrics.effectiveAddr || (!hasEarnings && !hasDebt)) {
    return null;
  }

  const hfTone =
    !Number.isFinite(metrics.lowestHf) || metrics.lowestHf >= 1.35
      ? "ok"
      : metrics.lowestHf >= 1.05
        ? "warn"
        : "danger";

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-slate-200 bg-[#F8FAFF] px-4 py-2.5 text-xs">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
          <Wallet size={13} className="text-[#0B63F6]" />
          <span className="num">{shortAddr(metrics.effectiveAddr)}</span>
          {watchAddr && (
            <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
              Watch
            </span>
          )}
        </span>

        {hasEarnings && (
          <div className="flex flex-wrap items-center gap-2 border-l border-slate-200 pl-3.5">
            <span className="text-slate-500">{copy.earningValue}:</span>
            <span className="num font-extrabold text-emerald-700">
              {formatUsd8(metrics.totalEarningUsd8)}
            </span>
            {metrics.totalEstAnnualYieldUsd8 > 0n && (
              <span className="num font-bold text-emerald-600">
                (+{formatUsd8(metrics.totalEstAnnualYieldUsd8)} {copy.perYear})
              </span>
            )}
            {metrics.claimableYieldAusd > 0n && (
              <span className="num inline-flex items-center gap-1 font-bold text-[#0B63F6]">
                <Sparkles size={11} /> +{formatUnits(metrics.claimableYieldAusd, 6, 4)} aUSD
              </span>
            )}
          </div>
        )}

        {hasDebt && (
          <div className="flex flex-wrap items-center gap-2 border-l border-slate-200 pl-3.5">
            <span className="text-slate-500">
              {copy.activeDebt} ({metrics.activeDebtCount}):
            </span>
            <span className="num font-extrabold text-rose-700">
              {formatUsd8(metrics.totalDebtUsd8)}
            </span>
            <Badge tone={hfTone}>
              {hfTone !== "ok" && <AlertTriangle size={11} />}
              <span className="num">
                HF {Number.isFinite(metrics.lowestHf) ? metrics.lowestHf.toFixed(2) : "∞"}
              </span>
            </Badge>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onOpenPortfolio}
        className="inline-flex items-center gap-1 font-bold text-[#0B63F6] hover:underline"
      >
        {copy.viewPortfolio} <ArrowUpRight size={13} />
      </button>
    </div>
  );
}
