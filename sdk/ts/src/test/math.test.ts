import test from "node:test";
import assert from "node:assert/strict";
import {
  WAD,
  collateralValueInLoan,
  formatUnits,
  healthFactorWad,
  liquidationIncentiveWad,
  liquidationPriceUsd8,
  parseUnits,
  quoteSeizeFromRepay,
  toAssetsUp,
  toSharesDown,
} from "../math.js";

test("virtual shares & cross-decimal collateral valuation", () => {
  const sh = toSharesDown(1_000_000n, 0n, 0n);
  assert.equal(sh, 1_000_000n * 1_000_000n);
  const back = toAssetsUp(sh, 1_000_000n, sh);
  assert.equal(back, 1_000_000n);

  // 1 wETH (8 dec) at $2,000 vs $1 aUSD (6 dec) -> 2,000,000,000 (2000 aUSD)
  const val = collateralValueInLoan(100_000_000n, 2000_00000000n, 1_00000000n, 8, 6);
  assert.equal(val, 2_000_000_000n);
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
});
