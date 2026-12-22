import { useEffect, useRef, useState } from "react";
import { buildGnokeyCli, packObsPair, type TxManifest } from "@astrolend/sdk";
import { AlertTriangle, ChevronDown, Copy, Loader2, PenLine, Terminal, Wallet, X } from "lucide-react";
import { useApp } from "../lib/useProtocolData";
import { useI18n } from "../lib/i18n";
import { sanitizeDisplayText } from "../lib/sanitize";
import { Badge, cx, shortAddr } from "./ui";

export function TxModal() {
  const { pending, closeTx, confirmTx, client, adena, net, directRpcUrl, watchAddr } = useApp();
  const { t } = useI18n();
  const [manifest, setManifest] = useState<TxManifest | null>(null);
  const [buildErr, setBuildErr] = useState<string | null>(null);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showTech, setShowTech] = useState(false);
  const [showCli, setShowCli] = useState(false);
  const builtAtRef = useRef<number>(0);
  const oracleTsRef = useRef<number>(0);

  const caller = adena.address;

  const buildWithFreshObs = async (callerAddr: string) => {
    const resolvePullFeed = (fid?: string) => {
      if (!fid) return "";
      if (fid === "STGNOT/USD") return "GNOT/USD";
      if (fid === "ALLP/USD") return "ETH/USD";
      return fid === "AUSD/USD" || fid === "SALP/USD" || fid === "ALP/USD" ? "USDC/USD" : fid;
    };
    const useV3 =
      (pending?.oracleVersion ??
        net.oracleVersion ??
        (net.realms.oracleAdapter?.endsWith("/oracle_adapter_v3") ? "v3" : "v2")) === "v3";
    const pullOpts = { fresh: true, maxAgeSec: 30, version: (useV3 ? "v3" : "v2") as "v2" | "v3" };
    const fC = resolvePullFeed(pending?.feedId);
    const fL = resolvePullFeed(pending?.loanFeedId);
    let packed = "";
    let minOracleTs = 0;
    if (fC || fL) {
      const [bC, bL] =
        fC && fL && fL !== fC
          ? await Promise.all([
              client.oracle.fetchPullBundleAuto(fC, pullOpts),
              client.oracle.fetchPullBundleAuto(fL, pullOpts),
            ])
          : fC
          ? await client.oracle.fetchPullBundleAuto(fC, pullOpts).then((b) => [b, fL === fC ? b : null] as const)
          : [null, await client.oracle.fetchPullBundleAuto(fL, pullOpts)] as const;
      packed = packObsPair(bC?.packed_observations ?? "", bL?.packed_observations ?? "");
      const timestamps = [bC?.median_timestamp, bL?.median_timestamp].filter(
        (ts): ts is number => typeof ts === "number" && ts > 0
      );
      minOracleTs = timestamps.length > 0 ? Math.min(...timestamps) : 0;
    }
    oracleTsRef.current = minOracleTs;
    return pending!.build(callerAddr, packed);
  };

  useEffect(() => {
    setManifest(null);
    setBuildErr(null);
    setSubmitErr(null);
    setShowTech(false);
    setShowCli(false);
    oracleTsRef.current = 0;
    if (!pending) return;

    let cancelled = false;
    (async () => {
      try {
        if (!caller) throw new Error(t.txModal.connectPrompt);
        if (watchAddr && watchAddr !== caller) {
          throw new Error(`${t.portfolio.watchModeBadge}: ${shortAddr(watchAddr)} — ${t.portfolio.exitWatchBtn}.`);
        }
        const m = await buildWithFreshObs(caller);
        if (!cancelled) {
          builtAtRef.current = Date.now();
          setManifest(m);
        }
      } catch (e) {
        if (!cancelled) setBuildErr((e as Error).message);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pending, client, caller, watchAddr, t.txModal.connectPrompt, t.portfolio.watchModeBadge, t.portfolio.exitWatchBtn]);

  useEffect(() => {
    if (!pending || !caller || (!pending.feedId && !pending.loanFeedId)) return;
    let cancelled = false;
    const timer = setInterval(() => {
      if (cancelled || busy || !oracleTsRef.current) return;
      const nowSec = Math.floor(Date.now() / 1000);
      if (nowSec - oracleTsRef.current > 25) {
        void buildWithFreshObs(caller)
          .then((freshManifest) => {
            if (!cancelled) {
              builtAtRef.current = Date.now();
              setManifest(freshManifest);
            }
          })
          .catch(() => {
            // Will retry on next tick or onConfirm
          });
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [pending, caller, busy, client]);

  if (!pending) return null;

  const stepDescription = (funcName: string): string => {
    const map: Record<string, string> = {
      Approve: t.txModal.stepApprove,
      SeniorApprove: t.txModal.stepSeniorApprove,
      SetAuthorization: t.txModal.stepSetAuth,
      Supply: t.txModal.stepSupply,
      Withdraw: t.txModal.stepWithdraw,
      SupplyCollateral: t.txModal.stepCollateral,
      WithdrawCollateral: t.txModal.stepWithdrawCollateral,
      Borrow: t.txModal.stepBorrow,
      Repay: t.txModal.stepRepay,
      Deposit: t.txModal.stepVaultDeposit,
      LeverageLong: t.txModal.stepLeverage,
      Deleverage: t.txModal.stepDeleverage,
      Faucet: t.txModal.stepFaucet,
      DepositGnot: t.txModal.stepStorageDeposit,
      WithdrawGnot: t.txModal.stepStorageWithdraw,
      ClaimYield: t.txModal.stepStorageClaimYield,
      OpenLease: t.txModal.stepStorageOpenLease,
      TopUpRentAusd: t.txModal.stepStorageTopUp,
      WithdrawExcessAusd: t.txModal.stepWithdrawCollateral,
      RepayStorageGnot: t.txModal.stepStorageRepay,
      SweepLease: t.txModal.stepStorageSweep,
      PostEphemeral: t.txModal.stepPostEphemeral,
      ApproveShares: t.txModal.stepApproveShares,
      TransferShares: t.txModal.stepTransferShares,
      HarvestAndRepay: t.txModal.stepHarvestStgnot,
      ClaimCollateralYield: t.txModal.stepStorageClaimYield,
      CloseLease: t.txModal.stepCloseLease,
      CreateGrantProgram: t.txModal.stepCreateGrant,
      FundGrantProgram: t.txModal.stepFundGrant,
      WithdrawUnallocatedGrant: t.txModal.stepWithdrawGrant,
      SponsorRealmLease: t.txModal.stepSponsorLease,
      RouteProtocolRevenue: t.txModal.stepRouteRevenue,
      CloseSponsoredLease: t.txModal.stepCloseLease,
      PlaceTempOrder: t.txModal.stepShowcaseWrite,
      OpenGameSession: t.txModal.stepShowcaseWrite,
      CacheOracleSnapshot: t.txModal.stepShowcaseWrite,
    };
    return map[funcName] ?? funcName;
  };

  const onConfirm = async () => {
    if (!manifest || !pending || !caller) return;
    if (adena.connected && adena.chainId && adena.chainId !== net.chainId) {
      setSubmitErr(`Wallet chain "${adena.chainId}" does not match target "${net.chainId}". Switch network first.`);
      return;
    }
    setBusy(true);
    setSubmitErr(null);
    try {
      let txToSend = manifest;
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        (pending.feedId || pending.loanFeedId) &&
        (!oracleTsRef.current || nowSec - oracleTsRef.current > 25 || Date.now() - builtAtRef.current > 20_000)
      ) {
        txToSend = await buildWithFreshObs(caller);
        builtAtRef.current = Date.now();
        setManifest(txToSend);
      }
      await confirmTx(txToSend);
    } catch (e) {
      setSubmitErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const chainMismatch = Boolean(adena.connected && adena.chainId && adena.chainId !== net.chainId);
  const cli = manifest ? buildGnokeyCli(manifest, net.chainId, directRpcUrl) : "";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 backdrop-blur-xs sm:items-center sm:p-6"
      onClick={closeTx}
    >
      <div
        className="card fade-up max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-b-none sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <div className="flex items-center gap-2">
              <PenLine size={16} className="text-[#0B63F6]" />
              <h3 className="text-lg font-semibold text-slate-900">{pending.title}</h3>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Badge tone="info">{t.txModal.onePopup}</Badge>
              <Badge tone="ok">{net.chainId}</Badge>
            </div>
          </div>
          <button
            type="button"
            onClick={closeTx}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {chainMismatch && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
                <div>
                  <div className="font-semibold">Network mismatch</div>
                  <div className="text-xs text-amber-800">
                    Adena is on <span className="num font-semibold">{adena.chainId}</span>, expected{" "}
                    <span className="num font-semibold">{net.chainId}</span>.
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                onClick={() => adena.switchNetwork(net.chainId).catch((e: Error) => setSubmitErr(e.message))}
              >
                Switch to {net.chainId}
              </button>
            </div>
          )}

          {pending.summary.length > 0 && (
            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4 sm:grid-cols-3">
              {pending.summary.map((s) => (
                <div key={s.label}>
                  <div className="label">{s.label}</div>
                  <div className="num mt-0.5 text-sm font-semibold text-slate-900">{s.value}</div>
                </div>
              ))}
            </div>
          )}

          {!manifest && !buildErr && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={16} className="animate-spin text-[#0B63F6]" />
              <span>
                {t.txModal.building}
                {pending.feedId ? ` · ${t.txModal.fetchingPrice} (${pending.feedId})` : ""}
              </span>
            </div>
          )}

          {buildErr && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-rose-600" />
              <div className="flex-1">
                {buildErr}
                {!adena.connected && (
                  <button
                    type="button"
                    className="btn-primary mt-3 w-full"
                    onClick={() => adena.connect().catch((e: Error) => setBuildErr(e.message))}
                  >
                    <Wallet size={15} /> {t.common.connectWallet}
                  </button>
                )}
              </div>
            </div>
          )}

          {manifest && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="label">{t.txModal.stepsTitle}</span>
                <span className="num text-xs text-slate-500">
                  {t.txModal.networkFee}: ≤ {(manifest.gasFee / 1_000_000).toFixed(2)} GNOT
                </span>
              </div>
              <ol className="space-y-2">
                {manifest.messages.map((m, i) => {
                  const rawArgs = (m.value.args ?? [])
                    .map((a) => sanitizeDisplayText(String(a)).slice(0, 32))
                    .join(", ");
                  const argsPreview = rawArgs.length > 96 ? `${rawArgs.slice(0, 96)}…` : rawArgs;
                  return (
                    <li
                      key={i}
                      className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-800"
                    >
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-[#0B63F6] text-[11px] font-bold text-white">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{stepDescription(m.value.func)}</div>
                        <div className="num mt-0.5 break-all font-mono text-[11px] text-slate-500">
                          {m.value.pkg_path}.{m.value.func}({argsPreview})
                        </div>
                      </div>
                      {m.value.send && <Badge tone="warn">{m.value.send}</Badge>}
                    </li>
                  );
                })}
              </ol>

              <button
                type="button"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition hover:text-[#0B63F6]"
                onClick={() => setShowTech((x) => !x)}
              >
                <ChevronDown size={13} className={cx("transition-transform", showTech && "rotate-180")} />
                {t.txModal.technicalToggle}
              </button>

              {showTech && (
                <div className="fade-up space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Signer: {shortAddr(caller)}</span>
                    <span className="num">gas {manifest.gasWanted.toLocaleString()}</span>
                  </div>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B63F6] hover:text-[#1D4ED8]"
                    onClick={() => setShowCli((x) => !x)}
                  >
                    <Terminal size={13} /> {t.txModal.cliToggle}
                  </button>
                  {showCli && (
                    <div className="relative">
                      <pre className="num max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-3 text-[11px] text-slate-800">
                        {cli}
                      </pre>
                      <button
                        type="button"
                        className="absolute right-2 top-2 rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:text-[#0B63F6]"
                        onClick={() => navigator.clipboard?.writeText(cli)}
                      >
                        <Copy size={13} />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {submitErr && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-rose-600" />
              <span className="num break-all">{submitErr}</span>
            </div>
          )}
        </div>

        <div className="flex gap-3 border-t border-slate-200 bg-slate-50/50 p-5">
          <button type="button" className="btn-ghost flex-1" onClick={closeTx}>
            {t.common.cancel}
          </button>
          <button type="button" className="btn-primary flex-[2]" disabled={!manifest || busy || chainMismatch} onClick={onConfirm}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <PenLine size={16} />}
            {t.txModal.signBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
