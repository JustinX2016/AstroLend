package math

import (
	"testing"

	"gno.land/p/astrolend/fp"
)

func TestVirtualSharesInflationResistance(t *testing.T) {
	// With Morpho-style asymmetric VirtualShares = 1e3, VirtualAssets = 1:
	// First deposit of 1_000_000 (1.00 aUSD) receives 1_000_000_000 shares (9-dec alAUSD).
	initShares, ok := ToSharesDown(1_000_000, 0, 0)
	if !ok || initShares != 1_000_000_000 {
		t.Fatalf("expected 1000x genesis shares (1000000000), got %d (ok=%v)", initShares, ok)
	}
	// Attacker tries small deposit + huge donation; victim still retains >= 99.999% value
	totAssets := uint64(1)
	totShares := uint64(1_000)
	totAssets += 10_000_000_000 // attacker donates $10k
	victimDeposit := uint64(5_000_000_000)
	vShares, ok := ToSharesDown(victimDeposit, totAssets, totShares)
	if !ok || vShares == 0 {
		t.Fatalf("victim got zero shares: %d, %v", vShares, ok)
	}
	redeemed, ok := ToAssetsDown(vShares, totAssets+victimDeposit, totShares+vShares)
	if !ok || redeemed < victimDeposit*999/1000 {
		t.Fatalf("victim suffered unacceptable inflation loss: deposited=%d redeemed=%d", victimDeposit, redeemed)
	}
}

func TestHighRateDormantAccrualDoesNotBrick(t *testing.T) {
	// 800% APR over 365 days would overflow uint64 WCompound, must succeed via WCompoundU128
	rateHigh := (8 * fp.WAD) / fp.SecPerYear
	interest, fee, ok := ComputeAccruedInterest(1_000_000_000, rateHigh, fp.SecPerYear, 1000)
	if !ok || interest == 0 || fee == 0 {
		t.Fatalf("expected valid 800%% APR 1y accrual, got interest=%d fee=%d ok=%v", interest, fee, ok)
	}
}

func TestRoundingFavorableToProtocol(t *testing.T) {
	totA := uint64(10_000_003)
	totS := uint64(9_999_997)
	amt := uint64(123_456)

	sDown, _ := ToSharesDown(amt, totA, totS)
	sUp, _ := ToSharesUp(amt, totA, totS)
	if sUp < sDown {
		t.Fatalf("ToSharesUp (%d) < ToSharesDown (%d)", sUp, sDown)
	}
	aDown, _ := ToAssetsDown(sDown, totA, totS)
	if aDown > amt {
		t.Fatalf("supply then immediate redeem gave free assets: in=%d out=%d", amt, aDown)
	}
}

type lifCase struct {
	lltv uint64
	minW uint64
	maxW uint64
}

func TestDynamicLIFMatchesSpecTable(t *testing.T) {
	cases := []lifCase{
		{lltv: 8200, minW: 1_057_000_000_000_000_000, maxW: 1_057_200_000_000_000_000}, // 5.71%
		{lltv: 7500, minW: 1_081_000_000_000_000_000, maxW: 1_081_200_000_000_000_000}, // 8.11%
		{lltv: 7000, minW: 1_098_800_000_000_000_000, maxW: 1_099_000_000_000_000_000}, // 9.89%
		{lltv: 6000, minW: 1_136_300_000_000_000_000, maxW: 1_136_500_000_000_000_000}, // 13.64%
		{lltv: 4000, minW: MaxLifWad, maxW: MaxLifWad},                                  // 15.00% cap
	}
	for _, c := range cases {
		lif := LiquidationIncentiveWad(c.lltv)
		if lif < c.minW || lif > c.maxW {
			t.Fatalf("LIF(%d) = %d out of [%d, %d]", c.lltv, lif, c.minW, c.maxW)
		}
	}
}

func TestAdaptiveIRMConvergence(t *testing.T) {
	p := DefaultAdaptiveIRMParams()
	rTarget := p.InitRateAtTarget

	// 100% utilization for 7 days -> rTarget must rise strictly up toward MaxRateAtTarget
	avgHigh, endHigh := ComputeAdaptiveRate(p, rTarget, 100_000_000, 100_000_000, 7*86400)
	if endHigh <= rTarget {
		t.Fatalf("expected rateAtTarget to increase at 100%% util: start=%d end=%d", rTarget, endHigh)
	}
	if avgHigh <= rTarget {
		t.Fatalf("expected borrowRate > rateAtTarget at 100%% util: avg=%d target=%d", avgHigh, rTarget)
	}

	// 0% utilization for 7 days -> rTarget must decay strictly down toward MinRateAtTarget
	avgLow, endLow := ComputeAdaptiveRate(p, endHigh, 100_000_000, 0, 7*86400)
	if endLow >= endHigh {
		t.Fatalf("expected rateAtTarget to decrease at 0%% util: start=%d end=%d", endHigh, endLow)
	}
	if avgLow >= endLow*2 && avgLow >= endHigh {
		t.Fatalf("unexpected borrowRate at 0%% util: %d", avgLow)
	}

	// Exact 90% target utilization -> rTarget stays constant, g(0) = 1
	avgEq, endEq := ComputeAdaptiveRate(p, rTarget, 100_000_000, 90_000_000, 86400)
	if endEq != rTarget || avgEq != rTarget {
		t.Fatalf("at target util expected invariant rate %d, got avg=%d end=%d", rTarget, avgEq, endEq)
	}
}

func TestCrossDecimalCollateralValuation(t *testing.T) {
	// 1 wETH (1e8 units, 8 dec) at $2,000 ($2000e8) vs aUSD (6 dec) at $1.00 ($1e8) => 2,000,000,000 (2000 aUSD)
	val, ok := CollateralValueInLoan(100_000_000, 2000_00000000, 1_00000000, 8, 6)
	if !ok || val != 2_000_000_000 {
		t.Fatalf("wETH->aUSD = (%d, %v), want 2000000000", val, ok)
	}

	// Reverse: 2000 aUSD (2_000_000_000, 6 dec) at $1 vs wETH (8 dec) at $2000 => 1_00000000 (1 wETH)
	seized, ok := CollateralValueInLoan(2_000_000_000, 1_00000000, 2000_00000000, 6, 8)
	if !ok || seized != 100_000_000 {
		t.Fatalf("aUSD->wETH = (%d, %v), want 100000000", seized, ok)
	}

	// 18 decimals vs 6 decimals (e.g. ERC20 bridge token) should NOT overflow
	e18 := uint64(1_000_000_000_000_000_000) // 1 token (18 dec)
	val18, ok := CollateralValueInLoan(e18, 2000_00000000, 1_00000000, 18, 6)
	if !ok || val18 != 2_000_000_000 {
		t.Fatalf("18dec->6dec = (%d, %v), want 2000000000", val18, ok)
	}
}

func TestVaultDualFeesZeroDoubleDipping(t *testing.T) {
	// Vault had 1000 aUSD ref, earned 100 aUSD net -> totalAssetsNow = 1100 aUSD over 365 days
	// 0.5% mgmt (~5.5 aUSD) + 10% perf on net yield (~9.45 aUSD)
	mgmt, perf := ComputeVaultFees(1_100_000_000, 1_000_000_000, fp.SecPerYear, 50, 1000)
	if mgmt != 5_500_000 {
		t.Fatalf("mgmt = %d, want 5500000", mgmt)
	}
	if perf != 9_450_000 {
		t.Fatalf("perf = %d, want 9450000", perf)
	}
	// If vault suffered a loss (now < ref), performance fee MUST be 0
	mgmtLoss, perfLoss := ComputeVaultFees(900_000_000, 1_000_000_000, fp.SecPerYear, 50, 1000)
	if mgmtLoss != 4_500_000 || perfLoss != 0 {
		t.Fatalf("loss case: mgmt=%d perf=%d", mgmtLoss, perfLoss)
	}
}

func TestQuoteSeizeFromRepayDustNo2xBonus(t *testing.T) {
	// 1 wei repaid of $1 loan asset vs $1 collateral (same decimals): MUST NOT grant 2x (ceil(1.15)=2).
	seized, ok := QuoteSeizeFromRepay(1, 1_00000000, 1_00000000, 6, 6, 4000)
	if !ok || seized != 1 {
		t.Fatalf("MED-03 regression: 1-wei dust repay seized=%d (ok=%v), want 1", seized, ok)
	}
	// 1 wei repaid of 6-dec $1 loan vs 9-dec $0.10 collateral -> 1 * 1.15 * 10 * 1e3 = 11_500 ugnot
	seizedGnot, ok2 := QuoteSeizeFromRepay(1, 10_000_000, 100_000_000, 9, 6, 4000)
	if !ok2 || seizedGnot != 11_500 {
		t.Fatalf("cross-dec dust seize = %d (ok=%v), want 11500", seizedGnot, ok2)
	}
	// UtilizationAndError with totalSupply == 0 && totalBorrow > 0 -> WAD
	u, _ := UtilizationAndError(0, 100, 900_000_000_000_000_000)
	if u != fp.WAD {
		t.Fatalf("expected WAD util on zero supply with debt, got %d", u)
	}
}
