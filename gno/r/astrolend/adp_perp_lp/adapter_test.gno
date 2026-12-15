package adp_perp_lp

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrooracle/types_v2"
	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astroperp/ausdc"
	"gno.land/r/astroperp/engine"
	"gno.land/r/astroperp/lp_vault"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	testGnot200   = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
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
	setCtx(oracle_v2.Admin(), t0)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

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
	core_v1.AuthorizeModule(cross(cur), oracle_adapter.Address(), true)
	core_v1.AuthorizeModule(cross(cur), Address(), true)
	core_v1.EnableLLTV(cross(cur), 7000, true) // 70% sALP
	core_v1.EnableLLTV(cross(cur), 6000, true) // 60% ALP

	setCtx(irm_adaptive.Admin(), t0)
	irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")

	setCtx(oracle_adapter.Admin(), t0)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)
	oracle_adapter.RegisterInCore(cross(cur), "astro_oracle_v2")

	setCtx(Admin(), t0)
	SetDepegGuard(cross(cur), "GNOT/USD", 100_000_000)
	RegisterInCore(cross(cur))
	if !core_v1.HasAssetAdapter("salp") || !core_v1.HasAssetAdapter("alp") || !core_v1.HasOracle("perp_nav_v1") {
		t.Fatal("expected adp_perp_lp adapters & perp_nav_v1 registered in core_v1")
	}

	// 4. Create isolated sALP/aUSD & ALP/aUSD markets in core_v1
	setCtx(coreAdm, t0)
	mktSalp := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), "salp", "salp", 6,
		"perp_nav_v1", "SALP/USD", "AUSD/USD", "", "", "adaptive_v1",
		7000, 100_000_000_000, 80_000_000_000, 1200,
	)
	mktAlp := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), "alp", "alp", 6,
		"perp_nav_v1", "ALP/USD", "AUSD/USD", "", "", "adaptive_v1",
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

	// 8. Verify Liquidate works smoothly with 0 cooldown trap on adp_perp_lp!
	setCtx(Admin(), t1)
	SetHaircuts(cross(cur), 0, 2_000, 3_600) // ALP NAV drops 20% (~$0.80 -> maxBorrow=$480 < $500 debt)
	setCtx(liq, t1)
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
	j := ExportPerpAdapterJSON()
	if !strings.Contains(j, `"salp_valid":true`) || !strings.Contains(j, `"alp_valid":true`) {
		t.Fatalf("unexpected ExportPerpAdapterJSON: %s", j)
	}
	_ = types_v2.PriceData{}
}
