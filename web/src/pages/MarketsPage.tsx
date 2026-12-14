import { useMemo, useState } from "react";
import { Activity, AlertTriangle, ShieldCheck } from "lucide-react";
import {
  WAD,
  adaptiveCurveAprBps,
  borrowRateToAprBps,
  collateralValueInLoan,
  formatBpsPct,
  formatUnits,
  formatUsd8,
  healthFactorWad,
  liquidationIncentiveWad,
  liquidationPriceUsd8,
  parseUnits,
  supplyAprBps,
  toAssetsDown,
  toAssetsUp,
  utilizationBps,
} from "@astrolend/sdk";
import { Badge, Card, cx } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useApp } from "../lib/useProtocolData";

type ActionTab = "supply" | "withdraw" | "collateral" | "borrow" | "repay";

export function MarketsPage() {
  const { t } = useI18n();
  const { markets, positions, balances, pricesUsd8, client, requestTx, bridgeHealthFor, adena } = useApp();

  const [selectedId, setSelectedId] = useState<string>("");
  const [actionTab, setActionTab] = useState<ActionTab>("collateral");
  const [amountStr, setAmountStr] = useState("1");
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const selected = useMemo(
    () => markets.find((m) => m.marketId === selectedId) ?? markets[0],
    [markets, selectedId]
  );

  if (!selected) return null;

  const pos = positions[selected.marketId] ?? {
    marketId: selected.marketId,
    user: adena.address,
    supplyShares: 0n,
    borrowShares: 0n,
    collateral: 0n,
  };

  const collPrice = pricesUsd8[selected.collFeedId] ?? 100_000_000n;
  const loanPrice = pricesUsd8[selected.loanFeedId] ?? 100_000_000n;

  const isLoanAction = actionTab === "supply" || actionTab === "withdraw" || actionTab === "borrow" || actionTab === "repay";
  const activeDec = isLoanAction ? selected.loanDecimals : selected.collDecimals;
  const activeSym = isLoanAction ? selected.loanAsset.toUpperCase() : selected.collAsset.toUpperCase();

  let parsedAmt = 0n;
  let validAmt = true;
  try {
    parsedAmt = amountStr.trim() ? parseUnits(amountStr, activeDec) : 0n;
  } catch {
    validAmt = false;
  }

  const curSupplied = toAssetsDown(pos.supplyShares, selected.totalSupplyAssets, selected.totalSupplyShares);
  const curDebt = toAssetsUp(pos.borrowShares, selected.totalBorrowAssets, selected.totalBorrowShares);
  const curCollVal = collateralValueInLoan(pos.collateral, collPrice, loanPrice, selected.collDecimals, selected.loanDecimals);
  const curMaxBorrow = (curCollVal * BigInt(selected.lltvBps)) / 10_000n;

  // Simulate post-action collateral & debt for live HF gauge
  let simColl = pos.collateral;
  let simDebt = curDebt;
  if (validAmt && parsedAmt > 0n) {
    if (actionTab === "collateral") simColl += parsedAmt;
    if (actionTab === "borrow") simDebt += parsedAmt;
    if (actionTab === "repay") simDebt = parsedAmt >= simDebt ? 0n : simDebt - parsedAmt;
  }

  const simCollVal = collateralValueInLoan(simColl, collPrice, loanPrice, selected.collDecimals, selected.loanDecimals);
  const simMaxBorrow = (simCollVal * BigInt(selected.lltvBps)) / 10_000n;
  const simHf =
    simDebt === 0n
      ? Infinity
      : Number((simMaxBorrow * 1000n) / simDebt) / 1000;

  const curHfObj = healthFactorWad(
    pos.collateral,
    collPrice,
    loanPrice,
    selected.collDecimals,
    selected.loanDecimals,
    selected.lltvBps,
    selected.totalBorrowAssets,
    selected.totalBorrowShares,
    pos.borrowShares
  );

  const estLiqPx = liquidationPriceUsd8(
    simColl,
    simDebt,
    loanPrice,
    selected.collDecimals,
    selected.loanDecimals,
    selected.lltvBps
  );

  const lifBps = Number(((liquidationIncentiveWad(selected.lltvBps) - WAD) * 10_000n) / WAD);
  const curUtil = utilizationBps(selected.totalSupplyAssets, selected.totalBorrowAssets);
  const curBorrowApr = borrowRateToAprBps(selected.borrowRatePerSecWad);

  const walletAvailFor = (kind: number, tokenKey: string): bigint => {
    if (kind === 0) return balances.ugnot;
    if (tokenKey === client.config.tokens.weth?.registryKey || tokenKey === "weth") return balances.weth;
    return balances.ausd;
  };
  const walletMax = isLoanAction
    ? actionTab === "withdraw"
      ? curSupplied
      : actionTab === "repay"
      ? curDebt
      : actionTab === "borrow"
      ? simMaxBorrow > curDebt
        ? simMaxBorrow - curDebt
        : 0n
      : walletAvailFor(selected.loanKind, selected.loanTokenKey)
    : walletAvailFor(selected.collKind, selected.collTokenKey);

  const onActionSubmit = () => {
    setErrMsg(null);
    if (!validAmt || parsedAmt <= 0n) {
      setErrMsg("Enter a valid positive amount.");
      return;
    }

    switch (actionTab) {
      case "supply":
        requestTx({
          title: `${t.markets.tabs.supply} ${selected.loanAsset.toUpperCase()}`,
          summary: [
            { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
            { label: t.earn.amountLabel, value: `${formatUnits(parsedAmt, selected.loanDecimals, 4)} ${selected.loanAsset.toUpperCase()}` },
          ],
          build: (caller) => client.buildSupplyTx({ caller, market: selected, assets: parsedAmt }),
        });
        break;
      case "withdraw":
        requestTx({
          title: `${t.markets.tabs.withdraw} ${selected.loanAsset.toUpperCase()}`,
          summary: [
            { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
            { label: t.earn.amountLabel, value: `${formatUnits(parsedAmt, selected.loanDecimals, 4)} ${selected.loanAsset.toUpperCase()}` },
          ],
          build: (caller) => client.buildWithdrawTx({ caller, marketId: selected.marketId, assets: parsedAmt }),
        });
        break;
      case "collateral":
        requestTx({
          title: `${t.markets.tabs.collateral}: ${selected.collAsset.toUpperCase()}`,
          summary: [
            { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
            { label: t.earn.amountLabel, value: `${formatUnits(parsedAmt, selected.collDecimals, 4)} ${selected.collAsset.toUpperCase()}` },
          ],
          build: (caller) => client.buildSupplyCollateralTx({ caller, market: selected, amount: parsedAmt }),
        });
        break;
      case "borrow":
        requestTx({
          title: `${t.markets.tabs.borrow} ${selected.loanAsset.toUpperCase()}`,
          feedId: selected.collFeedId,
          loanFeedId: selected.loanFeedId,
          summary: [
            { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
            { label: t.earn.amountLabel, value: `${formatUnits(parsedAmt, selected.loanDecimals, 4)} ${selected.loanAsset.toUpperCase()}` },
            { label: t.markets.healthFactor, value: Number.isFinite(simHf) ? simHf.toFixed(2) : "∞" },
          ],
          build: (caller, packedObs) =>
            client.buildBorrowTx({ caller, marketId: selected.marketId, assets: parsedAmt, packedObs }),
        });
        break;
      case "repay":
        requestTx({
          title: `${t.markets.tabs.repay} ${selected.loanAsset.toUpperCase()}`,
          summary: [
            { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
            { label: t.earn.amountLabel, value: `${formatUnits(parsedAmt, selected.loanDecimals, 4)} ${selected.loanAsset.toUpperCase()}` },
          ],
          build: (caller) => client.buildRepayTx({ caller, market: selected, assets: parsedAmt }),
        });
        break;
    }
  };

  // Pure SVG Adaptive Interest Curve coordinates (util 0..10000 bps -> x: 0..320)
  const curvePts: string[] = [];
  const baseTargetApr = curBorrowApr > 0 ? Math.max(400, curBorrowApr) : 400;
  const maxYApr = Math.max(2000, adaptiveCurveAprBps(10_000, baseTargetApr));
  for (let u = 0; u <= 10000; u += 500) {
    const x = (u / 10000) * 300 + 10;
    const apr = adaptiveCurveAprBps(u, baseTargetApr);
    const y = 110 - (apr / maxYApr) * 95;
    curvePts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const curX = (curUtil / 10000) * 300 + 10;
  const curY = 110 - (adaptiveCurveAprBps(curUtil, baseTargetApr) / maxYApr) * 95;

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-900">{t.markets.title}</h1>
          <p className="mt-1.5 text-sm text-slate-600">{t.markets.subtitle}</p>
        </div>
        {adena.connected && client.config.realms.mockWeth && (
          <button
            type="button"
            className="btn-ghost text-xs"
            onClick={() =>
              requestTx({
                title: "Mint Testnet wETH",
                summary: [{ label: "Asset", value: "wETH (Testnet Faucet)" }],
                build: (caller) =>
                  client.buildTestnetFaucetTx({ caller, tokenRealm: client.config.realms.mockWeth! }),
              })
            }
          >
            {t.common.testFaucet} (wETH)
          </button>
        )}
      </div>

      {/* Markets Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F8FAFF] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">{t.markets.pair}</th>
                <th className="px-5 py-3.5">{t.markets.lltv}</th>
                <th className="px-5 py-3.5">{t.markets.totalSupply}</th>
                <th className="px-5 py-3.5">{t.markets.totalBorrow}</th>
                <th className="px-5 py-3.5">{t.markets.utilization}</th>
                <th className="px-5 py-3.5">{t.markets.supplyApr}</th>
                <th className="px-5 py-3.5">{t.markets.borrowApr}</th>
                <th className="px-5 py-3.5">{t.markets.bridgeGuard}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {markets.map((m) => {
                const util = utilizationBps(m.totalSupplyAssets, m.totalBorrowAssets);
                const bApr = borrowRateToAprBps(m.borrowRatePerSecWad);
                const sApr = supplyAprBps(bApr, util, m.feeBps);
                const activeRow = m.marketId === selected.marketId;
                const reserveId = m.collPorReserveId || m.loanPorReserveId;
                const bh = bridgeHealthFor(reserveId);

                return (
                  <tr
                    key={m.marketId}
                    onClick={() => setSelectedId(m.marketId)}
                    className={cx(
                      "cursor-pointer transition",
                      activeRow ? "bg-[#EFF6FF]" : "hover:bg-[#F4F8FF]/60"
                    )}
                  >
                    <td className="px-5 py-4 font-bold text-slate-900">
                      {m.collAsset.toUpperCase()} / {m.loanAsset.toUpperCase()}
                    </td>
                    <td className="num px-5 py-4">{(m.lltvBps / 100).toFixed(0)}%</td>
                    <td className="num px-5 py-4">
                      {formatUnits(m.totalSupplyAssets, m.loanDecimals, 2)} {m.loanAsset.toUpperCase()}
                    </td>
                    <td className="num px-5 py-4">
                      {formatUnits(m.totalBorrowAssets, m.loanDecimals, 2)} {m.loanAsset.toUpperCase()}
                    </td>
                    <td className="num px-5 py-4">{formatBpsPct(util, 1)}</td>
                    <td className="num px-5 py-4 font-semibold text-emerald-600">{formatBpsPct(sApr)}</td>
                    <td className="num px-5 py-4 text-[#1D4ED8]">{formatBpsPct(bApr)}</td>
                    <td className="px-5 py-4">
                      {!reserveId ? (
                        <Badge tone="muted">{t.markets.guardNone}</Badge>
                      ) : bh.healthy ? (
                        <Badge tone="ok">{t.markets.guardOk}</Badge>
                      ) : (
                        <Badge tone="danger">{t.markets.guardHalted}</Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Market Workbench */}
      <div className="grid gap-6 lg:grid-cols-[440px_1fr]">
        {/* Left Action Panel */}
        <Card className="h-fit">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              {selected.collAsset.toUpperCase()} / {selected.loanAsset.toUpperCase()}
            </h2>
            <Badge tone="info">
              {t.markets.oraclePriceTag}: {formatUsd8(collPrice)}
            </Badge>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
            {(["collateral", "borrow", "repay", "supply", "withdraw"] as ActionTab[]).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => setActionTab(tb)}
                className={cx(
                  "flex-1 rounded-lg px-2 py-2 text-xs font-semibold transition",
                  actionTab === tb ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {t.markets.tabs[tb]}
              </button>
            ))}
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <div className="mb-1.5 flex justify-between text-xs text-slate-500">
                <span className="label">{t.earn.amountLabel}</span>
                <span className="num">
                  Avail: {formatUnits(walletMax, activeDec, 4)} {activeSym}
                </span>
              </div>
              <div className="input-shell">
                <input
                  type="text"
                  inputMode="decimal"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="input-bare"
                  placeholder="0.00"
                />
                <button
                  type="button"
                  onClick={() => setAmountStr(formatUnits(walletMax, activeDec, 6).replace(/,/g, ""))}
                  className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-bold text-[#0B63F6] hover:bg-[#DBEAFE]"
                >
                  {t.common.max}
                </button>
                <span className="text-xs font-bold text-slate-700">{activeSym}</span>
              </div>
            </div>

            {/* Simulated Health Factor Strip */}
            <div className="rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">{t.markets.healthFactor}</span>
                <span
                  className={cx(
                    "num text-base font-bold",
                    simHf === Infinity || simHf >= 1.35
                      ? "text-emerald-600"
                      : simHf >= 1.05
                      ? "text-amber-600"
                      : "text-rose-600"
                  )}
                >
                  {Number.isFinite(simHf) ? simHf.toFixed(2) : "∞"}
                </span>
              </div>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white">
                <div
                  className={cx(
                    "h-full transition-all",
                    simHf === Infinity || simHf >= 1.35
                      ? "bg-emerald-500"
                      : simHf >= 1.05
                      ? "bg-amber-500"
                      : "bg-rose-500"
                  )}
                  style={{ width: Number.isFinite(simHf) ? `${Math.min(100, (1 / Math.max(simHf, 0.5)) * 65)}%` : "12%" }}
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">{t.markets.maxBorrow}</span>
                  <div className="num font-semibold text-slate-900">
                    {formatUnits(simMaxBorrow, selected.loanDecimals, 2)} {selected.loanAsset.toUpperCase()}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">{t.markets.liqPrice}</span>
                  <div className="num font-semibold text-slate-900">
                    {estLiqPx > 0n ? formatUsd8(estLiqPx) : "—"}
                  </div>
                </div>
              </div>
            </div>

            {simHf < 1.0 && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                <AlertTriangle size={14} /> Health Factor below 1.00 will reject on-chain.
              </div>
            )}

            {errMsg && <div className="text-xs font-medium text-rose-600">{errMsg}</div>}

            <button type="button" onClick={onActionSubmit} className="btn-primary w-full py-3">
              {t.markets.submitAction}
            </button>
          </div>
        </Card>

        {/* Right Side: Position Summary + Adaptive Curve Chart */}
        <div className="space-y-6">
          <Card>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck size={18} className="text-[#0B63F6]" />
                <h2 className="text-lg font-bold text-slate-900">{t.markets.myPosition}</h2>
              </div>
              <span className="num text-xs text-slate-500">
                {t.markets.lifBonus}: +{(lifBps / 100).toFixed(2)}%
              </span>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="label">{t.markets.mySupplied}</div>
                <div className="num mt-1.5 text-xl font-bold text-slate-900">
                  {formatUnits(curSupplied, selected.loanDecimals, 2)} {selected.loanAsset.toUpperCase()}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="label">{t.markets.myCollateral}</div>
                <div className="num mt-1.5 text-xl font-bold text-slate-900">
                  {formatUnits(pos.collateral, selected.collDecimals, 4)} {selected.collAsset.toUpperCase()}
                </div>
                <div className="num mt-0.5 text-xs text-slate-500">
                  Max borrow: {formatUnits(curMaxBorrow, selected.loanDecimals, 2)} {selected.loanAsset.toUpperCase()}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="label">{t.markets.myDebt}</div>
                <div className="num mt-1.5 text-xl font-bold text-slate-900">
                  {formatUnits(curDebt, selected.loanDecimals, 2)} {selected.loanAsset.toUpperCase()}
                </div>
                <div className="num mt-0.5 text-xs text-slate-500">
                  HF: {pos.borrowShares === 0n ? "∞" : (Number(curHfObj.hfWad) / 1e18).toFixed(2)}
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity size={18} className="text-[#0B63F6]" />
                <h2 className="text-lg font-bold text-slate-900">{t.markets.irmCurveTitle}</h2>
              </div>
              <Badge tone="info">Target 90% · Current {formatBpsPct(curUtil, 1)}</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">{t.markets.irmCurveSub}</p>

            <div className="mt-4 rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
              <svg viewBox="0 0 320 125" className="h-36 w-full overflow-visible">
                {/* 90% Target dashed line */}
                <line x1="280" y1="10" x2="280" y2="112" stroke="#93C5FD" strokeDasharray="4 4" strokeWidth="1.5" />
                <text x="275" y="122" fontSize="9" fill="#1D4ED8" textAnchor="end">
                  90% Target
                </text>
                <line x1="10" y1="112" x2="310" y2="112" stroke="#CBD5E1" strokeWidth="1" />
                <polyline fill="none" stroke="#0B63F6" strokeWidth="2.5" strokeLinecap="round" points={curvePts.join(" ")} />
                <circle cx={curX} cy={curY} r="5" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2" />
              </svg>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
