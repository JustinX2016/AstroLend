package mathfuzz

import (
	"math"
	"math/big"
	"testing"
)

func TestWExpReferenceParity(t *testing.T) {
	// Cross-check exact Gno test vectors against IEEE-754 float64 math.Exp
	for _, xFloat := range []float64{-20, -5, -1, -0.6931471805599453, -0.01, 0, 0.01, 0.5, 0.6931471805599453, 1, 5, 10, 25} {
		neg := xFloat < 0
		magFloat := math.Abs(xFloat)
		// Construct WAD-scaled mag via big.Float
		bf := new(big.Float).Mul(big.NewFloat(magFloat), big.NewFloat(1e18))
		bi, _ := bf.Int(nil)
		var u U128
		words := bi.Bits()
		if len(words) > 0 {
			u.Lo = uint64(words[0])
		}
		if len(words) > 1 {
			u.Hi = uint64(words[1])
		}
		got, ok := WExp(I128{Neg: neg, Mag: u})
		if !ok {
			t.Fatalf("WExp(%v) unexpected overflow", xFloat)
		}
		gotBig := new(big.Int).SetUint64(got.Hi)
		gotBig.Lsh(gotBig, 64)
		gotBig.Add(gotBig, new(big.Int).SetUint64(got.Lo))
		gotF, _ := new(big.Float).Quo(new(big.Float).SetInt(gotBig), big.NewFloat(1e18)).Float64()
		want := math.Exp(xFloat)
		relErr := math.Abs(gotF-want) / want
		absWeiErr := math.Abs(gotF-want) * 1e18
		if relErr > 1e-13 && absWeiErr > 50 {
			t.Fatalf("x=%v got=%v want=%v relErr=%e absWei=%.2f", xFloat, gotF, want, relErr, absWeiErr)
		}
	}
}

func FuzzWExpAccuracy(f *testing.F) {
	f.Add(int64(0))
	f.Add(int64(1_000_000_000_000_000_000))
	f.Add(int64(-1_000_000_000_000_000_000))
	f.Add(int64(693_147_180_559_945_309))
	f.Add(int64(-9_000_000_000_000_000_000))

	f.Fuzz(func(t *testing.T, xScaled int64) {
		// Restrict to [-35, +35] WAD (|x| <= 35 * 1e18 fits comfortably in float64 precision range)
		// Scale input int64 by 4x to span up to ~36 WAD
		xFloat := (float64(xScaled) * 3.5) / 1e18
		if math.IsNaN(xFloat) || math.IsInf(xFloat, 0) || xFloat < -35 || xFloat > 35 {
			return
		}
		neg := xFloat < 0
		bf := new(big.Float).SetPrec(128).Mul(big.NewFloat(math.Abs(xFloat)), big.NewFloat(1e18))
		bi, _ := bf.Int(nil)
		b := bi.Bytes()
		if len(b) > 16 {
			return
		}
		var hi, lo uint64
		var padded [16]byte
		copy(padded[16-len(b):], b)
		for i := 0; i < 8; i++ {
			hi = (hi << 8) | uint64(padded[i])
			lo = (lo << 8) | uint64(padded[8+i])
		}
		got, ok := WExp(I128{Neg: neg, Mag: U128{Hi: hi, Lo: lo}})
		if !ok {
			t.Fatalf("unexpected overflow at x=%v", xFloat)
		}
		gotBig := new(big.Int).SetUint64(got.Hi)
		gotBig.Lsh(gotBig, 64)
		gotBig.Add(gotBig, new(big.Int).SetUint64(got.Lo))
		gotF, _ := new(big.Float).SetPrec(128).Quo(new(big.Float).SetInt(gotBig), big.NewFloat(1e18)).Float64()
		want := math.Exp(xFloat)
		if want > 1e-10 {
			relErr := math.Abs(gotF-want) / want
			absWeiErr := math.Abs(gotF-want) * 1e18
			if relErr > 1e-12 && absWeiErr > 50 {
				t.Fatalf("x=%v got=%v want=%v relErr=%e absWei=%.2f", xFloat, gotF, want, relErr, absWeiErr)
			}
		}
	})
}

func FuzzAdaptiveIRMConservation(f *testing.F) {
	f.Add(uint64(40_000_000), uint64(1_000_000_000), uint64(900_000_000), uint64(86400))
	f.Add(uint64(100), uint64(500_000_000_000), uint64(500_000_000_000), uint64(365*86400))
	p := DefaultAdaptiveIRMParams()

	f.Fuzz(func(t *testing.T, rStart, sup, bor, dt uint64) {
		sup = sup%1_000_000_000_000_000 + 1
		bor = bor % (sup + 1)
		dt = dt % (10 * SecPerYear)

		avg, endT := ComputeAdaptiveRate(p, rStart, sup, bor, dt)
		if endT < p.MinRateAtTarget || endT > p.MaxRateAtTarget {
			t.Fatalf("rateAtTarget out of bounds: %d", endT)
		}
		if avg < p.MinRateAtTarget/4 || avg > p.MaxRateAtTarget*4 {
			t.Fatalf("avgBorrowRate out of curve bounds: %d", avg)
		}
	})
}

func FuzzVirtualSharesInflation(f *testing.F) {
	f.Add(uint64(1), uint64(1_000_000_000), uint64(5_000_000_000))
	f.Add(uint64(123_456), uint64(0), uint64(999_999_999))

	f.Fuzz(func(t *testing.T, initDep, donation, victimDep uint64) {
		initDep = (initDep % 1_000_000_000) + 1
		donation = donation % 1_000_000_000_000
		victimDep = (victimDep % 1_000_000_000_000) + 1_000_000

		s1, ok1 := ToSharesDown(initDep, 0, 0)
		if !ok1 || s1 == 0 {
			return
		}
		totA := initDep + donation
		totS := s1
		vs, ok2 := ToSharesDown(victimDep, totA, totS)
		if !ok2 || vs == 0 {
			return
		}
		out, ok3 := ToAssetsDown(vs, totA+victimDep, totS+vs)
		if !ok3 {
			t.Fatal("ToAssetsDown failed")
		}
		if out > victimDep {
			t.Fatalf("free arbitrage out=%d > dep=%d", out, victimDep)
		}
	})
}

func FuzzLiquidationLIFAndBadDebt(f *testing.F) {
	f.Add(uint64(4000))
	f.Add(uint64(7500))
	f.Add(uint64(8200))
	f.Add(uint64(9500))

	f.Fuzz(func(t *testing.T, lltvBps uint64) {
		lltv := (lltvBps % MaxLLTVBps) + 1
		lif := LiquidationIncentiveWad(lltv)
		if lif < WAD || lif > MaxLifWad {
			t.Fatalf("LIF(%d) = %d out of [WAD, 1.15*WAD]", lltv, lif)
		}
		// Higher LLTV must produce monotonically non-increasing LIF
		if lltv < MaxLLTVBps {
			lifHigher := LiquidationIncentiveWad(lltv + 1)
			if lifHigher > lif {
				t.Fatalf("LIF not monotone decreasing: lltv=%d (%d) -> +1 (%d)", lltv, lif, lifHigher)
			}
		}
	})
}
