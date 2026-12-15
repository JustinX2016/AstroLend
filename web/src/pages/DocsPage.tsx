import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Flame,
  Layers,
  ShieldCheck,
  Sparkles,
  Terminal,
  TrendingUp,
} from "lucide-react";
import {
  WAD,
  formatUnits,
  liquidationIncentiveWad,
} from "@astrolend/sdk";
import { Badge, Card, cx } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { DOCS_CONTENT } from "../lib/i18n/docsData";
import { useApp } from "../lib/useProtocolData";

type DocsTab = "overview" | "economics" | "security" | "dev";

function gnowebLink(baseUrl: string, pkgPath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanPkg = pkgPath.replace(/^gno\.land/, "");
  return `${cleanBase}${cleanPkg}`;
}

export function DocsPage() {
  const { t, locale } = useI18n();
  const { net, markets, vault } = useApp();
  const [tab, setTab] = useState<DocsTab>("overview");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const doc = DOCS_CONTENT[locale] ?? DOCS_CONTENT.en;

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const sdkBorrowSnippet = `import { AstroLendClient, executeManifest } from "@astrolend/sdk";

const client = new AstroLendClient({ network: "onyx" });
const markets = await client.getMarkets();
const wethAusd = markets.find((m) => m.collAsset === "weth") ?? markets[0];

// Single-popup Adena transaction with fresh Ed25519 oracle bundle
const tx = await client.withFreshPrice(
  wethAusd.collFeedId,
  (packedObs) =>
    client.buildBorrowTx({
      caller: userAddress,
      marketId: wethAusd.marketId,
      assets: 300_000_000n, // 300 aUSD
      packedObs,
    }),
  { fresh: true },
  wethAusd.loanFeedId
);
await executeManifest(window.adena, tx, { expectedChainId: "onyx-1" });`;

  const sdkLoopSnippet = `import {
  AstroLendClient,
  executeManifest,
  quoteDeleverage,
  quoteFlashLoop,
} from "@astrolend/sdk";

const client = new AstroLendClient({ network: "onyx" });
const [markets, desk] = await Promise.all([client.getMarkets(), client.getSwapDesk()]);
const salpAusd = markets.find((m) => m.collAsset === "salp")!;
const spreadBps = desk?.assets.find((a) => a.assetId === "salp")?.spreadBps ?? 20;

// 1) Open 2.0x atomic leverage in one Adena popup
const loopQuote = quoteFlashLoop({
  userCollAmt: 500_000_000n, // 500 sALP
  leverageBps: 20_000,       // 2.00x
  collUsd8: 99_800_000n,
  loanUsd8: 100_000_000n,
  collDecimals: 6,
  loanDecimals: 6,
  lltvBps: salpAusd.lltvBps,
  spreadBps,
});
const loopTx = await client.withFreshPrice("SALP/USD", (packedObs) =>
  client.buildLeverageLongTx({
    caller: userAddress,
    market: salpAusd,
    userCollAmt: loopQuote.userCollAmt,
    flashAusdAmt: loopQuote.flashAusdAmt,
    minCollSwapped: (loopQuote.swappedColl * 99n) / 100n,
    packedObs,
  })
);
await executeManifest(window.adena, loopTx, { expectedChainId: "onyx-1" });

// 2) Partially unwind 50% while keeping maximum collateral
const pos = await client.getPosition(salpAusd.marketId, userAddress);
const unwindQuote = quoteDeleverage({
  posCollateral: pos.collateral,
  posBorrowShares: pos.borrowShares,
  totalBorrowAssets: salpAusd.totalBorrowAssets,
  totalBorrowShares: salpAusd.totalBorrowShares,
  unwindBps: 5_000,
  mode: "keep_collateral",
  collUsd8: 99_800_000n,
  loanUsd8: 100_000_000n,
  collDecimals: 6,
  loanDecimals: 6,
  lltvBps: salpAusd.lltvBps,
  spreadBps,
  slippageBps: 100,
});
const unwindTx = await client.withFreshPrice("SALP/USD", (packedObs) =>
  client.buildDeleverageTx({
    caller: userAddress,
    marketId: salpAusd.marketId,
    collToSwap: unwindQuote.collToSwap,
    repayShares: unwindQuote.repayShares,
    minAusdOut: unwindQuote.minAusdOut,
    packedObs,
  })
);
await executeManifest(window.adena, unwindTx, { expectedChainId: "onyx-1" });`;

  const liveHighlights = doc.highlights.map((h, idx) => {
    if (idx === 1 && markets.length > 0) {
      return { ...h, value: `${markets.length} Markets` };
    }
    if (idx === 2 && vault?.timelockSec) {
      const hrs = Math.round(vault.timelockSec / 3600);
      return { ...h, value: `${hrs}h / 0s` };
    }
    return h;
  });

  const tabs: Array<{ id: DocsTab; label: string; icon: typeof BookOpen }> = [
    { id: "overview", label: doc.tabOverview, icon: BookOpen },
    { id: "economics", label: doc.tabEconomics, icon: TrendingUp },
    { id: "security", label: doc.tabSecurity, icon: ShieldCheck },
    { id: "dev", label: doc.tabDev, icon: Code2 },
  ];

  const collKindLabel = (kind: number): string => {
    if (kind === 0) return "Native ugnot";
    if (kind === 2) return "AstroPerp LP";
    return "GRC-20";
  };

  return (
    <div className="space-y-8 pb-16">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">{t.docs.title}</h1>
        <p className="mt-1.5 text-sm text-slate-600">{t.docs.subtitle}</p>
      </div>

      {/* 4-Tab Bar */}
      <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          return (
            <button
              key={tb.id}
              type="button"
              onClick={() => setTab(tb.id)}
              className={cx(
                "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition",
                tab === tb.id ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Icon size={15} /> {tb.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLATFORM & ARCHITECTURE */}
      {tab === "overview" && (
        <div className="space-y-8">
          {/* Hero Summary */}
          <section className="relative overflow-hidden rounded-3xl border border-[#DBEAFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-6 sm:p-9">
            <Badge tone="info">
              <Sparkles size={12} /> {doc.heroBadge}
            </Badge>
            <h2 className="mt-4 max-w-3xl text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {doc.heroTitle}
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {doc.heroSubtitle}
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {liveHighlights.map((h) => (
                <div key={h.label} className="rounded-2xl border border-[#DBEAFE] bg-white p-4 shadow-xs">
                  <div className="label">{h.label}</div>
                  <div className="num mt-1.5 text-2xl font-extrabold text-[#0B63F6]">{h.value}</div>
                  <div className="mt-1 text-xs text-slate-500">{h.sub}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Problems Solved Table */}
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{doc.problemTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.problemSubtitle}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {doc.comparisons.map((c) => (
                <div key={c.challenge} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="text-sm font-bold text-slate-900">{c.challenge}</div>
                  <div className="mt-3 space-y-2.5 text-xs leading-relaxed">
                    <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-3 text-rose-900">
                      <span className="font-bold uppercase tracking-wider text-rose-700">{doc.legacyCol}: </span>
                      {c.legacyIssue}
                    </div>
                    <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/70 p-3 text-[#1E3A8A]">
                      <span className="font-bold uppercase tracking-wider text-[#0B63F6]">{doc.astroCol}: </span>
                      {c.astroSolution}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* 3-Layer SVG Architecture + Layer Details */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{doc.archTitle}</h2>
                <p className="mt-1 text-sm text-slate-600">{doc.archSubtitle}</p>
              </div>
              <Badge tone="info">
                <Layers size={12} /> {doc.diagramTitle}
              </Badge>
            </div>

            <div className="mt-5 overflow-x-auto rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
              <svg viewBox="0 0 820 270" className="mx-auto min-w-[660px] max-w-4xl">
                <defs>
                  <marker id="arrowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0B63F6" />
                  </marker>
                </defs>

                {/* Layer 3 */}
                <rect x="20" y="14" width="540" height="64" rx="14" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="1.5" />
                <text x="36" y="36" fontSize="11" fontWeight="700" fill="#1D4ED8">LAYER 3 · CURATED VAULTS & 1-CLICK ROUTER</text>
                <text x="36" y="56" fontSize="12" fill="#334155">Prime Vault (alAUSD, 24h Timelock) · LeverageLong / Deleverage Router</text>

                {/* Layer 2 */}
                <rect x="20" y="102" width="540" height="64" rx="14" fill="#FFFFFF" stroke="#60A5FA" strokeWidth="1.5" />
                <text x="36" y="124" fontSize="11" fontWeight="700" fill="#0B63F6">LAYER 2 · HOT-SWAPPABLE ADAPTERS</text>
                <text x="36" y="144" fontSize="12" fill="#334155">Adaptive IRM (90% Target) · Oracle & PoR Adapter · Perp LP NAV · Swap Desk</text>

                {/* Layer 1 */}
                <rect x="20" y="190" width="540" height="66" rx="14" fill="#EFF6FF" stroke="#0B63F6" strokeWidth="2" />
                <text x="36" y="213" fontSize="11" fontWeight="800" fill="#1E3A8A">LAYER 1 · IMMUTABLE ISOLATED CORE LEDGER</text>
                <text x="36" y="233" fontSize="12" fill="#1E3A8A">5 Isolated Markets · Virtual Shares · Two-Step Bad Debt · 0.05% Flash Loans</text>

                {/* Vertical Connectors */}
                <line x1="290" y1="78" x2="290" y2="100" stroke="#0B63F6" strokeWidth="2" markerEnd="url(#arrowBlue)" />
                <line x1="290" y1="166" x2="290" y2="188" stroke="#0B63F6" strokeWidth="2" markerEnd="url(#arrowBlue)" />

                {/* External Ecosystem Column */}
                <rect x="595" y="14" width="205" height="68" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="611" y="37" fontSize="11" fontWeight="700" fill="#0F172A">AstroUSD (aUSD)</text>
                <text x="611" y="57" fontSize="11" fill="#475569">Stablecoin Base Liquidity</text>

                <rect x="595" y="100" width="205" height="68" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="611" y="123" fontSize="11" fontWeight="700" fill="#0F172A">AstroOracle + PoR v2</text>
                <text x="611" y="143" fontSize="11" fill="#475569">Ed25519 Feeds & Bridge Guard</text>

                <rect x="595" y="188" width="205" height="68" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="611" y="211" fontSize="11" fontWeight="700" fill="#0F172A">AstroPerpetual</text>
                <text x="611" y="231" fontSize="11" fill="#475569">sALP & ALP Yield Collateral</text>

                <line x1="595" y1="48" x2="562" y2="48" stroke="#0B63F6" strokeWidth="1.5" markerEnd="url(#arrowBlue)" />
                <line x1="595" y1="134" x2="562" y2="134" stroke="#0B63F6" strokeWidth="1.5" markerEnd="url(#arrowBlue)" />
                <line x1="595" y1="222" x2="562" y2="148" stroke="#0B63F6" strokeWidth="1.5" markerEnd="url(#arrowBlue)" />
              </svg>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-3">
              {doc.archLayers.map((layer) => (
                <div key={layer.tag} className="rounded-2xl border border-slate-200 bg-white p-5">
                  <Badge tone="info">{layer.tag}</Badge>
                  <h3 className="mt-3 text-base font-bold text-slate-900">{layer.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{layer.summary}</p>
                  <ul className="mt-3.5 space-y-2 border-t border-slate-100 pt-3">
                    {layer.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-xs text-slate-700">
                        <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Card>

          {/* AstroTeam Ecosystem Flywheel */}
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{doc.flywheelTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.flywheelSubtitle}</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {doc.flywheelSteps.map((step, i) => (
                <div
                  key={step.product}
                  className="relative flex flex-col justify-between rounded-2xl border border-[#DBEAFE] bg-[#F4F8FF]/70 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="num text-[11px] font-bold text-[#0B63F6]">0{i + 1}</span>
                      {i < doc.flywheelSteps.length - 1 && (
                        <ArrowRight size={14} className="hidden text-[#0B63F6] lg:block" />
                      )}
                    </div>
                    <div className="mt-2 text-sm font-extrabold text-slate-900">{step.product}</div>
                    <div className="text-[11px] font-semibold text-[#1D4ED8]">{step.role}</div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{step.flow}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* Plain-Language User Walkthroughs */}
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{doc.guidesTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.guidesSubtitle}</p>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              {doc.userGuides.map((guide) => (
                <div key={guide.title} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                  <Badge tone="ok">{guide.badge}</Badge>
                  <h3 className="mt-2.5 text-base font-bold text-slate-900">{guide.title}</h3>
                  <ol className="mt-3 space-y-2">
                    {guide.steps.map((s, idx) => (
                      <li key={s} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700">
                        <span className="num grid h-5 w-5 shrink-0 place-items-center rounded-md bg-[#0B63F6] text-[11px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <span>{s}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: MARKETS & ECONOMICS */}
      {tab === "economics" && (
        <div className="space-y-8">
          <Card className="overflow-hidden p-0">
            <div className="p-6">
              <h2 className="text-xl font-bold text-slate-900">{doc.marketsTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{doc.marketsSubtitle}</p>
              <p className="mt-1 text-xs text-slate-500">{doc.marketMatrixNote}</p>
            </div>
            <div className="overflow-x-auto border-t border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-[#F8FAFF] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">{doc.colPair}</th>
                    <th className="px-5 py-3.5">{doc.colCollateral}</th>
                    <th className="px-5 py-3.5">{doc.colLltv}</th>
                    <th className="px-5 py-3.5">{doc.colLif}</th>
                    <th className="px-5 py-3.5">{doc.colFee}</th>
                    <th className="px-5 py-3.5">{doc.colGuard}</th>
                    <th className="px-5 py-3.5">{doc.colLiveSupplyBorrow}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {markets.map((m) => {
                    const lifBps = Number(((liquidationIncentiveWad(m.lltvBps) - WAD) * 10_000n) / WAD);
                    const guard = m.collPorReserveId
                      ? `PoR (${m.collPorReserveId})`
                      : m.collKind === 2
                      ? "Perp NAV + Cooldown"
                      : m.collFeedId;
                    return (
                      <tr key={m.marketId} className="hover:bg-[#F4F8FF]/60">
                        <td className="px-5 py-3.5 font-bold text-slate-900">
                          {m.collAsset.toUpperCase()} / {m.loanAsset.toUpperCase()}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{collKindLabel(m.collKind)}</td>
                        <td className="num px-5 py-3.5 font-semibold">{(m.lltvBps / 100).toFixed(0)}%</td>
                        <td className="num px-5 py-3.5 text-emerald-700">+{(lifBps / 100).toFixed(2)}%</td>
                        <td className="num px-5 py-3.5">{(m.feeBps / 100).toFixed(0)}%</td>
                        <td className="px-5 py-3.5">
                          <Badge tone={m.collPorReserveId || m.collKind === 2 ? "info" : "muted"}>{guard}</Badge>
                        </td>
                        <td className="num px-5 py-3.5 text-xs text-slate-700">
                          {formatUnits(m.totalSupplyAssets, m.loanDecimals, 2)} /{" "}
                          {formatUnits(m.totalBorrowAssets, m.loanDecimals, 2)} {m.loanAsset.toUpperCase()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Adaptive IRM Curve */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{doc.irmTitle}</h2>
                <p className="mt-1 text-sm text-slate-600">{doc.irmSubtitle}</p>
              </div>
              <Badge tone="info">90% Utilization Target</Badge>
            </div>
            <div className="mt-5 grid gap-6 lg:grid-cols-[340px_1fr]">
              <div className="flex flex-col justify-center rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
                <svg viewBox="0 0 320 130" className="w-full overflow-visible">
                  <line x1="270" y1="12" x2="270" y2="112" stroke="#93C5FD" strokeDasharray="4 4" strokeWidth="1.5" />
                  <text x="266" y="124" fontSize="10" fontWeight="700" fill="#1D4ED8" textAnchor="end">
                    90% Target
                  </text>
                  <line x1="12" y1="112" x2="306" y2="112" stroke="#CBD5E1" strokeWidth="1.5" />
                  <polyline
                    fill="none"
                    stroke="#0B63F6"
                    strokeWidth="3"
                    strokeLinecap="round"
                    points="12,102 100,95 190,85 270,74 285,48 302,16"
                  />
                  <circle cx="270" cy="74" r="5" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2" />
                </svg>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {doc.irmPoints.map((pt) => (
                  <div key={pt.zone} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <div className="num text-xs font-bold text-[#0B63F6]">{pt.zone}</div>
                    <div className="mt-1.5 text-sm font-bold text-slate-900">{pt.title}</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{pt.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          {/* Commercial Revenue Model */}
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{doc.revenueTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.revenueSubtitle}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {doc.revenuePillars.map((rev) => (
                <div key={rev.name} className="rounded-2xl border border-slate-200 bg-[#F8FAFF]/70 p-4">
                  <div className="text-sm font-bold text-slate-900">{rev.name}</div>
                  <div className="mt-2 space-y-1 text-xs">
                    <div>
                      <span className="text-slate-500">{doc.revenueRateLabel}: </span>
                      <span className="num font-semibold text-[#0B63F6]">{rev.rate}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">{doc.revenueAllocLabel}: </span>
                      <span className="font-semibold text-emerald-700">{rev.allocation}</span>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{rev.desc}</p>
                </div>
              ))}
            </div>

            <div className="mt-7 border-t border-slate-200 pt-6">
              <h3 className="text-base font-bold text-slate-900">{doc.unitEconTitle}</h3>
              <p className="mt-1 text-xs text-slate-500">{doc.unitEconNote}</p>
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                {doc.unitEconTiers.map((tier) => (
                  <div key={tier.tvl} className="rounded-2xl border border-[#BFDBFE] bg-[#F4F8FF] p-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">{doc.unitEconTvlLabel}</div>
                    <div className="num mt-1 text-2xl font-extrabold text-[#0B63F6]">{tier.tvl}</div>
                    <div className="mt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600">{doc.unitEconLenderLabel}</span>
                        <span className="num font-bold text-slate-900">{tier.lenderYield}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">{doc.unitEconRevLabel}</span>
                        <span className="num font-bold text-emerald-700">{tier.protocolRevenue}</span>
                      </div>
                    </div>
                    <div className="mt-3 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#1E3A8A]">
                      {tier.highlight}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: SECURITY & ROADMAP */}
      {tab === "security" && (
        <div className="space-y-8">
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{doc.securityTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.securitySubtitle}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {doc.guarantees.map((g) => (
                <div key={g.title} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <Badge tone="ok">{g.badge}</Badge>
                  <h3 className="mt-2.5 text-sm font-bold text-slate-900">{g.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{g.desc}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="p-6">
              <h2 className="text-xl font-bold text-slate-900">{doc.govTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{doc.govSubtitle}</p>
            </div>
            <div className="overflow-x-auto border-t border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-[#F8FAFF] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">{doc.govRoleCol}</th>
                    <th className="px-5 py-3.5">{doc.govScopeCol}</th>
                    <th className="px-5 py-3.5">{doc.govLimitCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {doc.govRoles.map((r) => (
                    <tr key={r.role}>
                      <td className="px-5 py-3.5 font-bold text-slate-900">{r.role}</td>
                      <td className="px-5 py-3.5 text-xs text-slate-700">{r.scope}</td>
                      <td className="px-5 py-3.5 text-xs font-medium text-[#1D4ED8]">{r.limit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{doc.roadmapTitle}</h2>
                <p className="mt-1 text-sm text-slate-600">{doc.roadmapSubtitle}</p>
              </div>
              <Badge tone="info">
                <Flame size={12} /> Onyx-1 → gnoland-1
              </Badge>
            </div>
            <div className="mt-5 space-y-4">
              {doc.roadmapPhases.map((rp) => {
                const tone = rp.status === "live" ? "ok" : rp.status === "next" ? "info" : "muted";
                return (
                  <div
                    key={rp.phase}
                    className={cx(
                      "rounded-2xl border p-5",
                      rp.status === "live"
                        ? "border-emerald-200 bg-emerald-50/40"
                        : rp.status === "next"
                        ? "border-[#BFDBFE] bg-[#F4F8FF]/70"
                        : "border-slate-200 bg-slate-50/60"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="num text-xs font-bold uppercase tracking-wider text-slate-500">{rp.phase}</span>
                      <Badge tone={tone}>{rp.statusLabel}</Badge>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{rp.title}</h3>
                    <ul className="mt-3 space-y-1.5">
                      {rp.items.map((it) => (
                        <li key={it} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
                          <CheckCircle2
                            size={14}
                            className={cx(
                              "mt-0.5 shrink-0",
                              rp.status === "live"
                                ? "text-emerald-600"
                                : rp.status === "next"
                                ? "text-[#0B63F6]"
                                : "text-slate-400"
                            )}
                          />
                          <span>{it}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: DEVELOPER & SDK */}
      {tab === "dev" && (
        <div className="space-y-6">
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{doc.devTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.devSubtitle}</p>

            <h3 className="mt-6 text-sm font-bold text-slate-900">{doc.realmsTitle}</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {Object.entries(net.realms).map(([key, path]) => (
                <div key={key} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="label">{key}</div>
                    <div className="num mt-0.5 truncate text-xs font-medium text-[#1D4ED8]">{path}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => copyText(`realm_${key}`, String(path))}
                      title={doc.copyLabel}
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-[#0B63F6]"
                    >
                      {copiedKey === `realm_${key}` ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                    </button>
                    <a
                      href={gnowebLink(net.gnowebUrl, String(path))}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-[#0B63F6]"
                      title="Open on gnoweb"
                    >
                      <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal size={16} className="text-[#0B63F6]" />
                <h3 className="font-bold text-slate-900">{doc.sdkBorrowTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => copyText("sdk_borrow", sdkBorrowSnippet)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                {copiedKey === "sdk_borrow" ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copiedKey === "sdk_borrow" ? doc.copiedLabel : doc.copyLabel}
              </button>
            </div>
            <pre className="num mt-3 overflow-x-auto rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-xs leading-relaxed text-slate-800">
              {sdkBorrowSnippet}
            </pre>
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal size={16} className="text-[#0B63F6]" />
                <h3 className="font-bold text-slate-900">{doc.sdkLoopTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => copyText("sdk_loop", sdkLoopSnippet)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                {copiedKey === "sdk_loop" ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copiedKey === "sdk_loop" ? doc.copiedLabel : doc.copyLabel}
              </button>
            </div>
            <pre className="num mt-3 overflow-x-auto rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-xs leading-relaxed text-slate-800">
              {sdkLoopSnippet}
            </pre>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-900">{doc.apiTitle}</h3>
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-200">
              {doc.apiEndpoints.map((ep) => (
                <div key={ep.path} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone="info">{ep.method}</Badge>
                      <code className="num text-xs font-bold text-slate-900">{ep.path}</code>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{ep.desc}</p>
                  </div>
                  <a
                    href={ep.path}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-ghost px-3 py-1.5 text-xs"
                  >
                    {doc.openJsonLabel} <ExternalLink size={12} />
                  </a>
                </div>
              ))}
            </div>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-900">{doc.gasTitle}</h3>
            </div>
            <div className="overflow-x-auto border-t border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-[#F8FAFF] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">{doc.gasActionCol}</th>
                    <th className="px-5 py-3">{doc.gasWantedCol}</th>
                    <th className="px-5 py-3">{doc.gasFeeCol}</th>
                    <th className="px-5 py-3">{doc.gasNoteCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {doc.gasRows.map((row) => (
                    <tr key={row.action}>
                      <td className="px-5 py-3.5 font-semibold text-slate-900">{row.action}</td>
                      <td className="num px-5 py-3.5 text-[#0B63F6]">{row.gasWanted}</td>
                      <td className="num px-5 py-3.5">{row.maxFee}</td>
                      <td className="px-5 py-3.5 text-slate-600">{row.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
