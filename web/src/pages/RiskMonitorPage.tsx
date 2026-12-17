import { useState } from "react";
import { Check, CheckCircle2, Clock, Copy, Database, Radio, ShieldAlert, ShieldCheck } from "lucide-react";
import { formatUsd8 } from "@astrolend/sdk";
import { Badge, Card } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useApp } from "../lib/useProtocolData";

export function RiskMonitorPage() {
  const { t } = useI18n();
  const {
    liveOnChain,
    invariants,
    por,
    oracleAdapter,
    vault,
    solvency,
    degradedSubsystems,
    bridgeHealthFor,
    astroLockAdapter,
    storagePool,
    storageVault,
    stGnotAdapter,
    storageGrants,
  } = useApp();
  const [copiedDigest, setCopiedDigest] = useState(false);

  const handleCopyDigest = async (digest: string) => {
    try {
      await navigator.clipboard.writeText(digest);
      setCopiedDigest(true);
      setTimeout(() => setCopiedDigest(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const reserveList = por?.reserves ?? [];
  const feedRows = oracleAdapter?.feeds ?? [];

  const hasPending =
    Boolean(vault?.pendingTimelock?.pending) ||
    Boolean(vault?.pendingMgmtFee?.pending) ||
    Boolean(vault?.pendingPerfFee?.pending) ||
    Boolean(vault?.pendingCaps?.length);

  return (
    <div className="space-y-8 pb-16">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-900">{t.risk.title}</h1>
        <p className="mt-1.5 text-sm text-slate-600">{t.risk.subtitle}</p>
      </div>

      {degradedSubsystems.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">Degraded Indexer Subsystems</p>
            <p className="mt-0.5 text-xs text-amber-800">
              Partial RPC snapshot — unable to refresh: {degradedSubsystems.join(", ")}
            </p>
          </div>
        </div>
      )}

      {/* On-chain Accounting Invariants */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-[#0B63F6]" />
            <h2 className="text-lg font-bold text-slate-900">{t.risk.invTitle}</h2>
          </div>
          {solvency?.attestation_hex && (
            <button
              type="button"
              onClick={() => void handleCopyDigest(solvency.attestation_hex!)}
              title={solvency.attestation_hex}
              className="num inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#F4F8FF] px-3 py-1 text-xs font-medium text-[#1D4ED8] transition hover:bg-[#EFF6FF]"
            >
              <span className="truncate">
                {t.risk.digestLabel}: {solvency.attestation_hex.slice(0, 16)}…{solvency.attestation_hex.slice(-8)}
              </span>
              {copiedDigest ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                  <Check size={12} /> {t.common.copied}
                </span>
              ) : (
                <Copy size={12} className="shrink-0" />
              )}
            </button>
          )}
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-[#0B63F6]" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.coreLedger}</div>
                <div className="text-xs text-slate-500">{t.risk.coreLedgerSub}</div>
              </div>
            </div>
            {!liveOnChain ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.core.ok ? "ok" : "danger"}>
                {invariants.core.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.core.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-[#0B63F6]" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.vaultLedger}</div>
                <div className="text-xs text-slate-500">{t.risk.vaultLedgerSub}</div>
              </div>
            </div>
            {!liveOnChain ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.vault.ok ? "ok" : "danger"}>
                {invariants.vault.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.vault.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-[#0B63F6]" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.swapDeskLedger}</div>
                <div className="text-xs text-slate-500">{t.risk.swapDeskLedgerSub}</div>
              </div>
            </div>
            {!liveOnChain || !invariants.swapDesk ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.swapDesk.ok ? "ok" : "danger"}>
                {invariants.swapDesk.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.swapDesk.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-emerald-600" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.astroLockLedger}</div>
                <div className="text-xs text-slate-500">
                  Locks: {astroLockAdapter?.activeLockCount ?? 0} · Harvests: {(astroLockAdapter?.totalHarvests ?? 0n).toString()}
                </div>
              </div>
            </div>
            {!liveOnChain || !invariants.astroLock ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.astroLock.ok ? "ok" : "danger"}>
                {invariants.astroLock.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.astroLock.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-[#0B63F6]" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.storagePoolLedger}</div>
                <div className="text-xs text-slate-500">
                  {t.storagePool.prunedTotal}: {(storagePool?.totalPrunedItems ?? 0n).toString()} · #{storagePool?.activeLeaseCount ?? 0}
                </div>
              </div>
            </div>
            {!liveOnChain || !invariants.storagePool ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.storagePool.ok ? "ok" : "danger"}>
                {invariants.storagePool.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.storagePool.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-[#0B63F6]" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.storageVaultLedger}</div>
                <div className="text-xs text-slate-500">
                  {t.storagePool.prunedTotal}: {(storageVault?.totalPrunedItems ?? 0n).toString()} · #{storageVault?.activeLeaseCount ?? 0}
                </div>
              </div>
            </div>
            {!liveOnChain || !invariants.storageVault ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.storageVault.ok ? "ok" : "danger"}>
                {invariants.storageVault.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.storageVault.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-emerald-600" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.stGnotLedger}</div>
                <div className="text-xs text-slate-500">
                  Harvests: {(stGnotAdapter?.totalHarvests ?? 0n).toString()} · Fee {stGnotAdapter?.harvestFeeBps ?? 1000} bps
                </div>
              </div>
            </div>
            {!liveOnChain || !invariants.stGnot ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.stGnot.ok ? "ok" : "danger"}>
                {invariants.stGnot.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.stGnot.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-3">
              <Database size={18} className="text-[#0B63F6]" />
              <div>
                <div className="font-bold text-slate-900">{t.risk.storageGrantsLedger}</div>
                <div className="text-xs text-slate-500">
                  Programs: {storageGrants?.programs.length ?? 0} · B2B Fee {(storageGrants?.platformFeeBps ?? 500) / 100}%
                </div>
              </div>
            </div>
            {!liveOnChain || !invariants.storageGrants ? (
              <Badge tone="muted">{t.common.syncing}</Badge>
            ) : (
              <Badge tone={invariants.storageGrants.ok ? "ok" : "danger"}>
                {invariants.storageGrants.ok ? <CheckCircle2 size={12} /> : <ShieldAlert size={12} />}
                {invariants.storageGrants.ok ? t.risk.passed : t.risk.failed}
              </Badge>
            )}
          </div>
        </div>
      </Card>

      {/* Proof-of-Reserve Bridge Monitors */}
      <Card>
        <h2 className="text-lg font-bold text-slate-900">{t.risk.porTitle}</h2>
        <p className="mt-1 text-xs text-slate-500">{t.risk.porSubtitle}</p>

        {reserveList.length === 0 ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <ShieldAlert size={18} className="shrink-0 text-amber-600" />
            <span>Proof-of-Reserve data unavailable or degraded</span>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {reserveList.map((r) => {
              const h = por ? bridgeHealthFor(r.reserveId) : null;
              return (
                <div key={r.reserveId} className="rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{r.reserveId}</div>
                      <div className="text-xs text-slate-500">
                        {r.assetSymbol} · {r.custodian}
                      </div>
                    </div>
                    {!h ? (
                      <Badge tone="muted">{t.common.syncing}</Badge>
                    ) : (
                      <Badge tone={h.healthy ? "ok" : "danger"}>
                        {h.healthy ? t.common.healthy : h.reason}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500">{t.risk.backingRatio}</span>
                      <div className="num text-base font-bold text-slate-900">
                        {(Number(r.backingRatioBps) / 100).toFixed(2)}%
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">{t.risk.minRequired}</span>
                      <div className="num text-base font-bold text-slate-900">
                        {(Number(r.minBackingBps) / 100).toFixed(2)}%
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Oracle Policies */}
      <Card>
        <div className="flex items-center gap-2">
          <Radio size={18} className="text-[#0B63F6]" />
          <h2 className="text-lg font-bold text-slate-900">{t.risk.oracleTitle}</h2>
        </div>
        {feedRows.length === 0 ? (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
            <ShieldAlert size={18} className="shrink-0 text-amber-600" />
            <span>Oracle adapter policy telemetry unavailable or degraded</span>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 pr-4">{t.risk.feed}</th>
                  <th className="py-3 pr-4">{t.risk.policy}</th>
                  <th className="py-3 pr-4">{t.risk.latestPrice}</th>
                  <th className="py-3">{t.risk.status}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {feedRows.map((f) => (
                  <tr key={f.feedId}>
                    <td className="num py-3.5 pr-4 font-semibold text-slate-900">{f.feedId}</td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600">
                      {f.fixedUsd8 > 0n ? t.risk.fixedPeg : "Ed25519 Signed Pull"}
                    </td>
                    <td className="num py-3.5 pr-4 font-semibold">
                      {f.latestPriceUsd8 > 0n ? formatUsd8(f.latestPriceUsd8) : "—"}
                    </td>
                    <td className="py-3.5">
                      <Badge tone={f.isSafeMode ? "danger" : "ok"}>
                        {f.isSafeMode ? t.common.paused : t.common.active}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Timelock Queue */}
      <Card>
        <div className="flex items-center gap-2">
          <Clock size={18} className="text-[#0B63F6]" />
          <h2 className="text-lg font-bold text-slate-900">{t.risk.timelockTitle}</h2>
        </div>
        {!hasPending ? (
          <p className="mt-3 text-sm text-slate-500">{t.risk.noPending}</p>
        ) : (
          <div className="mt-4 space-y-2 text-sm">
            {vault?.pendingTimelock?.pending && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                Pending Timelock Change → {vault.pendingTimelock.value.toString()}s
              </div>
            )}
            {vault?.pendingMgmtFee?.pending && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                Pending Management Fee → {vault.pendingMgmtFee.value.toString()} bps
              </div>
            )}
            {vault?.pendingPerfFee?.pending && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                Pending Performance Fee → {vault.pendingPerfFee.value.toString()} bps
              </div>
            )}
            {vault?.pendingCaps?.map((c) => (
              <div key={c.key} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                Pending Cap for <span className="num font-semibold">{c.key}</span> → {c.capAssets.toString()}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
