import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Compass,
  Copy,
  ExternalLink,
  Flame,
  HardDrive,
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
import { ProductGuidesView } from "../components/ProductGuides";
import { Badge, Card, cx } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { DOCS_CONTENT } from "../lib/i18n/docsData";
import { STORAGE_DOCS } from "../lib/i18n/storageDocsData";
import { USER_GUIDES } from "../lib/i18n/userGuidesData";
import { buildRouteUrl, shouldInterceptClick, type DocsTab, type PageTab } from "../lib/router";
import { useApp } from "../lib/useProtocolData";

function gnowebLink(baseUrl: string, pkgPath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const cleanPkg = pkgPath.replace(/^gno\.land/, "");
  return `${cleanBase}${cleanPkg}`;
}

export function DocsPage({
  activeTab,
  onSelectTab,
  onNavigate,
}: {
  activeTab?: DocsTab;
  onSelectTab?: (tab: DocsTab) => void;
  onNavigate?: (tab: PageTab, opts?: { docsTab?: DocsTab }) => void;
}) {
  const { t, locale } = useI18n();
  const { net, markets, vault } = useApp();
  const [internalTab, setInternalTab] = useState<DocsTab>(activeTab ?? "overview");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (activeTab && activeTab !== internalTab) {
      setInternalTab(activeTab);
    }
  }, [activeTab]);

  const tab = activeTab ?? internalTab;
  const selectTab = (next: DocsTab) => {
    setInternalTab(next);
    onSelectTab?.(next);
  };

  const doc = DOCS_CONTENT[locale] ?? DOCS_CONTENT.en;
  const stDoc = (STORAGE_DOCS[locale] ?? STORAGE_DOCS.en).docs;
  const guidesCopy = USER_GUIDES[locale] ?? USER_GUIDES.en;

  const copyText = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const sdkBorrowSnippet = `import { AstroLendClient, executeManifest } from "@astrolend/sdk";

const client = new AstroLendClient({ network: "${net.id}" });
const markets = await client.getMarkets();
const targetMarket = markets.find((m) => m.collAsset === "ugnot") ?? markets[0];

// Single-popup Adena transaction with fresh Ed25519 oracle bundle
const tx = await client.withFreshPrice(
  targetMarket.collFeedId,
  (packedObs) =>
    client.buildBorrowTx({
      caller: userAddress,
      marketId: targetMarket.marketId,
      assets: 300_000_000n, // 300 ${net.tokens.ausd?.symbol ?? "aUSD"}
      packedObs,
    }),
  { fresh: true },
  targetMarket.loanFeedId
);
await executeManifest(window.adena, tx, { expectedChainId: "${net.chainId}" });`;

  const sdkLoopSnippet = `import {
  AstroLendClient,
  executeManifest,
  quoteDeleverage,
  quoteFlashLoop,
} from "@astrolend/sdk";

const client = new AstroLendClient({ network: "${net.id}" });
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
await executeManifest(window.adena, loopTx, { expectedChainId: "${net.chainId}" });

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
await executeManifest(window.adena, unwindTx, { expectedChainId: "${net.chainId}" });`;

  const gnoTtlSnippet = `package my_dapp

import (
    "chain/runtime"
    "time"
    "gno.land/p/${net.namespace}/${net.prefix}/ttl_v2"
)

// Store up to 30-day expiring records backed by storage_vault_v2 GNOT
var stateStore = ttl_v2.NewStore(3600, 30*86400)

func WriteTempOrder(cur realm, key, payload string, ttlSec int64) {
    caller := runtime.PreviousRealm().Address()
    stateStore.Set(key, payload, caller, ttlSec, time.Now().Unix())
}

// Implement ttl_v2.Prunable so permissionless sweepers unlock GNOT via SweepLease()
func PruneExpired(cur realm, maxItems int) (uint64, uint64) {
    return stateStore.Prune(maxItems, time.Now().Unix())
}`;

  const sdkStorageSnippet = `import { AstroLendClient, executeManifest } from "@astrolend/sdk";

const client = new AstroLendClient({ network: "${net.id}" });

// 1) Deposit GNOT to storage_vault_v2 and mint liquid stGNOT shares
const depositTx = client.buildVaultDepositGnotTx({
  caller: userAddress,
  ugnotAmount: 25_000_000n, // 25 GNOT
});
await executeManifest(window.adena, depositTx, { expectedChainId: "${net.chainId}" });

// 2) Harvest stGNOT storage rent yield & repay Core aUSD debt automatically
const harvestTx = client.buildStGnotHarvestRepayTx({
  caller: userAddress,
  marketId: "mkt_stgnot_ausd",
});
await executeManifest(window.adena, harvestTx, { expectedChainId: "${net.chainId}" });

// 3) Keeper: sweep expired items in Dutch auction for aUSD bounty profit
const sweepTx = await client.withFreshPrice("GNOT/USD", (packedObs) =>
  client.buildVaultSweepLeaseTx({
    caller: userAddress,
    leaseId: 1n,
    maxItems: 25,
    minBountyAusd: 100_000n,
    packedObs,
  }),
  { fresh: true },
  "AUSD/USD"
);
await executeManifest(window.adena, sweepTx, { expectedChainId: "${net.chainId}" });`;

  const storageRealmEntries: Array<{ key: string; path: string }> = [
    { key: "storageVault (v2)", path: net.realms.storageVault ?? net.realms.storageVaultV2 ?? "" },
    { key: "bountyDutch (v2)", path: net.realms.bountyDutchV2 ?? net.realms.bountyDutchV1 ?? "" },
    { key: "adpStgnot (v2)", path: net.realms.adpStgnot ?? net.realms.adpStgnotV2 ?? "" },
    { key: "storageGrants (v2)", path: net.realms.storageGrants ?? net.realms.storageGrantsV2 ?? "" },
    { key: "storageRegistry", path: net.realms.storageRegistry ?? "" },
    { key: "ttlShowcase (v2)", path: net.realms.ttlShowcase ?? net.realms.ttlShowcaseV2 ?? "" },
    { key: "ttlDemo (v2)", path: net.realms.ttlDemo ?? net.realms.ttlDemoV2 ?? "" },
  ].filter((item) => Boolean(item.path));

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
    { id: "guides", label: guidesCopy.tabLabel, icon: Compass },
    { id: "storage", label: stDoc.tabLabel, icon: HardDrive },
    { id: "economics", label: doc.tabEconomics, icon: TrendingUp },
    { id: "security", label: doc.tabSecurity, icon: ShieldCheck },
    { id: "dev", label: doc.tabDev, icon: Code2 },
  ];

  const collKindLabel = (kind: number, collAsset?: string): string => {
    const asset = (collAsset ?? "").toLowerCase();
    if (kind === 0) return "Native ugnot";
    if (asset === "stgnot") return "stGNOT Storage";
    if (asset === "allp" || asset === "allp_v2") return "AstroLock LP";
    if (kind === 2) return "AstroPerp LP";
    return "GRC-20";
  };

  return (
    <div className="space-y-8 pb-16">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">{t.docs.title}</h1>
        <p className="mt-1.5 text-sm text-slate-600">{t.docs.subtitle}</p>
      </div>

      {/* 5-Tab Bar synced with /docs/<tab> routes */}
      <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
        {tabs.map((tb) => {
          const Icon = tb.icon;
          return (
            <a
              key={tb.id}
              href={buildRouteUrl("docs", { docsTab: tb.id })}
              onClick={(e) => {
                if (!shouldInterceptClick(e)) return;
                e.preventDefault();
                selectTab(tb.id);
              }}
              className={cx(
                "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition",
                tab === tb.id ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600 hover:text-slate-900"
              )}
            >
              <Icon size={15} /> {tb.label}
            </a>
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
                <text x="36" y="144" fontSize="12" fill="#334155">Adaptive IRM (90% Target) · Oracle & PoR · Perp LP · stGNOT · Swap Desk</text>

                {/* Layer 1 */}
                <rect x="20" y="190" width="540" height="66" rx="14" fill="#EFF6FF" stroke="#0B63F6" strokeWidth="2" />
                <text x="36" y="213" fontSize="11" fontWeight="800" fill="#1E3A8A">LAYER 1 · IMMUTABLE ISOLATED CORE LEDGER</text>
                <text x="36" y="233" fontSize="12" fill="#1E3A8A">Isolated Markets · Virtual Shares · Two-Step Bad Debt · 0.05% Flash Loans</text>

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
                <text x="611" y="211" fontSize="11" fontWeight="700" fill="#0F172A">AstroPerp & Storage</text>
                <text x="611" y="231" fontSize="11" fill="#475569">sALP/ALP & stGNOT Collateral</text>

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

      {/* TAB 2: STEP-BY-STEP PRODUCT USER GUIDES */}
      {tab === "guides" && <ProductGuidesView onNavigate={onNavigate} />}

      {/* TAB 3: STORAGE POOL & STORAGE MARKET */}
      {tab === "storage" && (
        <div className="min-w-0 space-y-8">
          {/* Storage Hero */}
          <section className="relative overflow-hidden rounded-3xl border border-[#DBEAFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-6 sm:p-9">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Badge tone="info">
                <HardDrive size={12} /> {stDoc.heroBadge}
              </Badge>
              <a
                href={buildRouteUrl("storage")}
                onClick={(e) => {
                  if (!onNavigate || !shouldInterceptClick(e)) return;
                  e.preventDefault();
                  onNavigate("storage");
                }}
                className="btn-primary px-4 py-2 text-xs"
              >
                <HardDrive size={14} /> {stDoc.ctaOpenApp} <ArrowRight size={14} />
              </a>
            </div>
            <h2 className="mt-4 max-w-3xl text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {stDoc.heroTitle}
            </h2>
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {stDoc.heroSubtitle}
            </p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {stDoc.highlights.map((h) => (
                <div key={h.label} className="rounded-2xl border border-[#DBEAFE] bg-white p-4 shadow-xs">
                  <div className="label">{h.label}</div>
                  <div className="num mt-1.5 text-xl font-extrabold text-[#0B63F6]">{h.value}</div>
                  <div className="mt-1 text-xs text-slate-500">{h.sub}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Problem vs Solution */}
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{stDoc.problemTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{stDoc.problemSubtitle}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {stDoc.comparisons.map((c) => (
                <div key={c.challenge} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="text-sm font-bold text-slate-900">{c.challenge}</div>
                  <div className="mt-3 space-y-2.5 text-xs leading-relaxed">
                    <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-3 text-rose-900">
                      <span className="font-bold uppercase tracking-wider text-rose-700">{stDoc.legacyLabel}: </span>
                      {c.legacy}
                    </div>
                    <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF]/70 p-3 text-[#1E3A8A]">
                      <span className="font-bold uppercase tracking-wider text-[#0B63F6]">{stDoc.solutionLabel}: </span>
                      {c.solution}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* 4-Layer Modular Storage Architecture Diagram + Cards */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{stDoc.archTitle}</h2>
                <p className="mt-1 text-sm text-slate-600">{stDoc.archSubtitle}</p>
              </div>
              <Badge tone="info">
                <Layers size={12} /> {stDoc.diagramBadge}
              </Badge>
            </div>

            <div className="mt-5 overflow-x-auto rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
              <svg viewBox="0 0 820 276" className="mx-auto min-w-[660px] max-w-4xl">
                <defs>
                  <marker id="stArrowBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0B63F6" />
                  </marker>
                </defs>

                {/* Layer 4 */}
                <rect x="20" y="12" width="540" height="52" rx="12" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="1.5" />
                <text x="36" y="33" fontSize="11" fontWeight="700" fill="#1D4ED8">LAYER 4 · DISCOVERY &amp; MULTI-VERTICAL SHOWCASES</text>
                <text x="36" y="51" fontSize="11.5" fill="#334155">storage_registry (Hot-Swappable Index) · ttl_showcase_v2 · ttl_demo_v2</text>

                {/* Layer 3 */}
                <rect x="20" y="78" width="540" height="54" rx="12" fill="#FFFFFF" stroke="#60A5FA" strokeWidth="1.5" />
                <text x="36" y="99" fontSize="11" fontWeight="700" fill="#0B63F6">LAYER 3 · FINANCIALIZATION &amp; B2B GRANTS</text>
                <text x="36" y="118" fontSize="11.5" fill="#334155">adp_stgnot_v2 (Self-Repaying aUSD Credit) · storage_grants_v2 (DAO Paymaster)</text>

                {/* Layer 2 */}
                <rect x="20" y="146" width="540" height="54" rx="12" fill="#EFF6FF" stroke="#0B63F6" strokeWidth="2" />
                <text x="36" y="167" fontSize="11" fontWeight="800" fill="#1E3A8A">LAYER 2 · VAULT CUSTODY &amp; DUTCH AUCTION BOUNTIES</text>
                <text x="36" y="186" fontSize="11.5" fill="#1E3A8A">storage_vault_v2 (stGNOT + GNOT Sponsor Pool) · bounty_dutch_v2 (Byte &amp; Age Curve)</text>

                {/* Layer 1 */}
                <rect x="20" y="214" width="540" height="50" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="36" y="234" fontSize="11" fontWeight="700" fill="#334155">LAYER 1 · EXPIRING STATE PRIMITIVES</text>
                <text x="36" y="252" fontSize="11.5" fill="#475569">p/astrolend/ttl_v2 (Dual Expiry AVL) · p/astrolend/storage_if (Interfaces)</text>

                <line x1="290" y1="64" x2="290" y2="76" stroke="#0B63F6" strokeWidth="1.8" markerEnd="url(#stArrowBlue)" />
                <line x1="290" y1="132" x2="290" y2="144" stroke="#0B63F6" strokeWidth="1.8" markerEnd="url(#stArrowBlue)" />
                <line x1="290" y1="200" x2="290" y2="212" stroke="#0B63F6" strokeWidth="1.8" markerEnd="url(#stArrowBlue)" />

                {/* External Flows */}
                <rect x="595" y="20" width="205" height="72" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="611" y="45" fontSize="11" fontWeight="700" fill="#0F172A">AstroLend Core v1</text>
                <text x="611" y="66" fontSize="11" fill="#475569">60% LLTV · Self-Repay Debt</text>

                <rect x="595" y="110" width="205" height="72" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="611" y="135" fontSize="11" fontWeight="700" fill="#0F172A">GnoVM Storage Rate</text>
                <text x="611" y="156" fontSize="11" fill="#475569">100 ugnot / byte Locked</text>

                <rect x="595" y="198" width="205" height="64" rx="12" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x="611" y="222" fontSize="11" fontWeight="700" fill="#0F172A">Permissionless Keepers</text>
                <text x="611" y="242" fontSize="11" fill="#475569">SweepLease → Free GNOT</text>

                <line x1="595" y1="56" x2="562" y2="104" stroke="#0B63F6" strokeWidth="1.5" markerEnd="url(#stArrowBlue)" />
                <line x1="595" y1="146" x2="562" y2="168" stroke="#0B63F6" strokeWidth="1.5" markerEnd="url(#stArrowBlue)" />
                <line x1="595" y1="228" x2="562" y2="180" stroke="#0B63F6" strokeWidth="1.5" markerEnd="url(#stArrowBlue)" />
              </svg>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {stDoc.layers.map((layer) => (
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

          {/* 4 Commercial Revenue Streams */}
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{stDoc.revenueTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{stDoc.revenueSubtitle}</p>
            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {stDoc.revenueStreams.map((rev) => (
                <div key={rev.name} className="rounded-2xl border border-slate-200 bg-[#F8FAFF]/70 p-4">
                  <div className="text-sm font-bold text-slate-900">{rev.name}</div>
                  <div className="mt-2 space-y-1 text-xs">
                    <div>
                      <span className="text-slate-500">{stDoc.rateLabel}: </span>
                      <span className="num font-semibold text-[#0B63F6]">{rev.rate}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">{stDoc.allocLabel}: </span>
                      <span className="font-semibold text-emerald-700">{rev.allocation}</span>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600">{rev.desc}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* Role Walkthroughs */}
          <Card>
            <h2 className="text-xl font-bold text-slate-900">{stDoc.guidesTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{stDoc.guidesSubtitle}</p>
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              {stDoc.guides.map((guide) => (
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

          {/* Active Storage Realms Table */}
          {storageRealmEntries.length > 0 && (
            <Card className="min-w-0 overflow-hidden">
              <h2 className="text-xl font-bold text-slate-900">{stDoc.realmsTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{stDoc.realmsSubtitle}</p>
              <div className="mt-4 grid min-w-0 gap-3 sm:grid-cols-2">
                {storageRealmEntries.map((item) => (
                  <div key={item.key} className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="label">{item.key}</div>
                      <div className="num mt-0.5 truncate text-xs font-medium text-[#1D4ED8]">{item.path}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => copyText(`st_${item.key}`, item.path)}
                        title={doc.copyLabel}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 hover:text-[#0B63F6]"
                      >
                        {copiedKey === `st_${item.key}` ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                      </button>
                      <a
                        href={gnowebLink(net.gnowebUrl, item.path)}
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
          )}

          {/* Developer Quickstart Code Blocks */}
          <Card className="min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 size={16} className="text-[#0B63F6]" />
                <h3 className="font-bold text-slate-900">{stDoc.devGnoTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => copyText("st_gno", gnoTtlSnippet)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                {copiedKey === "st_gno" ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copiedKey === "st_gno" ? doc.copiedLabel : doc.copyLabel}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">{stDoc.devGnoDesc}</p>
            <pre className="num mt-3 max-w-full overflow-x-auto rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-xs leading-relaxed text-slate-800">
              {gnoTtlSnippet}
            </pre>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal size={16} className="text-[#0B63F6]" />
                <h3 className="font-bold text-slate-900">{stDoc.devSdkTitle}</h3>
              </div>
              <button
                type="button"
                onClick={() => copyText("st_sdk", sdkStorageSnippet)}
                className="btn-ghost px-3 py-1.5 text-xs"
              >
                {copiedKey === "st_sdk" ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copiedKey === "st_sdk" ? doc.copiedLabel : doc.copyLabel}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-600">{stDoc.devSdkDesc}</p>
            <pre className="num mt-3 max-w-full overflow-x-auto rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-xs leading-relaxed text-slate-800">
              {sdkStorageSnippet}
            </pre>
          </Card>
        </div>
      )}

      {/* TAB 3: MARKETS & ECONOMICS */}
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
                    const assetLower = m.collAsset.toLowerCase();
                    const guard = m.collPorReserveId
                      ? `PoR (${m.collPorReserveId})`
                      : assetLower === "stgnot"
                      ? "stGNOT NAV + Cooldown"
                      : assetLower === "allp" || assetLower === "allp_v2"
                      ? "Fair-LP NAV + Dutch Buyout"
                      : m.collKind === 2
                      ? "Perp NAV + Cooldown"
                      : m.collFeedId;
                    return (
                      <tr key={m.marketId} className="hover:bg-[#F4F8FF]/60">
                        <td className="px-5 py-3.5 font-bold text-slate-900">
                          {m.collAsset.toUpperCase()} / {m.loanAsset.toUpperCase()}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-600">{collKindLabel(m.collKind, m.collAsset)}</td>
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
          </Card>
        </div>
      )}

      {/* TAB 4: SECURITY & ROADMAP */}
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
              <Badge tone="ok">
                <Flame size={12} /> gnoland-1 Mainnet Live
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

      {/* TAB 5: DEVELOPER & SDK */}
      {tab === "dev" && (
        <div className="min-w-0 space-y-6">
          <Card className="min-w-0 overflow-hidden">
            <h2 className="text-xl font-bold text-slate-900">{doc.devTitle}</h2>
            <p className="mt-1 text-sm text-slate-600">{doc.devSubtitle}</p>

            <h3 className="mt-6 text-sm font-bold text-slate-900">{doc.realmsTitle}</h3>
            <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
              {Object.entries(net.realms)
                .filter(([, path]) => Boolean(path))
                .map(([key, path]) => (
                  <div key={key} className="flex min-w-0 items-center justify-between gap-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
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

          <Card className="min-w-0 overflow-hidden">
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
            <pre className="num mt-3 max-w-full overflow-x-auto rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-xs leading-relaxed text-slate-800">
              {sdkBorrowSnippet}
            </pre>
          </Card>

          <Card className="min-w-0 overflow-hidden">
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
            <pre className="num mt-3 max-w-full overflow-x-auto rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 text-xs leading-relaxed text-slate-800">
              {sdkLoopSnippet}
            </pre>
          </Card>

          <Card className="min-w-0 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive size={16} className="text-[#0B63F6]" />
                <h3 className="font-bold text-slate-900">Gno Storage Market &amp; Expiring State (/p/astrolend/ttl_v2)</h3>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="info">100 ugnot / byte</Badge>
                <a
                  href={buildRouteUrl("docs", { docsTab: "storage" })}
                  onClick={(e) => {
                    if (!shouldInterceptClick(e)) return;
                    e.preventDefault();
                    selectTab("storage");
                  }}
                  className="btn-ghost px-3 py-1 text-xs"
                >
                  {t.nav.storageDocs} <ArrowRight size={12} />
                </a>
              </div>
            </div>
            <p className="mt-2 break-words text-xs leading-relaxed text-slate-600">
              dApps embed <code className="break-all font-mono font-semibold text-[#1D4ED8]">gno.land/p/{net.namespace}/{net.prefix}/ttl_v2</code> to index ephemeral state in dual AVL trees and bind <code className="font-mono font-semibold text-[#1D4ED8]">ttl_v2.Prunable</code> to <code className="font-mono font-semibold text-[#1D4ED8]">storage_vault_v2.SweepLease()</code> + <code className="font-mono font-semibold text-[#1D4ED8]">bounty_dutch_v2</code> for permissionless GNOT reclamation + aUSD sweeper bounties.
            </p>
          </Card>

          <Card className="min-w-0 overflow-hidden p-0">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-900">{doc.apiTitle}</h3>
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-200">
              {doc.apiEndpoints.map((ep) => (
                <div key={ep.path} className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="info">{ep.method}</Badge>
                      <code className="num break-all text-xs font-bold text-slate-900">{ep.path}</code>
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

          <Card className="min-w-0 overflow-hidden p-0">
            <div className="p-6">
              <h3 className="text-lg font-bold text-slate-900">{doc.gasTitle}</h3>
            </div>
            <div className="w-full max-w-full overflow-x-auto border-t border-slate-200">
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
