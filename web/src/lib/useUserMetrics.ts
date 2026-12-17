import { useMemo } from "react";
import {
  borrowRateToAprBps,
  collateralValueInLoan,
  healthFactorWad,
  liquidationPriceUsd8,
  projectedVaultApyBps,
  supplyAprBps,
  toAssetsDown,
  toAssetsUp,
  utilizationBps,
  type MarketOverview,
  type PositionView,
} from "@astrolend/sdk";
import { useApp } from "./useProtocolData";

export interface DirectSupplyRow {
  market: MarketOverview;
  assets: bigint;
  usd8: bigint;
  aprBps: number;
  estAnnualUsd8: bigint;
}

export interface BorrowPositionSummary {
  market: MarketOverview;
  pos: PositionView;
  collPx: bigint;
  debtAssets: bigint;
  collUsd8: bigint;
  debtUsd8: bigint;
  hfNum: number;
  liqPxUsd8: bigint;
  bufferPct: number | null;
  estLev: number | null;
  borrowAprBps: number;
  estAnnualCostUsd8: bigint;
}

export function useUserMetrics() {
  const {
    adena,
    watchAddr,
    markets,
    vault,
    pricesUsd8,
    positions,
    balances,
    storageVault,
    storagePool,
    storageVaultLender,
    storageLender,
    stGnotAdapter,
    stGnotPendingYield,
  } = useApp();

  return useMemo(() => {
    const effectiveAddr = watchAddr ?? (adena.connected ? adena.address : null);

    const priceOf = (feed: string): bigint => {
      const px = pricesUsd8[feed];
      if (px !== undefined && px > 0n) return px;
      return feed.includes("AUSD") ? 100_000_000n : 0n;
    };

    const toUsd8 = (amt: bigint, decimals: number, priceUsd8: bigint): bigint =>
      amt > 0n && priceUsd8 > 0n
        ? collateralValueInLoan(amt, priceUsd8, 100_000_000n, decimals, 8)
        : 0n;

    const supplyApyByMkt: Record<string, number> = {};
    for (const m of markets) {
      const util = utilizationBps(m.totalSupplyAssets, m.totalBorrowAssets);
      const bApr = borrowRateToAprBps(m.borrowRatePerSecWad);
      supplyApyByMkt[m.marketId] = supplyAprBps(bApr, util, m.feeBps);
    }

    const vaultApyBps = vault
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

    const ausdPx = priceOf("AUSD/USD");
    const gnotPx = priceOf("GNOT/USD");
    const stGnotPriceUsd8 =
      stGnotAdapter?.discountedNavUsd8 && stGnotAdapter.discountedNavUsd8 > 0n
        ? stGnotAdapter.discountedNavUsd8
        : priceOf("STGNOT/USD") > 0n
          ? priceOf("STGNOT/USD")
          : gnotPx > 0n
            ? (gnotPx * 97n) / 100n
            : 0n;

    const vaultUnderlyingAusd =
      vault && balances.alAusd > 0n
        ? toAssetsDown(balances.alAusd, vault.totalAssets, vault.totalSupply)
        : 0n;
    const vaultUnderlyingUsd8 = toUsd8(vaultUnderlyingAusd, 6, ausdPx);
    const vaultAnnualYieldUsd8 = (vaultUnderlyingUsd8 * BigInt(vaultApyBps)) / 10_000n;

    const directSupplyRows: DirectSupplyRow[] = [];
    for (const m of markets) {
      const pos = positions[m.marketId];
      if (!pos || pos.supplyShares <= 0n) continue;
      const assets = toAssetsDown(pos.supplyShares, m.totalSupplyAssets, m.totalSupplyShares);
      const usd8 = toUsd8(assets, m.loanDecimals, priceOf(m.loanFeedId));
      const aprBps = supplyApyByMkt[m.marketId] ?? 0;
      const estAnnualUsd8 = (usd8 * BigInt(aprBps)) / 10_000n;
      directSupplyRows.push({ market: m, assets, usd8, aprBps, estAnnualUsd8 });
    }

    const directSupplyUsd8 = directSupplyRows.reduce((acc, r) => acc + r.usd8, 0n);
    const directSupplyAnnualYieldUsd8 = directSupplyRows.reduce((acc, r) => acc + r.estAnnualUsd8, 0n);

    const activeStorage = storageVault ?? storagePool;
    const storageRentAprBps = activeStorage?.rentAprBps ?? 0;
    const storageProtocolFeeBps = activeStorage?.protocolFeeBps ?? 1500;
    const storageUtilBps = activeStorage?.utilizationBps ?? 0;
    const storageNetAprBps = Math.round(
      (storageRentAprBps * (10_000 - storageProtocolFeeBps) * storageUtilBps) / (10_000 * 10_000)
    );

    const vaultLenderGnot = storageVaultLender?.gnotValue ?? 0n;
    const legacyLenderGnot = storageLender?.gnotValue ?? 0n;
    const storageStakedGnot = vaultLenderGnot + legacyLenderGnot;
    const storageStakedUsd8 =
      storageStakedGnot > 0n
        ? toUsd8(storageStakedGnot, 6, gnotPx)
        : toUsd8(balances.stgnot ?? 0n, 9, stGnotPriceUsd8);
    const storageAnnualYieldUsd8 = (storageStakedUsd8 * BigInt(storageNetAprBps)) / 10_000n;

    const claimableStorageVaultAusd = storageVaultLender?.pendingYieldAusd ?? 0n;
    const claimableLegacyStorageAusd = storageLender?.pendingYieldAusd ?? 0n;
    const claimableYieldAusd =
      claimableStorageVaultAusd + claimableLegacyStorageAusd + stGnotPendingYield;
    const claimableYieldUsd8 = toUsd8(claimableYieldAusd, 6, ausdPx);

    const borrowRows: BorrowPositionSummary[] = [];
    for (const m of markets) {
      const pos = positions[m.marketId];
      if (!pos || (pos.collateral === 0n && pos.borrowShares === 0n)) continue;
      const collPx = priceOf(m.collFeedId);
      const loanPx = priceOf(m.loanFeedId);
      const debtAssets = toAssetsUp(pos.borrowShares, m.totalBorrowAssets, m.totalBorrowShares);
      const collUsd8 = toUsd8(pos.collateral, m.collDecimals, collPx);
      const debtUsd8 = toUsd8(debtAssets, m.loanDecimals, loanPx);
      const hfObj =
        collPx > 0n && loanPx > 0n
          ? healthFactorWad(
              pos.collateral,
              collPx,
              loanPx,
              m.collDecimals,
              m.loanDecimals,
              m.lltvBps,
              m.totalBorrowAssets,
              m.totalBorrowShares,
              pos.borrowShares
            )
          : { hfWad: 0n, maxBorrow: 0n, curBorrow: debtAssets };
      const hfNum =
        pos.borrowShares === 0n
          ? Infinity
          : collPx > 0n && loanPx > 0n
            ? Number(hfObj.hfWad) / 1e18
            : NaN;
      const liqPxUsd8 =
        pos.borrowShares > 0n && loanPx > 0n
          ? liquidationPriceUsd8(pos.collateral, debtAssets, loanPx, m.collDecimals, m.loanDecimals, m.lltvBps)
          : 0n;
      const bufferPct =
        collPx > 0n && liqPxUsd8 > 0n
          ? Number(((collPx - liqPxUsd8) * 10_000n) / collPx) / 100
          : null;
      const equityUsd8 = collUsd8 > debtUsd8 ? collUsd8 - debtUsd8 : 0n;
      const estLev =
        debtUsd8 > 0n && equityUsd8 > 0n ? Number((collUsd8 * 100n) / equityUsd8) / 100 : null;
      const borrowAprBps = borrowRateToAprBps(m.borrowRatePerSecWad);
      const estAnnualCostUsd8 = (debtUsd8 * BigInt(borrowAprBps)) / 10_000n;
      borrowRows.push({
        market: m,
        pos,
        collPx,
        debtAssets,
        collUsd8,
        debtUsd8,
        hfNum,
        liqPxUsd8,
        bufferPct,
        estLev,
        borrowAprBps,
        estAnnualCostUsd8,
      });
    }

    const totalSuppliedUsd8 = vaultUnderlyingUsd8 + directSupplyUsd8;
    const totalEarningUsd8 = totalSuppliedUsd8 + storageStakedUsd8;
    const totalEstAnnualYieldUsd8 =
      vaultAnnualYieldUsd8 + directSupplyAnnualYieldUsd8 + storageAnnualYieldUsd8;

    const totalCollUsd8 = borrowRows.reduce((acc, r) => acc + r.collUsd8, 0n);
    const totalDebtUsd8 = borrowRows.reduce((acc, r) => acc + r.debtUsd8, 0n);
    const annualBorrowCostUsd8 = borrowRows.reduce((acc, r) => acc + r.estAnnualCostUsd8, 0n);
    const activeDebts = borrowRows.filter((b) => b.pos.borrowShares > 0n);
    const openDebts = activeDebts.filter((b) => Number.isFinite(b.hfNum));
    const lowestHf = openDebts.length === 0 ? Infinity : Math.min(...openDebts.map((b) => b.hfNum));

    const netWorthSignedUsd8 = totalEarningUsd8 + totalCollUsd8 - totalDebtUsd8;
    const netWorthUsd8 = netWorthSignedUsd8 > 0n ? netWorthSignedUsd8 : 0n;

    const weightedNetYieldBpsUsd8 =
      totalEstAnnualYieldUsd8 * 10_000n - annualBorrowCostUsd8 * 10_000n;
    const equityBaseUsd8 =
      totalEarningUsd8 + (totalCollUsd8 > totalDebtUsd8 ? totalCollUsd8 - totalDebtUsd8 : 0n);
    const netPortfolioApyBps =
      equityBaseUsd8 > 0n ? Number(weightedNetYieldBpsUsd8 / equityBaseUsd8) : 0;

    return {
      effectiveAddr,
      priceOf,
      toUsd8,
      ausdPx,
      gnotPx,
      stGnotPriceUsd8,
      supplyApyByMkt,
      vaultApyBps,
      vaultUnderlyingAusd,
      vaultUnderlyingUsd8,
      vaultAnnualYieldUsd8,
      directSupplyRows,
      directSupplyUsd8,
      directSupplyAnnualYieldUsd8,
      storageStakedGnot,
      storageStakedUsd8,
      storageNetAprBps,
      storageAnnualYieldUsd8,
      claimableStorageVaultAusd,
      claimableLegacyStorageAusd,
      claimableYieldAusd,
      claimableYieldUsd8,
      totalSuppliedUsd8,
      totalEarningUsd8,
      totalEstAnnualYieldUsd8,
      borrowRows,
      openDebts: activeDebts,
      activeDebtCount: activeDebts.length,
      totalCollUsd8,
      totalDebtUsd8,
      annualBorrowCostUsd8,
      lowestHf,
      netWorthUsd8,
      netPortfolioApyBps,
    };
  }, [
    adena.address,
    adena.connected,
    balances.alAusd,
    balances.stgnot,
    markets,
    positions,
    pricesUsd8,
    stGnotAdapter?.discountedNavUsd8,
    stGnotPendingYield,
    storageLender?.gnotValue,
    storageLender?.pendingYieldAusd,
    storagePool,
    storageVault,
    storageVaultLender?.gnotValue,
    storageVaultLender?.pendingYieldAusd,
    vault,
    watchAddr,
  ]);
}
