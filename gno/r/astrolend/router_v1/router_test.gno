package router_v1

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/adp_perp_lp"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/swap_desk_v1"
	"gno.land/r/astroperp/ausdc"
	"gno.land/r/astroperp/engine"
	"gno.land/r/astroperp/lp_vault"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	testGnot200   = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 250
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func TestRouter1ClickFlashLoopAndDeleverageAcrossGNOTAndSALP(cur realm, t *testing.T) {
	t0 := int64(1700000105)
	lender := chain.PackageAddress("gno.land/r/test/router_lender")
	alice := chain.PackageAddress("gno.land/r/test/router_alice")
	bob := chain.PackageAddress("gno.land/r/test/router_bob")

	// 1. Setup oracle_v2 & adapters
	setCtx(oracle_v2.Admin(), t0, nil)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	// 2. Setup AstroPerp sALP (mint to deskFunder & bob, wait cooldown)
	deskFunder := chain.PackageAddress("gno.land/r/test/desk_funder")
	setCtx(lp_vault.Admin(), t0, nil)
	lp_vault.SetEngine(cross(cur), engine.SelfAddress())
	lp_vault.SetTrancheConfig(cross(cur), 5000, 3000, 2000, 900)
	setCtx(ausdc.Admin(), t0, nil)
	ausdc.AdminMint(cross(cur), deskFunder, 50_000_000_000)
	ausdc.AdminMint(cross(cur), bob, 10_000_000_000)
	setCtx(engine.Admin(), t0, nil)
	engine.SetLPQueueConfig(cross(cur), false, 1, 10, 60)
	setCtx(deskFunder, t0, nil)
	ausdc.Approve(cross(cur), lp_vault.SelfAddress(), 50_000_000_000)
	engine.DepositLP(cross(cur), 10_000_000_000, "")
	engine.DepositLPTranche(cross(cur), "SENIOR", 20_000_000_000, "")
	setCtx(bob, t0, nil)
	ausdc.Approve(cross(cur), lp_vault.SelfAddress(), 10_000_000_000)
	engine.DepositLPTranche(cross(cur), "SENIOR", 5_000_000_000, "")

	t1 := t0 + 950 // past lp_vault 900s cooldown

	// 3. Wire core_v1 + modules + markets (GNOT/aUSD & sALP/aUSD)
	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t1, nil)
	core_v1.AuthorizeModule(cross(cur), irm_adaptive.Address(), true)
	core_v1.AuthorizeModule(cross(cur), oracle_adapter.Address(), true)
	core_v1.AuthorizeModule(cross(cur), adp_perp_lp.Address(), true)
	core_v1.AuthorizeModule(cross(cur), selfAddr, true) // needed for router -> core ugnot sends
	core_v1.EnableLLTV(cross(cur), 7500, true)
	core_v1.EnableLLTV(cross(cur), 7000, true)

	setCtx(irm_adaptive.Admin(), t1, nil)
	if !core_v1.HasIRM("adaptive_v1") {
		irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")
	}
	setCtx(oracle_adapter.Admin(), t1, nil)
	if !core_v1.HasOracle("astro_oracle_v2") {
		oracle_adapter.RegisterInCore(cross(cur), "astro_oracle_v2")
	}
	setCtx(adp_perp_lp.Admin(), t1, nil)
	adp_perp_lp.SetDepegGuard(cross(cur), "GNOT/USD", 100_000_000)
	adp_perp_lp.RegisterInCore(cross(cur))

	setCtx(coreAdm, t1, nil)
	mktGnot := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetNativeUgnot), "ugnot", "", 6,
		"astro_oracle_v2", "GNOT/USD", "AUSD/USD", "", "", "adaptive_v1",
		7500, 500_000_000_000, 400_000_000_000, 1000,
	)
	mktSalp := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), "salp", "salp", 6,
		"perp_nav_v1", "SALP/USD", "AUSD/USD", "", "", "adaptive_v1",
		7000, 500_000_000_000, 400_000_000_000, 1200,
	)

	// 4. Mint aUSD to lender & swap_desk_v1 funder; seed core_v1 supply + swap_desk_v1 inventories
	setCtx(ausd.Admin(), t1, nil)
	ausd.SetMinter(cross(cur), coreAdm, true)
	ausd.SetGlobalDebtCap(cross(cur), 1_000_000_000_000)
	setCtx(coreAdm, t1, nil)
	ausd.Mint(cross(cur), lender, 100_000_000_000)
	ausd.Mint(cross(cur), swap_desk_v1.Admin(), 50_000_000_000)

	setCtx(lender, t1, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 100_000_000_000)
	core_v1.Supply(cross(cur), mktGnot, 40_000_000_000, 0, lender)
	core_v1.Supply(cross(cur), mktSalp, 40_000_000_000, 0, lender)

	// Configure & fund swap_desk_v1 with aged ugnot, sALP, and aUSD
	setCtx(swap_desk_v1.Admin(), t1, nil)
	swap_desk_v1.AuthorizeCaller(cross(cur), selfAddr, true)
	swap_desk_v1.ConfigureAsset(cross(cur), "ugnot", uint8(types.AssetNativeUgnot), "", 6, "GNOT/USD", "adapter", 20, 50_000_000_000, true)
	swap_desk_v1.ConfigureAsset(cross(cur), "salp", uint8(types.AssetCustomAdapter), "salp", 6, "SALP/USD", "perp_nav", 20, 50_000_000_000, true)
	ausd.Approve(cross(cur), swap_desk_v1.Address(), 50_000_000_000)
	swap_desk_v1.FundAusd(cross(cur), 25_000_000_000)

	deskUgnot := chain.Coins{{Denom: "ugnot", Amount: 5_000_000_000}}
	testing.IssueCoins(swap_desk_v1.Address(), deskUgnot)
	setCtx(swap_desk_v1.Admin(), t1, deskUgnot)
	swap_desk_v1.FundAsset(cross(cur), "ugnot", 5_000_000_000)

	setCtx(deskFunder, t1, nil)
	lp_vault.SeniorApprove(cross(cur), swap_desk_v1.Address(), 15_000_000_000)
	swap_desk_v1.FundAsset(cross(cur), "salp", 15_000_000_000)

	// 5. E2E Flow A: Alice opens 2.5x LeverageLong on GNOT/aUSD in 1 TX!
	// Initial equity: 1,000 GNOT ($2,000) + Flash-borrow 3,000 aUSD -> swap ~1,497 GNOT -> Total ~2,497 GNOT ($4,994) collateral, 3,001.5 aUSD debt (60.1% LTV <= 75% LLTV)!
	aliceInitGnot := chain.Coins{{Denom: "ugnot", Amount: 1_000_000_000}}
	testing.IssueCoins(selfAddr, aliceInitGnot)
	setCtx(alice, t1, aliceInitGnot)
	core_v1.SetAuthorization(cross(cur), selfAddr, true)
	packed := testGnot200 + "||" + testGnot200
	totCollG, borG, shG := LeverageLong(cross(cur), mktGnot, 1_000_000_000, 3_000_000_000, 1_490_000_000, 0, packed)
	if totCollG != 2_497_000_000 || borG != 3_001_500_000 || shG == 0 {
		t.Fatalf("unexpected GNOT leverage result: coll=%d bor=%d sh=%d", totCollG, borG, shG)
	}
	core_v1.SetAuthorization(cross(cur), selfAddr, false)

	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("core_v1.CheckInvariants after GNOT LeverageLong: %v", err)
	}
	if err := swap_desk_v1.CheckInvariants(); err != nil {
		t.Fatalf("swap_desk_v1.CheckInvariants after GNOT LeverageLong: %v", err)
	}

	// Unwind Alice's full GNOT position in 1 Deleverage TX!
	setCtx(alice, t1, nil)
	core_v1.SetAuthorization(cross(cur), selfAddr, true)
	repaidG, surplusG := Deleverage(cross(cur), mktGnot, totCollG, shG, 4_950_000_000, packed)
	if repaidG != borG || surplusG < 1_950_000_000 {
		t.Fatalf("unexpected GNOT Deleverage: repaid=%d surplus=%d", repaidG, surplusG)
	}
	core_v1.SetAuthorization(cross(cur), selfAddr, false)
	posAliceAfter := core_v1.GetPosition(mktGnot, alice)
	if !posAliceAfter.IsZero() {
		t.Fatalf("expected Alice GNOT position zeroed after Deleverage, got %+v", posAliceAfter)
	}

	// 6. E2E Flow B: Bob opens 2.0x LeverageLong on AstroPerp Senior LP (sALP / aUSD) & unwinds via Deleverage!
	// Initial equity: 1,000 sALP (~$998) + Flash-borrow 1,000 aUSD -> Total ~2,000 sALP, ~1,000.5 aUSD debt (50% LTV <= 70% LLTV)!
	setCtx(bob, t1, nil)
	lp_vault.SeniorApprove(cross(cur), selfAddr, 1_000_000_000)
	core_v1.SetAuthorization(cross(cur), selfAddr, true)
	totCollS, borS, shS := LeverageLong(cross(cur), mktSalp, 1_000_000_000, 1_000_000_000, 995_000_000, 0, packed)
	if totCollS <= 1_995_000_000 || borS != 1_000_500_000 || shS == 0 {
		t.Fatalf("unexpected sALP LeverageLong: coll=%d bor=%d sh=%d", totCollS, borS, shS)
	}

	// Immediately unwind Bob's sALP leveraged position (proves zero cooldown trap across core -> router -> swap_desk!)
	repaidS, surplusS := Deleverage(cross(cur), mktSalp, totCollS, shS, 1_980_000_000, packed)
	if repaidS != borS || surplusS < 970_000_000 {
		t.Fatalf("unexpected sALP Deleverage: repaid=%d surplus=%d", repaidS, surplusS)
	}
	core_v1.SetAuthorization(cross(cur), selfAddr, false)

	// 7. Security checks: direct non-core OnAstroFlashLoan call must return ErrUnauthorized
	recv := &routerReceiver{}
	setCtx(alice, t1, nil)
	if err := recv.OnAstroFlashLoan(cross(cur), alice, ausd.RegistryKey, 100, 1, ""); err == nil {
		t.Fatal("expected direct OnAstroFlashLoan from non-core to fail")
	}

	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("final core_v1.CheckInvariants: %v", err)
	}
	if err := swap_desk_v1.CheckInvariants(); err != nil {
		t.Fatalf("final swap_desk_v1.CheckInvariants: %v", err)
	}
	if !strings.Contains(ExportRouterJSON(), `"total_loops":2`) {
		t.Fatalf("expected 2 total loops executed, got %s", ExportRouterJSON())
	}
}
