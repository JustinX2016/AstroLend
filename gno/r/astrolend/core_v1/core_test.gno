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

type mockAtomicLoopReceiver struct {
	addr         address
	marketID     string
	attackSupply bool
}

func (r *mockAtomicLoopReceiver) ReceiverAddress() address { return r.addr }

func (r *mockAtomicLoopReceiver) OnAstroFlashLoan(cur realm, initiator address, assetKey string, amount, fee uint64, _ string) error {
	if r.attackSupply {
		// Return nil without repaying -> FlashLoan's postBal < reqPost check MUST panic ErrInvalidFlashLoan!
		return nil
	}
	// Atomic loop: use flash-borrowed cash + own equity collateral to Borrow(receiver=coreAddr)
	Borrow(cur, r.marketID, amount+fee, 0, initiator, selfAddr, "")
	return nil
}

func TestP0_LiquidateSeizeClampPhantomDebtUgnotAndFlashLoop(cur realm, t *testing.T) {
	// Replenish Test 1's escrowed 500 GNOT in fresh per-test bank store so CheckInvariants() matches Test 1's realm state
	testing.IssueCoins(selfAddr, chain.Coins{{Denom: "ugnot", Amount: 500_000_000}})
	adm := Admin()
	t2 := int64(1_755_000_000)
	lender := chain.PackageAddress("gno.land/r/test/p0_lender")
	borrower := chain.PackageAddress("gno.land/r/test/p0_borrower")
	liq := chain.PackageAddress("gno.land/r/test/p0_liq")
	loopUser := chain.PackageAddress("gno.land/r/test/p0_loopuser")

	setCtx(adm, t2, nil)
	ausd.Mint(cross(cur), lender, 50_000_000_000)
	ausd.Mint(cross(cur), liq, 20_000_000_000)
	setCtx(mock_weth.Admin(), t2, nil)
	mock_weth.AdminMint(cross(cur), borrower, 1_000_000_000) // 10 wETH
	mock_weth.AdminMint(cross(cur), loopUser, 1_000_000_000) // 10 wETH

	// Use fresh oracle & irm keys (P1-6: duplicate registration rejected)
	ora := &mockOracle{collUSD8: 2000_00000000, loanUSD8: 1_00000000, bridgeHealthy: true}
	irm := &mockIRM{ratePerSecWad: (100_000_000_000_000_000) / fp.SecPerYear}
	setCtx(adm, t2, nil)
	assertPanicErr(t, "duplicate IRM rejected", types.ErrInvalidConfig, func() {
		RegisterIRM(cross(cur), "mock_irm", irm)
	})
	RegisterIRM(cross(cur), "p0_irm", irm)
	RegisterOracle(cross(cur), "p0_ora", ora)
	EnableLLTV(cross(cur), 7000, true)

	mkt := CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetGRC20), "weth", mock_weth.RegistryKey, 8,
		"p0_ora", "ETH/USD", "AUSD/USD", "", "", "p0_irm",
		7000, 100_000_000_000, 80_000_000_000, 1000,
	)

	// Lender supplies 10,000 aUSD
	setCtx(lender, t2, nil)
	ausd.Approve(cross(cur), selfAddr, 20_000_000_000)
	Supply(cross(cur), mkt, 10_000_000_000, 0, lender)

	// Borrower deposits 1 wETH ($2000), borrows 1,350 aUSD (70% LLTV => max $1400)
	setCtx(borrower, t2, nil)
	mock_weth.Approve(cross(cur), selfAddr, 200_000_000)
	SupplyCollateral(cross(cur), mkt, 100_000_000, borrower, "")
	Borrow(cross(cur), mkt, 1_350_000_000, 0, borrower, borrower, "")

	// Drop ETH to $1,900 -> HF < 1.0 (max $1330 < debt $1350), equity ~$550 remains!
	// Liquidator tries passing huge seizedAssets = 100_000_000 (entire 1 wETH).
	// [P0-1]: seize MUST clamp down proportionally (~0.78 wETH), NOT steal 1.00 wETH!
	ora.collUSD8 = 1900_00000000
	setCtx(liq, t2, nil)
	ausd.Approve(cross(cur), selfAddr, 5_000_000_000)
	seized, repaid := Liquidate(cross(cur), mkt, borrower, 100_000_000, 0, liq, "")
	if seized >= 100_000_000 {
		t.Fatalf("P0-1 regression: over-seized all collateral (%d) when capping debt (%d)", seized, repaid)
	}
	if _, stAfter, _ := GetMarket(mkt); stAfter.TotalBorrowShares != 0 || stAfter.TotalBorrowAssets != 0 {
		t.Fatalf("P0-3 regression: phantom borrow left after full liquidate shares=%d assets=%d", stAfter.TotalBorrowShares, stAfter.TotalBorrowAssets)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants after P0-1/P0-3: %v", err)
	}

	// [P0-3] 100% Utilization + Fee Reserve Accrual -> CheckInvariants() MUST hold!
	setCtx(adm, t2, nil)
	mkt100 := CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetNativeUgnot), "ugnot", "", 6,
		"p0_ora", "GNOT/USD", "AUSD/USD", "", "", "p0_irm",
		7000, 10_000_000_000, 10_000_000_000, 2000,
	)
	setCtx(lender, t2, nil)
	Supply(cross(cur), mkt100, 1_000_000_000, 0, lender) // 1,000 aUSD supply
	// Deposit 10 GNOT with OVERPAY (12 GNOT) to test [P0-5] automatic excess refund!
	overpayCoins := chain.Coins{{Denom: "ugnot", Amount: 12_000_000}}
	testing.IssueCoins(selfAddr, overpayCoins) // simulate chain runtime delivering coins to realm
	setCtx(borrower, t2, overpayCoins)
	SupplyCollateral(cross(cur), mkt100, 10_000_000, borrower, "")
	if err := CheckPhysicalUgnotBalance(); err != nil {
		t.Fatalf("P0-5 physical ugnot check failed: %v", err)
	}
	setCtx(borrower, t2, nil)
	Borrow(cross(cur), mkt100, 1_000_000_000, 0, borrower, borrower, "") // 100% utilization!
	setCtx(lender, t2+30*86400, nil)
	AccrueInterest(cross(cur), mkt100)
	if err := CheckInvariants(); err != nil {
		t.Fatalf("P0-3 100%% util invariant failed: %v", err)
	}
	// Exact full debt repayment via shares zeroes borrow assets cleanly
	posB100 := GetPosition(mkt100, borrower)
	setCtx(borrower, t2+30*86400, nil)
	ausd.Approve(cross(cur), selfAddr, 2_000_000_000)
	Repay(cross(cur), mkt100, 0, posB100.BorrowShares, borrower)
	WithdrawCollateral(cross(cur), mkt100, 10_000_000, borrower, borrower, "")
	if _, st100, _ := GetMarket(mkt100); st100.TotalBorrowAssets != 0 || st100.TotalBorrowShares != 0 {
		t.Fatalf("P0-3 full repay left debt: assets=%d shares=%d", st100.TotalBorrowAssets, st100.TotalBorrowShares)
	}

	// [P0/Wave3] FlashLoan atomic Borrow(receiver=coreAddr) + FlashLoan attack block + WithdrawFlashFees
	ora.collUSD8 = 2000_00000000
	setCtx(loopUser, t2+30*86400, nil)
	mock_weth.Approve(cross(cur), selfAddr, 200_000_000)
	SupplyCollateral(cross(cur), mkt, 100_000_000, loopUser, "") // 1 wETH ($2000 -> max $1400)
	SetAuthorization(cross(cur), selfAddr, true)

	// Valid atomic Borrow(receiver=coreAddr) inside OnAstroFlashLoan + WithdrawFlashFees ([P1-2])
	loopRecv := &mockAtomicLoopReceiver{addr: loopUser, marketID: mkt, attackSupply: false}
	fee := FlashLoan(cross(cur), ausd.RegistryKey, loopRecv, 500_000_000, "")
	if fee == 0 {
		t.Fatal("expected non-zero flash loan fee")
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants after FlashLoan atomic Borrow: %v", err)
	}
	// Admin withdraws accumulated flash loan fees cleanly ([P1-2])
	setCtx(adm, t2+30*86400, nil)
	withdrawnFee := WithdrawFlashFees(cross(cur), ausd.RegistryKey, adm)
	if withdrawnFee < fee {
		t.Fatalf("expected WithdrawFlashFees >= %d, got %d", fee, withdrawnFee)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants after WithdrawFlashFees: %v", err)
	}

	// Reject unpaid / underpaying flash loan callback, then restore test bank balance after revive()
	setCtx(loopUser, t2+30*86400, nil)
	attacker := &mockAtomicLoopReceiver{addr: loopUser, marketID: mkt, attackSupply: true}
	assertPanicErr(t, "flash loan underpay blocked", types.ErrInvalidFlashLoan, func() {
		FlashLoan(cross(cur), ausd.RegistryKey, attacker, 500_000_000, "")
	})
	ausd.Transfer(cross(cur), selfAddr, 500_000_000)
	if err := CheckInvariants(); err != nil {
		t.Fatalf("final CheckInvariants: %v", err)
	}
}

func TestCorePreMainnetHardeningRegressions(cur realm, t *testing.T) {
	testing.IssueCoins(selfAddr, chain.Coins{{Denom: "ugnot", Amount: 500_000_000}})
	adm := Admin()
	lender := chain.PackageAddress("gno.land/r/test/reg_lender")
	alice := chain.PackageAddress("gno.land/r/test/reg_alice")
	liq := chain.PackageAddress("gno.land/r/test/reg_liq")
	modAddr := chain.PackageAddress("gno.land/r/test/reg_mod")
	t0 := int64(1_765_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), lender, 200_000_000_000)
	ausd.Mint(cross(cur), alice, 20_000_000_000)
	ausd.Mint(cross(cur), liq, 20_000_000_000)

	setCtx(mock_weth.Admin(), t0, nil)
	mock_weth.AdminMint(cross(cur), alice, 10_000_000_000)

	cIRM := &mockIRM{ratePerSecWad: uint64(3_170_979_198)} // ~10% APR
	ora := &mockOracle{collUSD8: 2000_00000000, loanUSD8: 1_00000000, bridgeHealthy: true}
	setCtx(adm, t0, nil)
	AuthorizeModule(cross(cur), modAddr, true)
	EnableLLTV(cross(cur), 8000, true)
	setCtx(modAddr, t0, nil)
	RegisterIRM(cross(cur), "reg_c_irm", cIRM)
	RegisterOracle(cross(cur), "reg_ora", ora)

	setCtx(adm, t0, nil)
	mkt := CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetGRC20), "weth", mock_weth.RegistryKey, 8,
		"reg_ora", "ETH/USD", "AUSD/USD", "", "", "reg_c_irm",
		8000, 1_000_000_000_000, 1_000_000_000_000, 1000,
	)

	setCtx(lender, t0, nil)
	ausd.Approve(cross(cur), selfAddr, 200_000_000_000)
	Supply(cross(cur), mkt, 100_000_000_000, 0, lender)

	// 1. CORE-C2: sub-MinBorrowAssets borrow & partial Repay(0, 1) zeroing TotalBorrowAssets blocked
	setCtx(alice, t0, nil)
	mock_weth.Approve(cross(cur), selfAddr, 10_000_000_000)
	SupplyCollateral(cross(cur), mkt, 5_000_000_000, alice, "") // 50 wETH = $100k
	assertPanicErr(t, "CORE-C2 dust borrow blocked", types.ErrInvalidAmount, func() {
		Borrow(cross(cur), mkt, 1, 0, alice, alice, "")
	})
	Borrow(cross(cur), mkt, MinBorrowAssets, 0, alice, alice, "")
	assertPanicErr(t, "CORE-C2 partial repay(0,1) dropping below MinBorrowAssets blocked", types.ErrInvalidAmount, func() {
		Repay(cross(cur), mkt, 0, 1, alice)
	})

	// 2. CORE-C1: dormant 0-interest period advances LastUpdate & does NOT replay dt or explode on new borrow
	setCtx(lender, t0+365*86400, nil)
	AccrueInterest(cross(cur), mkt)
	setCtx(lender, t0+365*86400+1, nil) // 1 sec later -> sub-unit 0 interest on small balance!
	AccrueInterest(cross(cur), mkt)
	_, stBeforeBig, _ := GetMarket(mkt)
	if stBeforeBig.LastUpdate != t0+365*86400+1 {
		t.Fatalf("CORE-C1 regression: LastUpdate did not advance on 0-interest accrual: got %d", stBeforeBig.LastUpdate)
	}
	if stBeforeBig.InterestRemainderWad == 0 {
		t.Fatalf("CORE-C1 regression: expected sub-unit fractional interest preserved in InterestRemainderWad")
	}
	setCtx(alice, t0+365*86400+1, nil)
	Borrow(cross(cur), mkt, 50_000_000_000, 0, alice, alice, "") // $50,000 borrow
	setCtx(lender, t0+365*86400+2, nil)                          // 1 sec later -> only ~1 sec interest, NOT backdated!
	AccrueInterest(cross(cur), mkt)
	_, stAfterBig, _ := GetMarket(mkt)
	if stAfterBig.TotalBorrowAssets > stBeforeBig.TotalBorrowAssets+50_000_000_000+500 {
		t.Fatalf("CORE-C1 backdated interest bomb: borrowAssets=%d", stAfterBig.TotalBorrowAssets)
	}

	// 3. HIGH-02: ExpectedSupplyAssets matches Withdraw(0, pos.SupplyShares) when accrued interest > 0
	posLender := GetPosition(mkt, lender)
	expLender := ExpectedSupplyAssets(mkt, lender, t0+365*86400+2)
	_, stNow, _ := GetMarket(mkt)
	if posLender.SupplyShares == stNow.TotalSupplyShares && expLender != stNow.TotalSupplyAssets {
		t.Fatalf("HIGH-02 regression: sole supplier ExpectedSupplyAssets=%d != TotalSupplyAssets=%d", expLender, stNow.TotalSupplyAssets)
	}

	// 4. LOW-01: Dust collateral sweep zeroes protocolSeize when bad debt is realized
	setCtx(alice, t0+365*86400+2, nil)
	ausd.Approve(cross(cur), selfAddr, 100_000_000_000)
	Repay(cross(cur), mkt, 0, GetPosition(mkt, alice).BorrowShares, alice)
	WithdrawCollateral(cross(cur), mkt, GetPosition(mkt, alice).Collateral, alice, alice, "")

	// Supply 200_000 (0.002 wETH = $20 at $10k/wETH), borrow 15_000_000 ($15), crash ETH to $1/wETH -> 1 wei remaining worth 0 aUSD!
	ora.collUSD8 = 10_000_00000000
	SupplyCollateral(cross(cur), mkt, 200_000, alice, "")
	Borrow(cross(cur), mkt, 15_000_000, 0, alice, alice, "")
	ora.collUSD8 = 1_00000000 // $1/wETH -> whole 0.002 wETH = $0.002 = 2000 uaUSD (< $15 debt)
	setCtx(liq, t0+365*86400+3, nil)
	ausd.Approve(cross(cur), selfAddr, 20_000_000)
	// Mode A: seize 199_999 -> leaves 1 wei collateral whose value in aUSD is 0 -> dust swept!
	wethTok := grc20reg.MustGet(mock_weth.RegistryKey)
	feeBefore := wethTok.BalanceOf(feeRecipient)
	Liquidate(cross(cur), mkt, alice, 199_999, 0, liq, "")
	feeAfter := wethTok.BalanceOf(feeRecipient)
	if feeAfter != feeBefore {
		t.Fatalf("LOW-01 regression: feeRecipient received protocolSeize=%d on dust-sweep bad debt", feeAfter-feeBefore)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("regression CheckInvariants: %v", err)
	}
}
