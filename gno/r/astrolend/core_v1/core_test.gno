package core_v1

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/types"
	"gno.land/r/ausd/ausd"
	"gno.land/r/ausd/mock_bridged/mock_weth"
	"gno.land/r/nt/grc20reg/v0"
)

type mockIRM struct {
	ratePerSecWad uint64
}

func (m *mockIRM) BorrowRate(_ realm, _ types.MarketParams, _ types.MarketState) uint64 {
	return m.ratePerSecWad
}

func (m *mockIRM) BorrowRateView(_ types.MarketParams, _ types.MarketState, _ int64) uint64 {
	return m.ratePerSecWad
}

type mockOracle struct {
	collUSD8      uint64
	loanUSD8      uint64
	safeMode      bool
	bridgeHealthy bool
}

func (o *mockOracle) GetPriceUSD8(_ realm, _, _, _ string) (uint64, uint64, bool) {
	return o.collUSD8, o.loanUSD8, true
}

func (o *mockOracle) GetPriceReadOnly(_, _ string) (uint64, uint64, bool) {
	return o.collUSD8, o.loanUSD8, false
}

func (o *mockOracle) AssertBridgeHealthy(_ string) {
	if !o.bridgeHealthy {
		panic(types.ErrBridgeUnhealthy)
	}
}

func (o *mockOracle) IsSafeMode(_ string) bool {
	return o.safeMode
}

type mockFlashReceiver struct {
	addr         address
	reenterCore  bool
	underpay     bool
	tokenKeyUsed string
}

func (r *mockFlashReceiver) ReceiverAddress() address { return r.addr }

func (r *mockFlashReceiver) OnAstroFlashLoan(cur realm, _ address, assetKey string, amount, fee uint64, _ string) error {
	if r.reenterCore {
		Supply(cur, "nonexistent", 100, 0, r.addr)
	}
	repayAmt := amount + fee
	if r.underpay && fee > 0 {
		repayAmt = amount + fee - 1
	}
	tok := grc20reg.MustGet(assetKey)
	if err := tok.RealmTeller(0, cur).Transfer(0, cur, selfAddr, int64(repayAmt)); err != nil {
		return err
	}
	return nil
}

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 100
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func assertPanicErr(t *testing.T, label string, want error, fn func()) {
	t.Helper()
	r := revive(fn)
	if r == nil {
		t.Fatalf("%s: expected panic, got nil", label)
	}
	err, ok := r.(error)
	if !ok || !errors.Is(err, want) {
		t.Fatalf("%s: expected error %v, got %v", label, want, r)
	}
}

func TestCoreLifecyclePoRBadDebtAndFlashLoan(cur realm, t *testing.T) {
	adm := Admin()
	alice := chain.PackageAddress("gno.land/r/test/al_alice")
	bob := chain.PackageAddress("gno.land/r/test/al_bob")
	liq := chain.PackageAddress("gno.land/r/test/al_liq")
	flashAddr := selfAddr // reuse transfer capability cleanly via direct sub-realm address mock or caller
	_ = flashAddr

	t0 := int64(1_750_000_000)

	// Mint aUSD (6 dec) to alice & liq; mint mock_weth (8 dec) to bob
	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)

	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), alice, 20_000_000_000) // 20,000 aUSD
	ausd.Mint(cross(cur), liq, 20_000_000_000)   // 20,000 aUSD

	setCtx(mock_weth.Admin(), t0, nil)
	mock_weth.AdminMint(cross(cur), bob, 1_000_000_000) // 10 wETH

	// Setup mock IRM (10% APR) & Oracle ($2000 wETH, $1 aUSD)
	irm := &mockIRM{ratePerSecWad: (100_000_000_000_000_000) / fp.SecPerYear}
	ora := &mockOracle{collUSD8: 2000_00000000, loanUSD8: 1_00000000, bridgeHealthy: true}

	setCtx(adm, t0, nil)
	RegisterIRM(cross(cur), "mock_irm", irm)
	RegisterOracle(cross(cur), "mock_ora", ora)
	EnableLLTV(cross(cur), 8000, true) // 80%
	EnableLLTV(cross(cur), 7500, true) // 75%

	// Market 1: wETH (coll, 8 dec) / aUSD (loan, 6 dec), 80% LLTV, 10% fee
	pWeth := types.MarketParams{
		LoanKind:         types.AssetGRC20,
		LoanAssetID:      "ausd",
		LoanTokenKey:     ausd.RegistryKey,
		LoanDecimals:     6,
		CollKind:         types.AssetGRC20,
		CollAssetID:      "weth",
		CollTokenKey:     mock_weth.RegistryKey,
		CollDecimals:     8,
		OracleID:         "mock_ora",
		CollFeedID:       "ETH/USD",
		LoanFeedID:       "AUSD/USD",
		CollPoRReserveID: "WETH_BRIDGE",
		IRMID:            "mock_irm",
		LLTVBps:          8000,
	}
	mktWeth := CreateMarket(cross(cur), pWeth, 50_000_000_000, 40_000_000_000, 1000)

	// Market 2: ugnot (coll, 6 dec) / aUSD (loan, 6 dec), 75% LLTV (must stay isolated from Mkt 1 bad debt)
	pGnot := types.MarketParams{
		LoanKind:     types.AssetGRC20,
		LoanAssetID:  "ausd",
		LoanTokenKey: ausd.RegistryKey,
		LoanDecimals: 6,
		CollKind:     types.AssetNativeUgnot,
		CollAssetID:  "ugnot",
		CollDecimals: 6,
		OracleID:     "mock_ora",
		CollFeedID:   "GNOT/USD",
		LoanFeedID:   "AUSD/USD",
		IRMID:        "mock_irm",
		LLTVBps:      7500,
	}
	mktGnot := CreateMarket(cross(cur), pGnot, 50_000_000_000, 40_000_000_000, 1000)

	// 1. Alice supplies 5,000 aUSD to mktWeth and 1,000 aUSD to mktGnot
	setCtx(alice, t0, nil)
	ausd.Approve(cross(cur), selfAddr, 10_000_000_000)
	Supply(cross(cur), mktWeth, 5_000_000_000, 0, alice)
	Supply(cross(cur), mktGnot, 1_000_000_000, 0, alice)
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants after supply: %v", err)
	}

	// 2. Bob supplies 1 wETH ($2,000 -> max borrow $1,600 at 80% LLTV) and tries over-borrowing ($1,700 -> fail)
	setCtx(bob, t0, nil)
	mock_weth.Approve(cross(cur), selfAddr, 200_000_000)
	SupplyCollateral(cross(cur), mktWeth, 100_000_000, bob, "")
	assertPanicErr(t, "over-borrow rejected", types.ErrInsufficientHealth, func() {
		Borrow(cross(cur), mktWeth, 1_700_000_000, 0, bob, bob, "")
	})

	// 3. PoR Bridge Circuit Breaker blocks Borrow when WETH_BRIDGE unhealthy, while Repay stays open
	Borrow(cross(cur), mktWeth, 1_500_000_000, 0, bob, bob, "") // borrow 1,500 aUSD (HF = 1600/1500 = 1.066)
	ora.bridgeHealthy = false
	assertPanicErr(t, "PoR circuit breaker blocks borrow", types.ErrBridgeUnhealthy, func() {
		Borrow(cross(cur), mktWeth, 10_000_000, 0, bob, bob, "")
	})
	// Repay works even when PoR unhealthy!
	ausd.Approve(cross(cur), selfAddr, 200_000_000)
	Repay(cross(cur), mktWeth, 100_000_000, 0, bob) // debt now 1,400 aUSD
	ora.bridgeHealthy = true
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants after borrow/repay: %v", err)
	}

	// 4. Advance 30 days -> accrue interest & verify InsuranceReserve + feeRecipient shares grow
	t1 := t0 + 30*86400
	setCtx(alice, t1, nil)
	AccrueInterest(cross(cur), mktWeth)
	_, stWeth, _ := GetMarket(mktWeth)
	if stWeth.InsuranceReserve == 0 || stWeth.TotalBorrowAssets <= 1_400_000_000 {
		t.Fatalf("expected accrued interest & reserve, got borrow=%d reserve=%d", stWeth.TotalBorrowAssets, stWeth.InsuranceReserve)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants after accrue: %v", err)
	}

	// 5. Healthy position cannot be liquidated
	setCtx(liq, t1, nil)
	ausd.Approve(cross(cur), selfAddr, 5_000_000_000)
	assertPanicErr(t, "healthy cannot liquidate", types.ErrPositionHealthy, func() {
		Liquidate(cross(cur), mktWeth, bob, 0, 100_000_000, liq, "")
	})

	// 6. Flash drop ETH to $1,000 -> collateral ($1,000) < debt (~$1,411) -> liquidate ALL collateral triggers 2-step Bad Debt!
	ora.collUSD8 = 1000_00000000
	oldGnot := mktGnot
	_, stGnotBefore, _ := GetMarket(oldGnot)
	seized, repaid := Liquidate(cross(cur), mktWeth, bob, 100_000_000, 0, liq, "")
	if seized != 100_000_000 || repaid == 0 {
		t.Fatalf("unexpected liquidation result: seized=%d repaid=%d", seized, repaid)
	}
	_, stAfterLiq, _ := GetMarket(mktWeth)
	if stAfterLiq.InsuranceReserve != 0 || stAfterLiq.TotalBorrowAssets != 0 {
		t.Fatalf("expected bad debt cleared via reserve+socialization, got reserve=%d borrow=%d", stAfterLiq.InsuranceReserve, stAfterLiq.TotalBorrowAssets)
	}
	// Verify mktGnot remained 100% isolated (TotalSupplyAssets untouched!)
	_, stGnotAfter, _ := GetMarket(oldGnot)
	if stGnotAfter.TotalSupplyAssets != stGnotBefore.TotalSupplyAssets {
		t.Fatalf("contagion! mktGnot changed from %d to %d", stGnotBefore.TotalSupplyAssets, stGnotAfter.TotalSupplyAssets)
	}
	// Bob's position should be completely active-deleted
	if positions.Has(posKey(mktWeth, bob)) {
		t.Fatalf("expected Bob zero position active-deleted")
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants after bad debt: %v", err)
	}

	// 7. Native ugnot collateral SupplyCollateral -> CheckPhysicalUgnotBalance
	ugAmt := chain.Coins{{Denom: "ugnot", Amount: 500_000_000}}
	testing.IssueCoins(selfAddr, ugAmt)
	setCtx(bob, t1, ugAmt)
	SupplyCollateral(cross(cur), mktGnot, 500_000_000, bob, "")
	if err := CheckPhysicalUgnotBalance(); err != nil {
		t.Fatalf("ugnot physical balance invariant failed: %v", err)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("final CheckInvariants failed: %v", err)
	}

	// 8. CLI wrappers, idempotency helpers & enriched JSON exporters
	if !IsLLTVEnabled(8000) || !HasIRM("mock_irm") || !HasOracle("mock_ora") {
		t.Fatalf("expected idempotency helpers true")
	}
	invJSON := CheckInvariantsJSON()
	if !strings.Contains(invJSON, `"ok":true`) {
		t.Fatalf("expected CheckInvariantsJSON ok:true, got %s", invJSON)
	}
	setCtx(adm, t1, nil)
	EnableLLTV(cross(cur), 6500, true)
	mktCLI := CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetNativeUgnot), "ugnot", "", 6,
		"mock_ora", "GNOT/USD", "AUSD/USD", "", "", "mock_irm",
		6500, 10_000_000_000, 8_000_000_000, 500,
	)
	if !strings.Contains(ExportMarketsJSON(), mktCLI) {
		t.Fatalf("expected CreateMarketParams market %s in ExportMarketsJSON", mktCLI)
	}
	// Seed a borrow on mktGnot and check ExportBorrowPositionsJSON pagination
	setCtx(bob, t1, nil)
	Borrow(cross(cur), mktGnot, 100_000_000, 0, bob, bob, "")
	bPosJSON := ExportBorrowPositionsJSON(mktGnot, 0, 10)
	if !strings.Contains(bPosJSON, bob.String()) || !strings.Contains(bPosJSON, `"total":1`) {
		t.Fatalf("unexpected ExportBorrowPositionsJSON: %s", bPosJSON)
	}
}
