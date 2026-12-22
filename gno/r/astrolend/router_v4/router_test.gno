package router_v4

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/committee"
	"gno.land/r/astrooracle/oracle_v3"
	"gno.land/r/astrolend/adp_perp_lp_v2"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter_v3"
	"gno.land/r/astrolend/swap_desk_v3"
	"gno.land/r/astroperp/ausdc"
	"gno.land/r/astroperp/engine"
	"gno.land/r/astroperp/lp_vault"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "c5db2c53c2bcf3dd886f05e60ac9828ed244e61a4fdc09277d58bdf4af1ba29f"
	testGnot200 = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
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

func TestRouterV2FlashLoopDeleverageAndHardening(cur realm, t *testing.T) {
	t0 := int64(1700000105)
	lender := chain.PackageAddress("gno.land/r/test/router2_lender")
	alice := chain.PackageAddress("gno.land/r/test/router2_alice")
	bob := chain.PackageAddress("gno.land/r/test/router2_bob")

	// 1. Setup oracle_v2 & adapters
	setCtx(committee.Admin(), t0, nil)
	committee.AddSigner(cross(cur), testSignerPub, "s1", "o1", "r1", chain.PackageAddress("gno.land/r/test/vp"))
	setCtx(oracle_v3.Admin(), t0, nil)
	oracle_v3.RegisterFeed(cross(cur), 1, "GNOT/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.UpdateBatchBase64(cross(cur), "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAACAAAALpDt0AAIAAAAAAAAAAADAAAAAAX14QAIAAAAAAAAAABDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA")

	setCtx(oracle_adapter_v3.Admin(), t0, nil)
	oracle_adapter_v3.ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 0)
	oracle_adapter_v3.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	// 2. Setup AstroPerp sALP
	deskFunder := chain.PackageAddress("gno.land/r/test/desk2_funder")
	setCtx(lp_vault.Admin(), t0, nil)
	lp_vault.SetEngine(cross(cur), engine.SelfAddress())
	lp_vault.SetTrancheConfig(cross(cur), 5000, 3000, 2000, 2)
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

	t1 := t0 + 10

	// 3. Wire core_v1 + modules + markets
	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t1, nil)
	core_v1.AuthorizeModule(cross(cur), irm_adaptive.Address(), true)
	core_v1.AuthorizeModule(cross(cur), oracle_adapter_v3.Address(), true)
	core_v1.AuthorizeModule(cross(cur), adp_perp_lp_v2.Address(), true)
	core_v1.AuthorizeModule(cross(cur), selfAddr, true)
	core_v1.AuthorizeUgnotForwarder(cross(cur), selfAddr, true)
	core_v1.EnableLLTV(cross(cur), 7500, true)
	core_v1.EnableLLTV(cross(cur), 7000, true)

	setCtx(irm_adaptive.Admin(), t1, nil)
	if !core_v1.HasIRM("adaptive_v1") {
		irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")
	}
	setCtx(oracle_adapter_v3.Admin(), t1, nil)
	if !core_v1.HasOracle("astro_oracle_v3") {
		oracle_adapter_v3.RegisterInCore(cross(cur), "astro_oracle_v3")
	}
	setCtx(adp_perp_lp_v2.Admin(), t1, nil)
	adp_perp_lp_v2.SetDepegGuard(cross(cur), "GNOT/USD", 100_000_000)
	adp_perp_lp_v2.RegisterInCore(cross(cur))

	setCtx(coreAdm, t1, nil)
	mktGnot := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetNativeUgnot), "ugnot", "", 6,
		"astro_oracle_v3", "GNOT/USD", "AUSD/USD", "", "", "adaptive_v1",
		7500, 500_000_000_000, 400_000_000_000, 1000,
	)
	mktSalp := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), "salp_v2", "salp_v2", 6,
		"perp_nav_v2", "SALP/USD", "AUSD/USD", "", "", "adaptive_v1",
		7000, 500_000_000_000, 400_000_000_000, 1200,
	)

	// 4. Mint aUSD & fund swap_desk_v2
	setCtx(ausd.Admin(), t1, nil)
	ausd.SetMinter(cross(cur), coreAdm, true)
	ausd.SetGlobalDebtCap(cross(cur), 1_000_000_000_000)
	setCtx(coreAdm, t1, nil)
	ausd.Mint(cross(cur), lender, 100_000_000_000)
	ausd.Mint(cross(cur), swap_desk_v3.Admin(), 50_000_000_000)

	setCtx(lender, t1, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 100_000_000_000)
	core_v1.Supply(cross(cur), mktGnot, 40_000_000_000, 0, lender)
	core_v1.Supply(cross(cur), mktSalp, 40_000_000_000, 0, lender)

	setCtx(swap_desk_v3.Admin(), t1, nil)
	swap_desk_v3.AuthorizeCaller(cross(cur), selfAddr, true)
	swap_desk_v3.ConfigureAsset(cross(cur), "ugnot", uint8(types.AssetNativeUgnot), "", 6, "GNOT/USD", "adapter", 20, 50_000_000_000, true)
	swap_desk_v3.ConfigureAsset(cross(cur), "salp_v2", uint8(types.AssetCustomAdapter), "salp_v2", 6, "SALP/USD", "perp_nav", 20, 50_000_000_000, true)
	ausd.Approve(cross(cur), swap_desk_v3.Address(), 50_000_000_000)
	swap_desk_v3.FundAusd(cross(cur), 25_000_000_000)

	deskUgnot := chain.Coins{{Denom: "ugnot", Amount: 5_000_000_000}}
	testing.IssueCoins(swap_desk_v3.Address(), deskUgnot)
	setCtx(swap_desk_v3.Admin(), t1, deskUgnot)
	swap_desk_v3.FundAsset(cross(cur), "ugnot", 5_000_000_000)

	setCtx(deskFunder, t1, nil)
	lp_vault.SeniorApprove(cross(cur), swap_desk_v3.Address(), 15_000_000_000)
	swap_desk_v3.FundAsset(cross(cur), "salp_v2", 15_000_000_000)

	// 5. E2E GNOT LeverageLong (rejects unbacked ugnot or insufficient send!)
	setCtx(alice, t1, nil)
	core_v1.SetAuthorization(cross(cur), selfAddr, true)
	aliceInitGnot := chain.Coins{{Denom: "ugnot", Amount: 1_000_000_000}}
	testing.IssueCoins(selfAddr, aliceInitGnot)
	setCtx(alice, t1, aliceInitGnot)
	packed := testGnot200 + "||" + testGnot200
	totCollG, borG, shG := LeverageLong(cross(cur), mktGnot, 1_000_000_000, 3_000_000_000, 1_490_000_000, 0, packed)
	if totCollG != 2_497_000_000 || borG != 3_001_500_000 || shG == 0 {
		t.Fatalf("unexpected GNOT leverage result: coll=%d bor=%d sh=%d", totCollG, borG, shG)
	}
	setCtx(alice, t1, nil)
	core_v1.SetAuthorization(cross(cur), selfAddr, false)

	// Security regression: immediate Deleverage within default 300s loop cooldown MUST block desk latency-arb!
	if rCooldown := revive(func() {
		Deleverage(cross(cur), mktGnot, totCollG, shG, 1, packed)
	}); rCooldown == nil {
		t.Fatal("RTR-H3 regression: expected immediate Deleverage within cooldown to panic")
	}
	setCtx(Admin(), t1, nil)
	SetMinLoopCooldown(cross(cur), 0) // allow atomic deleverage test after confirming default cooldown guard

	// Security regression: Deleverage must reject stray ugnot attached to call
	strayUg := chain.Coins{{Denom: "ugnot", Amount: 50_000}}
	setCtx(alice, t1, strayUg)
	if rStray := revive(func() {
		Deleverage(cross(cur), mktGnot, totCollG, shG, 4_950_000_000, packed)
	}); rStray == nil {
		t.Fatal("expected Deleverage with attached ugnot to panic")
	}

	setCtx(alice, t1, nil)
	core_v1.SetAuthorization(cross(cur), selfAddr, true)
	repaidG, surplusG := Deleverage(cross(cur), mktGnot, totCollG, shG, 4_950_000_000, packed)
	if repaidG != borG || surplusG < 400_000_000 {
		t.Fatalf("unexpected GNOT Deleverage: repaid=%d surplus=%d", repaidG, surplusG)
	}
	core_v1.SetAuthorization(cross(cur), selfAddr, false)

	// 6. E2E sALP LeverageLong + Deleverage
	setCtx(bob, t1, nil)
	lp_vault.SeniorApprove(cross(cur), selfAddr, 1_000_000_000)
	core_v1.SetAuthorization(cross(cur), selfAddr, true)
	totCollS, borS, shS := LeverageLong(cross(cur), mktSalp, 1_000_000_000, 1_000_000_000, 995_000_000, 0, packed)
	repaidS, surplusS := Deleverage(cross(cur), mktSalp, totCollS, shS, 1_980_000_000, packed)
	if repaidS != borS || surplusS < 140_000_000 {
		t.Fatalf("unexpected sALP Deleverage: repaid=%d surplus=%d", repaidS, surplusS)
	}
	core_v1.SetAuthorization(cross(cur), selfAddr, false)

	// 7. Two-step admin transfer & callback guard
	setCtx(Admin(), t1, nil)
	ProposeAdmin(cross(cur), bob)
	setCtx(bob, t1, nil)
	AcceptAdmin(cross(cur))
	if Admin() != bob {
		t.Fatalf("expected bob admin, got %s", Admin())
	}

	recv := &routerReceiver{}
	setCtx(alice, t1, nil)
	if err := recv.OnAstroFlashLoan(cross(cur), alice, ausd.RegistryKey, 100, 1, ""); err == nil {
		t.Fatal("expected direct OnAstroFlashLoan from non-core to fail")
	}

	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("final core_v1.CheckInvariants: %v", err)
	}
	if err := swap_desk_v3.CheckInvariants(); err != nil {
		t.Fatalf("final swap_desk_v3.CheckInvariants: %v", err)
	}
	if !strings.Contains(ExportRouterJSON(), `"total_loops":2`) {
		t.Fatalf("expected 2 total loops executed, got %s", ExportRouterJSON())
	}
}
