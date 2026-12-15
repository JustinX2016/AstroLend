package fp

import (
	"testing"

	"gno.land/p/astrooracle/types_v2"
)

func absDiffU64(a, b uint64) uint64 {
	if a >= b {
		return a - b
	}
	return b - a
}

func TestMulDivRounding(t *testing.T) {
	qDown, ok := MulDivDown(10, 3, 4)
	if !ok || qDown != 7 {
		t.Fatalf("MulDivDown = (%d, %v), want (7, true)", qDown, ok)
	}
	qUp, ok := MulDivUp(10, 3, 4)
	if !ok || qUp != 8 {
		t.Fatalf("MulDivUp = (%d, %v), want (8, true)", qUp, ok)
	}
	qExact, ok := MulDivUp(12, 3, 4)
	if !ok || qExact != 9 {
		t.Fatalf("MulDivUp exact = (%d, %v), want (9, true)", qExact, ok)
	}
	if _, ok := MulDivDown(1, 1, 0); ok {
		t.Fatal("expected division by zero failure")
	}
	// 128-bit intermediate larger than uint64
	qBig, ok := MulDivDown(1_000_000_000_000, 1_000_000_000_000, 1_000_000_000)
	if !ok || qBig != 1_000_000_000_000_000 {
		t.Fatalf("MulDivDown big = (%d, %v)", qBig, ok)
	}
}

func TestWExpKnownValues(t *testing.T) {
	// exp(0) = 1.0
	e0, ok := WExp(types_v2.I128Zero())
	if !ok || e0.Hi != 0 || e0.Lo != WAD {
		t.Fatalf("exp(0) = %v, want %d", e0, WAD)
	}

	// exp(1) = 2.718281828459045235...
	e1, ok := WExp(types_v2.I128FromUint64(WAD))
	if !ok || e1.Hi != 0 {
		t.Fatalf("exp(1) failed: %v, %v", e1, ok)
	}
	wantE1 := uint64(2_718_281_828_459_045_235)
	if diff := absDiffU64(e1.Lo, wantE1); diff > 100 {
		t.Fatalf("exp(1) = %d, want %d (diff %d)", e1.Lo, wantE1, diff)
	}

	// exp(-1) = 0.367879441171442321...
	em1, ok := WExp(types_v2.I128FromU128(U128From64(WAD), true))
	if !ok || em1.Hi != 0 {
		t.Fatalf("exp(-1) failed: %v, %v", em1, ok)
	}
	wantEm1 := uint64(367_879_441_171_442_321)
	if diff := absDiffU64(em1.Lo, wantEm1); diff > 100 {
		t.Fatalf("exp(-1) = %d, want %d (diff %d)", em1.Lo, wantEm1, diff)
	}

	// exp(ln2) ~ 2 * WAD
	eLn2, ok := WExp(types_v2.I128FromUint64(ln2WadHi))
	if !ok || absDiffU64(eLn2.Lo, 2*WAD) > 100 {
		t.Fatalf("exp(ln2) = %d, want %d", eLn2.Lo, 2*WAD)
	}

	// exp(-ln2) ~ 0.5 * WAD
	eNegLn2, ok := WExp(types_v2.I128FromU128(U128From64(ln2WadHi), true))
	if !ok || absDiffU64(eNegLn2.Lo, WAD/2) > 100 {
		t.Fatalf("exp(-ln2) = %d, want %d", eNegLn2.Lo, WAD/2)
	}

	// exp(10) = 22026.465794806716516957... -> 22026.465794806716516957 * 1e18 = 1194 * 2^64 + 1053370797511821917
	e10, ok := WExp(types_v2.I128FromUint64(10 * WAD))
	if !ok || e10.Hi != 1194 {
		t.Fatalf("exp(10) failed: hi=%d lo=%d ok=%v", e10.Hi, e10.Lo, ok)
	}
	wantE10Lo := uint64(1_053_370_797_511_821_917)
	if diff := absDiffU64(e10.Lo, wantE10Lo); diff > 100_000_000 {
		t.Fatalf("exp(10) lo = %d, want %d (diff %d)", e10.Lo, wantE10Lo, diff)
	}

	// Underflow clamp
	eTiny, ok := WExp(types_v2.I128FromU128(wexpMinNegMag(), true))
	if !ok || !eTiny.IsZero() {
		t.Fatalf("expected 0 underflow clamp, got %v, %v", eTiny, ok)
	}
}

func TestWCompound(t *testing.T) {
	// 10% APR for 1 year => exp(0.1) - 1 = 0.105170918075647624...
	ratePerSec := (WAD / 10) / SecPerYear
	c, ok := WCompound(ratePerSec, SecPerYear)
	if !ok {
		t.Fatal("WCompound failed")
	}
	want := uint64(105_170_918_075_647_624)
	if diff := absDiffU64(c, want); diff > 1_000_000_000_000 {
		t.Fatalf("WCompound = %d, want ~%d (diff %d)", c, want, diff)
	}

	// 800% APR for 1 year => exp(8) - 1 ~ 2979.958 WAD (overflows uint64, must succeed in WCompoundU128)
	rateHigh := (8 * WAD) / SecPerYear
	if _, ok := WCompound(rateHigh, SecPerYear); ok {
		t.Fatal("expected WCompound uint64 narrowing overflow for 800% APR / 1y")
	}
	cHigh, ok := WCompoundU128(rateHigh, SecPerYear)
	if !ok || cHigh.Hi == 0 {
		t.Fatalf("expected WCompoundU128 success for 800%% APR / 1y, got %v, ok=%v", cHigh, ok)
	}
}
