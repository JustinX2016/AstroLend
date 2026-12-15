// Package mathfuzz provides Go stdlib 128-bit/192-bit parity implementations of
// gno.land/p/astrolend/fp and gno.land/p/astrolend/math for property and fuzz testing.
package mathfuzz

import "math/bits"

const (
	WAD                   uint64 = 1_000_000_000_000_000_000
	PriceScale            uint64 = 100_000_000
	BpsScale              uint64 = 10_000
	SecPerYear            uint64 = 31_536_000
	VirtualShares         uint64 = 1_000_000
	VirtualAssets         uint64 = 1_000_000
	MaxUint64             uint64 = ^uint64(0)
	MaxPow10Exp           uint8  = 19
	MaxLLTVBps            uint64 = 9_500
	MaxLifWad             uint64 = 1_150_000_000_000_000_000
	LiquidationProtocolBp uint64 = 2_000

	ln2WadHi uint64 = 693_147_180_559_945_309
	ln2LoE9  uint64 = 417_232_121
)

type U128 struct {
	Hi, Lo uint64
}

func (x U128) IsZero() bool { return x.Hi == 0 && x.Lo == 0 }

func (x U128) Cmp(y U128) int {
	if x.Hi < y.Hi {
		return -1
	}
	if x.Hi > y.Hi {
		return 1
	}
	if x.Lo < y.Lo {
		return -1
	}
	if x.Lo > y.Lo {
		return 1
	}
	return 0
}

func (x U128) Add(y U128) (U128, bool) {
	lo, c := bits.Add64(x.Lo, y.Lo, 0)
	hi, c2 := bits.Add64(x.Hi, y.Hi, c)
	return U128{Hi: hi, Lo: lo}, c2 != 0
}

func (x U128) Div64(d uint64) (U128, uint64) {
	qHi, rHi := bits.Div64(0, x.Hi, d)
	qLo, rLo := bits.Div64(rHi, x.Lo, d)
	return U128{Hi: qHi, Lo: qLo}, rLo
}

type I128 struct {
	Neg bool
	Mag U128
}

func Mul64(a, b uint64) U128 {
	hi, lo := bits.Mul64(a, b)
	return U128{Hi: hi, Lo: lo}
}

func wexpMinNegMag() U128 { return Mul64(414_465_317, 100_000_000_000) }
func wexpMaxPosMag() U128 { return Mul64(472_760_000, 100_000_000_000) }

func MulDivDown(a, b, d uint64) (uint64, bool) {
	if d == 0 {
		return 0, false
	}
	if a == 0 || b == 0 {
		return 0, true
	}
	hi, lo := bits.Mul64(a, b)
	if hi >= d {
		return 0, false
	}
	q, _ := bits.Div64(hi, lo, d)
	return q, true
}

func MulDivUp(a, b, d uint64) (uint64, bool) {
	if d == 0 {
		return 0, false
	}
	if a == 0 || b == 0 {
		return 0, true
	}
	hi, lo := bits.Mul64(a, b)
	if hi >= d {
		return 0, false
	}
	q, r := bits.Div64(hi, lo, d)
	if r > 0 {
		if q == MaxUint64 {
			return 0, false
		}
		q++
	}
	return q, true
}

func WMulDown(a, b uint64) (uint64, bool) { return MulDivDown(a, b, WAD) }
func WDivDown(a, b uint64) (uint64, bool) { return MulDivDown(a, WAD, b) }

func mulU128x64(x U128, m uint64) (w2, w1, w0 uint64) {
	p0Hi, lo := bits.Mul64(x.Lo, m)
	p1Hi, p1Lo := bits.Mul64(x.Hi, m)
	mid, c := bits.Add64(p1Lo, p0Hi, 0)
	top, _ := bits.Add64(p1Hi, 0, c)
	return top, mid, lo
}

func div192x64(w2, w1, w0, d uint64) (U128, uint64, bool) {
	if d == 0 || w2 >= d {
		return U128{}, 0, false
	}
	qHi, r1 := bits.Div64(w2, w1, d)
	qLo, r0 := bits.Div64(r1, w0, d)
	return U128{Hi: qHi, Lo: qLo}, r0, true
}

func MulDivU128x64ToU64Floor(x U128, mul, div uint64) (uint64, bool) {
	if div == 0 {
		return 0, false
	}
	if x.IsZero() || mul == 0 {
		return 0, true
	}
	w2, w1, w0 := mulU128x64(x, mul)
	q, _, ok := div192x64(w2, w1, w0, div)
	if !ok || q.Hi != 0 {
		return 0, false
	}
	return q.Lo, true
}

func ShlU128(x U128, s uint) (U128, bool) {
	if x.IsZero() || s == 0 {
		return x, true
	}
	if s >= 128 {
		return U128{}, false
	}
	if s >= 64 {
		shift := s - 64
		if x.Hi != 0 || (shift > 0 && (x.Lo>>(64-shift)) != 0) {
			return U128{}, false
		}
		return U128{Hi: x.Lo << shift, Lo: 0}, true
	}
	if (x.Hi >> (64 - s)) != 0 {
		return U128{}, false
	}
	return U128{Hi: (x.Hi << s) | (x.Lo >> (64 - s)), Lo: x.Lo << s}, true
}

func ShrU128(x U128, s uint) U128 {
	if x.IsZero() || s == 0 {
		return x
	}
	if s >= 128 {
		return U128{}
	}
	if s >= 64 {
		return U128{Lo: x.Hi >> (s - 64)}
	}
	return U128{Hi: x.Hi >> s, Lo: (x.Lo >> s) | (x.Hi << (64 - s))}
}

func taylorExp0ToLn2(r uint64) uint64 {
	if r == 0 {
		return WAD
	}
	term := WAD
	for k := uint64(14); k >= 1; k-- {
		prod, _ := MulDivDown(r, term, k*WAD)
		term = WAD + prod
	}
	return term
}

func WExp(x I128) (U128, bool) {
	if x.Mag.IsZero() {
		return U128{Lo: WAD}, true
	}
	if x.Neg {
		if x.Mag.Cmp(wexpMinNegMag()) >= 0 {
			return U128{}, true
		}
		qAbsU128, rem := x.Mag.Div64(ln2WadHi)
		qAbs := qAbsU128.Lo
		var q int64
		var r uint64
		if rem == 0 {
			q = -int64(qAbs)
		} else {
			q = -int64(qAbs) - 1
			r = ln2WadHi - rem
		}
		cwAdj := (uint64(-q)*ln2LoE9 + 500_000_000) / 1_000_000_000
		r += cwAdj
		if r >= ln2WadHi {
			r -= ln2WadHi
			q++
		}
		p := taylorExp0ToLn2(r)
		if q >= 0 {
			return ShlU128(U128{Lo: p}, uint(q))
		}
		return ShrU128(U128{Lo: p}, uint(-q)), true
	}
	if x.Mag.Cmp(wexpMaxPosMag()) >= 0 {
		return U128{}, false
	}
	qU128, r := x.Mag.Div64(ln2WadHi)
	q := int64(qU128.Lo)
	cwAdj := (uint64(q)*ln2LoE9 + 500_000_000) / 1_000_000_000
	if r >= cwAdj {
		r -= cwAdj
	} else {
		q--
		r = r + ln2WadHi - cwAdj
	}
	p := taylorExp0ToLn2(r)
	if q >= 0 {
		return ShlU128(U128{Lo: p}, uint(q))
	}
	return ShrU128(U128{Lo: p}, uint(-q)), true
}

func ToSharesDown(assets, totA, totS uint64) (uint64, bool) {
	return MulDivDown(assets, totS+VirtualShares, totA+VirtualAssets)
}
func ToSharesUp(assets, totA, totS uint64) (uint64, bool) {
	return MulDivUp(assets, totS+VirtualShares, totA+VirtualAssets)
}
func ToAssetsDown(shares, totA, totS uint64) (uint64, bool) {
	return MulDivDown(shares, totA+VirtualAssets, totS+VirtualShares)
}
func ToAssetsUp(shares, totA, totS uint64) (uint64, bool) {
	return MulDivUp(shares, totA+VirtualAssets, totS+VirtualShares)
}

func LiquidationIncentiveWad(lltvBps uint64) uint64 {
	if lltvBps >= MaxLLTVBps {
		lltvBps = MaxLLTVBps
	}
	denom := uint64(1_000_000) - 30*(BpsScale-lltvBps)
	lif, ok := MulDivDown(WAD, 1_000_000, denom)
	if !ok || lif > MaxLifWad {
		return MaxLifWad
	}
	if lif < WAD {
		return WAD
	}
	return lif
}

type AdaptiveIRMParams struct {
	TargetUtilWad    uint64
	CurveSteepness   uint64
	AdjustSpeedWad   uint64
	InitRateAtTarget uint64
	MinRateAtTarget  uint64
	MaxRateAtTarget  uint64
}

func DefaultAdaptiveIRMParams() AdaptiveIRMParams {
	return AdaptiveIRMParams{
		TargetUtilWad:    900_000_000_000_000_000,
		CurveSteepness:   4 * WAD,
		AdjustSpeedWad:   1_585_489_599_188,
		InitRateAtTarget: 40_000_000_000_000_000 / SecPerYear,
		MinRateAtTarget:  1_000_000_000_000_000 / SecPerYear,
		MaxRateAtTarget:  (2 * WAD) / SecPerYear,
	}
}

func ComputeAdaptiveRate(p AdaptiveIRMParams, rateAtTargetStart, totalSupply, totalBorrow, dt uint64) (uint64, uint64) {
	if rateAtTargetStart == 0 {
		rateAtTargetStart = p.InitRateAtTarget
	}
	rStart := rateAtTargetStart
	if rStart < p.MinRateAtTarget {
		rStart = p.MinRateAtTarget
	}
	if rStart > p.MaxRateAtTarget {
		rStart = p.MaxRateAtTarget
	}
	var u uint64
	if totalSupply > 0 && totalBorrow > 0 {
		if totalBorrow >= totalSupply {
			u = WAD
		} else {
			u, _ = WDivDown(totalBorrow, totalSupply)
			if u > WAD {
				u = WAD
			}
		}
	}
	var errI I128
	if u >= p.TargetUtilWad {
		e, _ := WDivDown(u-p.TargetUtilWad, WAD-p.TargetUtilWad)
		if e > WAD {
			e = WAD
		}
		errI = I128{Neg: false, Mag: U128{Lo: e}}
	} else {
		e, _ := WDivDown(p.TargetUtilWad-u, p.TargetUtilWad)
		if e > WAD {
			e = WAD
		}
		errI = I128{Neg: true, Mag: U128{Lo: e}}
	}

	rEnd := rStart
	if dt > 0 && !errI.Mag.IsZero() {
		stepMag, ok := MulDivDown(errI.Mag.Lo, p.AdjustSpeedWad, WAD)
		if !ok {
			if errI.Neg {
				rEnd = p.MinRateAtTarget
			} else {
				rEnd = p.MaxRateAtTarget
			}
		} else {
			xProd := Mul64(stepMag, dt)
			if xProd.Cmp(Mul64(45, WAD)) > 0 {
				if errI.Neg {
					rEnd = p.MinRateAtTarget
				} else {
					rEnd = p.MaxRateAtTarget
				}
			} else {
				expFactor, expOk := WExp(I128{Neg: errI.Neg, Mag: xProd})
				if !expOk {
					rEnd = p.MaxRateAtTarget
				} else if rawEnd, mulOk := MulDivU128x64ToU64Floor(expFactor, rStart, WAD); !mulOk {
					rEnd = p.MaxRateAtTarget
				} else {
					rEnd = rawEnd
					if rEnd < p.MinRateAtTarget {
						rEnd = p.MinRateAtTarget
					}
					if rEnd > p.MaxRateAtTarget {
						rEnd = p.MaxRateAtTarget
					}
				}
			}
		}
	}
	avgTarget := (rStart + rEnd) / 2
	var g uint64 = WAD
	if !errI.Mag.IsZero() {
		if !errI.Neg {
			d, _ := WMulDown(p.CurveSteepness-WAD, errI.Mag.Lo)
			g = WAD + d
		} else {
			invC, _ := WDivDown(WAD, p.CurveSteepness)
			sub, _ := WMulDown(WAD-invC, errI.Mag.Lo)
			if sub >= WAD {
				g = invC
			} else {
				g = WAD - sub
				if g < invC {
					g = invC
				}
			}
		}
	}
	avgBorrow, ok := WMulDown(avgTarget, g)
	if !ok {
		avgBorrow = p.MaxRateAtTarget * 4
	}
	return avgBorrow, rEnd
}
