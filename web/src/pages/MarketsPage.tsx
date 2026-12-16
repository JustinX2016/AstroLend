import { useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Eye, ShieldCheck, Zap } from "lucide-react";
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
  quoteDeleverage,
  quoteFlashLoop,
  supplyAprBps,
  toAssetsDown,
  toAssetsUp,
  utilizationBps,
  type DeleverageMode,
} from "@astrolend/sdk";
import { Badge, Card, cx, shortAddr } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { useApp } from "../lib/useProtocolData";

export type ActionTab =
  | "supply"
  | "withdraw"
  | "collateral"
  | "withdrawColl"
  | "borrow"
  | "repay"
  | "leverage"
  | "deleverage";

export function MarketsPage({
  initialMarketId,
  initialTab,
  onConsumedIntent,
}: {
  initialMarketId?: string;
  initialTab?: ActionTab;
  onConsumedIntent?: () => void;
} = {}) {
  const { t } = useI18n();
  const {
    markets,
    positions,
    balances,
    watchAddr,
    pricesUsd8,
    client,
    requestTx,
    bridgeHealthFor,
    adena,
    routerActive,
    swapDesk,
    astroLockAdapter,
  } = useApp();

  const [selectedId, setSelectedId] = useState<string>(initialMarketId ?? "");
  const [actionTab, setActionTab] = useState<ActionTab>(initialTab ?? "collateral");
  const [amountStr, setAmountStr] = useState("1");
  const [lockIdStr, setLockIdStr] = useState("1");
  const [isMax, setIsMax] = useState(false);
  const [leverageBps, setLeverageBps] = useState(20_000);
  const [unwindMode, setUnwindMode] = useState<DeleverageMode>("close_to_ausd");
  const [unwindPct, setUnwindPct] = useState(100);
  const [slippageBps, setSlippageBps] = useState(100);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!initialMarketId && !initialTab) return;
    if (initialMarketId) setSelectedId(initialMarketId);
    if (initialTab) setActionTab(initialTab);
    setIsMax(false);
    setErrMsg(null);
    onConsumedIntent?.();
  }, [initialMarketId, initialTab, onConsumedIntent]);

  const visibleMarkets = useMemo(() => {
    return markets.filter((m) => {
      const deadPaused = m.supplyPaused && m.borrowPaused && m.totalSupplyAssets === 0n && m.totalBorrowAssets === 0n;
      if (!deadPaused) return true;
      const p = positions[m.marketId];
      return Boolean(p && (p.supplyShares > 0n || p.borrowShares > 0n || p.collateral > 0n));
    });
  }, [markets, positions]);

  const selected = useMemo(
    () =>
      markets.find((m) => m.marketId === selectedId) ??
      visibleMarkets[0] ??
      markets[0],
    [markets, visibleMarkets, selectedId]
  );

  if (!selected) {
    return <div className="py-12 text-center text-sm text-slate-500">{t.common.syncing}</div>;
  }

  const pos = positions[selected.marketId] ?? {
    marketId: selected.marketId,
    user: adena.address,
    supplyShares: 0n,
    borrowShares: 0n,
    collateral: 0n,
  };

  const rawCollPrice = pricesUsd8[selected.collFeedId];
  const rawLoanPrice = pricesUsd8[selected.loanFeedId];
  const pricesReady = rawCollPrice !== undefined && rawLoanPrice !== undefined && rawCollPrice > 0n && rawLoanPrice > 0n;
  const collPrice = rawCollPrice ?? 0n;
  const loanPrice = rawLoanPrice ?? 0n;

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
  const curCollVal = pricesReady
    ? collateralValueInLoan(pos.collateral, collPrice, loanPrice, selected.collDecimals, selected.loanDecimals)
    : 0n;
  const curMaxBorrow = (curCollVal * BigInt(selected.lltvBps)) / 10_000n;

  const lifBps = Number(((liquidationIncentiveWad(selected.lltvBps) - WAD) * 10_000n) / WAD);
  const curUtil = utilizationBps(selected.totalSupplyAssets, selected.totalBorrowAssets);
  const curBorrowApr = borrowRateToAprBps(selected.borrowRatePerSecWad);

  const maxLevBps = Math.max(
    12_000,
    Math.min(35_000, Math.floor((10_000 / Math.max(0.15, 1 - selected.lltvBps / 10_000)) * 0.85))
  );
  const effectiveLevBps = Math.min(maxLevBps, Math.max(12_000, leverageBps));
  const isAstroLockAsset = (a: string) => a === "allp" || a === "allp_v2";
  const isLeverageSupported = selected.loanAsset === "ausd" && !isAstroLockAsset(selected.collAsset);
  const deskAsset = swapDesk?.assets.find((a) => a.assetId === selected.collAsset);
  const deskSpreadBps = deskAsset?.spreadBps ?? 20;

  const loopQuote =
    actionTab === "leverage" && validAmt && parsedAmt > 0n && pricesReady && isLeverageSupported
      ? quoteFlashLoop({
          userCollAmt: parsedAmt,
          leverageBps: effectiveLevBps,
          collUsd8: collPrice,
          loanUsd8: loanPrice,
          collDecimals: selected.collDecimals,
          loanDecimals: selected.loanDecimals,
          lltvBps: selected.lltvBps,
          spreadBps: deskSpreadBps,
          borrowAprBps: curBorrowApr,
        })
      : null;

  const delevQuote =
    actionTab === "deleverage" && pricesReady && isLeverageSupported && pos.borrowShares > 0n && pos.collateral > 0n
      ? quoteDeleverage({
          posCollateral: pos.collateral,
          posBorrowShares: pos.borrowShares,
          totalBorrowAssets: selected.totalBorrowAssets,
          totalBorrowShares: selected.totalBorrowShares,
          unwindBps: unwindPct * 100,
          mode: unwindMode,
          collUsd8: collPrice,
          loanUsd8: loanPrice,
          collDecimals: selected.collDecimals,
          loanDecimals: selected.loanDecimals,
          lltvBps: selected.lltvBps,
          spreadBps: deskSpreadBps,
          slippageBps,
        })
      : null;

  const loopDeskShort =
    Boolean(
      actionTab === "leverage" &&
        swapDesk &&
        loopQuote &&
        (swapDesk.paused || !deskAsset || !deskAsset.enabled || loopQuote.swappedColl > deskAsset.inventory)
    );

  const delevDeskShort =
    Boolean(
      actionTab === "deleverage" &&
        swapDesk &&
        delevQuote &&
        (swapDesk.paused || !deskAsset || !deskAsset.enabled || delevQuote.estAusdOut > swapDesk.ausdInventory)
    );

  // Simulate post-action collateral & debt for live HF gauge
  let simColl = pos.collateral;
  let simDebt = curDebt;
  if (actionTab === "deleverage" && delevQuote) {
    simColl = delevQuote.postCollateral;
    simDebt = delevQuote.postDebtAusd;
  } else if (validAmt && parsedAmt > 0n) {
    if (actionTab === "collateral") simColl += parsedAmt;
    if (actionTab === "withdrawColl") simColl = parsedAmt >= simColl ? 0n : simColl - parsedAmt;
    if (actionTab === "borrow") simDebt += parsedAmt;
    if (actionTab === "repay") simDebt = parsedAmt >= simDebt ? 0n : simDebt - parsedAmt;
    if (actionTab === "leverage" && loopQuote) {
      simColl += loopQuote.totalColl;
      simDebt += loopQuote.totalDebtAusd;
    }
  }

  const simCollVal = pricesReady
    ? collateralValueInLoan(simColl, collPrice, loanPrice, selected.collDecimals, selected.loanDecimals)
    : 0n;
  const simMaxBorrow = (simCollVal * BigInt(selected.lltvBps)) / 10_000n;
  const simHf =
    !pricesReady
      ? Infinity
      : simDebt === 0n
      ? Infinity
      : Number((simMaxBorrow * 1000n) / simDebt) / 1000;

  const curHfObj = pricesReady
    ? healthFactorWad(
        pos.collateral,
        collPrice,
        loanPrice,
        selected.collDecimals,
        selected.loanDecimals,
        selected.lltvBps,
        selected.totalBorrowAssets,
        selected.totalBorrowShares,
        pos.borrowShares
      )
    : { hfWad: 0n, maxBorrow: 0n, curBorrow: curDebt };

  const estLiqPx = pricesReady
    ? liquidationPriceUsd8(
        simColl,
        simDebt,
        loanPrice,
        selected.collDecimals,
        selected.loanDecimals,
        selected.lltvBps
      )
    : 0n;

  const walletAvailFor = (kind: number, tokenKey: string): bigint => {
    if (kind === 0) return balances.ugnot;
    if (kind === 2) {
      if (tokenKey === "stgnot") return balances.stgnot;
      if (tokenKey === "alp") return balances.alp;
      if (isAstroLockAsset(tokenKey)) return balances.allp;
      return balances.salp;
    }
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
    : actionTab === "withdrawColl"
    ? pos.collateral
    : walletAvailFor(selected.collKind, selected.collTokenKey);

  const handleTabChange = (tb: ActionTab) => {
    setActionTab(tb);
    setIsMax(false);
    setErrMsg(null);
  };

  const onActionSubmit = () => {
    setErrMsg(null);
    if (actionTab === "deleverage") {
      if (!routerActive) {
        setErrMsg(t.markets.routerPendingNotice);
        return;
      }
      if (!isLeverageSupported) {
        setErrMsg(t.markets.ausdOnlyNotice);
        return;
      }
      if (!pricesReady) {
        setErrMsg(t.markets.priceLoading);
        return;
      }
      if (!delevQuote || !delevQuote.feasible || pos.borrowShares === 0n || pos.collateral === 0n) {
        setErrMsg(t.markets.noDebtToUnwind);
        return;
      }
      if (delevDeskShort) {
        setErrMsg(t.markets.deskInsufficient);
        return;
      }
      requestTx({
        title: `${t.markets.deleverageBtn} (${unwindPct}%) · ${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}`,
        feedId: selected.collFeedId,
        loanFeedId: selected.loanFeedId,
        summary: [
          { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
          {
            label: t.markets.repayAmount,
            value: `${formatUnits(delevQuote.repayAssetsAusd, 6, 2)} aUSD`,
          },
          {
            label: t.markets.collToSwap,
            value: `${formatUnits(delevQuote.collToSwap, selected.collDecimals, 4)} ${selected.collAsset.toUpperCase()}`,
          },
          {
            label: t.markets.estSurplusAusd,
            value: `${formatUnits(delevQuote.estSurplusAusd, 6, 2)} aUSD`,
          },
          {
            label: t.markets.remainingColl,
            value: `${formatUnits(delevQuote.postCollateral, selected.collDecimals, 4)} ${selected.collAsset.toUpperCase()}`,
          },
          {
            label: t.markets.healthFactor,
            value: Number.isFinite(delevQuote.postHf) ? delevQuote.postHf.toFixed(2) : `∞ (${t.markets.debtFree})`,
          },
        ],
        build: (caller, packedObs) =>
          client.buildDeleverageTx({
            caller,
            marketId: selected.marketId,
            collToSwap: delevQuote.collToSwap,
            repayShares: delevQuote.repayShares,
            minAusdOut: delevQuote.minAusdOut,
            packedObs,
          }),
      });
      return;
    }

    if (!validAmt || parsedAmt <= 0n) {
      setErrMsg("Enter a valid positive amount.");
      return;
    }

    if ((actionTab === "borrow" || actionTab === "withdrawColl" || actionTab === "leverage") && !pricesReady) {
      setErrMsg(t.markets.priceLoading);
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
          build: (caller) =>
            isMax && pos.supplyShares > 0n
              ? client.buildWithdrawTx({ caller, marketId: selected.marketId, shares: pos.supplyShares })
              : client.buildWithdrawTx({ caller, marketId: selected.marketId, assets: parsedAmt }),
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
      case "withdrawColl":
        requestTx({
          title: `${t.markets.tabs.withdrawColl}: ${selected.collAsset.toUpperCase()}`,
          feedId: selected.collFeedId,
          loanFeedId: selected.loanFeedId,
          summary: [
            { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
            { label: t.earn.amountLabel, value: `${formatUnits(parsedAmt, selected.collDecimals, 4)} ${selected.collAsset.toUpperCase()}` },
            { label: t.markets.healthFactor, value: Number.isFinite(simHf) ? simHf.toFixed(2) : "∞" },
          ],
          build: (caller, packedObs) =>
            client.buildWithdrawCollateralTx({
              caller,
              marketId: selected.marketId,
              amount: isMax && pos.collateral > 0n ? pos.collateral : parsedAmt,
              packedObs,
            }),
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
          build: (caller) =>
            isMax && pos.borrowShares > 0n
              ? client.buildRepayTx({
                  caller,
                  market: selected,
                  shares: pos.borrowShares,
                  maxApproveAssets: (curDebt * 101n) / 100n + 100n,
                })
              : client.buildRepayTx({ caller, market: selected, assets: parsedAmt }),
        });
        break;
      case "leverage":
        if (!routerActive) {
          setErrMsg(t.markets.routerPendingNotice);
          return;
        }
        if (!isLeverageSupported || !loopQuote || loopQuote.flashAusdAmt === 0n) {
          setErrMsg(t.markets.ausdOnlyNotice);
          return;
        }
        if (loopDeskShort) {
          setErrMsg(t.markets.deskInsufficient);
          return;
        }
        requestTx({
          title: `${t.markets.tabs.leverage} (${(effectiveLevBps / 10_000).toFixed(2)}x) ${selected.collAsset.toUpperCase()}`,
          feedId: selected.collFeedId,
          loanFeedId: selected.loanFeedId,
          summary: [
            { label: t.markets.pair, value: `${selected.collAsset.toUpperCase()} / ${selected.loanAsset.toUpperCase()}` },
            { label: t.markets.targetLeverage, value: `${(effectiveLevBps / 10_000).toFixed(2)}x` },
            { label: t.markets.flashBorrow, value: `${formatUnits(loopQuote.flashAusdAmt, 6, 2)} aUSD` },
            { label: t.markets.totalExposure, value: `${formatUnits(loopQuote.totalColl, selected.collDecimals, 4)} ${selected.collAsset.toUpperCase()}` },
            { label: t.markets.healthFactor, value: Number.isFinite(simHf) ? simHf.toFixed(2) : "∞" },
          ],
          build: (caller, packedObs) =>
            client.buildLeverageLongTx({
              caller,
              market: selected,
              userCollAmt: parsedAmt,
              flashAusdAmt: loopQuote.flashAusdAmt,
              minCollSwapped: (loopQuote.swappedColl * BigInt(10_000 - slippageBps)) / 10_000n,
              maxBorrowShares: 0n,
              packedObs,
            }),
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
              {visibleMarkets.map((m) => {
                const util = utilizationBps(m.totalSupplyAssets, m.totalBorrowAssets);
                const bApr = borrowRateToAprBps(m.borrowRatePerSecWad);
                const sApr = supplyAprBps(bApr, util, m.feeBps);
                const activeRow = m.marketId === selected.marketId;
                const reserveId = m.collPorReserveId || m.loanPorReserveId;
                const bh = bridgeHealthFor(reserveId);

                return (
                  <tr
                    key={m.marketId}
                    onClick={() => {
                      setSelectedId(m.marketId);
                      setIsMax(false);
                    }}
                    className={cx(
                      "cursor-pointer transition",
                      activeRow ? "bg-[#EFF6FF]" : "hover:bg-[#F4F8FF]/60"
                    )}
                  >
                    <td className="px-5 py-4 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>
                          {m.collAsset.toUpperCase()} / {m.loanAsset.toUpperCase()}
                        </span>
                        {m.collKind === 2 && (
                          <Badge tone={isAstroLockAsset(m.collAsset) ? "ok" : "info"}>
                            {isAstroLockAsset(m.collAsset) ? t.markets.selfRepayBadge : t.markets.perpBadge}
                          </Badge>
                        )}
                      </div>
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
              {t.markets.oraclePriceTag}: {pricesReady ? formatUsd8(collPrice) : t.markets.priceLoading}
            </Badge>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                "collateral",
                "withdrawColl",
                "borrow",
                "repay",
                "supply",
                "withdraw",
                "leverage",
                "deleverage",
              ] as ActionTab[]
            ).map((tb) => (
              <button
                key={tb}
                type="button"
                onClick={() => handleTabChange(tb)}
                className={cx(
                  "flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-semibold transition",
                  actionTab === tb ? "bg-white text-[#0B63F6] shadow-xs" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {t.markets.tabs[tb]}
              </button>
            ))}
          </div>

          <div className="mt-5 space-y-4">
            {actionTab !== "deleverage" && (
              <div>
                <div className="mb-1.5 flex justify-between text-xs text-slate-500">
                  <span className="label">{t.earn.amountLabel}</span>
                  <span className="num">
                    {t.common.availLabel}: {formatUnits(walletMax, activeDec, 4)} {activeSym}
                  </span>
                </div>
                <div className="input-shell">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={amountStr}
                    onChange={(e) => {
                      setAmountStr(e.target.value);
                      setIsMax(false);
                    }}
                    className="input-bare"
                    placeholder="0.00"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setIsMax(true);
                      setAmountStr(formatUnits(walletMax, activeDec, activeDec).replace(/,/g, ""));
                    }}
                    className="rounded-lg bg-[#EFF6FF] px-2.5 py-1 text-xs font-bold text-[#0B63F6] hover:bg-[#DBEAFE]"
                  >
                    {t.common.max}
                  </button>
                  <span className="text-xs font-bold text-slate-700">{activeSym}</span>
                </div>
              </div>
            )}

            {actionTab === "leverage" && (
              <div className="space-y-3 rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
                {!routerActive && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertTriangle size={14} /> {t.markets.routerPendingNotice}
                  </div>
                )}
                {!isLeverageSupported && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertTriangle size={14} /> {t.markets.ausdOnlyNotice}
                  </div>
                )}
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-600">{t.markets.targetLeverage}</span>
                    <span className="num font-bold text-[#0B63F6]">{(effectiveLevBps / 10_000).toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={12_000}
                    max={maxLevBps}
                    step={500}
                    value={effectiveLevBps}
                    onChange={(e) => setLeverageBps(Number(e.target.value))}
                    className="w-full accent-[#0B63F6]"
                  />
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">{t.markets.slippage}</span>
                  <div className="flex gap-1">
                    {[50, 100, 200].map((bps) => (
                      <button
                        key={bps}
                        type="button"
                        onClick={() => setSlippageBps(bps)}
                        className={cx(
                          "num rounded-lg px-2 py-1 text-[11px] font-bold transition",
                          slippageBps === bps
                            ? "bg-[#0B63F6] text-white"
                            : "border border-slate-200 bg-white text-slate-600 hover:border-[#BFDBFE]"
                        )}
                      >
                        {(bps / 100).toFixed(1)}%
                      </button>
                    ))}
                  </div>
                </div>
                {loopQuote && (
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500">{t.markets.flashBorrow}</span>
                      <div className="num font-semibold text-slate-900">
                        {formatUnits(loopQuote.flashAusdAmt, 6, 2)} aUSD
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">{t.markets.totalExposure}</span>
                      <div className="num font-semibold text-slate-900">
                        {formatUnits(loopQuote.totalColl, selected.collDecimals, 3)} {selected.collAsset.toUpperCase()}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">{t.markets.netLevApy}</span>
                      <div className="num font-semibold text-emerald-600">
                        {formatBpsPct(loopQuote.netAprBps)}
                      </div>
                    </div>
                  </div>
                )}
                {swapDesk && (
                  <div className="flex items-center justify-between border-t border-[#DBEAFE] pt-2.5 text-[11px] text-slate-600">
                    <span>
                      {t.markets.deskLiquidity}:{" "}
                      <strong className="num text-slate-900">
                        {deskAsset ? `${formatUnits(deskAsset.inventory, selected.collDecimals, 2)} ${selected.collAsset.toUpperCase()}` : "0"}
                      </strong>
                    </span>
                    <span className="num">
                      {t.markets.deskSpread}: {(deskSpreadBps / 100).toFixed(2)}%
                    </span>
                  </div>
                )}
                {loopDeskShort && (
                  <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    <AlertTriangle size={14} className="shrink-0" /> {t.markets.deskInsufficient}
                  </div>
                )}
              </div>
            )}

            {actionTab === "deleverage" && (
              <div className="space-y-3.5 rounded-xl border border-[#DBEAFE] bg-[#F8FAFF] p-4">
                {!routerActive && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertTriangle size={14} /> {t.markets.routerPendingNotice}
                  </div>
                )}
                {!isLeverageSupported ? (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    <AlertTriangle size={14} /> {t.markets.ausdOnlyNotice}
                  </div>
                ) : pos.borrowShares === 0n || pos.collateral === 0n ? (
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-4 text-center text-xs text-slate-600">
                    {t.markets.noDebtToUnwind}
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/70 p-1">
                      {(["close_to_ausd", "keep_collateral"] as DeleverageMode[]).map((md) => (
                        <button
                          key={md}
                          type="button"
                          onClick={() => setUnwindMode(md)}
                          className={cx(
                            "rounded-lg px-2 py-2 text-xs font-semibold transition",
                            unwindMode === md
                              ? "bg-white text-[#0B63F6] shadow-xs"
                              : "text-slate-600 hover:text-slate-900"
                          )}
                        >
                          {md === "close_to_ausd" ? t.markets.unwindModeClose : t.markets.unwindModeKeep}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-600">
                      {unwindMode === "close_to_ausd" ? t.markets.unwindModeCloseHint : t.markets.unwindModeKeepHint}
                    </p>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-600">{t.markets.unwindPct}</span>
                        <span className="num font-bold text-[#0B63F6]">{unwindPct}%</span>
                      </div>
                      <div className="mb-2 flex gap-1.5">
                        {[25, 50, 75, 100].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => setUnwindPct(pct)}
                            className={cx(
                              "num flex-1 rounded-lg py-1 text-xs font-bold transition",
                              unwindPct === pct
                                ? "bg-[#0B63F6] text-white"
                                : "border border-slate-200 bg-white text-slate-600 hover:border-[#BFDBFE]"
                            )}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={unwindPct}
                        onChange={(e) => setUnwindPct(Number(e.target.value))}
                        className="w-full accent-[#0B63F6]"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600">{t.markets.slippage}</span>
                      <div className="flex gap-1">
                        {[50, 100, 200].map((bps) => (
                          <button
                            key={bps}
                            type="button"
                            onClick={() => setSlippageBps(bps)}
                            className={cx(
                              "num rounded-lg px-2 py-1 text-[11px] font-bold transition",
                              slippageBps === bps
                                ? "bg-[#0B63F6] text-white"
                                : "border border-slate-200 bg-white text-slate-600 hover:border-[#BFDBFE]"
                            )}
                          >
                            {(bps / 100).toFixed(1)}%
                          </button>
                        ))}
                      </div>
                    </div>

                    {delevQuote && (
                      <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#DBEAFE] bg-white p-3 text-xs">
                        <div>
                          <span className="text-slate-500">{t.markets.repayAmount}</span>
                          <div className="num font-semibold text-slate-900">
                            {formatUnits(delevQuote.repayAssetsAusd, 6, 2)} aUSD
                          </div>
                          <div className="num text-[10px] text-slate-400">
                            {t.markets.flashFee}: {formatUnits(delevQuote.flashFeeAusd, 6, 4)} aUSD
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">{t.markets.collToSwap}</span>
                          <div className="num font-semibold text-slate-900">
                            {formatUnits(delevQuote.collToSwap, selected.collDecimals, 4)} {selected.collAsset.toUpperCase()}
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">{t.markets.estSurplusAusd}</span>
                          <div className="num font-semibold text-emerald-600">
                            {formatUnits(delevQuote.estSurplusAusd, 6, 2)} aUSD
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">{t.markets.remainingColl}</span>
                          <div className="num font-semibold text-slate-900">
                            {formatUnits(delevQuote.postCollateral, selected.collDecimals, 4)} {selected.collAsset.toUpperCase()}
                          </div>
                        </div>
                      </div>
                    )}

                    {swapDesk && (
                      <div className="flex items-center justify-between border-t border-[#DBEAFE] pt-2.5 text-[11px] text-slate-600">
                        <span>
                          {t.markets.deskLiquidity}:{" "}
                          <strong className="num text-slate-900">
                            {formatUnits(swapDesk.ausdInventory, 6, 2)} aUSD
                          </strong>
                        </span>
                        <span className="num">
                          {t.markets.deskSpread}: {(deskSpreadBps / 100).toFixed(2)}%
                        </span>
                      </div>
                    )}

                    {delevDeskShort && (
                      <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        <AlertTriangle size={14} className="shrink-0" /> {t.markets.deskInsufficient}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Simulated Health Factor Strip */}
            <div className="rounded-xl border border-[#DBEAFE] bg-[#F4F8FF] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">{t.markets.healthFactor}</span>
                <span
                  className={cx(
                    "num text-base font-bold",
                    simDebt > 0n && !pricesReady
                      ? "text-slate-500"
                      : simHf === Infinity || simHf >= 1.35
                      ? "text-emerald-600"
                      : simHf >= 1.05
                      ? "text-amber-600"
                      : "text-rose-600"
                  )}
                >
                  {simDebt > 0n && !pricesReady ? "—" : Number.isFinite(simHf) ? simHf.toFixed(2) : "∞"}
                </span>
              </div>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white">
                <div
                  className={cx(
                    "h-full transition-all",
                    simDebt > 0n && !pricesReady
                      ? "bg-slate-300"
                      : simHf === Infinity || simHf >= 1.35
                      ? "bg-emerald-500"
                      : simHf >= 1.05
                      ? "bg-amber-500"
                      : "bg-rose-500"
                  )}
                  style={{
                    width:
                      simDebt > 0n && !pricesReady
                        ? "30%"
                        : Number.isFinite(simHf)
                        ? `${Math.min(100, (1 / Math.max(simHf, 0.5)) * 65)}%`
                        : "12%",
                  }}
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

            {pricesReady && simHf < 1.0 && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                <AlertTriangle size={14} /> Health Factor below 1.00 will reject on-chain.
              </div>
            )}

            {errMsg && <div className="text-xs font-medium text-rose-600">{errMsg}</div>}

            <button
              type="button"
              onClick={onActionSubmit}
              disabled={
                (actionTab === "leverage" && (!routerActive || !isLeverageSupported || !pricesReady || loopDeskShort)) ||
                (actionTab === "deleverage" &&
                  (!routerActive ||
                    !isLeverageSupported ||
                    !pricesReady ||
                    !delevQuote?.feasible ||
                    delevDeskShort))
              }
              className="btn-primary w-full py-3 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {actionTab === "deleverage" ? t.markets.deleverageBtn : t.markets.submitAction}
            </button>
          </div>
        </Card>

        {/* Right Side: Position Summary + Adaptive Curve Chart */}
        <div className="space-y-6">
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck size={18} className="text-[#0B63F6]" />
                <h2 className="text-lg font-bold text-slate-900">{t.markets.myPosition}</h2>
                {watchAddr && (
                  <Badge tone="warn">
                    <Eye size={12} /> {t.portfolio.watchModeBadge}: {shortAddr(watchAddr)}
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="num text-xs text-slate-500">
                  {t.markets.lifBonus}: +{(lifBps / 100).toFixed(2)}%
                </span>
                {pos.borrowShares > 0n && isLeverageSupported && (
                  <button
                    type="button"
                    onClick={() => handleTabChange("deleverage")}
                    disabled={!routerActive || pos.collateral === 0n}
                    title={!routerActive ? t.markets.routerPendingNotice : undefined}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBEAFE] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold text-[#0B63F6] transition hover:bg-[#DBEAFE] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Zap size={13} /> {t.markets.deleverageBtn}
                  </button>
                )}
              </div>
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
                  HF: {pos.borrowShares === 0n ? "∞" : !pricesReady ? "—" : (Number(curHfObj.hfWad) / 1e18).toFixed(2)}
                </div>
              </div>
            </div>
          </Card>

          {isAstroLockAsset(selected.collAsset) && (
            <Card className="border-[#BBF7D0] bg-[#F0FDF4]/60">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Zap size={18} className="text-emerald-600" />
                  <h2 className="text-lg font-bold text-slate-900">{t.markets.astroLockTitle}</h2>
                </div>
                <Badge tone="ok">{t.markets.selfRepayBadge}</Badge>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                  <div className="label">{t.markets.activeLocksLabel}</div>
                  <div className="num mt-1 text-xl font-bold text-slate-900">
                    {astroLockAdapter?.activeLockCount ?? 0}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                  <div className="label">ALLP NAV</div>
                  <div className="num mt-1 text-xl font-bold text-slate-900">
                    {formatUsd8(astroLockAdapter?.allpNavUsd8 ?? pricesUsd8["ALLP/USD"] ?? 100_000_000n)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                  <div className="label">{t.markets.totalRepaidLabel}</div>
                  <div className="num mt-1 text-xl font-bold text-emerald-700">
                    {formatUnits(astroLockAdapter?.totalRepaidAusd ?? 0n, 6, 4)} aUSD
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-end gap-2">
                <div className="flex-1 min-w-[140px]">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">{t.markets.lockIdLabel}</label>
                  <input
                    type="number"
                    min={1}
                    value={lockIdStr}
                    onChange={(e) => setLockIdStr(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const idNum = Number(lockIdStr);
                    if (!Number.isInteger(idNum) || idNum <= 0) return;
                    requestTx({
                      title: `${t.markets.pledgeLockBtn} #${idNum}`,
                      feedId: "ALLP/USD",
                      loanFeedId: "AUSD/USD",
                      summary: [
                        { label: t.markets.lockIdLabel, value: `#${idNum}` },
                        { label: t.markets.pair, value: "ALLP / aUSD" },
                      ],
                      build: (caller, packedObs) =>
                        client.buildProposeAndPledgeLock({ caller, lockId: idNum, packedObs }),
                    });
                  }}
                  className="btn-primary px-3.5 py-2 text-xs"
                >
                  {t.markets.pledgeLockBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const idNum = Number(lockIdStr);
                    if (!Number.isInteger(idNum) || idNum <= 0) return;
                    requestTx({
                      title: `${t.markets.unpledgeLockBtn} #${idNum}`,
                      summary: [{ label: t.markets.lockIdLabel, value: `#${idNum}` }],
                      build: (caller) => client.buildUnpledgeLock({ caller, lockId: idNum }),
                    });
                  }}
                  className="btn-ghost px-3.5 py-2 text-xs"
                >
                  {t.markets.unpledgeLockBtn}
                </button>
              </div>

              {astroLockAdapter && astroLockAdapter.locks.length > 0 && (
                <div className="mt-4 space-y-2">
                  {astroLockAdapter.locks.map((lk) => (
                    <div
                      key={lk.lockId.toString()}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="num font-bold text-slate-900">Lock #{lk.lockId.toString()}</span>
                        <span className="ml-2 text-slate-500">{shortAddr(lk.depositor)}</span>
                        <span className="num ml-2 font-semibold text-emerald-700">
                          {formatUnits(lk.shares, 6, 2)} ALLP · {formatUnits(lk.totalRepaidAusd, 6, 4)} aUSD repaid
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          requestTx({
                            title: `${t.markets.harvestRepayBtn} (Lock #${lk.lockId.toString()})`,
                            feedId: "ALLP/USD",
                            loanFeedId: "AUSD/USD",
                            summary: [
                              { label: t.markets.lockIdLabel, value: `#${lk.lockId.toString()}` },
                              { label: t.markets.pair, value: "ALLP / aUSD" },
                            ],
                            build: (caller, packedObs) =>
                              client.buildHarvestAndRepay({
                                caller,
                                lockId: lk.lockId,
                                marketId: selected.marketId,
                                packedObs,
                              }),
                          })
                        }
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white transition hover:bg-emerald-700"
                      >
                        {t.markets.harvestRepayBtn}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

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
