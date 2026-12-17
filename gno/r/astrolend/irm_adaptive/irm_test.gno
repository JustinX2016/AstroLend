package irm_adaptive

import (
	"chain"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrolend/core_v1"
)

func setCtx(caller address, ts int64) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	testing.SetContext(ctx)
}

func TestAdaptiveIRMRegistrationAndAdaptation(cur realm, t *testing.T) {
	irmAdm := Admin()
	coreAdm := core_v1.Admin()
	irmAddr := Address()
	if !irmAddr.IsValid() || irmAddr != chain.PackageAddress("gno.land/r/astrolend/irm_adaptive") {
		t.Fatalf("unexpected irm Address(): %s", irmAddr)
	}
	t0 := int64(1_760_000_000)

	// Authorize irm_adaptive module in core_v1 and register it cleanly
	setCtx(coreAdm, t0)
	core_v1.AuthorizeModule(cross(cur), irmAddr, true)
	setCtx(irmAdm, t0)
	SetCoreAddress(cross(cur), coreAdm) // allow test caller + core
	RegisterInCore(cross(cur), "adaptive_v1")

	m := types.MarketParams{ID: types.MarketID("test_mkt")}
	sHigh := types.MarketState{
		TotalSupplyAssets: 1_000_000,
		TotalBorrowAssets: 1_000_000,
		LastUpdate:        t0,
	}

	setCtx(coreAdm, t0+7*86400)
	h := IRMHandle()
	r1 := h.BorrowRate(cross(cur), m, sHigh)
	end1 := RateAtTarget("test_mkt")
	if end1 <= params.InitRateAtTarget || r1 <= end1 {
		t.Fatalf("expected rate rise at 100%% util: r1=%d end1=%d", r1, end1)
	}

	sZero := types.MarketState{
		TotalSupplyAssets: 1_000_000,
		TotalBorrowAssets: 0,
		LastUpdate:        t0 + 7*86400,
	}
	setCtx(coreAdm, t0+14*86400)
	_ = h.BorrowRate(cross(cur), m, sZero)
	end2 := RateAtTarget("test_mkt")
	if end2 >= end1 {
		t.Fatalf("expected rate decay at 0%% util: end1=%d end2=%d", end1, end2)
	}

	// GOV-H4: once a market has adapted, instant SetCoreAddress / SetParams MUST reject (timelock required)
	setCtx(irmAdm, t0+14*86400)
	if rImm := revive(func() {
		SetCoreAddress(cross(cur), core_v1.Address())
	}); rImm == nil {
		t.Fatal("expected direct SetCoreAddress after adaptation to panic ErrTimelockNotElapsed")
	}
	ProposeCoreAddress(cross(cur), core_v1.Address())
	if rEarly := revive(func() {
		AcceptCoreAddress(cross(cur))
	}); rEarly == nil {
		t.Fatal("expected early AcceptCoreAddress to panic ErrTimelockNotElapsed")
	}
	setCtx(irmAdm, t0+15*86400)
	AcceptCoreAddress(cross(cur))
}
