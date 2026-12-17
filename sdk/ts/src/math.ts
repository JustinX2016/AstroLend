// Exact bigint parity with gno/p/astrolend/fp and gno/p/astrolend/math.

export const WAD = 1_000_000_000_000_000_000n;
export const USD8_SCALE = 100_000_000n;
export const BPS_SCALE = 10_000n;
export const SEC_PER_YEAR = 31_536_000n;
export const VIRTUAL_ASSETS = 1n;
export const VIRTUAL_SHARES = 1_000n;
export const MAX_LLTV_BPS = 9_500n;
export const MAX_LIF_WAD = 1_150_000_000_000_000_000n;
export const MAX_UINT64 = (1n << 64n) - 1n;

export function mulDivDown(a: bigint, b: bigint, den: bigint): bigint {
  if (den === 0n) throw new RangeError("division by zero");
  return (a * b) / den;
}

export function mulDivUp(a: bigint, b: bigint, den: bigint): bigint {
  if (den === 0n) throw new RangeError("division by zero");
  const prod = a * b;
  if (prod === 0n) return 0n;
  return (prod + den - 1n) / den;
}

export function pow10(exp: number): bigint {
  return 10n ** BigInt(exp);
}

export function toSharesDown(assets: bigint, totalAssets: bigint, totalShares: bigint): bigint {
  return mulDivDown(assets, totalShares + VIRTUAL_SHARES, totalAssets + VIRTUAL_ASSETS);
}

export function toSharesUp(assets: bigint, totalAssets: bigint, totalShares: bigint): bigint {
  return mulDivUp(assets, totalShares + VIRTUAL_SHARES, totalAssets + VIRTUAL_ASSETS);
}

export function toAssetsDown(shares: bigint, totalAssets: bigint, totalShares: bigint): bigint {
  return mulDivDown(shares, totalAssets + VIRTUAL_ASSETS, totalShares + VIRTUAL_SHARES);
}

export function toAssetsUp(shares: bigint, totalAssets: bigint, totalShares: bigint): bigint {
  return mulDivUp(shares, totalAssets + VIRTUAL_ASSETS, totalShares + VIRTUAL_SHARES);
}

export function utilizationWad(totalSupplyAssets: bigint, totalBorrowAssets: bigint): bigint {
  if (totalSupplyAssets === 0n || totalBorrowAssets === 0n) return 0n;
  if (totalBorrowAssets >= totalSupplyAssets) return WAD;
  return mulDivDown(totalBorrowAssets, WAD, totalSupplyAssets);
}

export function utilizationBps(totalSupplyAssets: bigint, totalBorrowAssets: bigint): number {
  if (totalSupplyAssets === 0n || totalBorrowAssets === 0n) return 0;
  if (totalBorrowAssets >= totalSupplyAssets) return 10_000;
  return Number(mulDivDown(totalBorrowAssets, BPS_SCALE, totalSupplyAssets));
}

export function borrowRateToAprBps(ratePerSecWad: bigint): number {
  if (ratePerSecWad <= 0n) return 0;
  return Number(mulDivDown(ratePerSecWad, SEC_PER_YEAR * BPS_SCALE, WAD));
}

export function supplyAprBps(borrowAprBps: number, utilBps: number, feeBps: number): number {
  const num = BigInt(borrowAprBps) * BigInt(utilBps) * BigInt(10_000 - feeBps);
  return Number(num / (BPS_SCALE * BPS_SCALE));
}

/** Adaptive curve APR preview for UI chart across utilization [0..100%]. */
export function adaptiveCurveAprBps(utilBps: number, rateAtTargetAprBps = 400, steepness = 4, targetUtilBps = 9_000): number {
  if (utilBps <= targetUtilBps) {
    const err = (targetUtilBps - utilBps) / targetUtilBps;
    const mult = 1 - (1 - 1 / steepness) * err;
    return Math.max(0, Math.round(rateAtTargetAprBps * mult));
  }
  const err = (utilBps - targetUtilBps) / (10_000 - targetUtilBps);
  const mult = 1 + (steepness - 1) * err;
  return Math.round(rateAtTargetAprBps * mult);
}

export function collateralValueInLoan(
  collAmount: bigint,
  collUsd8: bigint,
  loanUsd8: bigint,
  collDecimals: number,
  loanDecimals: number
): bigint {
  if (collAmount === 0n) return 0n;
  if (collUsd8 === 0n || loanUsd8 === 0n) return 0n;
  const prod = collAmount * collUsd8;
  if (loanDecimals === collDecimals) {
    return prod / loanUsd8;
  }
  if (loanDecimals > collDecimals) {
    return (prod * pow10(loanDecimals - collDecimals)) / loanUsd8;
  }
  const q1 = prod / loanUsd8;
  return q1 / pow10(collDecimals - loanDecimals);
}

export function maxBorrowable(collValueLoan: bigint, lltvBps: number): bigint {
  return mulDivDown(collValueLoan, BigInt(lltvBps), BPS_SCALE);
}

export function healthFactorWad(
  collAmount: bigint,
  collUsd8: bigint,
  loanUsd8: bigint,
  collDecimals: number,
  loanDecimals: number,
  lltvBps: number,
  totalBorrowAssets: bigint,
  totalBorrowShares: bigint,
  userBorrowShares: bigint
): { hfWad: bigint; maxBorrow: bigint; curBorrow: bigint } {
  const val = collateralValueInLoan(collAmount, collUsd8, loanUsd8, collDecimals, loanDecimals);
  const maxB = maxBorrowable(val, lltvBps);
  if (userBorrowShares === 0n) {
    return { hfWad: MAX_UINT64, maxBorrow: maxB, curBorrow: 0n };
  }
  const curB = toAssetsUp(userBorrowShares, totalBorrowAssets, totalBorrowShares);
  if (curB === 0n) {
    return { hfWad: MAX_UINT64, maxBorrow: maxB, curBorrow: 0n };
  }
  return {
    hfWad: mulDivDown(maxB, WAD, curB),
    maxBorrow: maxB,
    curBorrow: curB,
  };
}

/** Computes liquidation price of collateral in USD (1e8) at fixed loanUsd8. */
export function liquidationPriceUsd8(
  collAmount: bigint,
  curDebtLoan: bigint,
  loanUsd8: bigint,
  collDecimals: number,
  loanDecimals: number,
  lltvBps: number
): bigint {
  if (collAmount === 0n || curDebtLoan === 0n || lltvBps <= 0) return 0n;
  const num = curDebtLoan * loanUsd8 * BPS_SCALE * pow10(collDecimals);
  const den = collAmount * BigInt(lltvBps) * pow10(loanDecimals);
  if (den === 0n) return 0n;
  return (num + den - 1n) / den;
}

export function liquidationIncentiveWad(lltvBps: number): bigint {
  const clamped = lltvBps > Number(MAX_LLTV_BPS) ? Number(MAX_LLTV_BPS) : lltvBps;
  const denom = 1_000_000n - 30n * (BPS_SCALE - BigInt(clamped));
  const lif = mulDivDown(WAD, 1_000_000n, denom);
  if (lif > MAX_LIF_WAD) return MAX_LIF_WAD;
  if (lif < WAD) return WAD;
  return lif;
}

export function quoteSeizeFromRepay(
  repaidAssets: bigint,
  collUsd8: bigint,
  loanUsd8: bigint,
  collDecimals: number,
  loanDecimals: number,
  lltvBps: number
): bigint {
  if (repaidAssets === 0n || collUsd8 === 0n || loanUsd8 === 0n) return 0n;
  const lif = liquidationIncentiveWad(lltvBps);
  const incentiveLoan = mulDivUp(repaidAssets, lif, WAD);
  return collateralValueInLoan(incentiveLoan, loanUsd8, collUsd8, loanDecimals, collDecimals);
}

export function projectedVaultApyBps(
  allocations: Array<{ allocatedAssets: bigint; supplyAprBps: number }>,
  totalAssets: bigint,
  mgmtFeeBps: number,
  perfFeeBps: number
): number {
  if (totalAssets === 0n) return 0;
  let weighted = 0n;
  for (const a of allocations) {
    weighted += a.allocatedAssets * BigInt(a.supplyAprBps);
  }
  const gross = Number(weighted / totalAssets);
  const afterPerf = Math.floor((gross * (10_000 - perfFeeBps)) / 10_000);
  return Math.max(0, afterPerf - mgmtFeeBps);
}

export interface FlashLoopQuote {
  userCollAmt: bigint;
  flashAusdAmt: bigint;
  swappedColl: bigint;
  totalColl: bigint;
  flashFeeAusd: bigint;
  totalDebtAusd: bigint;
  postMaxBorrowAusd: bigint;
  postHf: number;
  liqPriceUsd8: bigint;
  netAprBps: number;
}

export function quoteFlashLoop(p: {
  userCollAmt: bigint;
  leverageBps: number; // e.g. 20000 = 2.00x
  collUsd8: bigint;
  loanUsd8: bigint;
  collDecimals: number;
  loanDecimals: number;
  lltvBps: number;
  spreadBps?: number;
  flashFeeBps?: number;
  collAprBps?: number;
  borrowAprBps?: number;
}): FlashLoopQuote {
  const spreadBps = BigInt(p.spreadBps ?? 20);
  const flashFeeBps = BigInt(p.flashFeeBps ?? 5);
  const levBps = BigInt(Math.max(10_000, p.leverageBps));

  const equityLoan = collateralValueInLoan(p.userCollAmt, p.collUsd8, p.loanUsd8, p.collDecimals, p.loanDecimals);
  const targetExposure = mulDivDown(equityLoan, levBps, BPS_SCALE);
  const flashAusdAmt = targetExposure > equityLoan ? targetExposure - equityLoan : 0n;

  const grossSwapped = collateralValueInLoan(flashAusdAmt, p.loanUsd8, p.collUsd8, p.loanDecimals, p.collDecimals);
  const swappedColl = mulDivDown(grossSwapped, BPS_SCALE - spreadBps, BPS_SCALE);
  const totalColl = p.userCollAmt + swappedColl;
  const flashFeeAusd = mulDivUp(flashAusdAmt, flashFeeBps, BPS_SCALE);
  const totalDebtAusd = flashAusdAmt + flashFeeAusd;

  const totalCollValLoan = collateralValueInLoan(totalColl, p.collUsd8, p.loanUsd8, p.collDecimals, p.loanDecimals);
  const postMaxBorrowAusd = maxBorrowable(totalCollValLoan, p.lltvBps);
  const postHf =
    totalDebtAusd === 0n ? Infinity : Number((postMaxBorrowAusd * 1000n) / totalDebtAusd) / 1000;
  const liqPriceUsd8 = liquidationPriceUsd8(
    totalColl,
    totalDebtAusd,
    p.loanUsd8,
    p.collDecimals,
    p.loanDecimals,
    p.lltvBps
  );

  const mult = Number(levBps) / 10_000;
  const netAprBps = Math.round(mult * (p.collAprBps ?? 0) - Math.max(0, mult - 1) * (p.borrowAprBps ?? 0));

  return {
    userCollAmt: p.userCollAmt,
    flashAusdAmt,
    swappedColl,
    totalColl,
    flashFeeAusd,
    totalDebtAusd,
    postMaxBorrowAusd,
    postHf,
    liqPriceUsd8,
    netAprBps,
  };
}

export type DeleverageMode = "close_to_ausd" | "keep_collateral";

export interface DeleverageQuote {
  collToSwap: bigint;
  repayShares: bigint;
  repayAssetsAusd: bigint;
  flashFeeAusd: bigint;
  needRepayAusd: bigint;
  estAusdOut: bigint;
  minAusdOut: bigint;
  estSurplusAusd: bigint;
  postCollateral: bigint;
  postDebtAusd: bigint;
  postHf: number;
  postLiqPriceUsd8: bigint;
  feasible: boolean;
}

export function quoteDeleverage(p: {
  posCollateral: bigint;
  posBorrowShares: bigint;
  totalBorrowAssets: bigint;
  totalBorrowShares: bigint;
  unwindBps: number; // e.g. 1000..10000 (10000 = 100%)
  mode: DeleverageMode;
  collUsd8: bigint;
  loanUsd8: bigint;
  collDecimals: number;
  loanDecimals: number;
  lltvBps: number;
  spreadBps?: number;
  flashFeeBps?: number;
  slippageBps?: number;
  keepCollBufferBps?: number;
}): DeleverageQuote {
  const empty: DeleverageQuote = {
    collToSwap: 0n,
    repayShares: 0n,
    repayAssetsAusd: 0n,
    flashFeeAusd: 0n,
    needRepayAusd: 0n,
    estAusdOut: 0n,
    minAusdOut: 0n,
    estSurplusAusd: 0n,
    postCollateral: p.posCollateral,
    postDebtAusd: 0n,
    postHf: Infinity,
    postLiqPriceUsd8: 0n,
    feasible: false,
  };
  if (p.posCollateral <= 0n || p.posBorrowShares <= 0n || p.collUsd8 <= 0n || p.loanUsd8 <= 0n) {
    return empty;
  }

  const clampedUnwind = Math.min(10_000, Math.max(1_000, Math.round(p.unwindBps)));
  const spreadBps = BigInt(Math.min(9_999, Math.max(0, p.spreadBps ?? 20)));
  const flashFeeBps = BigInt(Math.max(0, p.flashFeeBps ?? 5));
  const slippageBps = BigInt(Math.min(5_000, Math.max(0, p.slippageBps ?? 100)));
  const keepCollBufferBps = BigInt(Math.max(0, p.keepCollBufferBps ?? 150));

  let repayShares =
    clampedUnwind >= 10_000
      ? p.posBorrowShares
      : mulDivUp(p.posBorrowShares, BigInt(clampedUnwind), BPS_SCALE);
  if (repayShares > p.posBorrowShares) repayShares = p.posBorrowShares;
  if (repayShares <= 0n) return empty;

  const repayAssetsAusd =
    repayShares === p.totalBorrowShares
      ? p.totalBorrowAssets
      : toAssetsUp(repayShares, p.totalBorrowAssets, p.totalBorrowShares);
  const flashFeeAusd = mulDivUp(repayAssetsAusd, flashFeeBps, BPS_SCALE);
  const needRepayAusd = repayAssetsAusd + flashFeeAusd;

  let collToSwap: bigint;
  if (p.mode === "close_to_ausd") {
    collToSwap =
      clampedUnwind >= 10_000
        ? p.posCollateral
        : mulDivDown(p.posCollateral, BigInt(clampedUnwind), BPS_SCALE);
  } else {
    const netTarget = mulDivUp(needRepayAusd, BPS_SCALE + keepCollBufferBps, BPS_SCALE);
    const grossTarget = mulDivUp(netTarget, BPS_SCALE, BPS_SCALE - spreadBps);
    const num = grossTarget * p.loanUsd8 * pow10(p.collDecimals);
    const den = p.collUsd8 * pow10(p.loanDecimals);
    const neededColl = den === 0n ? 0n : (num + den - 1n) / den;
    collToSwap = neededColl > p.posCollateral ? p.posCollateral : neededColl;
  }

  const grossAusdOut = collateralValueInLoan(
    collToSwap,
    p.collUsd8,
    p.loanUsd8,
    p.collDecimals,
    p.loanDecimals
  );
  const estAusdOut = mulDivDown(grossAusdOut, BPS_SCALE - spreadBps, BPS_SCALE);
  const estSurplusAusd = estAusdOut > needRepayAusd ? estAusdOut - needRepayAusd : 0n;
  const rawMinOut = mulDivDown(estAusdOut, BPS_SCALE - slippageBps, BPS_SCALE);
  const minAusdOut =
    estAusdOut >= needRepayAusd ? (rawMinOut > needRepayAusd ? rawMinOut : needRepayAusd) : rawMinOut;

  const postCollateral = p.posCollateral > collToSwap ? p.posCollateral - collToSwap : 0n;
  const postBorrowShares = p.posBorrowShares > repayShares ? p.posBorrowShares - repayShares : 0n;
  const remBorrowAssets = p.totalBorrowAssets > repayAssetsAusd ? p.totalBorrowAssets - repayAssetsAusd : 0n;
  const remBorrowShares = p.totalBorrowShares > repayShares ? p.totalBorrowShares - repayShares : 0n;
  const postDebtAusd =
    postBorrowShares === 0n ? 0n : toAssetsUp(postBorrowShares, remBorrowAssets, remBorrowShares);

  const postCollVal = collateralValueInLoan(
    postCollateral,
    p.collUsd8,
    p.loanUsd8,
    p.collDecimals,
    p.loanDecimals
  );
  const postMaxBorrow = maxBorrowable(postCollVal, p.lltvBps);
  const postHf =
    postDebtAusd === 0n ? Infinity : Number((postMaxBorrow * 1000n) / postDebtAusd) / 1000;
  const postLiqPriceUsd8 =
    postDebtAusd === 0n
      ? 0n
      : liquidationPriceUsd8(
          postCollateral,
          postDebtAusd,
          p.loanUsd8,
          p.collDecimals,
          p.loanDecimals,
          p.lltvBps
        );

  const feasible =
    collToSwap > 0n &&
    collToSwap <= p.posCollateral &&
    repayShares > 0n &&
    estAusdOut >= needRepayAusd &&
    (postDebtAusd === 0n || postHf >= 1.0);

  return {
    collToSwap,
    repayShares,
    repayAssetsAusd,
    flashFeeAusd,
    needRepayAusd,
    estAusdOut,
    minAusdOut,
    estSurplusAusd,
    postCollateral,
    postDebtAusd,
    postHf,
    postLiqPriceUsd8,
    feasible,
  };
}

// ---------------- Formatting Helpers ----------------

export function formatUnits(amount: bigint, decimals: number, maxFrac = 4): string {
  const neg = amount < 0n;
  const abs = neg ? -amount : amount;
  const base = pow10(decimals);
  const whole = abs / base;
  const frac = abs % base;
  if (maxFrac === 0 || frac === 0n) return `${neg ? "-" : ""}${whole.toLocaleString("en-US")}`;
  const fullFrac = frac.toString().padStart(decimals, "0");
  const trimmed = fullFrac.slice(0, maxFrac).replace(/0+$/, "");
  const wStr = whole.toLocaleString("en-US");
  return trimmed ? `${neg ? "-" : ""}${wStr}.${trimmed}` : `${neg ? "-" : ""}${wStr}`;
}

export function formatUnitsPlain(amount: bigint, decimals: number, maxFrac = decimals): string {
  const neg = amount < 0n;
  const abs = neg ? -amount : amount;
  const base = pow10(decimals);
  const whole = abs / base;
  const frac = abs % base;
  if (maxFrac === 0 || frac === 0n) return `${neg ? "-" : ""}${whole.toString()}`;
  const fullFrac = frac.toString().padStart(decimals, "0");
  const trimmed = fullFrac.slice(0, maxFrac).replace(/0+$/, "");
  const wStr = whole.toString();
  return trimmed ? `${neg ? "-" : ""}${wStr}.${trimmed}` : `${neg ? "-" : ""}${wStr}`;
}

export function parseUnits(text: string, decimals: number): bigint {
  const trimmed = text.trim();
  if (!trimmed) return 0n;
  if (trimmed.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(trimmed)) {
    throw new RangeError(`ambiguous comma format in decimal amount: "${text}"`);
  }
  const clean = trimmed.replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(clean)) throw new RangeError(`invalid decimal amount: "${text}"`);
  const [wPart, fPart = ""] = clean.split(".");
  if (fPart.length > decimals) {
    throw new RangeError(`too many decimal places (max ${decimals})`);
  }
  return BigInt(wPart!) * pow10(decimals) + BigInt(fPart.padEnd(decimals, "0"));
}

export function formatUsd8(usd8: bigint, maxFrac = 2): string {
  return `$${formatUnits(usd8, 8, maxFrac)}`;
}

export function formatBpsPct(bps: number, digits = 2): string {
  return `${(bps / 100).toFixed(digits)}%`;
}
