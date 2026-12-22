package adp_perp_lp_v2

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrooracle/types_v2"
	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/committee"
	"gno.land/r/astrooracle/oracle_v3"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter_v3"
	"gno.land/r/astroperp/ausdc"
	"gno.land/r/astroperp/engine"
	"gno.land/r/astroperp/lp_vault"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "c5db2c53c2bcf3dd886f05e60ac9828ed244e61a4fdc09277d58bdf4af1ba29f"
	testGnot200 = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
)

func setCtx(caller address, ts int64) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 200
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	testing.SetContext(ctx)
}

func TestPerpLPAdapterCustodyCooldownNAVAndCoreMarket(cur realm, t *testing.T) {
	t0 := int64(1700000105)
	alice := chain.PackageAddress("gno.land/r/test/perp_alice")
	lender := chain.PackageAddress("gno.land/r/test/perp_lender")
	liq := chain.PackageAddress("gno.land/r/test/perp_liq")

	// 1. Setup oracle_v2 + genuine Ed25519 GNOT/USD feed ($2.00)
	setCtx(committee.Admin(), t0)
	committee.AddSigner(cross(cur), testSignerPub, "s1", "o1", "r1", chain.PackageAddress("gno.land/r/test/vp"))
	setCtx(oracle_v3.Admin(), t0)
	oracle_v3.RegisterFeed(cross(cur), 1, "GNOT/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.UpdateBatchBase64(cross(cur), "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAACAAAALpDt0AAIAAAAAAAAAAADAAAAAAX14QAIAAAAAAAAAABDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA")

	// 2. Setup AstroPerp lp_vault + engine and mint ALP (Junior) & sALP (Senior) to alice
	engAddr := engine.SelfAddress()
	setCtx(lp_vault.Admin(), t0)
	lp_vault.SetEngine(cross(cur), engAddr)
	lp_vault.SetTrancheConfig(cross(cur), 5000, 3000, 2000, 900)

	setCtx(ausdc.Admin(), t0)
	ausdc.AdminMint(cross(cur), alice, 20_000_000_000)

	setCtx(engine.Admin(), t0)
	engine.SetLPQueueConfig(cross(cur), false, 1, 10, 60)

	setCtx(alice, t0)
	ausdc.Approve(cross(cur), lp_vault.SelfAddress(), 20_000_000_000)
	alpMinted := engine.DepositLP(cross(cur), 5_000_000_000, "")
	salpMinted := engine.DepositLPTranche(cross(cur), "SENIOR", 5_000_000_000, "")
	if alpMinted == 0 || salpMinted == 0 {
		t.Fatalf("failed to mint LP tokens: alp=%d salp=%d", alpMinted, salpMinted)
	}

	// 3. Configure core_v1 + oracle_adapter + irm_adaptive + adp_perp_lp
	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t0)
	core_v1.AuthorizeModule(cross(cur), irm_adaptive.Address(), true)
	core_v1.AuthorizeModule(cross(cur), oracle_adapter_v3.Address(), true)
	core_v1.AuthorizeModule(cross(cur), Address(), true)
	core_v1.EnableLLTV(cross(cur), 7000, true) // 70% sALP
	core_v1.EnableLLTV(cross(cur), 6000, true) // 60% ALP

	setCtx(irm_adaptive.Admin(), t0)
	irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")

	setCtx(oracle_adapter_v3.Admin(), t0)
	oracle_adapter_v3.ConfigureFeed(cross(cur), "GNOT/USD", 200_000, 300_000, 0)
	oracle_adapter_v3.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)
	oracle_adapter_v3.RegisterInCore(cross(cur), "astro_oracle_v3")

	setCtx(Admin(), t0)
	SetDepegGuard(cross(cur), "GNOT/USD", 100_000_000)
	RegisterInCore(cross(cur))
	if !core_v1.HasAssetAdapter("salp_v2") || !core_v1.HasAssetAdapter("alp_v2") || !core_v1.HasOracle("perp_nav_v2") {
		t.Fatal("expected adp_perp_lp adapters & perp_nav_v1 registered in core_v1")
	}

	// 4. Create isolated sALP/aUSD & ALP/aUSD markets in core_v1
	setCtx(coreAdm, t0)
	mktSalp := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), "salp_v2", "salp_v2", 6,
		"perp_nav_v2", "SALP/USD", "AUSD/USD", "", "", "adaptive_v1",
		7000, 100_000_000_000, 80_000_000_000, 1200,
	)
	mktAlp := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), "alp_v2", "alp_v2", 6,
		"perp_nav_v2", "ALP/USD", "AUSD/USD", "", "", "adaptive_v1",
		6000, 100_000_000_000, 80_000_000_000, 1500,
	)

	// Mint aUSD for lender & liq; lender supplies both markets
	setCtx(ausd.Admin(), t0)
	ausd.SetMinter(cross(cur), coreAdm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(coreAdm, t0)
	ausd.Mint(cross(cur), lender, 20_000_000_000)
	ausd.Mint(cross(cur), liq, 10_000_000_000)

	setCtx(lender, t0)
	ausd.Approve(cross(cur), core_v1.Address(), 20_000_000_000)
	core_v1.Supply(cross(cur), mktSalp, 10_000_000_000, 0, lender)
	core_v1.Supply(cross(cur), mktAlp, 5_000_000_000, 0, lender)

	// 5. While inside 900s cooldown, SupplyCollateral with sALP MUST reject!
	setCtx(alice, t0)
	lp_vault.SeniorApprove(cross(cur), Address(), 2_000_000_000)
	lp_vault.Approve(cross(cur), Address(), 2_000_000_000)
	r := revive(func() {
		core_v1.SupplyCollateral(cross(cur), mktSalp, 1_000_000_000, alice, "")
	})
	if r == nil {
		t.Fatal("expected cooldown rejection inside 900s window")
	}

	// 6. Advance past cooldown (t1 = t0 + 950) -> SupplyCollateral sALP & ALP + Borrow aUSD!
	t1 := t0 + 950
	setCtx(alice, t1)
	core_v1.SupplyCollateral(cross(cur), mktSalp, 1_000_000_000, alice, "")
	core_v1.SupplyCollateral(cross(cur), mktAlp, 1_000_000_000, alice, "")

	// adp_perp_lp LastDepositTime MUST stay 0!
	if lp_vault.SeniorLastDepositTime(selfAddr) != 0 || lp_vault.LastDepositTime(selfAddr) != 0 {
		t.Fatal("CRITICAL INVARIANT VIOLATED: adp_perp_lp accrued non-zero deposit cooldown!")
	}

	// Verify NAV quotes & CheckInvariants() with adp: custody
	salpNav, okS := QuoteTrancheNavUSD8(true, fp.PriceScale)
	alpNav, okJ := QuoteTrancheNavUSD8(false, fp.PriceScale)
	if !okS || !okJ || salpNav <= alpNav {
		t.Fatalf("expected sALP NAV > ALP NAV (junior haircut 200bps), got salp=%d alp=%d", salpNav, alpNav)
	}
	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("core_v1.CheckInvariants with adp:sALP/ALP failed: %v", err)
	}

	// Borrow 600 aUSD against 1,000 sALP & 500 aUSD against 1,000 ALP
	core_v1.Borrow(cross(cur), mktSalp, 600_000_000, 0, alice, alice, "")
	core_v1.Borrow(cross(cur), mktAlp, 500_000_000, 0, alice, alice, "")

	// 7. Withdraw partial collateral & check JSON export
	core_v1.WithdrawCollateral(cross(cur), mktSalp, 50_000_000, alice, alice, "")
	if lp_vault.SeniorBalanceOf(alice) == 0 {
		t.Fatal("expected withdrawn sALP returned to alice")
	}

	// 8. Verify direct SetHaircuts is timelocked while escrowed, then ProposeHaircuts + 24h AcceptHaircuts + Liquidate works!
	setCtx(Admin(), t1)
	if r := revive(func() {
		SetHaircuts(cross(cur), 0, 2_000, 3_600)
	}); r == nil {
		t.Fatal("expected SetHaircuts to panic ErrTimelockNotElapsed when escrowed")
	}
	ProposeHaircuts(cross(cur), 0, 2_000, 200_000)
	t2 := t1 + 86_400
	setCtx(Admin(), t2)
	AcceptHaircuts(cross(cur)) // ALP NAV drops 20% (~$0.80 -> maxBorrow=$480 < $500 debt)
	setCtx(liq, t2)
	ausd.Approve(cross(cur), core_v1.Address(), 2_000_000_000)
	seized, repaid := core_v1.Liquidate(cross(cur), mktAlp, alice, 0, 200_000_000, liq, "")
	if seized == 0 || repaid == 0 {
		t.Fatal("expected ALP liquidation to succeed cleanly with 0 cooldown trap")
	}
	if lp_vault.BalanceOf(liq) == 0 {
		t.Fatal("expected liquidator to receive seized ALP shares")
	}
	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("final core_v1.CheckInvariants after sALP/ALP liquidation failed: %v", err)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("adp_perp_lp CheckInvariants failed: %v", err)
	}
	j := ExportPerpAdapterJSON()
	if !strings.Contains(j, `"salp_valid":true`) || !strings.Contains(j, `"alp_valid":true`) {
		t.Fatalf("unexpected ExportPerpAdapterJSON: %s", j)
	}
	_ = types_v2.PriceData{}
}

func TestPerpLPAdapterSecurityRegressions(cur realm, t *testing.T) {
	t2 := int64(1700000105) + 950 + 86_400
	o := &perpNavOracle{}
	adm := Admin()
	setCtx(adm, t2)

	// PRP-C2: keyed feed observation accepted cleanly, malformed keyed obs fails closed
	cPx, lPx, ok := o.GetPriceUSD8(cross(cur), "SALP/USD", "AUSD/USD", testGnot200+";GNOT/USD="+testGnot200)
	if !ok || cPx == 0 || lPx == 0 {
		t.Fatalf("PRP-C2 expected keyed feed observation to verify cleanly: ok=%v c=%d l=%d", ok, cPx, lPx)
	}
	_, _, badOk := o.GetPriceUSD8(cross(cur), "SALP/USD", "AUSD/USD", testGnot200+";GNOT/USD=1,2,bad,sig")
	if badOk {
		t.Fatal("PRP-C2 expected invalid keyed feed observation to fail closed")
	}

	// PRP-H5: governance validation checks
	setCtx(adm, t2)
	if r := revive(func() { SetDepegGuard(cross(cur), "", 100_000_000) }); r == nil {
		t.Fatal("PRP-H5 expected empty depeg feed rejected")
	}
	if r := revive(func() { SetDepegGuard(cross(cur), "GNOT/USD", 200_000_000) }); r == nil {
		t.Fatal("PRP-H5 expected minGuardUSD8 > $1.00 rejected")
	}
	if r := revive(func() { SetTrackedMarketsCSV(cross(cur), "UNKNOWN-MKT") }); r == nil {
		t.Fatal("PRP-H5 expected unknown perp market rejected")
	}
	if r := revive(func() { SetTrackedMarketsCSV(cross(cur), "") }); r == nil {
		t.Fatal("PRP-H5 expected empty perp markets CSV rejected")
	}
	if r := revive(func() { SetCoreAddress(cross(cur), chain.PackageAddress("gno.land/r/test/other")) }); r == nil {
		t.Fatal("PRP-H5 expected SetCoreAddress blocked while shares escrowed")
	}

	// PRP-H5: When adapter is paused, IsSafeMode==true & ValidateTransferable fails,
	// while GetPriceUSD8 remains live!
	SetPaused(cross(cur), true)
	if !o.IsSafeMode("SALP/USD") {
		t.Fatal("expected IsSafeMode true when adapter paused")
	}
	if err := SeniorAdapterHandle().ValidateTransferable(adm, 1_000_000); err == nil {
		t.Fatal("expected ValidateTransferable error when adapter paused")
	}
	cPx2, _, ok2 := o.GetPriceUSD8(cross(cur), "SALP/USD", "AUSD/USD", testGnot200)
	if !ok2 || cPx2 == 0 {
		t.Fatal("PRP-H5 expected GetPriceUSD8 to stay live during adapter pause")
	}
	SetPaused(cross(cur), false)

	// Register 1 perpetual market in engine so Engine.MarketCount() == 1
	setCtx(engine.Admin(), t2)
	engine.RegisterMarket(
		cross(cur), "GNOT-USD", "GNOT/USD",
		50_000, 500, 10, 50, 1_000_000_000_000, 10_000, 10_000,
		1_000_000_000_000, 1_000_000_000_000, 1_000_000, 1, 10, 300,
	)

	// PRP-C1: When lp_vault is paused AND perp mark check fails (!oracleOk because market list incomplete),
	// GetPriceUSD8 MUST return ok=false (NEVER 1, true!).
	savedMarkets := trackedPerpMarkets
	trackedPerpMarkets = nil
	setCtx(lp_vault.Admin(), t2)
	lp_vault.SetPaused(cross(cur), true)
	_, _, spoofingOk := o.GetPriceUSD8(cross(cur), "SALP/USD", "AUSD/USD", testGnot200)
	if spoofingOk {
		t.Fatal("PRP-C1 EXPLOIT: returned (1, true) instead of failing closed when oracleOk == false")
	}
	lp_vault.SetPaused(cross(cur), false)
	trackedPerpMarkets = savedMarkets
	setCtx(adm, t2)
	SetTrackedMarketsCSV(cross(cur), "GNOT-USD")
	if err := CheckInvariants(); err != nil {
		t.Fatalf("final CheckInvariants failed: %v", err)
	}
}
