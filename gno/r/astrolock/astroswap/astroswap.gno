// Package astroswap mirrors the live Onyx AstroSwap AMM DEX realm interface & behavior
// for local unit tests and staged Onyx deployment compilation.
package astroswap

import (
	"errors"
	"math/bits"
	"strconv"
	"strings"

	types "gno.land/p/astrolock/astrolock_types"
	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
	"gno.land/r/astrolock/astrolock"
	"gno.land/r/nt/grc20reg/v0"
)

const FeePrecision = uint64(1_000_000_000_000)

type Pool struct {
	Key            string
	Token0Key      string
	Token1Key      string
	Token0Symbol   string
	Token1Symbol   string
	Token0Decimals int
	Token1Decimals int
	FeeBps         int64
	Reserve0       int64
	Reserve1       int64
	TotalLiquidity int64
	AccFee0PerLiq  uint64
	AccFee1PerLiq  uint64
	TotalFees0     int64
	TotalFees1     int64
	SwapCount      uint64
}

type Position struct {
	ID        string
	PoolKey   string
	Liquidity int64
	FeeDebt0  uint64
	FeeDebt1  uint64
	Burned    bool
}

type astroSwapAdapter struct{}

var (
	vaultAddr  address
	lockerAddr address
	pkgPath    string
	nextPosID  uint64
	pools      avl.Tree
	positions  avl.Tree
	nftOwners  avl.Tree
	nftApprovs avl.Tree
)

func init(cur realm) {
	pkgPath = cur.PkgPath()
	vaultAddr = cur.Address()
	lockerAddr = astrolock.RealmAddress()
}

func AdapterHandle() types.PositionAdapter { return &astroSwapAdapter{} }
func VaultAddress() address                { return vaultAddr }

func Approve(cur realm, to address, tokenID string) {
	caller := cur.Previous().Address()
	owner, err := (&astroSwapAdapter{}).OwnerOf(tokenID)
	if err != nil || owner != caller {
		panic("not owner")
	}
	nftApprovs.Set(tokenID, to)
}

func AddLiquidity(cur realm, token0Key, token1Key string, feeBps int64, amount0, amount1, _, _ int64) string {
	caller := cur.Previous().Address()
	key := token0Key + ":" + token1Key + ":" + strconv.FormatInt(feeBps, 10)
	v := pools.Get(key)
	var p *Pool
	if v == nil {
		t0 := grc20reg.MustGet(token0Key)
		t1 := grc20reg.MustGet(token1Key)
		p = &Pool{
			Key:            key,
			Token0Key:      token0Key,
			Token1Key:      token1Key,
			Token0Symbol:   t0.GetSymbol(),
			Token1Symbol:   t1.GetSymbol(),
			Token0Decimals: t0.GetDecimals(),
			Token1Decimals: t1.GetDecimals(),
			FeeBps:         feeBps,
		}
		pools.Set(key, p)
	} else {
		p = v.(*Pool)
	}

	t0 := grc20reg.MustGet(p.Token0Key)
	t1 := grc20reg.MustGet(p.Token1Key)
	if err := t0.RealmTeller(0, cur).TransferFrom(0, cur, caller, vaultAddr, amount0); err != nil {
		panic(err.Error())
	}
	if err := t1.RealmTeller(0, cur).TransferFrom(0, cur, caller, vaultAddr, amount1); err != nil {
		panic(err.Error())
	}

	var liq int64
	if p.TotalLiquidity == 0 {
		liq = isqrtMul(amount0, amount1)
	} else {
		l0 := int64(mulDivU64(uint64(amount0), uint64(p.TotalLiquidity), uint64(p.Reserve0)))
		l1 := int64(mulDivU64(uint64(amount1), uint64(p.TotalLiquidity), uint64(p.Reserve1)))
		if l0 < l1 {
			liq = l0
		} else {
			liq = l1
		}
	}
	p.Reserve0 += amount0
	p.Reserve1 += amount1
	p.TotalLiquidity += liq

	nextPosID++
	tid := strconv.FormatUint(nextPosID, 10)
	nftOwners.Set(tid, caller)
	positions.Set(tid, &Position{
		ID:        tid,
		PoolKey:   key,
		Liquidity: liq,
		FeeDebt0:  p.AccFee0PerLiq,
		FeeDebt1:  p.AccFee1PerLiq,
	})
	return tid
}

func SwapExactIn(cur realm, poolKey string, zeroForOne bool, amountIn int64, minAmountOut int64) int64 {
	caller := cur.Previous().Address()
	p := pools.Get(poolKey).(*Pool)
	fee := int64(mulDivU64(uint64(amountIn), uint64(p.FeeBps), 10000))
	if fee == 0 && p.FeeBps > 0 {
		fee = 1
	}
	netIn := amountIn - fee
	t0 := grc20reg.MustGet(p.Token0Key)
	t1 := grc20reg.MustGet(p.Token1Key)

	var amountOut int64
	if zeroForOne {
		amountOut = int64(mulDivU64(uint64(p.Reserve1), uint64(netIn), uint64(p.Reserve0+netIn)))
		if amountOut < minAmountOut {
			panic("slippage")
		}
		if err := t0.RealmTeller(0, cur).TransferFrom(0, cur, caller, vaultAddr, amountIn); err != nil {
			panic(err.Error())
		}
		p.Reserve0 += netIn
		p.Reserve1 -= amountOut
		p.TotalFees0 += fee
		p.AccFee0PerLiq += mulDivU64(uint64(fee), FeePrecision, uint64(p.TotalLiquidity))
		if err := t1.RealmTeller(0, cur).Transfer(0, cur, caller, amountOut); err != nil {
			panic(err.Error())
		}
	} else {
		amountOut = int64(mulDivU64(uint64(p.Reserve0), uint64(netIn), uint64(p.Reserve1+netIn)))
		if amountOut < minAmountOut {
			panic("slippage")
		}
		if err := t1.RealmTeller(0, cur).TransferFrom(0, cur, caller, vaultAddr, amountIn); err != nil {
			panic(err.Error())
		}
		p.Reserve1 += netIn
		p.Reserve0 -= amountOut
		p.TotalFees1 += fee
		p.AccFee1PerLiq += mulDivU64(uint64(fee), FeePrecision, uint64(p.TotalLiquidity))
		if err := t0.RealmTeller(0, cur).Transfer(0, cur, caller, amountOut); err != nil {
			panic(err.Error())
		}
	}
	p.SwapCount++
	return amountOut
}

func (a *astroSwapAdapter) DEXName() string        { return "AstroSwap DEX (Mock)" }
func (a *astroSwapAdapter) CollectionPath() string { return pkgPath }
func (a *astroSwapAdapter) VaultAddress() address  { return vaultAddr }

func (a *astroSwapAdapter) OwnerOf(tokenID string) (address, error) {
	v := nftOwners.Get(tokenID)
	if v == nil {
		return "", errors.New("not found")
	}
	return v.(address), nil
}

func (a *astroSwapAdapter) TransferIn(cur realm, from address, tokenID string) error {
	_ = cur
	owner, err := a.OwnerOf(tokenID)
	if err != nil || owner != from {
		return errors.New("not owner")
	}
	av := nftApprovs.Get(tokenID)
	if av == nil || av.(address) != vaultAddr {
		return errors.New("not approved")
	}
	nftOwners.Set(tokenID, vaultAddr)
	nftApprovs.Remove(tokenID)
	return nil
}

func (a *astroSwapAdapter) TransferOut(cur realm, to address, tokenID string) error {
	_ = cur
	owner, err := a.OwnerOf(tokenID)
	if err != nil || owner != vaultAddr {
		return errors.New("not escrowed")
	}
	nftOwners.Set(tokenID, to)
	return nil
}

func (a *astroSwapAdapter) CollectFees(cur realm, tokenID string, recipient address) (string, error) {
	if cur.Previous().Address() != lockerAddr {
		return "", errors.New("unauthorized")
	}
	pos := positions.Get(tokenID).(*Position)
	p := pools.Get(pos.PoolKey).(*Pool)
	var u0, u1 int64
	if p.AccFee0PerLiq > pos.FeeDebt0 {
		u0 = int64(mulDivU64(uint64(pos.Liquidity), p.AccFee0PerLiq-pos.FeeDebt0, FeePrecision))
	}
	if p.AccFee1PerLiq > pos.FeeDebt1 {
		u1 = int64(mulDivU64(uint64(pos.Liquidity), p.AccFee1PerLiq-pos.FeeDebt1, FeePrecision))
	}
	pos.FeeDebt0 = p.AccFee0PerLiq
	pos.FeeDebt1 = p.AccFee1PerLiq
	if u0 > 0 {
		t0 := grc20reg.MustGet(p.Token0Key)
		if err := t0.RealmTeller(0, cur).Transfer(0, cur, recipient, u0); err != nil {
			return "", err
		}
	}
	if u1 > 0 {
		t1 := grc20reg.MustGet(p.Token1Key)
		if err := t1.RealmTeller(0, cur).Transfer(0, cur, recipient, u1); err != nil {
			return "", err
		}
	}
	return ufmt.Sprintf("%d %s + %d %s", u0, p.Token0Symbol, u1, p.Token1Symbol), nil
}

func (a *astroSwapAdapter) PositionInfo(tokenID string) types.PositionMeta {
	v := positions.Get(tokenID)
	if v == nil {
		return types.PositionMeta{DEXName: a.DEXName()}
	}
	pos := v.(*Position)
	p := pools.Get(pos.PoolKey).(*Pool)
	return types.PositionMeta{
		DEXName:   a.DEXName(),
		PoolName:  p.Token0Symbol + " / " + p.Token1Symbol,
		PoolKey:   p.Key,
		Token0:    p.Token0Symbol,
		Token1:    p.Token1Symbol,
		FeeTier:   "0.3%",
		Liquidity: strconv.FormatInt(pos.Liquidity, 10),
		Burned:    pos.Burned,
	}
}

func GetPoolsJSON() string {
	var b strings.Builder
	b.WriteString("[")
	first := true
	pools.Iterate("", "", func(_ string, val any) bool {
		p := val.(*Pool)
		if !first {
			b.WriteString(",")
		}
		first = false
		b.WriteString(ufmt.Sprintf(
			`{"key":"%s","token0Key":"%s","token1Key":"%s","token0Symbol":"%s","token1Symbol":"%s","feeBps":%d,"reserve0":"%d","reserve1":"%d","totalLiquidity":"%d","totalFees0":"%d","totalFees1":"%d","swapCount":%d}`,
			types.EscapeJSON(p.Key),
			types.EscapeJSON(p.Token0Key),
			types.EscapeJSON(p.Token1Key),
			types.EscapeJSON(p.Token0Symbol),
			types.EscapeJSON(p.Token1Symbol),
			p.FeeBps,
			p.Reserve0,
			p.Reserve1,
			p.TotalLiquidity,
			p.TotalFees0,
			p.TotalFees1,
			p.SwapCount,
		))
		return false
	})
	b.WriteString("]")
	return b.String()
}

func mulDivU64(a, b, d uint64) uint64 {
	hi, lo := bits.Mul64(a, b)
	q, _ := bits.Div64(hi, lo, d)
	return q
}

func isqrtMul(a, b int64) int64 {
	ua, ub := uint64(a), uint64(b)
	hi, lo := bits.Mul64(ua, ub)
	if hi == 0 {
		return int64(isqrt64(lo))
	}
	return int64(isqrt64(ua) * isqrt64(ub))
}

func isqrt64(n uint64) uint64 {
	if n < 2 {
		return n
	}
	x := n
	y := (x + 1) >> 1
	for y < x {
		x = y
		y = (x + n/x) >> 1
	}
	return x
}
