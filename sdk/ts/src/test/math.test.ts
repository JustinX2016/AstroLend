import test from "node:test";
import assert from "node:assert/strict";
import {
  WAD,
  collateralValueInLoan,
  formatUnits,
  formatUnitsPlain,
  healthFactorWad,
  liquidationIncentiveWad,
  liquidationPriceUsd8,
  parseUnits,
  quoteDeleverage,
  quoteFlashLoop,
  quoteSeizeFromRepay,
  toAssetsUp,
  toSharesDown,
} from "../math.js";

test("virtual shares & cross-decimal collateral valuation", () => {
  const sh = toSharesDown(1_000_000n, 0n, 0n);
  assert.equal(sh, 1_000_000_000n);
  const back = toAssetsUp(sh, 1_000_000n, sh);
  assert.equal(back, 1_000_000n);

  // 1 wETH (8 dec) at $2,000 vs $1 aUSD (6 dec) -> 2,000,000,000 (2000 aUSD)
  const val = collateralValueInLoan(100_000_000n, 2000_00000000n, 1_00000000n, 8, 6);
  assert.equal(val, 2_000_000_000n);

  // Flash-loop 2.5x quote check on 1 wETH ($2000) -> 3000 aUSD flash borrow
  const q = quoteFlashLoop({
    userCollAmt: 100_000_000n,
    leverageBps: 25_000,
    collUsd8: 2000_00000000n,
    loanUsd8: 1_00000000n,
    collDecimals: 8,
    loanDecimals: 6,
    lltvBps: 8200,
  });
  assert.equal(q.flashAusdAmt, 3_000_000_000n);
  assert.equal(q.postHf > 1.3, true);
});

test("health factor, dynamic LIF & liquidation price", () => {
  // 1 wETH ($2,000), LLTV 80%, 1,600 aUSD debt -> HF == 1.0 (approx <= WAD due to virtual shares rounding)
  const { hfWad } = healthFactorWad(
    100_000_000n,
    2000_00000000n,
    1_00000000n,
    8,
    6,
    8000,
    1_500_000_000n,
    1_500_000_000_000_000n,
    1_500_000_000_000_000n
  );
  assert.equal(hfWad > WAD, true);

  const lif80 = liquidationIncentiveWad(8000);
  assert.equal(lif80 > WAD && lif80 <= 1_150_000_000_000_000_000n, true);

  const seized = quoteSeizeFromRepay(1_000_000_000n, 2000_00000000n, 1_00000000n, 8, 6, 8000);
  assert.equal(seized > 50_000_000n, true);

  const liqPx = liquidationPriceUsd8(100_000_000n, 1_600_000_000n, 1_00000000n, 8, 6, 8000);
  assert.equal(liqPx, 2000_00000000n);

  assert.equal(parseUnits("12.345", 6), 12_345_000n);
  assert.equal(formatUnits(12_345_000n, 6, 3), "12.345");
  assert.equal(formatUnitsPlain(1_234_560_000n, 6, 4), "1234.56");
  assert.equal(parseUnits("1,000.25", 6), 1_000_250_000n);
  assert.throws(() => parseUnits("1,5", 6));
  assert.throws(() => parseUnits("10,25", 6));
});

test("quoteDeleverage close_to_ausd and keep_collateral modes", () => {
  // Position: 1,000 sALP ($0.998) collateral, 500.25 aUSD ($1.00) debt on sALP/aUSD (70% LLTV)
  const base = {
    posCollateral: 1_000_000_000n,
    posBorrowShares: 500_250_000n,
    totalBorrowAssets: 500_250_000n,
    totalBorrowShares: 500_250_000n,
    collUsd8: 99_800_000n,
    loanUsd8: 100_000_000n,
    collDecimals: 6,
    loanDecimals: 6,
    lltvBps: 7000,
    spreadBps: 20,
    flashFeeBps: 5,
    slippageBps: 100,
  };

  const fullClose = quoteDeleverage({ ...base, unwindBps: 10_000, mode: "close_to_ausd" });
  assert.equal(fullClose.feasible, true);
  assert.equal(fullClose.postCollateral, 0n);
  assert.equal(fullClose.postDebtAusd, 0n);
  assert.equal(fullClose.postHf, Infinity);
  assert.equal(fullClose.estSurplusAusd > 480_000_000n, true);
  assert.equal(fullClose.minAusdOut >= fullClose.needRepayAusd, true);

  const fullKeep = quoteDeleverage({ ...base, unwindBps: 10_000, mode: "keep_collateral" });
  assert.equal(fullKeep.feasible, true);
  assert.equal(fullKeep.postCollateral > 480_000_000n, true);
  assert.equal(fullKeep.postDebtAusd, 0n);
  assert.equal(fullKeep.postHf, Infinity);
  assert.equal(fullKeep.estAusdOut >= fullKeep.needRepayAusd, true);

  const halfClose = quoteDeleverage({ ...base, unwindBps: 5_000, mode: "close_to_ausd" });
  const halfKeep = quoteDeleverage({ ...base, unwindBps: 5_000, mode: "keep_collateral" });
  assert.equal(halfClose.feasible, true);
  assert.equal(halfKeep.feasible, true);
  assert.equal(halfClose.postHf >= 1.3, true);
  assert.equal(halfKeep.postHf > halfClose.postHf, true);
});
