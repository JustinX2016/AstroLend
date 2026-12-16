import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Database,
  Flame,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { formatUnits, parseUnits } from "@astrolend/sdk";
import { Badge, Card, StatTile, cx, shortAddr } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useApp } from "../lib/useProtocolData";

type StorageTab = "supply" | "leases" | "lab";

const GNO_TTL_SNIPPET = `import "gno.land/p/astrolend/ttl"

var state = ttl.NewStore(300, 30*86_400) // default 5m, max 30d

// 1. Write ephemeral orders / sessions / posts with explicit TTL:
func PostOrder(cur realm, key, payload string, ttlSec int64) {
    state.Set(key, payload, cur.Previous().Address(), ttlSec, time.Now().Unix())
}

// 2. Expose PruneExpired() for permissionless storage_pool_v1 sweepers:
func PruneExpired(cur realm, maxItems int) (uint64, uint64) {
    return state.Prune(maxItems, time.Now().Unix()) // bytes_delta < 0 refunds GNOT!
}`;

function formatDurationLeft(expiresAt: number, nowSec: number): string {
  const diff = expiresAt - nowSec;
  if (diff <= 0) return "0s";
  if (diff < 60) return `${diff}s`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`;
  return `${Math.floor(diff / 86_400)}d ${Math.floor((diff % 86_400) / 3600)}h`;
}

function parseEntrySummary(payload: string): { category: string; title: string; body: string } {
  try {
    const obj = JSON.parse(payload) as { category?: string; title?: string; body?: string };
    return {
      category: obj.category || "STATE",
      title: obj.title || "Record",
      body: obj.body || payload,
    };
  } catch {
    return { category: "STATE", title: "Record", body: payload };
  }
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

  const [subTab, setSubTab] = useState<StorageTab>("supply");
  const [supplyAmt, setSupplyAmt] = useState("10");
  const [withdrawAmt, setWithdrawAmt] = useState("5");

  // Open lease form state
  const [leaseLabel, setLeaseLabel] = useState("My Gno dApp");
  const [targetRealm, setTargetRealm] = useState(net.realms.ttlDemoV1 ?? "");
  const [sponsorAddr, setSponsorAddr] = useState("");
  const [leaseGnot, setLeaseGnot] = useState("5");
  const [leaseAusd, setLeaseAusd] = useState("15");
  const [bountyItem, setBountyItem] = useState("0.15");

  // TTL board post form state
  const [postCat, setPostCat] = useState("LIMIT_ORDER");
  const [postTitle, setPostTitle] = useState("Buy 0.25 wETH @ $1,350 (60s TTL)");
  const [postBody, setPostBody] = useState("pair=weth/ausd,side=buy,size=25000000,ttl=60s");
  const [postTtl, setPostTtl] = useState(60);

  const [repayInputs, setRepayInputs] = useState<Record<string, string>>({});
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

  const pool = storagePool;
  const board = ttlBoard;

  const totalGnot = pool?.totalGnotAssets ?? 0n;
  const leasedGnot = pool?.totalLeasedGnot ?? 0n;
  const idleGnot = pool?.idleUgnot ?? 0n;
  const storagePrice = pool?.storagePriceUgnot && pool.storagePriceUgnot > 0n ? pool.storagePriceUgnot : 100n;
  const financedKb = Number(leasedGnot / storagePrice) / 1024;
  const pooledKb = Number(totalGnot / storagePrice) / 1024;

  const gnotPriceUsd8 = pricesUsd8["GNOT/USD"] ?? 4_350_000n;
  const ausdPriceUsd8 = pricesUsd8["AUSD/USD"] ?? 100_000_000n;

  const minLeaseAusdReq = useMemo(() => {
    try {
      const ug = parseUnits(leaseGnot || "0", 6);
      if (ug === 0n || gnotPriceUsd8 === 0n || ausdPriceUsd8 === 0n) return 0n;
      const ratio = BigInt(pool?.minCollRatioBps ?? 13_500);
      return ((ug * gnotPriceUsd8 * ratio) / (ausdPriceUsd8 * 10_000n)) + 1n;
    } catch {
      return 0n;
    }
  }, [leaseGnot, gnotPriceUsd8, ausdPriceUsd8, pool?.minCollRatioBps]);

  const handleDepositGnot = () => {
    const amt = parseUnits(supplyAmt, 6);
    requestTx({
      title: t.storagePool.depositBtn,
      summary: [
        { label: t.storagePool.amountGnot, value: `${supplyAmt} GNOT` },
        { label: t.storagePool.kpiUtil, value: `${((pool?.rentAprBps ?? 400) / 100).toFixed(2)}% APR (aUSD)` },
      ],
      build: (caller) => client.buildStorageDepositGnotTx({ caller, ugnotAmount: amt }),
    });
  };

  const handleWithdrawGnot = () => {
    const amt = parseUnits(withdrawAmt, 6);
    requestTx({
      title: t.storagePool.withdrawBtn,
      summary: [{ label: t.storagePool.amountGnot, value: `${withdrawAmt} GNOT` }],
      build: (caller) => client.buildStorageWithdrawGnotTx({ caller, assets: amt }),
    });
  };

  const handleClaimYield = () => {
    const pending = storageLender?.pendingYieldAusd ?? 0n;
    requestTx({
      title: t.storagePool.claimYieldBtn,
      summary: [{ label: t.storagePool.yourPendingAusd, value: `${formatUnits(pending, 6, 6)} aUSD` }],
      build: (caller) => client.buildStorageClaimYieldTx({ caller }),
    });
  };

  const handleOpenLease = () => {
    const ug = parseUnits(leaseGnot, 6);
    const ausdAmt = parseUnits(leaseAusd, 6);
    const bountyAmt = parseUnits(bountyItem || "0.15", 6);
    const sponsor = (sponsorAddr || adena.address).trim();
    requestTx({
      title: t.storagePool.openLeaseBtn,
      summary: [
        { label: t.storagePool.leaseLabel, value: leaseLabel },
        { label: t.storagePool.leasedCreditCol, value: `${leaseGnot} GNOT (~${(Number(ug / 100n) / 1024).toFixed(1)} KB)` },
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
          bountyPerItemAusd: bountyAmt,
          maxBountySweepAusd: bountyAmt * 10n > 1_500_000n ? bountyAmt * 10n : 1_500_000n,
          packedObs,
        }),
    });
  };

  const handleTopUp = (leaseId: bigint) => {
    const topAmt = 5_000_000n;
    requestTx({
      title: `${t.storagePool.topUpBtn} (#${leaseId})`,
      summary: [{ label: "Amount", value: "5.00 aUSD" }],
      build: (caller) => client.buildStorageTopUpRentTx({ caller, leaseId, ausdAmount: topAmt }),
    });
  };

  const handleRepayGnot = (leaseId: bigint) => {
    const raw = repayInputs[leaseId.toString()] || "1";
    const amt = parseUnits(raw, 6);
    requestTx({
      title: `${t.storagePool.repayBtn} (#${leaseId})`,
      summary: [{ label: t.storagePool.amountGnot, value: `${raw} GNOT` }],
      build: (caller) => client.buildStorageRepayTx({ caller, leaseId, ugnotAmount: amt }),
    });
  };

  const handleSweep = (leaseId: bigint, bountyEstAusd: bigint) => {
    requestTx({
      title: `${t.storagePool.sweepBtn} (#${leaseId})`,
      summary: [
        { label: "Lease ID", value: `#${leaseId}` },
        { label: t.storagePool.kpiBountySub, value: `~${formatUnits(bountyEstAusd, 6, 2)} aUSD` },
      ],
      build: (caller) => client.buildStorageSweepTx({ caller, leaseId, maxItems: 25 }),
    });
  };

  const handlePostEphemeral = () => {
    requestTx({
      title: t.storagePool.postBtn,
      summary: [
        { label: t.storagePool.postCategory, value: postCat },
        { label: t.storagePool.postName, value: postTitle },
        { label: t.storagePool.postTtl, value: `${postTtl}s` },
      ],
      build: (caller) =>
        client.buildPostEphemeralTx({
          caller,
          category: postCat,
          title: postTitle,
          payload: postBody,
          ttlSec: postTtl,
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

  const primaryLeaseId = board?.boundLeaseId && board.boundLeaseId > 0n ? board.boundLeaseId : pool?.leases[0]?.leaseId ?? 1n;
  const primaryLease = pool?.leases.find((l) => l.leaseId === primaryLeaseId) ?? pool?.leases[0];

  return (
    <div className="space-y-8 pb-16">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-[#DBEAFE] bg-linear-to-br from-[#F4F8FF] via-white to-[#EFF6FF] p-6 sm:p-9">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#0B63F6]/10 blur-3xl" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <Badge tone="info">
              <HardDrive size={12} /> {t.storagePool.badge}
            </Badge>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              {t.storagePool.title}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
              {t.storagePool.subtitle}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {subTabs.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSubTab(st.id)}
                className={cx(
                  "rounded-xl px-4 py-2.5 text-xs font-bold transition sm:text-sm",
                  subTab === st.id
                    ? "bg-[#0B63F6] text-white shadow-sm"
                    : "border border-[#BFDBFE] bg-white text-slate-700 hover:bg-[#EFF6FF] hover:text-[#0B63F6]"
                )}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 4 KPI Row */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label={t.storagePool.kpiPooled}
          value={`${formatUnits(totalGnot, 6, 2)} GNOT`}
          sub={`${pooledKb.toFixed(1)} KB total · ${financedKb.toFixed(1)} KB ${t.storagePool.kpiCapacitySub}`}
        />
        <StatTile
          label={t.storagePool.kpiUtil}
          value={`${((pool?.utilizationBps ?? 0) / 100).toFixed(1)}% · ${((pool?.rentAprBps ?? 400) / 100).toFixed(2)}%`}
          sub={t.storagePool.kpiAprSub}
        />
        <StatTile
          label={t.storagePool.kpiYield}
          value={`${formatUnits((pool?.totalRentCollectedAusd ?? 0n) + (pool?.totalBountiesPaidAusd ?? 0n), 6, 4)} aUSD`}
          sub={`${formatUnits(pool?.totalBountiesPaidAusd ?? 0n, 6, 2)} aUSD ${t.storagePool.kpiBountySub}`}
        />
        <StatTile
          label={t.storagePool.kpiReclaimed}
          value={`${(pool?.totalPrunedItems ?? 0n).toString()} items`}
          sub={`${(pool?.totalFreedBytes ?? 0n).toString()} ${t.storagePool.kpiReclaimedSub}`}
        />
      </section>

      {/* TAB 1: Supply GNOT -> Mint spGNOT & Claim Real aUSD Yield */}
      {subTab === "supply" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <h2 className="text-lg font-bold text-slate-900">{t.storagePool.supplyTitle}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{t.storagePool.supplyDesc}</p>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {t.storagePool.yourShares}
                </div>
                <div className="num mt-1 text-lg font-extrabold text-slate-900">
                  {formatUnits(storageLender?.shares ?? 0n, 6, 4)} spGNOT
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {t.storagePool.yourGnotVal}
                </div>
                <div className="num mt-1 text-lg font-extrabold text-slate-900">
                  {formatUnits(storageLender?.gnotValue ?? 0n, 6, 4)} GNOT
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {t.storagePool.yourPendingAusd}
                </div>
                <div className="num mt-1 text-lg font-extrabold text-emerald-600">
                  {formatUnits(storageLender?.pendingYieldAusd ?? 0n, 6, 6)} aUSD
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {t.storagePool.idleLiq}
                </div>
                <div className="num mt-1 text-lg font-extrabold text-[#0B63F6]">
                  {formatUnits(idleGnot, 6, 2)} GNOT
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={(storageLender?.pendingYieldAusd ?? 0n) === 0n}
              onClick={handleClaimYield}
              className="btn-ghost mt-4 w-full py-2.5 text-xs font-bold disabled:opacity-45"
            >
              <Sparkles size={14} className="text-emerald-600" />
              {t.storagePool.claimYieldBtn} ({formatUnits(storageLender?.pendingYieldAusd ?? 0n, 6, 6)} aUSD)
            </button>
          </Card>

          <div className="grid gap-6 md:grid-cols-2 lg:col-span-7">
            <Card>
              <h3 className="text-base font-bold text-slate-900">{t.storagePool.depositBtn}</h3>
              <p className="mt-1 text-xs text-slate-500">
                Wallet: <span className="num font-semibold text-slate-700">{formatUnits(balances.ugnot, 6, 2)} GNOT</span>
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="label block">{t.storagePool.amountGnot}</label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      value={supplyAmt}
                      onChange={(e) => setSupplyAmt(e.target.value)}
                      className="input-field num"
                      placeholder="10"
                    />
                    <button
                      type="button"
                      onClick={() => setSupplyAmt(balances.ugnot > 2_000_000n ? formatUnits(balances.ugnot - 2_000_000n, 6, 2) : "1")}
                      className="rounded-lg border border-slate-200 px-2.5 py-2 text-[11px] font-bold text-[#0B63F6]"
                    >
                      {t.common.max}
                    </button>
                  </div>
                </div>
                <button type="button" onClick={handleDepositGnot} className="btn-primary w-full py-2.5 text-sm">
                  {t.storagePool.depositBtn}
                </button>
              </div>
            </Card>

            <Card>
              <h3 className="text-base font-bold text-slate-900">{t.storagePool.withdrawBtn}</h3>
              <p className="mt-1 text-xs text-slate-500">
                Max idle: <span className="num font-semibold text-slate-700">{formatUnits(idleGnot, 6, 2)} GNOT</span>
              </p>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="label block">{t.storagePool.amountGnot}</label>
                  <input
                    value={withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    className="input-field num mt-1.5"
                    placeholder="5"
                  />
                </div>
                <button type="button" onClick={handleWithdrawGnot} className="btn-ghost w-full py-2.5 text-sm font-bold">
                  {t.storagePool.withdrawBtn}
                </button>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: dApp Storage Leases & Open Lease */}
      {subTab === "leases" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            <Card className="overflow-hidden p-0">
              <div className="border-b border-slate-200 p-5">
                <h2 className="text-lg font-bold text-slate-900">{t.storagePool.leasesTitle}</h2>
                <p className="mt-1 text-xs text-slate-500">{t.storagePool.leasesDesc}</p>
              </div>

              {!pool?.leases?.length ? (
                <div className="p-8 text-center text-sm text-slate-500">{t.storagePool.noLeases}</div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pool.leases.map((l) => {
                    const kb = Number(l.leasedBytes) / 1024;
                    const healthPct = (l.healthBps / 100).toFixed(1);
                    const hasExpired = l.hasPrunable && l.expiredCount > 0n;
                    return (
                      <div key={l.leaseId.toString()} className="space-y-4 p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="num rounded-md bg-[#EFF6FF] px-2 py-0.5 text-xs font-extrabold text-[#1D4ED8]">
                                Lease #{l.leaseId.toString()}
                              </span>
                              <span className="text-base font-bold text-slate-900">{l.label}</span>
                              <Badge tone={l.active ? "ok" : "muted"}>
                                {l.active ? t.common.active : "Closed"}
                              </Badge>
                              {hasExpired && (
                                <Badge tone="warn">
                                  <Trash2 size={11} /> {l.expiredCount.toString()} {t.storagePool.expiredCount}
                                </Badge>
                              )}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">
                              Sponsor: <span className="num font-medium text-slate-700">{shortAddr(l.sponsor)}</span>
                              {l.targetRealmPath && (
                                <>
                                  {" · "}
                                  <span className="font-mono text-[11px] text-[#1D4ED8]">
                                    {l.targetRealmPath.replace(/^gno\.land/, "")}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          {l.hasPrunable && l.active && (
                            <button
                              type="button"
                              disabled={!hasExpired}
                              onClick={() => handleSweep(l.leaseId, l.expiredCount * l.bountyPerItemAusd)}
                              className={cx(
                                "inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition",
                                hasExpired
                                  ? "bg-[#0B63F6] text-white shadow-xs hover:bg-[#1D4ED8]"
                                  : "border border-slate-200 bg-slate-50 text-slate-400"
                              )}
                            >
                              <Flame size={13} /> {t.storagePool.sweepBtn}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:grid-cols-4">
                          <div>
                            <div className="text-slate-500">{t.storagePool.leasedCreditCol}</div>
                            <div className="num mt-0.5 font-bold text-slate-900">
                              {formatUnits(l.leasedUgnot, 6, 2)} GNOT ({kb.toFixed(1)} KB)
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">{t.storagePool.ausdBufferCol}</div>
                            <div className="num mt-0.5 font-bold text-slate-900">
                              {formatUnits(l.ausdBalance, 6, 4)} aUSD
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">{t.storagePool.healthCol}</div>
                            <div className="num mt-0.5 font-bold text-emerald-700">
                              {l.leasedUgnot === 0n ? "Repaid" : `${healthPct}%`}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">{t.storagePool.prunedTotal}</div>
                            <div className="num mt-0.5 font-bold text-[#0B63F6]">
                              {l.totalPruned.toString()} ({l.totalFreedBytes.toString()}B)
                            </div>
                          </div>
                        </div>

                        {l.active && (
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleTopUp(l.leaseId)}
                              className="btn-ghost px-3 py-1.5 text-xs font-semibold"
                            >
                              {t.storagePool.topUpBtn}
                            </button>
                            {l.leasedUgnot > 0n && (
                              <div className="flex items-center gap-1.5">
                                <input
                                  value={repayInputs[l.leaseId.toString()] ?? "1"}
                                  onChange={(e) =>
                                    setRepayInputs((prev) => ({ ...prev, [l.leaseId.toString()]: e.target.value }))
                                  }
                                  className="input-field num w-20 py-1 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleRepayGnot(l.leaseId)}
                                  className="btn-ghost px-3 py-1.5 text-xs font-semibold"
                                >
                                  {t.storagePool.repayBtn}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* Open Lease Form */}
          <Card className="lg:col-span-4">
            <h3 className="text-base font-bold text-slate-900">{t.storagePool.openLeaseTitle}</h3>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="label block">{t.storagePool.leaseLabel}</label>
                <input
                  value={leaseLabel}
                  onChange={(e) => setLeaseLabel(e.target.value)}
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label className="label block">{t.storagePool.targetRealm}</label>
                <input
                  value={targetRealm}
                  onChange={(e) => setTargetRealm(e.target.value)}
                  className="input-field mt-1 font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="label block">{t.storagePool.sponsorAddr}</label>
                <input
                  value={sponsorAddr}
                  onChange={(e) => setSponsorAddr(e.target.value)}
                  placeholder="g1..."
                  className="input-field num mt-1"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="label block">{t.storagePool.leaseGnotAmt}</label>
                  <input
                    value={leaseGnot}
                    onChange={(e) => setLeaseGnot(e.target.value)}
                    className="input-field num mt-1"
                  />
                </div>
                <div>
                  <label className="label block">{t.storagePool.bountyPerItem}</label>
                  <input
                    value={bountyItem}
                    onChange={(e) => setBountyItem(e.target.value)}
                    className="input-field num mt-1"
                  />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="label block">{t.storagePool.ausdCollAmt}</label>
                  <span className="text-[11px] font-semibold text-[#0B63F6]">
                    {t.storagePool.minReqAusd}: {formatUnits(minLeaseAusdReq, 6, 3)} aUSD
                  </span>
                </div>
                <input
                  value={leaseAusd}
                  onChange={(e) => setLeaseAusd(e.target.value)}
                  className="input-field num mt-1"
                />
              </div>
              <button type="button" onClick={handleOpenLease} className="btn-primary mt-2 w-full py-2.5 text-sm">
                <ShieldCheck size={15} /> {t.storagePool.openLeaseBtn}
              </button>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: Live Expiring State Lab (AstroBoard / ttl_demo_v1) */}
      {subTab === "lab" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Board Live Entries */}
            <Card className="overflow-hidden p-0 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{t.storagePool.labTitle}</h2>
                  <p className="mt-1 text-xs text-slate-500">{t.storagePool.labDesc}</p>
                </div>
                {primaryLease && (
                  <button
                    type="button"
                    disabled={(board?.expiredEntries ?? 0n) === 0n}
                    onClick={() =>
                      handleSweep(
                        primaryLease.leaseId,
                        (board?.expiredEntries ?? 0n) * primaryLease.bountyPerItemAusd
                      )
                    }
                    className="btn-primary px-3.5 py-2 text-xs disabled:opacity-45"
                  >
                    <RefreshCw size={13} />
                    {t.storagePool.sweepBtn} ({(board?.expiredEntries ?? 0n).toString()})
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 border-b border-slate-200 bg-[#F8FAFF] px-5 py-3 text-xs">
                <div>
                  <span className="text-slate-500">{t.storagePool.activeBadge}:</span>{" "}
                  <strong className="num text-slate-900">{(board?.activeEntries ?? 0n).toString()}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t.storagePool.expiredCount}:</span>{" "}
                  <strong className="num text-amber-600">{(board?.expiredEntries ?? 0n).toString()}</strong>
                </div>
                <div>
                  <span className="text-slate-500">{t.storagePool.prunedTotal}:</span>{" "}
                  <strong className="num text-[#0B63F6]">
                    {(board?.totalPruned ?? 0n).toString()} ({(board?.totalFreedBytes ?? 0n).toString()}B)
                  </strong>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {!board?.entries?.length ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    All expired entries have been swept clean (`bytes_delta &lt; 0`). Write a new ephemeral record on the right!
                  </div>
                ) : (
                  board.entries.map((entry) => {
                    const parsed = parseEntrySummary(entry.payload);
                    const isExpired = entry.expired || nowSec >= entry.expiresAt;
                    return (
                      <div key={entry.key} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-slate-500">{entry.key}</span>
                            <Badge tone="info">{parsed.category}</Badge>
                            <Badge tone={isExpired ? "warn" : "ok"}>
                              <Clock size={11} />
                              {isExpired
                                ? t.storagePool.expiredBadge
                                : `${t.storagePool.activeBadge} · ${formatDurationLeft(entry.expiresAt, nowSec)}`}
                            </Badge>
                          </div>
                          <div className="text-sm font-bold text-slate-900">{parsed.title}</div>
                          <div className="font-mono text-[11px] text-slate-500">{parsed.body}</div>
                        </div>
                        <div className="shrink-0 text-right text-xs">
                          <div className="text-slate-500">{t.storagePool.bytesWeight}</div>
                          <div className="num font-bold text-slate-900">
                            {entry.estBytes.toString()} B · {(Number(entry.estBytes) * 100 / 1e6).toFixed(4)} GNOT
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>

            {/* Post Ephemeral Entry Form */}
            <Card className="lg:col-span-5">
              <div className="flex items-center gap-2">
                <Database size={17} className="text-[#0B63F6]" />
                <h3 className="text-base font-bold text-slate-900">{t.storagePool.postTitle}</h3>
              </div>
              <div className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="label block">{t.storagePool.postCategory}</label>
                    <input
                      value={postCat}
                      onChange={(e) => setPostCat(e.target.value)}
                      className="input-field mt-1"
                    />
                  </div>
                  <div>
                    <label className="label block">{t.storagePool.postTtl}</label>
                    <select
                      value={postTtl}
                      onChange={(e) => setPostTtl(Number(e.target.value))}
                      className="input-field mt-1"
                    >
                      <option value={60}>{t.storagePool.ttl60s}</option>
                      <option value={300}>{t.storagePool.ttl5m}</option>
                      <option value={3600}>{t.storagePool.ttl1h}</option>
                      <option value={604_800}>{t.storagePool.ttl7d}</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label block">{t.storagePool.postName}</label>
                  <input
                    value={postTitle}
                    onChange={(e) => setPostTitle(e.target.value)}
                    className="input-field mt-1"
                  />
                </div>
                <div>
                  <label className="label block">{t.storagePool.postPayload}</label>
                  <textarea
                    rows={3}
                    value={postBody}
                    onChange={(e) => setPostBody(e.target.value)}
                    className="input-field mt-1 font-mono text-[11px]"
                  />
                </div>
                <button type="button" onClick={handlePostEphemeral} className="btn-primary w-full py-2.5 text-sm">
                  {t.storagePool.postBtn}
                </button>
              </div>
            </Card>
          </div>

          {/* Gno Builder Code Snippet */}
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 size={17} className="text-[#0B63F6]" />
                <h3 className="text-base font-bold text-slate-900">{t.storagePool.devSnippetTitle}</h3>
              </div>
              <button type="button" onClick={copySnippet} className="btn-ghost px-3 py-1.5 text-xs">
                {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                {copied ? "Copied" : "Copy Gno"}
              </button>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              <code>{GNO_TTL_SNIPPET}</code>
            </pre>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" /> Dual-AVL chronological index (`O(K log N)`)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" /> Lazy-expiry `Get()` + deterministic byte weights
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 size={13} className="text-emerald-600" /> Physical GnoVM `bytes_delta &lt; 0` GNOT unlock
              </span>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
