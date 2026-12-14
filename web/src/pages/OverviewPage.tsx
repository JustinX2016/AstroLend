import {
  ArrowRight,
  Blocks,
  CheckCircle2,
  Coins,
  Layers,
  Lock,
  Shield,
  Sliders,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  borrowRateToAprBps,
  collateralValueInLoan,
  formatBpsPct,
  formatUsd8,
  projectedVaultApyBps,
  supplyAprBps,
  utilizationBps,
} from "@astrolend/sdk";
import type { PageTab } from "../components/Header";
import { Badge, Card, StatTile } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useApp } from "../lib/useProtocolData";

export function OverviewPage({ onNavigate }: { onNavigate: (tab: PageTab) => void }) {
  const { t } = useI18n();
  const { markets, vault, pricesUsd8 } = useApp();

  const priceOf = (feed: string) => pricesUsd8[feed] ?? (feed.includes("AUSD") ? 100_000_000n : 100_000_000n);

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

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-[#DBEAFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-7 sm:p-11">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#0B63F6]/10 blur-3xl" />
        <div className="relative grid items-center gap-10 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <Badge tone="info">
              <Sparkles size={12} /> {t.overview.badge}
            </Badge>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.12]">
              {t.overview.title}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              {t.overview.subtitle}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" onClick={() => onNavigate("earn")} className="btn-primary px-6 py-3">
                <TrendingUp size={17} /> {t.overview.ctaEarn}
                <ArrowRight size={16} />
              </button>
              <button type="button" onClick={() => onNavigate("markets")} className="btn-ghost px-6 py-3">
                <Coins size={17} /> {t.overview.ctaBorrow}
              </button>
            </div>
          </div>

          {/* 3-Layer Visual Stack Graphic */}
          <div className="space-y-3">
            <div className="rounded-2xl border border-[#BFDBFE] bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="label text-[#1D4ED8]">Layer 3 · Vaults</span>
                <Badge tone="ok">24h Timelock</Badge>
              </div>
              <div className="mt-1 font-bold text-slate-900">Astro Prime Yield (alAUSD)</div>
              <div className="mt-0.5 text-xs text-slate-500">Auto-allocated · Emergency Exit 0s</div>
            </div>
            <div className="mx-3 rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
              <div className="flex items-center justify-between">
                <span className="label text-[#0B63F6]">Layer 2 · Adapters</span>
                <Badge tone="info">Hot-Swappable</Badge>
              </div>
              <div className="mt-1 font-bold text-slate-900">Adaptive Curve + AstroOracle PoR</div>
              <div className="mt-0.5 text-xs text-slate-500">90% target utilization · Depeg & Bridge guards</div>
            </div>
            <div className="mx-6 rounded-2xl border border-slate-300 bg-slate-900 p-4 text-white">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">Layer 1 · Immutable Core</span>
                <Lock size={14} className="text-blue-300" />
              </div>
              <div className="mt-1 font-bold">Isolated Markets Ledger</div>
              <div className="mt-0.5 text-xs text-slate-300">Zero contagion · Escrow & reserve verification</div>
            </div>
          </div>
        </div>
      </section>

      {/* Protocol KPI Row */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label={t.overview.kpiTvl} value={formatUsd8(totalTvlUsd8)} sub="100% physically escrowed" />
        <StatTile label={t.overview.kpiBorrowed} value={formatUsd8(totalBorrowUsd8)} sub="Overcollateralized debt" />
        <StatTile label={t.overview.kpiVaultApy} value={formatBpsPct(vaultApy)} sub="Net of vault fees" />
        <StatTile label={t.overview.kpiMarkets} value={String(markets.length)} sub="Isolated per-pair risk" />
      </section>

      {/* 3-Layer Architecture Detail */}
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

      {/* Ecosystem Flywheel */}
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

      {/* Featured Launch Markets */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">{t.overview.featuredTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{t.overview.featuredSubtitle}</p>
          </div>
          <button type="button" onClick={() => onNavigate("markets")} className="btn-ghost text-xs">
            {t.overview.ctaBorrow} <ArrowRight size={14} />
          </button>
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
                {markets.map((m) => {
                  const util = utilizationBps(m.totalSupplyAssets, m.totalBorrowAssets);
                  const bApr = borrowRateToAprBps(m.borrowRatePerSecWad);
                  const sApr = supplyAprBps(bApr, util, m.feeBps);
                  const px = priceOf(m.loanFeedId);
                  const supUsd = collateralValueInLoan(m.totalSupplyAssets, px, 100_000_000n, m.loanDecimals, 8);
                  return (
                    <tr key={m.marketId} className="hover:bg-[#F4F8FF]/60">
                      <td className="px-5 py-4 font-bold text-slate-900">
                        {m.collAsset.toUpperCase()} / {m.loanAsset.toUpperCase()}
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

      {/* Security Guarantees Strip */}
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
    </div>
  );
}
