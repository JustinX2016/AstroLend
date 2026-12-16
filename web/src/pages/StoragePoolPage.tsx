import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  Clock,
  Code2,
  Coins,
  Copy,
  Database,
  ExternalLink,
  Flame,
  HardDrive,
  Info,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatUnits, parseUnits } from "@astrolend/sdk";
import { Badge, Card, StatTile, cx, shortAddr } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { buildExplorerRealmUrl, parseAstroBoardPayload, sanitizeDisplayText } from "../lib/sanitize";
import { useApp } from "../lib/useProtocolData";

type StorageTab = "supply" | "leases" | "lab";
type CalcRole = "lender" | "dapp";

const MAX_BOUNTY_ITEM_AUSD = 10_000_000n; // $10.00 hard protocol cap
const MAX_BOUNTY_SWEEP_AUSD = 50_000_000n; // $50.00 hard protocol cap
const STORAGE_UGNOT_PER_BYTE = 100n;

const GNO_TTL_SNIPPET = `import (
  "time"
  "gno.land/p/astrolend/ttl_v2"
  "gno.land/r/astrolend/storage_pool_v2"
)

var store = ttl_v2.NewStore(300, 90*86_400) // default 5m, max 90d

func PostOrder(cur realm, id, payload string, ttlSec int64) {
  store.Set(id, payload, cur.Previous().Address(), ttlSec, time.Now().Unix())
}

// Implement ttl_v2.Prunable so any keeper can prune & unlock GNOT (bytes_delta < 0):
func PruneExpired(_ realm, max int) (uint64, uint64) { return store.Prune(max, time.Now().Unix()) }
func ExpiredCount(now int64) uint64                 { return store.ExpiredCount(now) }
func StatsJSON(now int64) string                    { return store.StatsJSON(now) }`;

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

function formatDurationLeft(expiresAt: number, nowSec: number): string {
  const diff = expiresAt - nowSec;
  if (diff <= 0) return "0s";
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`;
  return `${Math.floor(diff / 86_400)}d ${Math.floor((diff % 86_400) / 3600)}h`;
}

export function StoragePoolPage() {
  const { t } = useI18n();
  const {
    net,
    client,
    adena,
    storagePool,
    ttlBoard,
    storageLender,
    pricesUsd8,
    balances,
    requestTx,
  } = useApp();

  const defaultDemoRealm = net.realms.ttlDemo ?? net.realms.ttlDemoV2 ?? net.realms.ttlDemoV1 ?? "";
  const activePoolRealm = net.realms.storagePool ?? net.realms.storagePoolV2 ?? net.realms.storagePoolV1 ?? "";

  const [subTab, setSubTab] = useState<StorageTab>("supply");
  const [supplyAmt, setSupplyAmt] = useState("10");
  const [withdrawAmt, setWithdrawAmt] = useState("5");
  const [withdrawAllShares, setWithdrawAllShares] = useState(false);

  // Interactive calculator state
  const [calcRole, setCalcRole] = useState<CalcRole>("lender");
  const [calcGnotStr, setCalcGnotStr] = useState("15");

  // Open lease form state
  const [leaseLabel, setLeaseLabel] = useState("AstroBoard dApp");
  const [targetRealm, setTargetRealm] = useState(defaultDemoRealm);
  const [sponsorAddr, setSponsorAddr] = useState("");
  const [leaseGnot, setLeaseGnot] = useState("5");
  const [leaseAusd, setLeaseAusd] = useState("15");
  const [bountyItem, setBountyItem] = useState("0.20");

  // TTL board post form state
  const [postCat, setPostCat] = useState("LIMIT_ORDER");
  const [postTitle, setPostTitle] = useState("Buy 0.25 wETH @ $1,350 (60s TTL)");
  const [postBody, setPostBody] = useState("pair=weth/ausd,side=buy,size=25000000,ttl=60s");
  const [postTtl, setPostTtl] = useState(60);

  const [repayInputs, setRepayInputs] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const id = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (adena.address && !sponsorAddr) {
      setSponsorAddr(adena.address);
    }
  }, [adena.address, sponsorAddr]);

  useEffect(() => {
    if (defaultDemoRealm && !targetRealm) {
      setTargetRealm(defaultDemoRealm);
    }
  }, [defaultDemoRealm, targetRealm]);

  const pool = storagePool;
  const board = ttlBoard;

  const totalGnot = pool?.totalGnotAssets ?? 0n;
  const leasedGnot = pool?.totalLeasedGnot ?? 0n;
  const idleGnot = pool?.idleUgnot ?? 0n;
  const storagePrice =
    pool?.storagePriceUgnot && pool.storagePriceUgnot > 0n ? pool.storagePriceUgnot : STORAGE_UGNOT_PER_BYTE;
  const financedKb = Number(leasedGnot / storagePrice) / 1024;
  const pooledKb = Number(totalGnot / storagePrice) / 1024;

  const gnotPriceUsd8 = pricesUsd8["GNOT/USD"] ?? 4_350_000n;
  const ausdPriceUsd8 = pricesUsd8["AUSD/USD"] ?? 100_000_000n;
  const currentRentAprBps = BigInt(pool?.rentAprBps ?? 675);
  const protocolFeeBps = BigInt(pool?.protocolFeeBps ?? 1500);
  const minCollRatioBps = BigInt(pool?.minCollRatioBps ?? 16_000);

  const calcStats = useMemo(() => {
    const ug = safeParseUnits(calcGnotStr || "0", 6) ?? 0n;
    const bytes = ug / storagePrice;
    const kb = Number(bytes) / 1024;
    const gnotUsd8 = (ug * gnotPriceUsd8) / 1_000_000n;
    const minCollAusd =
      ausdPriceUsd8 > 0n ? ((ug * gnotPriceUsd8 * minCollRatioBps) / (ausdPriceUsd8 * 10_000n)) : 0n;
    const annualRentAusd = (gnotUsd8 * currentRentAprBps) / (10_000n * 100n); // scale 1e8 -> 1e6
    const utilFactor = pool?.utilizationBps ? BigInt(pool.utilizationBps) : 3_333n;
    const netLenderYieldAusd =
      (annualRentAusd * utilFactor * (10_000n - protocolFeeBps)) / (10_000n * 10_000n);
    return { ug, bytes, kb, minCollAusd, annualRentAusd, netLenderYieldAusd };
  }, [calcGnotStr, storagePrice, gnotPriceUsd8, ausdPriceUsd8, minCollRatioBps, currentRentAprBps, protocolFeeBps, pool?.utilizationBps]);

  const minLeaseAusdReq = useMemo(() => {
    const ug = safeParseUnits(leaseGnot || "0", 6);
    if (!ug || gnotPriceUsd8 === 0n || ausdPriceUsd8 === 0n) return 0n;
    return (ug * gnotPriceUsd8 * minCollRatioBps) / (ausdPriceUsd8 * 10_000n) + 1n;
  }, [leaseGnot, gnotPriceUsd8, ausdPriceUsd8, minCollRatioBps]);

  const applyDepositPct = (pct: number) => {
    setFormErr(null);
    if (balances.ugnot <= 100_000n) {
      setSupplyAmt("0");
      return;
    }
    const spendable = balances.ugnot - 100_000n; // leave 0.1 GNOT gas reserve
    const amt = (spendable * BigInt(pct)) / 100n;
    setSupplyAmt(formatUnits(amt, 6, 4).replace(/,/g, ""));
  };

  const maxWithdrawableUgnot = useMemo(() => {
    const posVal = storageLender?.gnotValue ?? 0n;
    if (posVal === 0n) return 0n;
    return posVal < idleGnot ? posVal : idleGnot;
  }, [storageLender?.gnotValue, idleGnot]);

  const applyWithdrawPct = (pct: number) => {
    setFormErr(null);
    if (maxWithdrawableUgnot === 0n) {
      setWithdrawAmt("0");
      setWithdrawAllShares(false);
      return;
    }
    if (pct === 100 && storageLender && storageLender.shares > 0n && idleGnot >= storageLender.gnotValue) {
      setWithdrawAllShares(true);
      setWithdrawAmt(formatUnits(storageLender.gnotValue, 6, 4).replace(/,/g, ""));
      return;
    }
    setWithdrawAllShares(false);
    const amt = (maxWithdrawableUgnot * BigInt(pct)) / 100n;
    setWithdrawAmt(formatUnits(amt, 6, 4).replace(/,/g, ""));
  };

  const handleDepositGnot = () => {
    const amt = safeParseUnits(supplyAmt, 6);
    if (!amt) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    setFormErr(null);
    requestTx({
      title: t.storagePool.depositBtn,
      summary: [
        { label: t.storagePool.amountGnot, value: `${supplyAmt} GNOT` },
        { label: t.storagePool.kpiUtil, value: `${(Number(currentRentAprBps) / 100).toFixed(2)}% APR (aUSD)` },
      ],
      build: (caller) => client.buildStorageDepositGnotTx({ caller, ugnotAmount: amt }),
    });
  };

  const handleWithdrawGnot = () => {
    const amt = safeParseUnits(withdrawAmt, 6);
    if (!amt) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    setFormErr(null);
    const useShares = withdrawAllShares && storageLender && storageLender.shares > 0n;
    requestTx({
      title: t.storagePool.withdrawBtn,
      summary: [{ label: t.storagePool.amountGnot, value: `${withdrawAmt} GNOT` }],
      build: (caller) =>
        useShares
          ? client.buildStorageWithdrawGnotTx({ caller, shares: storageLender.shares })
          : client.buildStorageWithdrawGnotTx({ caller, assets: amt }),
    });
  };

  const handleClaimYield = () => {
    setFormErr(null);
    const pending = storageLender?.pendingYieldAusd ?? 0n;
    requestTx({
      title: t.storagePool.claimYieldBtn,
      summary: [{ label: t.storagePool.yourPendingAusd, value: `${formatUnits(pending, 6, 6)} aUSD` }],
      build: (caller) => client.buildStorageClaimYieldTx({ caller }),
    });
  };

  const handleOpenLease = () => {
    const ug = safeParseUnits(leaseGnot, 6);
    const ausdAmt = safeParseUnits(leaseAusd, 6);
    const rawBounty = safeParseUnits(bountyItem || "0.20", 6);
    if (!ug || ug < 100_000n || !ausdAmt || !rawBounty) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    const clampedItem = rawBounty > MAX_BOUNTY_ITEM_AUSD ? MAX_BOUNTY_ITEM_AUSD : rawBounty;
    const rawMaxSweep = clampedItem * 10n > 2_000_000n ? clampedItem * 10n : 2_000_000n;
    const clampedMaxSweep = rawMaxSweep > MAX_BOUNTY_SWEEP_AUSD ? MAX_BOUNTY_SWEEP_AUSD : rawMaxSweep;
    const sponsor = (sponsorAddr || adena.address).trim();
    setFormErr(null);
    requestTx({
      title: t.storagePool.openLeaseBtn,
      summary: [
        { label: t.storagePool.leaseLabel, value: sanitizeDisplayText(leaseLabel) },
        {
          label: t.storagePool.leasedCreditCol,
          value: `${leaseGnot} GNOT (~${(Number(ug / storagePrice) / 1024).toFixed(1)} KB)`,
        },
        { label: t.storagePool.ausdBufferCol, value: `${leaseAusd} aUSD` },
      ],
      feedId: "GNOT/USD",
      loanFeedId: "AUSD/USD",
      build: (caller, packedObs) =>
        client.buildStorageOpenLeaseTx({
          caller,
          label: leaseLabel,
          targetRealmPath: targetRealm.trim(),
          sponsorAddr: sponsor,
          leasedUgnot: ug,
          ausdDeposit: ausdAmt,
          bountyPerItemAusd: clampedItem,
          maxBountySweepAusd: clampedMaxSweep,
          packedObs,
        }),
    });
  };

  const handleTopUp = (leaseId: bigint) => {
    setFormErr(null);
    const topAmt = 5_000_000n;
    requestTx({
      title: `${t.storagePool.topUpBtn} (#${leaseId})`,
      summary: [{ label: t.earn.amountLabel, value: "5.00 aUSD" }],
      build: (caller) => client.buildStorageTopUpRentTx({ caller, leaseId, ausdAmount: topAmt }),
    });
  };

  const handleRepayGnot = (leaseId: bigint) => {
    const raw = repayInputs[leaseId.toString()] || "1";
    const amt = safeParseUnits(raw, 6);
    if (!amt) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    setFormErr(null);
    requestTx({
      title: `${t.storagePool.repayBtn} (#${leaseId})`,
      summary: [{ label: t.storagePool.amountGnot, value: `${raw} GNOT` }],
      build: (caller) => client.buildStorageRepayTx({ caller, leaseId, ugnotAmount: amt }),
    });
  };

  const handleSweep = (leaseId: bigint, bountyEstAusd: bigint) => {
    setFormErr(null);
    requestTx({
      title: `${t.storagePool.sweepBtn} (#${leaseId})`,
      summary: [
        { label: "Lease ID", value: `#${leaseId}` },
        { label: t.storagePool.kpiBountySub, value: `~${formatUnits(bountyEstAusd, 6, 2)} aUSD` },
      ],
      feedId: "GNOT/USD",
      build: (caller, packedObs) =>
        client.buildStorageSweepTx({
          caller,
          leaseId,
          maxItems: 25,
          minBountyAusd: (bountyEstAusd * 80n) / 100n,
          packedObs,
        }),
    });
  };

  const handlePostEphemeral = () => {
    if (!postCat.trim() || !postTitle.trim()) {
      setFormErr(t.storagePool.invalidInput);
      return;
    }
    setFormErr(null);
    const postFee = board?.postFeeAusd ?? 200_000n;
    requestTx({
      title: t.storagePool.postBtn,
      summary: [
        { label: t.storagePool.postCategory, value: postCat },
        { label: t.storagePool.postName, value: sanitizeDisplayText(postTitle) },
        { label: t.storagePool.postTtl, value: `${postTtl}s` },
        ...(postFee > 0n ? [{ label: "Fee", value: `${formatUnits(postFee, 6, 2)} aUSD` }] : []),
      ],
      build: (caller) =>
        client.buildPostEphemeralTx({
          caller,
          category: postCat,
          title: postTitle,
          payload: postBody,
          ttlSec: postTtl,
          postFeeAusd: postFee,
        }),
    });
  };

  const copySnippet = () => {
    void navigator.clipboard?.writeText(GNO_TTL_SNIPPET);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const subTabs: Array<{ id: StorageTab; label: string }> = [
    { id: "supply", label: t.storagePool.tabSupply },
    { id: "leases", label: t.storagePool.tabLeases },
    { id: "lab", label: t.storagePool.tabLab },
  ];

  const primaryLeaseId =
    board?.boundLeaseId && board.boundLeaseId > 0n ? board.boundLeaseId : pool?.leases[0]?.leaseId ?? 1n;
  const primaryLease = pool?.leases.find((l) => l.leaseId === primaryLeaseId) ?? pool?.leases[0];
  const primaryExpired = board && board.boundLeaseId === primaryLeaseId ? board.expiredEntries : primaryLease?.expiredCount ?? 0n;
  const poolExplorerUrl = buildExplorerRealmUrl(net.gnowebUrl, activePoolRealm);

  return (
    <div className="min-w-0 space-y-7 pb-16">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#DBEAFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-5 sm:p-8 lg:p-9">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="info">
                <HardDrive size={12} /> {t.storagePool.badge}
              </Badge>
              {poolExplorerUrl && (
                <a
                  href={poolExplorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 transition hover:border-[#BFDBFE] hover:text-[#0B63F6]"
                >
                  <code>storage_pool_v2</code> <ExternalLink size={11} />
                </a>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {t.storagePool.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{t.storagePool.subtitle}</p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row lg:flex-col">
            <button type="button" onClick={() => setSubTab("lab")} className="btn-primary px-5 py-3">
              <Flame size={16} /> {t.storagePool.tabLab}
              <ArrowRight size={15} />
            </button>
            <button type="button" onClick={() => setSubTab("leases")} className="btn-ghost px-5 py-2.5">
              <Plus size={15} /> {t.storagePool.openLeaseTitle}
            </button>
          </div>
        </div>
      </section>

      {/* Top KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label={t.storagePool.kpiPooled}
          value={`${formatUnits(totalGnot, 6, 2)} GNOT`}
          sub={`${pooledKb.toFixed(1)} KB · ${financedKb.toFixed(1)} KB ${t.storagePool.kpiCapacitySub}`}
        />
        <StatTile
          label={t.storagePool.kpiUtil}
          value={`${((pool?.utilizationBps ?? 0) / 100).toFixed(1)}% · ${(Number(currentRentAprBps) / 100).toFixed(2)}% APR`}
          sub={t.storagePool.kpiAprSub}
        />
        <StatTile
          label={t.storagePool.kpiYield}
          value={`${formatUnits(pool?.totalRentCollectedAusd ?? 0n, 6, 2)} aUSD`}
          sub={`${formatUnits(pool?.totalBountiesPaidAusd ?? 0n, 6, 2)} aUSD · ${t.storagePool.kpiBountySub}`}
        />
        <StatTile
          label={t.storagePool.kpiReclaimed}
          value={`${(pool?.totalPrunedItems ?? board?.totalPruned ?? 0n).toString()} ${t.storagePool.itemsUnit}`}
          sub={`${(pool?.totalFreedBytes ?? board?.totalFreedBytes ?? 0n).toString()} ${t.storagePool.kpiReclaimedSub}`}
        />
      </section>

      {/* 4-Step Lifecycle Flow Diagram */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles size={17} className="text-[#0B63F6]" />
            <h2 className="text-base font-extrabold text-slate-900">{t.storagePool.flowTitle}</h2>
          </div>
          <Badge tone="info">GnoVM vm:p:storage_price = 100 ugnot/B</Badge>
        </div>
        <div className="grid gap-3 md:grid-cols-4">
          {t.storagePool.flowSteps.map((step, idx) => (
            <div
              key={step.title}
              className="relative flex flex-col justify-between rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0B63F6] text-xs font-bold text-white">
                    {idx + 1}
                  </span>
                  {idx < 3 && <ArrowRight size={14} className="hidden text-[#60A5FA] md:block" />}
                </div>
                <div className="mt-2.5 text-sm font-bold text-slate-900">{step.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive Calculator */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calculator size={17} className="text-[#0B63F6]" />
            <h2 className="text-base font-extrabold text-slate-900">{t.storagePool.calcTitle}</h2>
          </div>
          <div className="flex rounded-xl bg-slate-100 p-1">
            {(["lender", "dapp"] as CalcRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setCalcRole(role)}
                className={cx(
                  "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  calcRole === role ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {role === "lender" ? t.storagePool.calcRoleLender : t.storagePool.calcRoleDapp}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid items-center gap-5 lg:grid-cols-12">
          <div className="min-w-0 space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600">{t.storagePool.amountGnot}</span>
              <span className="num font-bold text-[#0B63F6]">{calcGnotStr || "0"} GNOT</span>
            </div>
            <input
              type="range"
              min={1}
              max={500}
              step={1}
              value={Math.min(500, Math.max(1, Number(calcGnotStr) || 1))}
              onChange={(e) => setCalcGnotStr(e.target.value)}
              className="w-full accent-[#0B63F6]"
            />
            <div className="input-shell py-2">
              <input
                type="number"
                min="0.1"
                step="0.5"
                value={calcGnotStr}
                onChange={(e) => setCalcGnotStr(e.target.value)}
                className="input-bare text-base"
              />
              <span className="text-xs font-bold text-slate-500">GNOT</span>
            </div>
          </div>

          <div className="grid min-w-0 gap-3 sm:grid-cols-3 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="label">{t.storagePool.calcStorageBytes}</div>
              <div className="num mt-1.5 text-lg font-extrabold text-slate-900">
                {calcStats.kb.toFixed(1)} KB
              </div>
              <div className="num text-[11px] text-slate-500">{calcStats.bytes.toLocaleString()} bytes</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="label">
                {calcRole === "lender" ? t.storagePool.calcLenderYieldYear : t.storagePool.calcEstRentYear}
              </div>
              <div className="num mt-1.5 text-lg font-extrabold text-emerald-600">
                {formatUnits(
                  calcRole === "lender" ? calcStats.netLenderYieldAusd : calcStats.annualRentAusd,
                  6,
                  3
                )}{" "}
                aUSD
              </div>
              <div className="num text-[11px] text-slate-500">
                {(Number(currentRentAprBps) / 100).toFixed(2)}% APR
              </div>
            </div>
            <div className="rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-3.5">
              <div className="label">{t.storagePool.calcMinAusd}</div>
              <div className="num mt-1.5 text-lg font-extrabold text-[#0B63F6]">
                {formatUnits(calcStats.minCollAusd, 6, 2)} aUSD
              </div>
              <div className="text-[11px] text-slate-500">
                {((Number(minCollRatioBps) || 16000) / 100).toFixed(0)}% {t.storagePool.minCushionLabel}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Inline Validation Banner */}
      {formErr && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>{formErr}</span>
          </div>
          <button
            type="button"
            onClick={() => setFormErr(null)}
            className="text-xs font-bold underline hover:text-rose-900"
          >
            {t.common.cancel}
          </button>
        </div>
      )}

      {/* Navigation Sub-tabs */}
      <div className="scrollbar-none flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-slate-100/80 p-1.5">
        {subTabs.map((tb) => (
          <button
            key={tb.id}
            type="button"
            onClick={() => {
              setFormErr(null);
              setSubTab(tb.id);
            }}
            className={cx(
              "shrink-0 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-bold transition sm:flex-1 sm:text-sm",
              subTab === tb.id ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600 hover:text-slate-900"
            )}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {/* TAB 1: GNOT LENDER SUPPLY & YIELD */}
      {subTab === "supply" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="min-w-0 space-y-5 lg:col-span-7">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{t.storagePool.supplyTitle}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{t.storagePool.supplyDesc}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFF]/60 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="label">{t.storagePool.depositBtn}</span>
                  <span className="num text-slate-500">
                    {t.common.availLabel}: {formatUnits(balances.ugnot, 6, 3)} GNOT
                  </span>
                </div>
                <div className="input-shell">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={supplyAmt}
                    onChange={(e) => {
                      setFormErr(null);
                      setSupplyAmt(e.target.value);
                    }}
                    className="input-bare"
                    placeholder="10"
                  />
                  <span className="text-xs font-bold text-slate-600">GNOT</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyDepositPct(pct)}
                      className="rounded-lg border border-slate-200 bg-white py-1 text-[11px] font-bold text-slate-600 transition hover:border-[#BFDBFE] hover:text-[#0B63F6]"
                    >
                      {pct === 100 ? t.common.max : `${pct}%`}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={handleDepositGnot} className="btn-primary w-full">
                  <Coins size={15} /> {t.storagePool.depositBtn}
                </button>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="label">{t.storagePool.withdrawBtn}</span>
                  <span className="num text-slate-500">
                    {t.storagePool.idleLiq}: {formatUnits(idleGnot, 6, 2)} GNOT
                  </span>
                </div>
                <div className="input-shell">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={withdrawAmt}
                    onChange={(e) => {
                      setFormErr(null);
                      setWithdrawAllShares(false);
                      setWithdrawAmt(e.target.value);
                    }}
                    className="input-bare"
                    placeholder="5"
                  />
                  <span className="text-xs font-bold text-slate-600">GNOT</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[25, 50, 75, 100].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => applyWithdrawPct(pct)}
                      className="rounded-lg border border-slate-200 bg-white py-1 text-[11px] font-bold text-slate-600 transition hover:border-[#BFDBFE] hover:text-[#0B63F6]"
                    >
                      {pct === 100 ? t.common.max : `${pct}%`}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={handleWithdrawGnot} className="btn-ghost w-full">
                  {t.storagePool.withdrawBtn}
                </button>
              </div>
            </div>
          </Card>

          <Card className="flex min-w-0 flex-col justify-between space-y-5 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between">
                <Badge tone="ok">
                  <ShieldCheck size={12} /> Virtual-Share spGNOT
                </Badge>
                <span className="num text-xs font-semibold text-slate-500">
                  15% Treasury Split · 15m Cooldown
                </span>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <div className="label">{t.storagePool.yourShares}</div>
                  <div className="num mt-1 text-lg font-extrabold text-slate-900">
                    {formatUnits(storageLender?.shares ?? 0n, 6, 3)} spGNOT
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <div className="label">{t.storagePool.yourGnotVal}</div>
                  <div className="num mt-1 text-lg font-extrabold text-slate-900">
                    {formatUnits(storageLender?.gnotValue ?? 0n, 6, 3)} GNOT
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-[#DBEAFE] bg-[#F4F8FF] p-4">
                <div className="label">{t.storagePool.yourPendingAusd}</div>
                <div className="num mt-1 text-2xl font-extrabold text-[#0B63F6]">
                  {formatUnits(storageLender?.pendingYieldAusd ?? 0n, 6, 6)} aUSD
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClaimYield}
              disabled={(storageLender?.pendingYieldAusd ?? 0n) === 0n}
              className="btn-primary w-full"
            >
              <Sparkles size={15} /> {t.storagePool.claimYieldBtn}
            </button>
          </Card>
        </div>
      )}

      {/* TAB 2: DAPP STORAGE LEASES & KEEPER SWEEP */}
      {subTab === "leases" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <Card className="min-w-0 overflow-hidden p-0">
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-bold text-slate-900">{t.storagePool.leasesTitle}</h2>
                <p className="mt-1 text-xs text-slate-600">{t.storagePool.leasesDesc}</p>
              </div>

              {!pool || pool.leases.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">{t.storagePool.noLeases}</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pool.leases.map((l) => {
                    const healthPct = (l.healthBps / 100).toFixed(1);
                    const healthy = l.healthBps >= (pool?.minCollRatioBps ?? 16_000);
                    const leasedKb = (Number(l.leasedBytes) / 1024).toFixed(1);
                    const boardMatched = board && board.boundLeaseId === l.leaseId;
                    const effExpired = boardMatched ? board.expiredEntries : l.expiredCount;
                    const estBounty = effExpired * l.bountyPerItemAusd;
                    const clampedEstBounty =
                      l.maxBountySweepAusd > 0n && estBounty > l.maxBountySweepAusd
                        ? l.maxBountySweepAusd
                        : estBounty;
                    const targetUrl = buildExplorerRealmUrl(net.gnowebUrl, l.targetRealmPath);
                    return (
                      <div key={l.leaseId.toString()} className="min-w-0 space-y-4 p-5">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 max-w-full flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="num rounded-lg bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold text-[#0B63F6]">
                                #{l.leaseId.toString()}
                              </span>
                              <span className="text-base font-bold text-slate-900">
                                {sanitizeDisplayText(l.label)}
                              </span>
                              <Badge tone={l.hasPrunable ? "ok" : "muted"}>
                                {l.hasPrunable ? "ttl_v2.Prunable" : "Manual"}
                              </Badge>
                            </div>
                            <div className="mt-1.5 flex min-w-0 max-w-full flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="num">Sponsor: {shortAddr(l.sponsor)}</span>
                              {l.targetRealmPath &&
                                (targetUrl ? (
                                  <a
                                    href={targetUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-[#1D4ED8] hover:border-[#BFDBFE]"
                                  >
                                    <code className="break-all">{sanitizeDisplayText(l.targetRealmPath)}</code>
                                    <ExternalLink size={10} className="shrink-0" />
                                  </a>
                                ) : (
                                  <code className="break-all rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px]">
                                    {sanitizeDisplayText(l.targetRealmPath)}
                                  </code>
                                ))}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                            {effExpired > 0n && (
                              <Badge tone="warn">
                                <Trash2 size={11} /> {effExpired.toString()} {t.storagePool.expiredCount}
                              </Badge>
                            )}
                            <Badge tone={healthy ? "ok" : "danger"}>
                              {l.leasedUgnot === 0n ? t.storagePool.repaidStatus : `${healthPct}%`}
                            </Badge>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-4">
                          <div className="min-w-0">
                            <div className="text-slate-500">{t.storagePool.leasedCreditCol}</div>
                            <div className="num font-bold text-slate-900">
                              {formatUnits(l.leasedUgnot, 6, 2)} GNOT
                            </div>
                            <div className="num text-[11px] text-slate-500">~{leasedKb} KB</div>
                          </div>
                          <div className="min-w-0">
                            <div className="text-slate-500">{t.storagePool.ausdBufferCol}</div>
                            <div className="num font-bold text-slate-900">
                              {formatUnits(l.ausdBalance, 6, 2)} aUSD
                            </div>
                            <div className="num text-[11px] text-slate-500">
                              {t.storagePool.paidLabel}: {formatUnits(l.totalRentPaidAusd, 6, 2)}
                            </div>
                          </div>
                          <div className="min-w-0">
                            <div className="text-slate-500">{t.storagePool.prunedTotal}</div>
                            <div className="num font-bold text-emerald-700">
                              {l.totalPruned.toString()} {t.storagePool.itemsUnit}
                            </div>
                            <div className="num text-[11px] text-slate-500">
                              {l.totalFreedBytes.toString()} B {t.storagePool.freedUnit}
                            </div>
                          </div>
                          <div className="min-w-0">
                            <div className="text-slate-500">{t.storagePool.healthCol}</div>
                            <div className="num font-bold text-slate-900">
                              {l.leasedUgnot === 0n ? t.storagePool.repaidStatus : `${healthPct}%`}
                            </div>
                            <div className="num text-[11px] text-slate-500">
                              {t.storagePool.bountyLabel}: {formatUnits(l.bountyPerItemAusd, 6, 2)} aUSD
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleTopUp(l.leaseId)}
                            className="btn-ghost px-3 py-1.5 text-xs"
                          >
                            + {t.storagePool.topUpBtn}
                          </button>

                          {l.leasedUgnot > 0n && (
                            <div className="flex items-center gap-1.5">
                              <div className="flex items-center rounded-xl border border-slate-200 bg-[#F8FAFC] px-2.5 py-1">
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={repayInputs[l.leaseId.toString()] ?? "1"}
                                  onChange={(e) =>
                                    setRepayInputs((prev) => ({
                                      ...prev,
                                      [l.leaseId.toString()]: e.target.value,
                                    }))
                                  }
                                  className="num w-14 bg-transparent text-xs font-semibold text-slate-900 focus:outline-none"
                                />
                                <span className="text-[10px] font-bold text-slate-400">GNOT</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRepayGnot(l.leaseId)}
                                className="btn-ghost px-3 py-1.5 text-xs"
                              >
                                {t.storagePool.repayBtn}
                              </button>
                            </div>
                          )}

                          {l.hasPrunable && (
                            <button
                              type="button"
                              onClick={() => handleSweep(l.leaseId, clampedEstBounty)}
                              className="btn-primary ml-auto px-3.5 py-1.5 text-xs"
                            >
                              <Trash2 size={13} /> {t.storagePool.sweepBtn}
                              {effExpired > 0n && ` (+${formatUnits(clampedEstBounty, 6, 2)} aUSD)`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          <Card className="min-w-0 space-y-4 lg:col-span-5">
            <div>
              <h3 className="text-lg font-bold text-slate-900">{t.storagePool.openLeaseTitle}</h3>
              <p className="mt-1 text-xs text-slate-500">
                1 GNOT = 10,000 bytes (10 KB) on GnoVM ({storagePrice.toString()} ugnot/byte).
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="label mb-1 block">{t.storagePool.leaseLabel}</label>
                <input
                  type="text"
                  maxLength={64}
                  value={leaseLabel}
                  onChange={(e) => setLeaseLabel(e.target.value)}
                  className="input-field font-semibold"
                />
              </div>

              <div>
                <label className="label mb-1 block">{t.storagePool.targetRealm}</label>
                <input
                  type="text"
                  maxLength={128}
                  value={targetRealm}
                  onChange={(e) => setTargetRealm(e.target.value)}
                  className="input-field font-mono text-xs"
                  placeholder={defaultDemoRealm || "gno.land/r/.../ttl_demo_v2"}
                />
              </div>

              <div>
                <label className="label mb-1 block">{t.storagePool.sponsorAddr}</label>
                <input
                  type="text"
                  value={sponsorAddr}
                  onChange={(e) => setSponsorAddr(e.target.value)}
                  className="input-field font-mono text-xs"
                  placeholder="g1..."
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="label mb-1 block">{t.storagePool.leaseGnotAmt}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={leaseGnot}
                    onChange={(e) => setLeaseGnot(e.target.value)}
                    className="input-field num font-bold"
                  />
                </div>
                <div>
                  <label className="label mb-1 block">{t.storagePool.ausdCollAmt}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={leaseAusd}
                    onChange={(e) => setLeaseAusd(e.target.value)}
                    className="input-field num font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="label mb-1 block">{t.storagePool.bountyPerItem}</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={bountyItem}
                  onChange={(e) => setBountyItem(e.target.value)}
                  className="input-field num font-bold"
                />
                <div className="mt-1 text-[11px] text-slate-500">{t.storagePool.bountyCapHint}</div>
              </div>

              <div className="rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-3 text-xs text-[#1E3A8A]">
                {t.storagePool.minReqAusd}:{" "}
                <strong className="num">{formatUnits(minLeaseAusdReq, 6, 2)} aUSD</strong> (
                {t.common.availLabel}:{" "}
                <span className="num">{formatUnits(balances.ausd, 6, 2)} aUSD</span>)
              </div>

              <button type="button" onClick={handleOpenLease} className="btn-primary w-full">
                <Plus size={15} /> {t.storagePool.openLeaseBtn}
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: EXPIRING STATE LAB & DEVELOPER SNIPPET */}
      {subTab === "lab" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Live AstroBoard Records */}
            <Card className="min-w-0 overflow-hidden p-0 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{t.storagePool.labTitle}</h2>
                  <p className="mt-1 text-xs text-slate-600">{t.storagePool.labDesc}</p>
                </div>
                {primaryLease && (
                  <button
                    type="button"
                    onClick={() => handleSweep(primaryLease.leaseId, primaryExpired * primaryLease.bountyPerItemAusd)}
                    disabled={primaryExpired === 0n}
                    className="btn-primary px-3.5 py-2 text-xs"
                  >
                    <Trash2 size={14} /> {t.storagePool.sweepBtn} ({primaryExpired.toString()})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-3 text-xs">
                <div>
                  <span className="text-slate-500">{t.common.active}:</span>{" "}
                  <strong className="num text-slate-900">{(board?.activeEntries ?? 0n).toString()}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t.storagePool.expiredCount}:</span>{" "}
                  <strong className="num text-amber-700">{(board?.expiredEntries ?? 0n).toString()}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t.storagePool.prunedTotal}:</span>{" "}
                  <strong className="num text-emerald-700">
                    {(board?.totalPruned ?? 0n).toString()} ({(board?.totalFreedBytes ?? 0n).toString()} B)
                  </strong>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {(!board || board.entries.length === 0) ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No expiring records currently live on AstroBoard v3. Write one on the right!
                  </div>
                ) : (
                  board.entries.map((entry) => {
                    const expiredNow = nowSec >= entry.expiresAt || entry.expired;
                    const parsed = parseAstroBoardPayload(entry.payload);
                    return (
                      <div key={entry.key} className="space-y-2 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-[#0B63F6]">
                              {entry.key}
                            </code>
                            {parsed?.category && <Badge tone="info">{parsed.category}</Badge>}
                            {parsed?.title && (
                              <span className="text-sm font-bold text-slate-900">{parsed.title}</span>
                            )}
                          </div>
                          <Badge tone={expiredNow ? "warn" : "ok"}>
                            <Clock size={11} />
                            {expiredNow
                              ? t.storagePool.expiredBadge
                              : `${t.storagePool.activeBadge} · ${formatDurationLeft(entry.expiresAt, nowSec)}`}
                          </Badge>
                        </div>

                        {parsed?.body ? (
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            {parsed.body.split(",").map((kv) => {
                              const cleanKv = sanitizeDisplayText(kv);
                              if (!cleanKv) return null;
                              return (
                                <code
                                  key={cleanKv}
                                  className="rounded-md border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] text-slate-700"
                                >
                                  {cleanKv}
                                </code>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700">
                            {sanitizeDisplayText(entry.payload)}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="num">{t.storagePool.authorLabel}: {shortAddr(entry.owner)}</span>
                          <span className="num">
                            {t.storagePool.bytesWeight}: {entry.estBytes.toString()} B (
                            {(entry.estBytes * storagePrice).toString()} ugnot)
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Post New Expiring Record Form */}
            <Card className="min-w-0 space-y-4 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900">{t.storagePool.postTitle}</h3>
                <Badge tone="info">{t.storagePool.postFeeBadge}</Badge>
              </div>

              <div className="rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-3 text-xs leading-relaxed text-[#1E3A8A]">
                <div className="flex items-start gap-2">
                  <Info size={14} className="mt-0.5 shrink-0 text-[#0B63F6]" />
                  <span>{t.storagePool.postFeeNotice}</span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label mb-1 block">{t.storagePool.postCategory}</label>
                    <select
                      value={postCat}
                      onChange={(e) => setPostCat(e.target.value)}
                      className="input-field text-xs font-semibold"
                    >
                      <option value="LIMIT_ORDER">LIMIT_ORDER</option>
                      <option value="GAME_SESSION">GAME_SESSION</option>
                      <option value="EPHEMERAL_NOTE">EPHEMERAL_NOTE</option>
                    </select>
                  </div>
                  <div>
                    <label className="label mb-1 block">{t.storagePool.postTtl}</label>
                    <select
                      value={postTtl}
                      onChange={(e) => setPostTtl(Number(e.target.value))}
                      className="input-field num text-xs font-semibold"
                    >
                      <option value={60}>{t.storagePool.ttl60s}</option>
                      <option value={300}>{t.storagePool.ttl5m}</option>
                      <option value={3600}>{t.storagePool.ttl1h}</option>
                      <option value={604_800}>{t.storagePool.ttl7d}</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label mb-1 block">{t.storagePool.postName}</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    className="input-field text-xs"
                  />
                </div>
                <div>
                  <label className="label mb-1 block">{t.storagePool.postPayload}</label>
                  <textarea
                    rows={3}
                    maxLength={512}
                    value={postBody}
                    onChange={(e) => setPostBody(e.target.value)}
                    className="input-field font-mono text-xs"
                  />
                </div>
                <button type="button" onClick={handlePostEphemeral} className="btn-primary w-full">
                  <RefreshCw size={14} /> {t.storagePool.postBtn}
                </button>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                  <Database size={13} /> {t.storagePool.refundExplainTitle}
                </div>
                <p className="mt-1 leading-relaxed text-emerald-900/80">{t.storagePool.refundExplainBody}</p>
              </div>
            </Card>
          </div>

          {/* 12-Line Developer SDK Adoption Card */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Code2 size={18} className="text-[#0B63F6]" />
                <h3 className="text-base font-bold text-slate-900">{t.storagePool.devSnippetTitle}</h3>
              </div>
              <button type="button" onClick={copySnippet} className="btn-ghost px-3 py-1.5 text-xs">
                {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                {copied ? t.common.copied : "Copy Gno"}
              </button>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {GNO_TTL_SNIPPET}
            </pre>
          </Card>
        </div>
      )}
    </div>
  );
}
