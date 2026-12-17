import type { ReactNode } from "react";
import { ArrowRight, CheckCircle2, Flame, HardDrive, ShieldCheck, Sliders, Sparkles, TrendingUp, Wallet, Zap } from "lucide-react";
import type { GuideStepVisualKey, UserGuidesCopy } from "../lib/i18n/userGuidesData";

type Labels = UserGuidesCopy["uiLabels"];

function Pin({ n }: { n: 1 | 2 | 3 }) {
  return (
    <span className="num inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0B63F6] text-[10px] font-extrabold text-white shadow-xs">
      {n}
    </span>
  );
}

export function ProductStepVisual({
  visualKey,
  stepLabel,
  labels,
  callouts,
}: {
  visualKey: GuideStepVisualKey;
  stepLabel: string;
  labels: Labels;
  callouts: [string, string, string];
}) {
  const renderScene = (): ReactNode => {
    switch (visualKey) {
      case "vault_1":
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Sparkles size={13} className="text-[#0B63F6]" /> Prime Vault
              </div>
              <div className="flex items-center gap-1.5 rounded-full border-2 border-dashed border-[#0B63F6] bg-[#EFF6FF] px-2.5 py-1 text-[11px] font-bold text-[#0B63F6]">
                <Pin n={1} />
                <Wallet size={11} />
                <span>{labels.connectWallet}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-500">Net APY</span>
                  <Pin n={2} />
                </div>
                <div className="num mt-1 text-lg font-extrabold text-emerald-700">6.40%</div>
              </div>
              <div className="rounded-xl border border-[#BFDBFE] bg-white p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-500">aUSD</span>
                  <Pin n={3} />
                </div>
                <div className="num mt-1 text-lg font-extrabold text-slate-900">1,250.00</div>
              </div>
            </div>
          </div>
        );

      case "vault_2":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-[11px] font-bold">
              <div className="rounded-md bg-white py-1 text-center text-[#0B63F6] shadow-xs">{labels.depositTab}</div>
              <div className="py-1 text-center text-slate-500">{labels.withdrawTab}</div>
            </div>
            <div className="flex items-center justify-between rounded-xl border-2 border-[#0B63F6]/70 bg-[#F8FAFF] px-3 py-2">
              <div className="flex items-center gap-2">
                <Pin n={1} />
                <span className="num text-base font-extrabold text-slate-900">500.00</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-[#DBEAFE] px-1.5 py-0.5 text-[10px] font-extrabold text-[#1D4ED8]">MAX</span>
                <span className="text-xs font-bold text-slate-700">aUSD</span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-emerald-900">
                <Pin n={2} /> {labels.estYield}
              </span>
              <span className="num font-extrabold text-emerald-700">+32.00 aUSD / yr</span>
            </div>
            <div className="flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#0B63F6] to-[#1D4ED8] py-2 text-xs font-bold text-white shadow-sm">
              <Pin n={3} /> {labels.depositTab} aUSD
            </div>
          </div>
        );

      case "vault_3":
        return (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-[#BFDBFE] bg-white p-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <Pin n={1} /> {labels.adenaConfirm}
                </span>
                <ShieldCheck size={14} className="text-[#0B63F6]" />
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>{labels.amountLabel}</span>
                  <span className="num font-bold text-slate-900">500.00 aUSD</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>alAUSD</span>
                  <span className="num font-bold text-[#0B63F6]">492.6108 alAUSD</span>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-center gap-2 rounded-lg bg-[#0B63F6] py-1.5 text-xs font-bold text-white">
                <Pin n={2} /> {labels.confirmBtn}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
              <span className="flex items-center gap-1.5">
                <Pin n={3} /> <CheckCircle2 size={14} className="text-emerald-600" /> {labels.txSuccess}
              </span>
              <span className="num">+492.61 alAUSD</span>
            </div>
          </div>
        );

      case "vault_4":
        return (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-emerald-200 bg-linear-to-r from-emerald-50/80 to-white p-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{labels.vaultEarnCard}</span>
                <Pin n={1} />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="num text-xl font-extrabold text-emerald-700">532.00 aUSD</span>
                <span className="num text-xs font-bold text-emerald-600">+6.40% APY</span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <Pin n={2} />
                <span className="rounded-md bg-[#EFF6FF] px-2 py-1 text-[#0B63F6]">{labels.withdrawTab}</span>
              </div>
              <ArrowRight size={14} className="text-slate-400" />
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                <Pin n={3} />
                <span>aUSD</span>
              </div>
            </div>
          </div>
        );

      case "markets_1":
        return (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
            <div className="grid grid-cols-[1.55fr_0.9fr_0.9fr_0.65fr] gap-2 text-[10px] font-bold uppercase text-slate-400">
              <span>{labels.pairCol}</span>
              <span>{labels.lltvCol}</span>
              <span>{labels.supplyAprCol}</span>
              <span className="text-right">PoR</span>
            </div>
            <div className="grid grid-cols-[1.55fr_0.9fr_0.9fr_0.65fr] items-center gap-2 rounded-xl border-2 border-[#0B63F6] bg-[#EFF6FF]/70 px-2.5 py-2 text-xs">
              <div className="flex items-center gap-1 whitespace-nowrap font-extrabold text-slate-900">
                <Pin n={1} /> <span>WETH/aUSD</span>
              </div>
              <div className="flex items-center gap-1 whitespace-nowrap num font-bold text-slate-700">
                <Pin n={2} /> <span>82%</span>
              </div>
              <div className="flex items-center gap-1 whitespace-nowrap num font-extrabold text-emerald-700">
                <Pin n={3} /> <span>5.4%</span>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                  <ShieldCheck size={10} /> OK
                </span>
              </div>
            </div>
            <div className="grid grid-cols-[1.55fr_0.9fr_0.9fr_0.65fr] items-center gap-2 rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs text-slate-500">
              <span className="whitespace-nowrap font-semibold text-slate-700">GNOT/aUSD</span>
              <span className="num">75%</span>
              <span className="num font-semibold text-emerald-600">4.8%</span>
              <span className="text-right text-[10px]">Native</span>
            </div>
          </div>
        );

      case "markets_2":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#BFDBFE] bg-slate-100 p-1 text-[11px] font-bold">
              <div className="flex items-center justify-center gap-1 rounded-lg bg-white py-1.5 text-[#0B63F6] shadow-xs">
                <Pin n={1} /> {labels.borrowMode}
              </div>
              <div className="flex items-center justify-center gap-1 rounded-lg py-1.5 text-slate-600">
                {labels.supplyMode}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-800">
                <Pin n={2} /> {labels.collateralBtn}
              </span>
              <span className="num font-extrabold text-slate-900">+250 GNOT</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-emerald-800">
                <Pin n={3} /> {labels.supplyMode}
              </span>
              <span className="num font-bold text-emerald-700">+12.40 aUSD / yr</span>
            </div>
          </div>
        );

      case "markets_3":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between rounded-xl border border-[#BFDBFE] bg-[#F8FAFF] px-3 py-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <Pin n={1} /> {labels.borrowBtn}
              </span>
              <span className="num text-sm font-extrabold text-[#0B63F6]">200.00 aUSD</span>
            </div>
            <div className="rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <Pin n={2} /> {labels.healthFactor}
                </span>
                <span className="num text-base font-extrabold text-emerald-600">1.85</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
                <div className="h-full w-2/5 rounded-full bg-emerald-500" />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-600">
                <span className="flex items-center gap-1">
                  <Pin n={3} /> {labels.liqPrice}
                </span>
                <span className="num font-bold text-slate-900">$1,420.00</span>
              </div>
            </div>
          </div>
        );

      case "markets_4":
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-2.5">
                <div className="text-[10px] font-bold uppercase text-slate-500">{labels.yourSupply}</div>
                <div className="num mt-1 text-base font-extrabold text-emerald-700">500 aUSD</div>
                <div className="num text-[10px] font-bold text-emerald-600">+27.00 / yr</div>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-slate-500">{labels.yourDebt}</span>
                  <Pin n={1} />
                </div>
                <div className="num mt-1 text-base font-extrabold text-rose-700">200 aUSD</div>
                <div className="num text-[10px] font-semibold text-rose-600">HF 1.85</div>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-[#0B63F6]">
                <Pin n={2} /> {labels.repayBtn} (MAX)
              </span>
              <ArrowRight size={13} className="text-slate-400" />
              <span className="flex items-center gap-1.5 text-slate-800">
                <Pin n={3} /> {labels.collateralBtn} 100%
              </span>
            </div>
          </div>
        );

      case "leverage_1":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-extrabold text-slate-900">
                <Pin n={1} /> sALP / aUSD
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#0B63F6]">85% LLTV</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 p-1 text-[11px] font-bold">
              <span className="flex-1 py-1 text-center text-slate-500">{labels.collateralBtn}</span>
              <span className="flex flex-1 items-center justify-center gap-1 rounded-md bg-[#0B63F6] py-1 text-white">
                <Pin n={2} /> {labels.flashLoopBtn}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
              <span className="flex items-center gap-1.5">
                <Pin n={3} /> Swap Desk Liquidity
              </span>
              <span className="num font-bold text-slate-900">25,000 sALP · 0.20%</span>
            </div>
          </div>
        );

      case "leverage_2":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="space-y-1.5 rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-slate-700">
                  <Pin n={1} /> <Sliders size={12} className="text-[#0B63F6]" /> {labels.leverageSlider}
                </span>
                <span className="num font-extrabold text-[#0B63F6]">2.00x</span>
              </div>
              <div className="relative h-2 rounded-full bg-slate-200">
                <div className="h-full w-3/5 rounded-full bg-[#0B63F6]" />
              </div>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-600">
                <Pin n={2} /> {labels.slippage}
              </span>
              <div className="flex gap-1 text-[10px] font-bold">
                <span className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600">0.5%</span>
                <span className="rounded bg-[#0B63F6] px-1.5 py-0.5 text-white">1.0%</span>
                <span className="rounded border border-slate-200 px-1.5 py-0.5 text-slate-600">2.0%</span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-emerald-900">
                <Pin n={3} /> {labels.healthFactor}
              </span>
              <span className="num font-extrabold text-emerald-700">1.70 · +14.2% APY</span>
            </div>
          </div>
        );

      case "leverage_3":
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-xl border border-[#BFDBFE] bg-white p-2">
                <div className="mb-1 flex justify-center"><Pin n={1} /></div>
                <div className="font-bold text-slate-800">Flash aUSD</div>
                <div className="num text-[10px] text-[#0B63F6]">+500 aUSD</div>
              </div>
              <div className="rounded-xl border border-[#BFDBFE] bg-white p-2">
                <div className="mb-1 flex justify-center"><Pin n={2} /></div>
                <div className="font-bold text-slate-800">Atomic Swap</div>
                <div className="num text-[10px] text-emerald-600">1,000 sALP</div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2">
                <div className="mb-1 flex justify-center"><Pin n={3} /></div>
                <div className="font-bold text-emerald-900">{labels.txSuccess}</div>
                <div className="num text-[10px] text-emerald-700">1 Block · 2.0x</div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 rounded-xl bg-[#0B63F6] py-2 text-xs font-bold text-white">
              <Zap size={13} /> {labels.adenaConfirm}
            </div>
          </div>
        );

      case "leverage_4":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1 text-[10px] font-bold">
              <div className="flex items-center justify-center gap-1 rounded-md bg-white py-1.5 text-[#0B63F6] shadow-xs">
                <Pin n={1} /> {labels.unwindCloseAusd}
              </div>
              <div className="flex items-center justify-center rounded-md py-1.5 text-slate-600">
                {labels.unwindKeepColl}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <Pin n={2} />
              <div className="grid flex-1 grid-cols-4 gap-1 text-center text-[10px] font-bold">
                <span className="rounded border border-slate-200 py-1 text-slate-600">25%</span>
                <span className="rounded border border-slate-200 py-1 text-slate-600">50%</span>
                <span className="rounded border border-slate-200 py-1 text-slate-600">75%</span>
                <span className="rounded bg-[#0B63F6] py-1 text-white">100%</span>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-linear-to-r from-[#0B63F6] to-[#1D4ED8] px-3 py-2 text-xs font-bold text-white">
              <span className="flex items-center gap-1.5">
                <Pin n={3} /> {labels.unwindBtn}
              </span>
              <span className="num">+518.40 aUSD</span>
            </div>
          </div>
        );

      case "storage_1":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                <Pin n={1} /> {labels.depositGnot}
              </span>
              <span className="num rounded-lg border border-[#BFDBFE] bg-[#F4F8FF] px-2.5 py-1 text-xs font-extrabold text-slate-900">
                25.00 GNOT
              </span>
            </div>
            <div className="flex items-center justify-center">
              <ArrowRight size={14} className="rotate-90 text-[#0B63F6]" />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-[#1D4ED8]">
                <Pin n={3} /> {labels.mintStGnot}
              </span>
              <span className="num font-extrabold text-[#0B63F6]">25.000 stGNOT</span>
            </div>
            <div className="flex items-center justify-center gap-1.5 rounded-lg bg-[#0B63F6] py-1.5 text-xs font-bold text-white">
              <Pin n={2} /> {labels.confirmBtn}
            </div>
          </div>
        );

      case "storage_2":
        return (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-emerald-900">{labels.claimRent}</span>
                  <Pin n={1} />
                </div>
                <div className="num mt-1 text-base font-extrabold text-emerald-700">+4.85 aUSD</div>
              </div>
              <div className="rounded-xl border border-[#BFDBFE] bg-white p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-600">stGNOT · 60%</span>
                  <Pin n={2} />
                </div>
                <div className="num mt-1 text-base font-extrabold text-[#0B63F6]">Borrow aUSD</div>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-bold text-slate-800">
                <Pin n={3} /> <TrendingUp size={13} className="text-emerald-600" /> {labels.selfRepay}
              </span>
              <span className="num font-extrabold text-emerald-700">-aUSD Debt</span>
            </div>
          </div>
        );

      case "storage_3":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="grid grid-cols-2 gap-2 text-[11px] font-bold">
              <div className="flex items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-2 text-[#1D4ED8]">
                <Pin n={1} /> {labels.dappLease}
              </div>
              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-emerald-800">
                <Pin n={3} /> {labels.daoGrant}
              </div>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFF] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                <Pin n={2} /> aUSD Buffer
              </span>
              <span className="num font-extrabold text-slate-900">125.00 aUSD · 180% HF</span>
            </div>
          </div>
        );

      case "storage_4":
        return (
          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <img
                  src="/images/feature-storage-sweeper.webp"
                  alt=""
                  className="h-10 w-16 rounded-lg border border-[#DBEAFE] object-cover"
                />
                <div>
                  <div className="flex items-center gap-1 text-xs font-extrabold text-slate-900">
                    <Pin n={1} /> #1 AstroDEX
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    {labels.expiredBadge} · 12m
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="flex items-center justify-end gap-1 text-[10px] font-semibold text-slate-500">
                  <Pin n={2} /> Net
                </div>
                <div className="num text-sm font-extrabold text-emerald-700">+0.45 aUSD</div>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#0B63F6] to-[#1D4ED8] py-2 text-xs font-bold text-white">
              <Pin n={3} /> <Flame size={13} /> {labels.sweepBtn}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="rounded-2xl border border-[#BFDBFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-3.5 shadow-[0_12px_30px_-20px_rgba(11,99,246,0.28)]">
      <div className="mb-3 flex items-center justify-between border-b border-[#DBEAFE] pb-2">
        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
          <HardDrive size={12} className="text-[#0B63F6]" />
          <span>AstroLend</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        </div>
        <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8]">
          {stepLabel}
        </span>
      </div>

      {renderScene()}

      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#DBEAFE]/70 pt-2.5">
        {callouts.map((c, idx) => (
          <span
            key={c}
            className="inline-flex items-center gap-1 rounded-full border border-[#DBEAFE] bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700"
          >
            <span className="num font-extrabold text-[#0B63F6]">{idx + 1}.</span> {c}
          </span>
        ))}
      </div>
    </div>
  );
}
