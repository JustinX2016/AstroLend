import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Coins,
  Copy,
  Database,
  Flame,
  Gamepad2,
  HardDrive,
  HeartHandshake,
  HelpCircle,
  Layers,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatBpsPct, formatUnits, formatUnitsPlain, formatUsd8, isGnoAddress, parseUnits } from "@astrolend/sdk";
import { ProductGuideModal } from "../components/ProductGuides";
import { Badge, Card, StatTile, cx, shortAddr } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { DAPP_METRICS_COPY } from "../lib/i18n/dappMetricsCopy";
import { USER_GUIDES } from "../lib/i18n/userGuidesData";
import { sanitizeDisplayText } from "../lib/sanitize";
import { useApp } from "../lib/useProtocolData";
import { useUserMetrics } from "../lib/useUserMetrics";
import type { ActionTab } from "./MarketsPage";

type StorageTab = "lenders" | "leases" | "grants" | "auctions";
type ShowcaseVertical = "orderbook" | "game" | "oracle";
type CalcRole = "lender" | "dapp";

const STORAGE_UGNOT_PER_BYTE = 100n;
const MAX_BOUNTY_ITEM_AUSD = 10_000_000n;
const MAX_BOUNTY_SWEEP_AUSD = 50_000_000n;

const TTL_STARTER_SNIPPET = `import (
  "time"
  "gno.land/p/astrolend/ttl_v2"
  "gno.land/r/astrolend/storage_vault_v1"
)

var store = ttl_v2.NewStore(60, 90*86_400)

func PruneExpired(_ realm, max int) (uint64, uint64) { return store.Prune(max, time.Now().Unix()) }
func ExpiredCount(now int64) uint64                 { return store.ExpiredCount(now) }
func StatsJSON(now int64) string                    { return store.StatsJSON(now) }

// Implement OldestExpiredAt(now int64) (int64, bool) for Dutch-auction keeper escalation,
// then call storage_vault_v1.BindPrunable(cross(cur), leaseID, prunableHandle).`;

function safeParseUnits(raw: string, dec: number): bigint | null {
  try {
    const clean = raw.trim();
    if (!clean || !/^\d+(\.\d+)?$/.test(clean)) return null;
    const v = parseUnits(clean, dec);
    return v > 0n ? v : null;
  } catch {
    return null;
  }
}

function formatAgeSince(tsSec: number, nowSec: number): string {
  if (!tsSec || nowSec <= tsSec) return "0s";
  const diff = nowSec - tsSec;
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s`;
  return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`;
}

export function StoragePoolPage({
  onOpenMarket,
  onOpenDocs,
  onOpenGuides,
}: {
  onOpenMarket?: (marketId: string, tab?: ActionTab) => void;
  onOpenDocs?: () => void;
  onOpenGuides?: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = DAPP_METRICS_COPY[locale] ?? DAPP_METRICS_COPY.en;
  const guideCopy = USER_GUIDES[locale] ?? USER_GUIDES.en;
  const suite = t.storagePool.suite;
  const {
    net,
    client,
    adena,
    markets,
    storageVault,
    storageVaultLender,
    storagePool,
    storageLender,
    stGnotAdapter,
    stGnotPendingYield,
    storageGrants,
    ttlShowcase,
    ttlBoard,
    pricesUsd8,
    balances,
    requestTx,
  } = useApp();
  const metrics = useUserMetrics();

  const [tab, setTab] = useState<StorageTab>("lenders");
  const [formErr, setFormErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  const [showFeeModel, setShowFeeModel] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showCalc, setShowCalc] = useState(false);
  const [showDevCode, setShowDevCode] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  // Tab 1: Lenders & stGNOT
  const [supplyAmt, setSupplyAmt] = useState("10");
  const [withdrawAmt, setWithdrawAmt] = useState("5");
  const [withdrawAllShares, setWithdrawAllShares] = useState(false);
  const [transferTo, setTransferTo] = useState("");
  const [transferAmt, setTransferAmt] = useState("1");
  const [showLegacyMigration, setShowLegacyMigration] = useState(false);
  const [calcRole, setCalcRole] = useState<CalcRole>("lender");
  const [calcGnotStr, setCalcGnotStr] = useState("15");

  // Tab 2: Leases & Multi-Vertical Showcase
  const defaultShowcaseRealm = net.realms.ttlShowcaseV1 ?? net.realms.ttlDemo ?? "";
  const [leaseLabel, setLeaseLabel] = useState("AstroDEX Orderbook");
  const [targetRealm, setTargetRealm] = useState(defaultShowcaseRealm);
  const [sponsorAddr, setSponsorAddr] = useState("");
  const [leaseGnot, setLeaseGnot] = useState("5");
  const [leaseAusd, setLeaseAusd] = useState("25");
  const [bountyItem, setBountyItem] = useState("0.20");
  const [repayInputs, setRepayInputs] = useState<Record<string, string>>({});
  const [vertical, setVertical] = useState<ShowcaseVertical>("orderbook");
  const [showItemId, setShowItemId] = useState("ord-1001");
  const [showPayload, setShowPayload] = useState('{"pair":"GNOT/aUSD","side":"bid","px":"2.00"}');
  const [showTtl, setShowTtl] = useState(60);

  // Tab 3: DAO Grants & Rev-Share
  const [grantName, setGrantName] = useState("Gno Ecosystem Cohort #1");
  const [grantMaxGnot, setGrantMaxGnot] = useState("25");
  const [grantMaxAusd, setGrantMaxAusd] = useState("100");
  const [fundInputs, setFundInputs] = useState<Record<string, string>>({});
  const [spProgId, setSpProgId] = useState("1");
  const [spLabel, setSpLabel] = useState("Seeded Game dApp");
  const [spRealm, setSpRealm] = useState(defaultShowcaseRealm);
  const [spTenant, setSpTenant] = useState("");
  const [spGnot, setSpGnot] = useState("5");
  const [spDepAusd, setSpDepAusd] = useState("25");
  const [revInputs, setRevInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    const id = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (adena.address) {
      if (!sponsorAddr) setSponsorAddr(adena.address);
      if (!spTenant) setSpTenant(adena.address);
    }
  }, [adena.address, sponsorAddr, spTenant]);

  useEffect(() => {
    if (defaultShowcaseRealm) {
      if (!targetRealm) setTargetRealm(defaultShowcaseRealm);
      if (!spRealm) setSpRealm(defaultShowcaseRealm);
    }
  }, [defaultShowcaseRealm, targetRealm, spRealm]);

  const vault = storageVault ?? storagePool;
  const storagePrice =
    vault?.storagePriceUgnot && vault.storagePriceUgnot > 0n ? vault.storagePriceUgnot : STORAGE_UGNOT_PER_BYTE;
  const totalGnot = vault?.totalGnotAssets ?? 0n;
  const leasedGnot = vault?.totalLeasedGnot ?? 0n;
  const idleGnot = vault?.idleUgnot ?? 0n;
  const pooledKb = Number(totalGnot / storagePrice) / 1024;
  const financedKb = Number(leasedGnot / storagePrice) / 1024;

  const gnotPriceUsd8 = pricesUsd8["GNOT/USD"] ?? 200_000_000n;
  const ausdPriceUsd8 = pricesUsd8["AUSD/USD"] ?? 100_000_000n;
  const stgnotNavUsd8 =
    stGnotAdapter?.discountedNavUsd8 && stGnotAdapter.discountedNavUsd8 > 0n
      ? stGnotAdapter.discountedNavUsd8
      : (gnotPriceUsd8 * 97n) / 100n;

  const currentRentAprBps = BigInt(vault?.rentAprBps ?? 675);
  const protocolFeeBps = BigInt(vault?.protocolFeeBps ?? 1500);
  const minCollRatioBps = BigInt(vault?.minCollRatioBps ?? 16_000);

  const stGnotMarket = useMemo(() => markets.find((m) => m.collAsset === "stgnot"), [markets]);
  const stGnotDebtRow = useMemo(
    () => metrics.borrowRows.find((r) => r.market.collAsset === "stgnot" && r.pos.borrowShares > 0n),
    [metrics.borrowRows]
  );
  const hasUserStorageActivity = Boolean(
    metrics.storageStakedGnot > 0n ||
      (storageVaultLender?.pendingYieldAusd ?? 0n) > 0n ||
      stGnotPendingYield > 0n ||
      stGnotDebtRow
  );

  const calcStats = useMemo(() => {
    const ug = safeParseUnits(calcGnotStr || "0", 6) ?? 0n;
    const bytes = ug / storagePrice;
    const kb = Number(bytes) / 1024;
    const gnotUsd8 = (ug * gnotPriceUsd8) / 1_000_000n;
    const minCollAusd =
      ausdPriceUsd8 > 0n ? (ug * gnotPriceUsd8 * minCollRatioBps) / (ausdPriceUsd8 * 10_000n) : 0n;
    const annualRentAusd = (gnotUsd8 * currentRentAprBps) / (10_000n * 100n);
    const utilFactor = vault?.utilizationBps ? BigInt(vault.utilizationBps) : 3_333n;
    const netLenderYieldAusd =
      (annualRentAusd * (10_000n - protocolFeeBps) * utilFactor) / (10_000n * 10_000n);
    return { bytes, kb, minCollAusd, annualRentAusd, netLenderYieldAusd };
  }, [calcGnotStr, storagePrice, gnotPriceUsd8, ausdPriceUsd8, minCollRatioBps, currentRentAprBps, protocolFeeBps, vault?.utilizationBps]);

  const leaseCostQuote = useMemo(() => {
    const gAmt = safeParseUnits(leaseGnot || "0", 6) ?? 0n;
    if (gAmt === 0n || ausdPriceUsd8 === 0n) return { minAusd: 0n, origFeeAusd: 0n };
    const valueAusd = (gAmt * gnotPriceUsd8) / ausdPriceUsd8;
    const origFeeAusd = (valueAusd * BigInt(vault?.originationFeeBps ?? 50)) / 10_000n;
    const minAusd = (gAmt * gnotPriceUsd8 * minCollRatioBps) / (ausdPriceUsd8 * 10_000n);
    return { minAusd, origFeeAusd };
  }, [leaseGnot, gnotPriceUsd8, ausdPriceUsd8, minCollRatioBps, vault?.originationFeeBps]);

  const activeVaultLeases = useMemo(
    () => (storageVault?.leases ?? []).filter((l) => l.active),
    [storageVault]
  );

  const sweepAuctions = useMemo(
    () =>
      activeVaultLeases.filter(
        (l) => l.hasPrunable && l.expiredCount > 0n && l.leasedUgnot > 0n
      ),
    [activeVaultLeases]
  );

  const hasLegacyBalance = Boolean(
    (storageLender && (storageLender.shares > 0n || storageLender.pendingYieldAusd > 0n)) ||
      (storagePool && storagePool.totalGnotAssets > 0n)
  );

  // ---------------- Handlers ----------------

  const handleDepositVault = () => {
    setFormErr(null);
    const ug = safeParseUnits(supplyAmt, 6);
    if (!ug || ug > balances.ugnot) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    requestTx({
      title: `${t.storagePool.depositBtn} (${formatUnits(ug, 6, 2)} GNOT -> stGNOT)`,
      summary: [
        { label: t.storagePool.amountGnot, value: `${formatUnits(ug, 6, 2)} GNOT` },
        { label: suite.stGnotNavLabel, value: `$${formatUnits(stgnotNavUsd8, 8, 4)}` },
      ],
      build: (caller) => client.buildVaultDepositGnotTx({ caller, ugnotAmount: ug }),
    });
  };

  const handleWithdrawVault = () => {
    setFormErr(null);
    const userShares = storageVaultLender?.shares ?? balances.stgnot;
    if (withdrawAllShares) {
      if (userShares === 0n) {
        setFormErr(t.storagePool.invalidInput);
        return;
      }
      requestTx({
        title: `${t.storagePool.withdrawBtn} (100% stGNOT)`,
        summary: [{ label: t.storagePool.yourShares, value: formatUnits(userShares, 9, 4) }],
        build: (caller) => client.buildVaultWithdrawGnotTx({ caller, shares: userShares }),
      });
      return;
    }
    const ug = safeParseUnits(withdrawAmt, 6);
    if (!ug || ug > idleGnot || (storageVaultLender && ug > storageVaultLender.gnotValue)) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    requestTx({
      title: `${t.storagePool.withdrawBtn} (${formatUnits(ug, 6, 2)} GNOT)`,
      summary: [{ label: t.storagePool.amountGnot, value: `${formatUnits(ug, 6, 2)} GNOT` }],
      build: (caller) => client.buildVaultWithdrawGnotTx({ caller, assets: ug }),
    });
  };

  const handleTransferStGnot = () => {
    setFormErr(null);
    const cleanTo = transferTo.trim();
    const sh = safeParseUnits(transferAmt, 9);
    const avail = balances.stgnot;
    if (!isGnoAddress(cleanTo) || !sh || sh > avail) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    requestTx({
      title: suite.transferBtn,
      summary: [
        { label: suite.transferToPlaceholder, value: shortAddr(cleanTo) },
        { label: suite.transferSharesAmt, value: `${formatUnits(sh, 9, 4)} stGNOT` },
      ],
      build: (caller) => client.buildVaultTransferSharesTx({ caller, to: cleanTo, shares: sh }),
    });
  };

  const handleOpenLease = () => {
    setFormErr(null);
    const label = sanitizeDisplayText(leaseLabel).slice(0, 60);
    const realmP = targetRealm.trim();
    const sp = sponsorAddr.trim();
    const gAmt = safeParseUnits(leaseGnot, 6);
    const aAmt = safeParseUnits(leaseAusd, 6);
    const bAmt = safeParseUnits(bountyItem, 6);
    if (!label || !isGnoAddress(sp) || !gAmt || gAmt < 100_000n || !aAmt || !bAmt) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    if (bAmt > MAX_BOUNTY_ITEM_AUSD || aAmt > balances.ausd || gAmt > idleGnot) {
      setFormErr(t.storagePool.bountyCapHint);
      return;
    }
    if (leaseCostQuote.minAusd > 0n && aAmt < leaseCostQuote.minAusd + leaseCostQuote.origFeeAusd) {
      setFormErr(`${t.storagePool.minReqAusd}: >= ${formatUnits(leaseCostQuote.minAusd + leaseCostQuote.origFeeAusd, 6, 2)} aUSD`);
      return;
    }
    requestTx({
      title: `${t.storagePool.openLeaseBtn} (${label})`,
      feedId: "GNOT/USD",
      loanFeedId: "AUSD/USD",
      summary: [
        { label: t.storagePool.leaseLabel, value: label },
        { label: t.storagePool.leaseGnotAmt, value: `${formatUnits(gAmt, 6, 2)} GNOT` },
        { label: t.storagePool.ausdCollAmt, value: `${formatUnits(aAmt, 6, 2)} aUSD` },
      ],
      build: (caller, packedObs) =>
        client.buildVaultOpenLeaseTx({
          caller,
          label,
          targetRealmPath: realmP,
          sponsorAddr: sp,
          leasedUgnot: gAmt,
          ausdDeposit: aAmt,
          bountyPerItemAusd: bAmt,
          maxBountySweepAusd: bAmt * 10n > MAX_BOUNTY_SWEEP_AUSD ? MAX_BOUNTY_SWEEP_AUSD : bAmt * 10n,
          packedObs,
        }),
    });
  };

  const handleWriteShowcase = () => {
    setFormErr(null);
    const id = sanitizeDisplayText(showItemId).slice(0, 48);
    const payload = sanitizeDisplayText(showPayload).slice(0, 512);
    if (!id || !payload) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    const fee = ttlShowcase?.routeFeeAusd ?? 0n;
    requestTx({
      title: suite.showcasePostBtn,
      summary: [
        { label: suite.showcaseTitle, value: `${vertical.toUpperCase()} · ${id}` },
        { label: t.storagePool.postTtl, value: `${showTtl}s` },
        ...(fee > 0n ? [{ label: t.storagePool.postFeeBadge, value: `${formatUnits(fee, 6, 2)} aUSD` }] : []),
      ],
      build: (caller) => {
        if (vertical === "game") {
          return client.buildShowcaseGameSessionTx({ caller, sessionId: id, payload, ttlSec: showTtl, feeAusd: fee });
        }
        if (vertical === "oracle") {
          return client.buildShowcaseCacheOracleTx({ caller, cacheKey: id, payload, ttlSec: showTtl, feeAusd: fee });
        }
        return client.buildShowcasePlaceOrderTx({ caller, orderId: id, payload, ttlSec: showTtl, feeAusd: fee });
      },
    });
  };

  const handleCreateGrant = () => {
    setFormErr(null);
    const name = sanitizeDisplayText(grantName).slice(0, 60);
    const maxG = safeParseUnits(grantMaxGnot, 6);
    const maxA = safeParseUnits(grantMaxAusd, 6);
    if (!name || !maxG || !maxA) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    requestTx({
      title: suite.createGrantBtn,
      summary: [
        { label: suite.grantNameLabel, value: name },
        { label: suite.grantMaxGnotLabel, value: `${formatUnits(maxG, 6, 2)} GNOT` },
        { label: suite.grantMaxAusdLabel, value: `${formatUnits(maxA, 6, 2)} aUSD` },
      ],
      build: (caller) =>
        client.buildCreateGrantProgramTx({ caller, name, maxLeaseUgnot: maxG, maxDepositAusd: maxA }),
    });
  };

  const handleSponsorLease = () => {
    setFormErr(null);
    const pid = Number(spProgId);
    const label = sanitizeDisplayText(spLabel).slice(0, 60);
    const tenant = spTenant.trim();
    const gAmt = safeParseUnits(spGnot, 6);
    const dAmt = safeParseUnits(spDepAusd, 6);
    if (!Number.isSafeInteger(pid) || pid <= 0 || !label || !isGnoAddress(tenant) || !gAmt || !dAmt) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    requestTx({
      title: `${suite.sponsorLeaseBtn} (${label})`,
      feedId: "GNOT/USD",
      loanFeedId: "AUSD/USD",
      summary: [
        { label: suite.tenantAddrLabel, value: shortAddr(tenant) },
        { label: t.storagePool.leaseGnotAmt, value: `${formatUnits(gAmt, 6, 2)} GNOT` },
        { label: suite.initDepositLabel, value: `${formatUnits(dAmt, 6, 2)} aUSD` },
      ],
      build: (caller, packedObs) =>
        client.buildSponsorRealmLeaseTx({
          caller,
          programId: BigInt(pid),
          label,
          targetRealmPath: spRealm.trim(),
          tenant,
          sponsorAddr: caller,
          leasedUgnot: gAmt,
          initialDepositAusd: dAmt,
          packedObs,
        }),
    });
  };

  const copySnippet = () => {
    navigator.clipboard?.writeText(TTL_STARTER_SNIPPET).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* Header Banner */}
      <div className="rounded-2xl border border-[#DBEAFE] bg-gradient-to-br from-white via-[#F8FAFF] to-[#EFF6FF] p-6 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <Badge tone="info">
              <HardDrive size={12} /> {t.storagePool.badge}
            </Badge>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900">
              {t.storagePool.title}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
              {t.storagePool.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {vault && (
              <>
                <Badge tone="ok">
                  <ShieldCheck size={12} /> {vault.bountyPolicyId || "dutch_linear_v1"}
                </Badge>
                {vault.paused && (
                  <Badge tone="danger">
                    <AlertTriangle size={12} /> PAUSED
                  </Badge>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="btn-ghost bg-white px-3.5 py-2 text-xs"
            >
              <HelpCircle size={14} className="text-[#0B63F6]" /> {guideCopy.guideBtnLabel}
            </button>
          </div>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          tone="brand"
          label={t.storagePool.kpiPooled}
          value={`${formatUnits(totalGnot, 6, 2)} GNOT`}
          sub={`${pooledKb.toFixed(1)} KB · ${financedKb.toFixed(1)} KB ${t.storagePool.kpiCapacitySub}`}
        />
        <StatTile
          tone="ok"
          label={t.storagePool.kpiUtil}
          highlight={`${((vault?.rentAprBps ?? 675) / 100).toFixed(2)}% APR`}
          value={`${((vault?.utilizationBps ?? 0) / 100).toFixed(1)}%`}
          sub={t.storagePool.kpiAprSub}
        />
        <StatTile
          tone="ok"
          label={t.storagePool.kpiYield}
          value={`${formatUnits(vault?.totalRentCollectedAusd ?? 0n, 6, 2)} aUSD`}
          sub={`${formatUnits(vault?.insuranceReserveAusd ?? 0n, 6, 2)} aUSD ${suite.vaultReserveLabel}`}
        />
        <StatTile
          label={t.storagePool.kpiReclaimed}
          value={`${(vault?.totalPrunedItems ?? 0n).toString()} ${t.storagePool.itemsUnit}`}
          sub={`${(vault?.totalFreedBytes ?? 0n).toString()} ${t.storagePool.kpiReclaimedSub}`}
        />
      </div>

      {/* Collapsible Commercial 4-Stream Revenue Model Strip */}
      <div className="rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] px-4 py-3">
        <button
          type="button"
          onClick={() => setShowFeeModel((v) => !v)}
          className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Coins size={15} className="text-[#0B63F6]" />
            <span className="font-extrabold uppercase tracking-wider text-[#1E3A8A]">
              {copy.showFeeModel}
            </span>
            <span className="text-slate-600">{suite.treasurySplitNote}</span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0B63F6]">
            {showFeeModel ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </span>
        </button>
        {showFeeModel && (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
              {suite.origFeeLabel}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
              {suite.rentFeeLabel}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
              {suite.sweeperRakeLabel}
            </div>
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
              {suite.grantsFeeLabel}
            </div>
          </div>
        )}
      </div>

      {/* 4-Tab Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "lenders", label: suite.tabLenders, icon: Coins },
            { id: "leases", label: suite.tabLeases, icon: Layers },
            { id: "grants", label: suite.tabGrants, icon: HeartHandshake },
            { id: "auctions", label: `${suite.tabAuctions} (${sweepAuctions.length})`, icon: Flame },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setFormErr(null);
              }}
              className={cx(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition",
                tab === item.id
                  ? "bg-[#0B63F6] text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:border-[#BFDBFE] hover:text-[#0B63F6]"
              )}
            >
              <Icon size={15} /> {item.label}
            </button>
          );
        })}
      </div>

      {formErr && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{formErr}</span>
        </div>
      )}

      {/* ==================== TAB 1: LENDERS & STGNOT ==================== */}
      {tab === "lenders" && (
        <div className="space-y-6">
          {hasUserStorageActivity && (
            <Card className="border-emerald-200 bg-linear-to-r from-emerald-50/70 via-white to-[#F4F8FF]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles size={16} className="text-emerald-600" />
                  <h2 className="text-base font-extrabold text-slate-900">{copy.storageEarningsTitle}</h2>
                </div>
                <Badge tone="ok">{formatBpsPct(metrics.storageNetAprBps)} Net APR</Badge>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="label">{copy.stakedValueLabel}</div>
                  <div className="num mt-1 text-xl font-extrabold text-slate-900">
                    {formatUnits(metrics.storageStakedGnot, 6, 2)} GNOT
                  </div>
                  <div className="num text-xs text-slate-500">{formatUsd8(metrics.storageStakedUsd8)}</div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                  <div className="label">{copy.estAnnualYield}</div>
                  <div className="num mt-1 text-xl font-extrabold text-emerald-700">
                    +{formatUsd8(metrics.storageAnnualYieldUsd8)} {copy.perYear}
                  </div>
                  <div className="num text-xs text-slate-500">
                    ~{formatUsd8(metrics.storageAnnualYieldUsd8 / 12n)} {copy.perMonth}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                  <div className="label">{copy.claimableYield}</div>
                  <div className="num mt-1 text-xl font-extrabold text-emerald-700">
                    +{formatUnits(storageVaultLender?.pendingYieldAusd ?? 0n, 6, 4)} aUSD
                  </div>
                  {(storageVaultLender?.pendingYieldAusd ?? 0n) > 0n && (
                    <button
                      type="button"
                      onClick={() =>
                        requestTx({
                          title: t.storagePool.claimYieldBtn,
                          summary: [
                            { label: t.storagePool.yourPendingAusd, value: `${formatUnits(storageVaultLender!.pendingYieldAusd, 6, 4)} aUSD` },
                          ],
                          build: (caller) => client.buildVaultClaimYieldTx({ caller }),
                        })
                      }
                      className="mt-1.5 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                    >
                      {t.storagePool.claimYieldBtn}
                    </button>
                  )}
                </div>

                {stGnotDebtRow ? (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/75 p-3.5">
                    <div className="flex items-center justify-between gap-1">
                      <div className="label">{copy.stGnotActiveDebtLabel}</div>
                      <Badge tone={stGnotDebtRow.hfNum >= 1.35 ? "ok" : "warn"}>
                        HF {Number.isFinite(stGnotDebtRow.hfNum) ? stGnotDebtRow.hfNum.toFixed(2) : "—"}
                      </Badge>
                    </div>
                    <div className="num mt-1 text-xl font-extrabold text-rose-700">
                      {formatUnits(stGnotDebtRow.debtAssets, stGnotDebtRow.market.loanDecimals, 2)} aUSD
                    </div>
                    {stGnotPendingYield > 0n && (
                      <div className="num text-[11px] font-semibold text-emerald-700">
                        {copy.autoRepayReadyLabel}: +{formatUnits(stGnotPendingYield, 6, 4)} aUSD
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-3.5">
                    <div className="label">{copy.autoRepayReadyLabel}</div>
                    <div className="num mt-1 text-xl font-extrabold text-[#0B63F6]">
                      +{formatUnits(stGnotPendingYield, 6, 4)} aUSD
                    </div>
                    <div className="text-xs text-slate-500">adp_stgnot_v2</div>
                  </div>
                )}
              </div>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Supply / Withdraw / Claim Yield */}
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">{t.storagePool.supplyTitle}</h2>
                  <p className="mt-1 text-xs text-slate-600">{t.storagePool.supplyDesc}</p>
                </div>
                <Badge tone="info">{t.storagePool.idleLiq}: {formatUnits(idleGnot, 6, 2)} GNOT</Badge>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-3.5 text-xs">
                <div>
                  <div className="text-slate-500">{suite.stGnotBalanceLabel}</div>
                  <div className="num mt-1 font-extrabold text-slate-900">
                    {formatUnits(storageVaultLender?.shares ?? balances.stgnot, 9, 3)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.storagePool.yourGnotVal}</div>
                  <div className="num mt-1 font-extrabold text-slate-900">
                    {formatUnits(storageVaultLender?.gnotValue ?? 0n, 6, 2)} GNOT
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{t.storagePool.yourPendingAusd}</div>
                  <div className="num mt-1 font-extrabold text-[#0B63F6]">
                    {formatUnits(storageVaultLender?.pendingYieldAusd ?? 0n, 6, 4)} aUSD
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4">
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.amountGnot}</label>
                  <input
                    type="text"
                    value={supplyAmt}
                    onChange={(e) => setSupplyAmt(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-[#0B63F6] focus:outline-none"
                  />
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{t.portfolio.walletAssetsTitle}: {formatUnits(balances.ugnot, 6, 2)} GNOT</span>
                    <button
                      type="button"
                      onClick={() => setSupplyAmt(formatUnitsPlain(balances.ugnot > 1_000_000n ? balances.ugnot - 1_000_000n : 0n, 6, 6))}
                      className="font-bold text-[#0B63F6] hover:underline"
                    >
                      MAX
                    </button>
                  </div>
                  <button type="button" onClick={handleDepositVault} className="btn-primary mt-3 w-full text-xs">
                    {t.storagePool.depositBtn}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700">{t.storagePool.amountGnot}</label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <input
                        type="checkbox"
                        checked={withdrawAllShares}
                        onChange={(e) => setWithdrawAllShares(e.target.checked)}
                      />
                      Max stGNOT
                    </label>
                  </div>
                  <input
                    type="text"
                    disabled={withdrawAllShares}
                    value={withdrawAllShares ? formatUnitsPlain(storageVaultLender?.gnotValue ?? 0n, 6, 6) : withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-900 disabled:bg-slate-50 focus:border-[#0B63F6] focus:outline-none"
                  />
                  <div className="mt-1.5 text-[11px] text-slate-500">
                    {t.storagePool.idleLiq}: {formatUnits(idleGnot, 6, 2)} GNOT
                  </div>
                  <button
                    type="button"
                    onClick={handleWithdrawVault}
                    className="btn-ghost mt-3 w-full border border-slate-200 text-xs"
                  >
                    {t.storagePool.withdrawBtn}
                  </button>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-[11px] text-slate-500">{suite.cooldownNote}</span>
                <button
                  type="button"
                  disabled={!storageVaultLender || storageVaultLender.pendingYieldAusd === 0n}
                  onClick={() =>
                    requestTx({
                      title: t.storagePool.claimYieldBtn,
                      summary: [
                        { label: t.storagePool.yourPendingAusd, value: `${formatUnits(storageVaultLender?.pendingYieldAusd ?? 0n, 6, 4)} aUSD` },
                      ],
                      build: (caller) => client.buildVaultClaimYieldTx({ caller }),
                    })
                  }
                  className="btn-primary shrink-0 px-4 py-2 text-xs disabled:opacity-50"
                >
                  {t.storagePool.claimYieldBtn}
                </button>
              </div>
            </Card>

            {/* Right Column: stGNOT Collateral & Transfer + Calculator */}
            <div className="space-y-6">
              <Card>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">{suite.stGnotBalanceLabel}</h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {suite.stGnotNavLabel}: <span className="num font-bold text-[#0B63F6]">${formatUnits(stgnotNavUsd8, 8, 4)}</span>
                    </p>
                  </div>
                  <Badge tone="ok">60% LLTV</Badge>
                </div>

                {stGnotPendingYield > 0n && (
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs">
                    <span className="font-semibold text-emerald-900">
                      {suite.stGnotPendingBorrowYield}: {formatUnits(stGnotPendingYield, 6, 4)} aUSD
                    </span>
                    {stGnotMarket && (
                      <button
                        type="button"
                        onClick={() =>
                          requestTx({
                            title: suite.harvestStgnotBtn,
                            summary: [{ label: suite.stGnotPendingBorrowYield, value: `${formatUnits(stGnotPendingYield, 6, 4)} aUSD` }],
                            build: (caller) => client.buildStGnotHarvestRepayTx({ caller, marketId: stGnotMarket.marketId, borrower: caller }),
                          })
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white hover:bg-emerald-700"
                      >
                        {suite.harvestStgnotBtn}
                      </button>
                    )}
                  </div>
                )}

                {stGnotMarket && onOpenMarket && (
                  <button
                    type="button"
                    onClick={() => onOpenMarket(stGnotMarket.marketId, "collateral")}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-2.5 text-xs font-bold text-[#0B63F6] transition hover:bg-[#DBEAFE]"
                  >
                    {suite.stGnotBorrowCta} <ArrowRight size={14} />
                  </button>
                )}

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowTransfer((v) => !v)}
                    className="flex w-full items-center justify-between text-left text-xs font-bold text-slate-700 hover:text-[#0B63F6]"
                  >
                    <span className="flex items-center gap-2">
                      <Send size={13} className="text-[#0B63F6]" /> {copy.showTransfer}
                    </span>
                    {showTransfer ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>

                  {showTransfer && (
                    <div className="mt-2.5">
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          type="text"
                          value={transferTo}
                          onChange={(e) => setTransferTo(e.target.value)}
                          placeholder={suite.transferToPlaceholder}
                          className="sm:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[#0B63F6] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={transferAmt}
                          onChange={(e) => setTransferAmt(e.target.value)}
                          placeholder={suite.transferSharesAmt}
                          className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-900 focus:border-[#0B63F6] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleTransferStGnot}
                        className="btn-ghost mt-2.5 w-full border border-slate-200 text-xs"
                      >
                        {suite.transferBtn}
                      </button>
                    </div>
                  )}
                </div>
              </Card>

              <Card>
                <button
                  type="button"
                  onClick={() => setShowCalc((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 text-left"
                >
                  <div className="flex items-center gap-2">
                    <Calculator size={16} className="text-[#0B63F6]" />
                    <h3 className="text-sm font-extrabold text-slate-900">{copy.showCalculator}</h3>
                  </div>
                  {showCalc ? <ChevronUp size={15} className="text-[#0B63F6]" /> : <ChevronDown size={15} className="text-[#0B63F6]" />}
                </button>

                {showCalc && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <div className="flex justify-end">
                      <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setCalcRole("lender")}
                          className={cx("rounded-md px-2.5 py-1 font-bold", calcRole === "lender" ? "bg-[#0B63F6] text-white" : "text-slate-600")}
                        >
                          {t.storagePool.calcRoleLender}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalcRole("dapp")}
                          className={cx("rounded-md px-2.5 py-1 font-bold", calcRole === "dapp" ? "bg-[#0B63F6] text-white" : "text-slate-600")}
                        >
                          {t.storagePool.calcRoleDapp}
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-500">GNOT</label>
                        <input
                          type="text"
                          value={calcGnotStr}
                          onChange={(e) => setCalcGnotStr(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold text-slate-900"
                        />
                      </div>
                      <div className="rounded-xl bg-[#F8FAFF] p-2.5">
                        <div className="text-[11px] text-slate-500">{t.storagePool.calcStorageBytes}</div>
                        <div className="num mt-0.5 text-sm font-extrabold text-slate-900">{calcStats.kb.toFixed(1)} KB</div>
                      </div>
                      <div className="rounded-xl bg-[#F8FAFF] p-2.5">
                        <div className="text-[11px] text-slate-500">
                          {calcRole === "lender" ? t.storagePool.calcLenderYieldYear : t.storagePool.calcMinAusd}
                        </div>
                        <div className="num mt-0.5 text-sm font-extrabold text-[#0B63F6]">
                          {formatUnits(calcRole === "lender" ? calcStats.netLenderYieldAusd : calcStats.minCollAusd, 6, 2)} aUSD
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            </div>
          </div>

          {/* Collapsible Legacy Storage Pool v2 Migration Drawer */}
          {hasLegacyBalance && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <button
                type="button"
                onClick={() => setShowLegacyMigration((v) => !v)}
                className="flex w-full items-center justify-between text-left"
              >
                <div>
                  <div className="text-sm font-bold text-amber-950">{suite.legacyDrawerTitle}</div>
                  <div className="text-xs text-amber-800">{suite.legacyDrawerDesc}</div>
                </div>
                {showLegacyMigration ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
              {showLegacyMigration && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-amber-200 pt-3 text-xs">
                  <div className="space-y-1">
                    <div>
                      spGNOT: <span className="num font-bold">{formatUnits(storageLender?.shares ?? 0n, 9, 4)}</span> ({formatUnits(storageLender?.gnotValue ?? 0n, 6, 2)} GNOT)
                    </div>
                    <div>
                      Pending aUSD: <span className="num font-bold">{formatUnits(storageLender?.pendingYieldAusd ?? 0n, 6, 4)} aUSD</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(storageLender?.gnotValue ?? 0n) > 0n && (
                      <button
                        type="button"
                        onClick={() =>
                          requestTx({
                            title: `Withdraw Legacy spGNOT`,
                            summary: [{ label: t.storagePool.yourGnotVal, value: `${formatUnits(storageLender!.gnotValue, 6, 2)} GNOT` }],
                            build: (caller) => client.buildStorageWithdrawGnotTx({ caller, shares: storageLender!.shares }),
                          })
                        }
                        className="rounded-xl border border-amber-400 bg-white px-3 py-1.5 font-bold text-amber-950"
                      >
                        {t.storagePool.withdrawBtn} (v2)
                      </button>
                    )}
                    {(storageLender?.pendingYieldAusd ?? 0n) > 0n && (
                      <button
                        type="button"
                        onClick={() =>
                          requestTx({
                            title: `Claim Legacy v2 Yield`,
                            summary: [{ label: t.storagePool.yourPendingAusd, value: `${formatUnits(storageLender!.pendingYieldAusd, 6, 4)} aUSD` }],
                            build: (caller) => client.buildStorageClaimYieldTx({ caller }),
                          })
                        }
                        className="rounded-xl bg-amber-600 px-3 py-1.5 font-bold text-white"
                      >
                        {t.storagePool.claimYieldBtn} (v2)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: DAPP LEASES & MULTI-VERTICAL SHOWCASE ==================== */}
      {tab === "leases" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Open Self-Funded Storage Lease */}
            <Card>
              <h2 className="text-lg font-extrabold text-slate-900">{t.storagePool.openLeaseTitle}</h2>
              <p className="mt-1 text-xs text-slate-600">{t.storagePool.leasesDesc}</p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.leaseLabel}</label>
                  <input
                    type="text"
                    value={leaseLabel}
                    onChange={(e) => setLeaseLabel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.targetRealm}</label>
                  <input
                    type="text"
                    value={targetRealm}
                    onChange={(e) => setTargetRealm(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.sponsorAddr}</label>
                  <input
                    type="text"
                    value={sponsorAddr}
                    onChange={(e) => setSponsorAddr(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.leaseGnotAmt}</label>
                  <input
                    type="text"
                    value={leaseGnot}
                    onChange={(e) => setLeaseGnot(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.ausdCollAmt}</label>
                  <input
                    type="text"
                    value={leaseAusd}
                    onChange={(e) => setLeaseAusd(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.bountyPerItem}</label>
                  <input
                    type="text"
                    value={bountyItem}
                    onChange={(e) => setBountyItem(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div className="rounded-xl bg-[#F8FAFF] p-3 text-[11px]">
                  <div className="text-slate-500">{t.storagePool.minReqAusd}</div>
                  <div className="num mt-0.5 font-extrabold text-[#0B63F6]">
                    {formatUnits(leaseCostQuote.minAusd, 6, 2)} aUSD (+{formatUnits(leaseCostQuote.origFeeAusd, 6, 2)} fee)
                  </div>
                </div>
              </div>

              <button type="button" onClick={handleOpenLease} className="btn-primary mt-4 w-full text-xs">
                <Plus size={14} /> {t.storagePool.openLeaseBtn}
              </button>
            </Card>

            {/* Multi-Vertical Showcase */}
            <Card>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">{suite.showcaseTitle}</h2>
                  <p className="mt-1 text-xs text-slate-600">{suite.showcaseDesc}</p>
                </div>
                <Badge tone="info">{t.storagePool.postFeeBadge}</Badge>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "orderbook", label: suite.showcaseOrderTab, defId: "ord-1001", defPayload: '{"pair":"GNOT/aUSD","side":"bid","px":"2.00"}' },
                    { id: "game", label: suite.showcaseGameTab, defId: "arena-01", defPayload: '{"players":4,"round":3,"pot":"12 aUSD"}' },
                    { id: "oracle", label: suite.showcaseCacheTab, defId: "snap-gnot", defPayload: '{"feed":"GNOT/USD","usd8":"200000000"}' },
                  ] as const
                ).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setVertical(v.id);
                      setShowItemId(v.defId);
                      setShowPayload(v.defPayload);
                    }}
                    className={cx(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold",
                      vertical === v.id ? "bg-[#0B63F6] text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    )}
                  >
                    {v.id === "game" ? <Gamepad2 size={13} /> : <Database size={13} />}
                    {v.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Item Key</label>
                  <input
                    type="text"
                    value={showItemId}
                    onChange={(e) => setShowItemId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600">{t.storagePool.postTtl}</label>
                  <select
                    value={showTtl}
                    onChange={(e) => setShowTtl(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold"
                  >
                    <option value={60}>{t.storagePool.ttl60s}</option>
                    <option value={300}>{t.storagePool.ttl5m}</option>
                    <option value={3600}>{t.storagePool.ttl1h}</option>
                    <option value={604800}>{t.storagePool.ttl7d}</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-bold text-slate-600">{t.storagePool.postPayload}</label>
                  <input
                    type="text"
                    value={showPayload}
                    onChange={(e) => setShowPayload(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <button type="button" onClick={handleWriteShowcase} className="btn-primary mt-3 w-full text-xs">
                <Sparkles size={14} /> {suite.showcasePostBtn}
              </button>

              {ttlShowcase && (
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-center text-[11px]">
                  <div>
                    <div className="text-slate-500">{suite.showcaseEntriesLabel}</div>
                    <div className="num font-bold text-slate-900">{ttlShowcase.totalEntries}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">{t.storagePool.expiredCount}</div>
                    <div className="num font-bold text-amber-700">{ttlShowcase.expiredCount.toString()}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">{suite.grantsKpiRouted}</div>
                    <div className="num font-bold text-[#0B63F6]">{formatUnits(ttlShowcase.totalFeesRouted, 6, 2)} aUSD</div>
                  </div>
                </div>
              )}

              {ttlBoard && (
                <div className="mt-3 text-[11px] text-slate-500">
                  AstroBoard v2: {ttlBoard.activeEntries.toString()} active · {ttlBoard.expiredEntries.toString()} expired · {ttlBoard.totalPruned.toString()} pruned
                </div>
              )}
            </Card>
          </div>

          {/* Active Vault Leases */}
          <Card>
            <h3 className="text-base font-extrabold text-slate-900">{t.storagePool.leasesTitle}</h3>
            {activeVaultLeases.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">{t.storagePool.noLeases}</p>
            ) : (
              <div className="mt-4 space-y-3">
                {activeVaultLeases.map((l) => {
                  const key = l.leaseId.toString();
                  const repStr = repayInputs[key] ?? "1";
                  return (
                    <div key={key} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900">#{key} {sanitizeDisplayText(l.label).slice(0, 48)}</span>
                          <Badge tone={l.isSponsored ? "info" : "muted"}>
                            {l.isSponsored ? suite.sponsoredBadge : suite.selfFundedBadge}
                          </Badge>
                          <Badge tone={l.healthBps >= 16_000 ? "ok" : "warn"}>
                            {t.storagePool.healthCol}: {(l.healthBps / 100).toFixed(0)}%
                          </Badge>
                        </div>
                        <div className="num text-xs text-slate-600">
                          {formatUnits(l.leasedUgnot, 6, 2)} GNOT ({l.leasedBytes.toString()} B) ·{" "}
                          <span className="font-bold text-[#0B63F6]">{formatUnits(l.ausdBalance, 6, 2)} aUSD</span>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={repStr}
                          onChange={(e) => setRepayInputs((p) => ({ ...p, [key]: e.target.value }))}
                          className="w-24 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const amt = safeParseUnits(repStr, 6);
                            if (!amt) return;
                            requestTx({
                              title: `${t.storagePool.topUpBtn} #${key}`,
                              summary: [{ label: suite.fundAmountLabel, value: `${formatUnits(amt, 6, 2)} aUSD` }],
                              build: (caller) => client.buildVaultTopUpRentTx({ caller, leaseId: l.leaseId, ausdAmount: amt }),
                            });
                          }}
                          className="rounded-lg bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#0B63F6] hover:bg-[#DBEAFE]"
                        >
                          {t.storagePool.topUpBtn} (aUSD)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const amt = safeParseUnits(repStr, 6);
                            if (!amt) return;
                            requestTx({
                              title: `${t.storagePool.repayBtn} #${key}`,
                              summary: [{ label: t.storagePool.amountGnot, value: `${formatUnits(amt, 6, 2)} GNOT` }],
                              build: (caller) => client.buildVaultRepayGnotTx({ caller, leaseId: l.leaseId, ugnotAmount: amt }),
                            });
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[#0B63F6]"
                        >
                          {t.storagePool.repayBtn} (GNOT)
                        </button>
                        {l.leasedUgnot === 0n && (
                          <button
                            type="button"
                            onClick={() =>
                              requestTx({
                                title: `${suite.closeLeaseBtn} #${key}`,
                                summary: [{ label: t.storagePool.ausdBufferCol, value: `${formatUnits(l.ausdBalance, 6, 2)} aUSD` }],
                                build: (caller) => client.buildVaultCloseLeaseTx({ caller, leaseId: l.leaseId }),
                              })
                            }
                            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
                          >
                            {suite.closeLeaseBtn}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Collapsible Developer TTL Starter */}
          <Card>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowDevCode((v) => !v)}
                className="flex flex-1 items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2">
                  <Code2 size={16} className="text-[#0B63F6]" />
                  <h3 className="text-sm font-extrabold text-slate-900">{copy.showDevCode}</h3>
                </div>
                {showDevCode ? <ChevronUp size={15} className="text-[#0B63F6]" /> : <ChevronDown size={15} className="text-[#0B63F6]" />}
              </button>
              {showDevCode && (
                <button
                  type="button"
                  onClick={copySnippet}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700"
                >
                  {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                  {copied ? t.common.copied : "Copy"}
                </button>
              )}
            </div>
            {showDevCode && (
              <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-950 p-4 text-xs leading-relaxed text-sky-100">
                <code>{TTL_STARTER_SNIPPET}</code>
              </pre>
            )}
          </Card>
        </div>
      )}

      {/* ==================== TAB 3: DAO GRANTS & REV-SHARE ==================== */}
      {tab === "grants" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-semibold text-emerald-900">
            <span>{suite.grantsZeroFeeBadge}</span>
            <Badge tone="ok">{((storageGrants?.platformFeeBps ?? 500) / 100).toFixed(1)}% Fee</Badge>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile label={suite.grantsKpiFunded} value={`${formatUnits(storageGrants?.totalFundedAusd ?? 0n, 6, 2)} aUSD`} />
            <StatTile label={suite.grantsKpiSponsored} value={`${formatUnits(storageGrants?.totalSponsoredAusd ?? 0n, 6, 2)} aUSD`} />
            <StatTile label={suite.grantsKpiRouted} value={`${formatUnits(storageGrants?.totalRevenueRouted ?? 0n, 6, 2)} aUSD`} />
            <StatTile label={suite.grantsKpiRecouped} value={`${formatUnits(storageGrants?.totalRecoupedToDaos ?? 0n, 6, 2)} aUSD`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Create Grant Program */}
            <Card>
              <h2 className="text-base font-extrabold text-slate-900">{suite.createGrantTitle}</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700">{suite.grantNameLabel}</label>
                  <input
                    type="text"
                    value={grantName}
                    onChange={(e) => setGrantName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{suite.grantMaxGnotLabel}</label>
                  <input
                    type="text"
                    value={grantMaxGnot}
                    onChange={(e) => setGrantMaxGnot(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{suite.grantMaxAusdLabel}</label>
                  <input
                    type="text"
                    value={grantMaxAusd}
                    onChange={(e) => setGrantMaxAusd(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>
              <button type="button" onClick={handleCreateGrant} className="btn-primary mt-4 w-full text-xs">
                {suite.createGrantBtn}
              </button>
            </Card>

            {/* Sponsor Zero-Upfront Lease */}
            <Card>
              <h2 className="text-base font-extrabold text-slate-900">{suite.sponsorLeaseTitle}</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold text-slate-700">Program ID</label>
                  <input
                    type="text"
                    value={spProgId}
                    onChange={(e) => setSpProgId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.leaseLabel}</label>
                  <input
                    type="text"
                    value={spLabel}
                    onChange={(e) => setSpLabel(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{suite.tenantAddrLabel}</label>
                  <input
                    type="text"
                    value={spTenant}
                    onChange={(e) => setSpTenant(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.targetRealm}</label>
                  <input
                    type="text"
                    value={spRealm}
                    onChange={(e) => setSpRealm(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{t.storagePool.leaseGnotAmt}</label>
                  <input
                    type="text"
                    value={spGnot}
                    onChange={(e) => setSpGnot(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700">{suite.initDepositLabel}</label>
                  <input
                    type="text"
                    value={spDepAusd}
                    onChange={(e) => setSpDepAusd(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>
              <button type="button" onClick={handleSponsorLease} className="btn-primary mt-4 w-full text-xs">
                {suite.sponsorLeaseBtn}
              </button>
            </Card>
          </div>

          {/* Grant Programs & Sponsored Leases Lists */}
          <Card>
            <h3 className="text-base font-extrabold text-slate-900">DAO Grant Programs</h3>
            {(storageGrants?.programs.length ?? 0) === 0 ? (
              <p className="mt-3 rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">{suite.noGrantsYet}</p>
            ) : (
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {storageGrants!.programs.map((p) => {
                  const key = p.programId.toString();
                  const fAmt = fundInputs[key] ?? "50";
                  return (
                    <div key={key} className="rounded-xl border border-slate-200 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-bold text-slate-900">#{key} {sanitizeDisplayText(p.name).slice(0, 48)}</div>
                        <Badge tone={p.active ? "ok" : "muted"}>{p.active ? t.storagePool.activeBadge : "INACTIVE"}</Badge>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-slate-600">
                        <div>Budget: <span className="num font-bold text-[#0B63F6]">{formatUnits(p.budgetAusd, 6, 2)} aUSD</span></div>
                        <div>Allocated: <span className="num font-bold text-slate-900">{formatUnits(p.allocatedAusd, 6, 2)} aUSD</span></div>
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <input
                          type="text"
                          value={fAmt}
                          onChange={(e) => setFundInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                          className="w-24 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const amt = safeParseUnits(fAmt, 6);
                            if (!amt) return;
                            requestTx({
                              title: `${suite.fundGrantBtn} #${key}`,
                              summary: [{ label: suite.fundAmountLabel, value: `${formatUnits(amt, 6, 2)} aUSD` }],
                              build: (caller) => client.buildFundGrantProgramTx({ caller, programId: p.programId, amountAusd: amt }),
                            });
                          }}
                          className="rounded-lg bg-[#0B63F6] px-3 py-1.5 text-xs font-bold text-white"
                        >
                          {suite.fundGrantBtn}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {(storageGrants?.sponsoredLeases.length ?? 0) > 0 && (
              <div className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                <h3 className="text-base font-extrabold text-slate-900">Sponsored Leases & Revenue Share</h3>
                {storageGrants!.sponsoredLeases.map((sl) => {
                  const lk = sl.leaseId.toString();
                  const revStr = revInputs[lk] ?? "10";
                  const pct =
                    sl.initialDepositAusd > 0n
                      ? Math.min(100, Number((sl.recoupedAusd * 100n) / sl.initialDepositAusd))
                      : 100;
                  return (
                    <div key={lk} className="rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">Lease #{lk} (Program #{sl.programId.toString()})</span>
                          <Badge tone="info">
                            <Award size={12} /> {suite.creditTierLabel} {sl.creditTier}
                          </Badge>
                          <Badge tone={sl.active ? "ok" : "muted"}>{sl.active ? t.storagePool.activeBadge : "CLOSED"}</Badge>
                        </div>
                        <span className="num text-xs text-slate-600">
                          {suite.recoupProgressLabel}: {formatUnits(sl.recoupedAusd, 6, 2)} / {formatUnits(sl.initialDepositAusd, 6, 2)} aUSD ({pct}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full bg-[#0B63F6]" style={{ width: `${pct}%` }} />
                      </div>
                      {sl.active && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={revStr}
                            onChange={(e) => setRevInputs((prev) => ({ ...prev, [lk]: e.target.value }))}
                            className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const amt = safeParseUnits(revStr, 6);
                              if (!amt) return;
                              requestTx({
                                title: `${suite.routeRevBtn} -> #${lk}`,
                                summary: [
                                  { label: suite.revAmountLabel, value: `${formatUnits(amt, 6, 2)} aUSD` },
                                  { label: suite.routeRevTitle, value: suite.routeRevPreview },
                                ],
                                build: (caller) => client.buildRouteProtocolRevenueTx({ caller, leaseId: sl.leaseId, amountAusd: amt }),
                              });
                            }}
                            className="rounded-lg bg-[#0B63F6] px-3 py-1.5 text-xs font-bold text-white"
                          >
                            {suite.routeRevBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              requestTx({
                                title: `${suite.closeSponsoredBtn} #${lk}`,
                                summary: [{ label: suite.sponsoredBadge, value: `#${lk}` }],
                                build: (caller) => client.buildCloseSponsoredLeaseTx({ caller, leaseId: sl.leaseId }),
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700"
                          >
                            {suite.closeSponsoredBtn}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ==================== TAB 4: KEEPER DUTCH AUCTIONS ==================== */}
      {tab === "auctions" && (
        <div className="space-y-6">
          <div className="flex items-start gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-5">
            <Flame size={20} className="mt-0.5 shrink-0 text-[#0B63F6]" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{suite.auctionBannerTitle}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">{suite.auctionBannerDesc}</p>
            </div>
          </div>

          <Card>
            {sweepAuctions.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-xs text-slate-500">
                <Clock size={22} className="text-slate-400" />
                <span>{suite.noAuctionsReady}</span>
              </div>
            ) : (
              <div className="space-y-3">
                {sweepAuctions.map((l) => {
                  const batch = l.expiredCount > 25n ? 25n : l.expiredCount;
                  const unitBounty =
                    l.liveBountyPerItemAusd && l.liveBountyPerItemAusd > l.bountyPerItemAusd
                      ? l.liveBountyPerItemAusd
                      : l.bountyPerItemAusd;
                  const rawGross = batch * unitBounty;
                  const gross = rawGross > l.maxBountySweepAusd ? l.maxBountySweepAusd : rawGross;
                  const protoFeeBps = BigInt(vault?.sweeperProtoFeeBps ?? 1000);
                  const netPayout = (gross * (10_000n - protoFeeBps)) / 10_000n;
                  const minNet = (netPayout * 80n) / 100n;
                  return (
                    <div
                      key={l.leaseId.toString()}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-slate-900">
                            #{l.leaseId.toString()} {sanitizeDisplayText(l.label).slice(0, 48)}
                          </span>
                          <Badge tone="warn">
                            <Trash2 size={12} /> {l.expiredCount.toString()} {t.storagePool.itemsUnit}
                          </Badge>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-4 text-xs text-slate-600">
                          <span>
                            {suite.oldestAgeCol}: <span className="num font-bold">{formatAgeSince(l.oldestExpiredAt ?? 0, nowSec)}</span>
                          </span>
                          <span>
                            {suite.liveQuoteCol}: <span className="num font-bold text-[#0B63F6]">{formatUnits(unitBounty, 6, 3)} aUSD</span>
                          </span>
                          <span>
                            {suite.netPayoutCol}: <span className="num font-bold text-emerald-700">{formatUnits(netPayout, 6, 3)} aUSD</span>
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          requestTx({
                            title: `${suite.sweepEarnBtn} #${l.leaseId.toString()}`,
                            feedId: "GNOT/USD",
                            loanFeedId: "AUSD/USD",
                            summary: [
                              { label: t.storagePool.expiredCount, value: `${batch.toString()} ${t.storagePool.itemsUnit}` },
                              { label: suite.netPayoutCol, value: `${formatUnits(netPayout, 6, 3)} aUSD` },
                            ],
                            build: (caller, packedObs) =>
                              client.buildVaultSweepLeaseTx({
                                caller,
                                leaseId: l.leaseId,
                                maxItems: Number(batch),
                                minBountyAusd: minNet,
                                packedObs,
                              }),
                          })
                        }
                        className="btn-primary shrink-0 px-4 py-2 text-xs"
                      >
                        <Flame size={14} /> {suite.sweepEarnBtn}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Compact Footer Docs Link */}
      {onOpenDocs && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] px-5 py-3.5 text-xs">
          <span className="font-medium text-slate-600">{copy.docsFooterHint}</span>
          <button
            type="button"
            onClick={onOpenDocs}
            className="inline-flex items-center gap-1.5 font-bold text-[#0B63F6] hover:underline"
          >
            <BookOpen size={14} /> {copy.docsFooterBtn} <ArrowRight size={13} />
          </button>
        </div>
      )}

      <ProductGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        initialProduct="storage"
        onOpenFullGuides={onOpenGuides}
      />
    </div>
  );
}
