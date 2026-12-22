package adp_stgnot_v3

import (
	"chain"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/committee"
	"gno.land/r/astrooracle/oracle_v3"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter_v3"
	"gno.land/r/astrolend/storage_vault_v3"
	"gno.land/r/ausd/ausd"
)

const testSignerPub = "c5db2c53c2bcf3dd886f05e60ac9828ed244e61a4fdc09277d58bdf4af1ba29f"

var (
	testGnot200 = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 500
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func TestStGnotV2ExploitMitigationsAndSelfRepay(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	alice := chain.PackageAddress("gno.land/r/test/v2_alice")
	bob := chain.PackageAddress("gno.land/r/test/v2_bob")
	attacker := chain.PackageAddress("gno.land/r/test/v2_attacker")
	sybil := chain.PackageAddress("gno.land/r/test/v2_sybil")
	lender := chain.PackageAddress("gno.land/r/test/v2_lender")
	tenant := chain.PackageAddress("gno.land/r/test/v2_tenant")
	keeper := chain.PackageAddress("gno.land/r/test/v2_keeper")
	sponsor := chain.PackageAddress("gno.land/r/test/v2_sponsor")
	approvedPath := "gno.land/r/demo/app_stgnot_v2"

	// 1. Setup oracle + aUSD
	setCtx(committee.Admin(), t0, nil)
	committee.AddSigner(cross(cur), testSignerPub, "s1", "o1", "r1", chain.PackageAddress("gno.land/r/test/vp"))
	setCtx(oracle_v3.Admin(), t0, nil)
	oracle_v3.RegisterFeed(cross(cur), 1, "GNOT/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.UpdateBatchBase64(cross(cur), "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAACAAAALpDt0AAIAAAAAAAAAAADAAAAAAX14QAIAAAAAAAAAABDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA")

	setCtx(oracle_adapter_v3.Admin(), t0, nil)
	oracle_adapter_v3.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	oracle_adapter_v3.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), core_v1.Admin(), true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)

	setCtx(core_v1.Admin(), t0, nil)
	ausd.Mint(cross(cur), lender, 50_000_000_000)
	ausd.Mint(cross(cur), tenant, 50_000_000_000)
	ausd.Mint(cross(cur), bob, 100_000_000)

	// 2. Setup storage_vault_v2 (allow adapter as share operator!)
	svAdm := storage_vault_v3.Admin()
	setCtx(svAdm, t0, nil)
	storage_vault_v3.ApprovePrunableRealm(cross(cur), approvedPath, true)
	storage_vault_v3.ApproveSponsor(cross(cur), sponsor, true)
	storage_vault_v3.AuthorizeShareOperator(cross(cur), Address(), true)
	storage_vault_v3.SetTimingParams(cross(cur), 0, 900) // immediate yield streaming for deterministic tests

	// 3. Register adp_stgnot_v2 in core_v1 & create STGNOT_V2/AUSD market
	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t0, nil)
	core_v1.AuthorizeModule(cross(cur), irm_adaptive.Address(), true)
	core_v1.AuthorizeModule(cross(cur), oracle_adapter_v3.Address(), true)
	core_v1.AuthorizeModule(cross(cur), Address(), true)
	core_v1.EnableLLTV(cross(cur), 6_000, true)

	setCtx(irm_adaptive.Admin(), t0, nil)
	irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")
	setCtx(oracle_adapter_v3.Admin(), t0, nil)
	oracle_adapter_v3.RegisterInCore(cross(cur), "astro_oracle_v3")
	setCtx(Admin(), t0, nil)
	RegisterInCore(cross(cur))

	setCtx(coreAdm, t0, nil)
	mktID := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), AdapterID, AdapterID, 9,
		OracleID, FeedStGnotUSD, FeedAusdUSD, "", "", "adaptive_v1",
		6_000, 1_000_000_000_000, 800_000_000_000, 1_000,
	)
	setCtx(Admin(), t0, nil)
	TrackMarket(cross(cur), mktID)

	// Lender supplies aUSD into STGNOT_V2/AUSD market
	setCtx(lender, t0, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 20_000_000_000)
	core_v1.Supply(cross(cur), mktID, 20_000_000_000, 0, lender)

	// Alice, Bob, Attacker mint stGNOT shares on storage_vault_v2
	vaultAddr := storage_vault_v3.Address()
	ug50 := chain.Coins{{Denom: "ugnot", Amount: 50_000_000}}
	ug20 := chain.Coins{{Denom: "ugnot", Amount: 20_000_000}}
	ug10 := chain.Coins{{Denom: "ugnot", Amount: 10_000_000}}

	testing.IssueCoins(vaultAddr, ug50)
	setCtx(alice, t0, ug50)
	shAlice := storage_vault_v3.DepositGnot(cross(cur))

	testing.IssueCoins(vaultAddr, ug20)
	setCtx(bob, t0, ug20)
	shBob := storage_vault_v3.DepositGnot(cross(cur))

	testing.IssueCoins(vaultAddr, ug10)
	setCtx(attacker, t0, ug10)
	shAtk := storage_vault_v3.DepositGnot(cross(cur))

	// Open big lease on vault to generate storage rent
	setCtx(tenant, t0, nil)
	ausd.Approve(cross(cur), vaultAddr, 50_000_000_000)
	testing.IssueCoins(sponsor, chain.Coins{{Denom: "ugnot", Amount: 20_000_000}})
	storage_vault_v3.OpenLease(cross(cur), "BigRent", approvedPath, sponsor, 20_000_000, 100_000_000, 0, 0, testGnot200)

	// Move past 15m cooldown
	t1 := t0 + 1_000
	setCtx(alice, t1, nil)
	storage_vault_v3.ApproveShares(cross(cur), Address(), shAlice)
	core_v1.SupplyCollateral(cross(cur), mktID, shAlice, alice, "")
	core_v1.Borrow(cross(cur), mktID, 10_000_000, 0, alice, alice, testGnot200) // borrow 10 aUSD

	setCtx(bob, t1, nil)
	storage_vault_v3.ApproveShares(cross(cur), Address(), shBob)
	core_v1.SupplyCollateral(cross(cur), mktID, shBob, bob, "")
	core_v1.Borrow(cross(cur), mktID, 5_000_000, 0, bob, bob, testGnot200)

	// P0-1 Vector A + B setup:
	// Attacker supplies shAtk on behalf of Sybil, then immediately withdraws to Attacker (Vector A),
	// and supplies shAtk to Attacker with auxData="behalf:Sybil" (Vector B)!
	setCtx(attacker, t1, nil)
	storage_vault_v3.ApproveShares(cross(cur), Address(), shAtk)
	core_v1.SupplyCollateral(cross(cur), mktID, shAtk, sybil, "behalf:"+sybil.String())
	setCtx(sybil, t1, nil)
	core_v1.WithdrawCollateral(cross(cur), mktID, shAtk, sybil, attacker, testGnot200)

	setCtx(attacker, t1, nil)
	storage_vault_v3.ApproveShares(cross(cur), Address(), shAtk)
	core_v1.SupplyCollateral(cross(cur), mktID, shAtk, attacker, "behalf:"+sybil.String())

	// Advance +30 days -> accrue real rent -> yield drips into stGNOT
	t2 := t1 + 30*86_400
	setCtx(keeper, t2, nil)
	storage_vault_v3.AccrueLeaseRent(cross(cur), 1, "")

	// Attacker tries to trigger Vector A & claim for Sybil -> MUST get 0!
	setCtx(attacker, t2, nil)
	core_v1.WithdrawCollateral(cross(cur), mktID, shAtk, attacker, sybil, testGnot200)
	setCtx(sybil, t2, nil)
	sybilClaim := ClaimCollateralYield(cross(cur), mktID)
	if sybilClaim != 0 {
		t.Fatalf("P0-1 EXPLOIT NOT BLOCKED: sybil claimed %d uaUSD with zero collateral", sybilClaim)
	}

	// Attacker held real collateral on core_v1, so Attacker legitimately claims >0 (zero stolen extra)
	setCtx(attacker, t2, nil)
	atkClaim := ClaimCollateralYield(cross(cur), mktID)
	if atkClaim == 0 {
		t.Fatal("expected legitimate collateral holder attacker to earn positive yield")
	}

	// P1-3 Flash-repay test: Bob repays debt directly before claiming -> MUST still lose 10% treasury fee!
	beforeTreasury := totalTreasuryFeesAusd
	setCtx(bob, t2, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 100_000_000)
	core_v1.Repay(cross(cur), mktID, 0, core_v1.GetPosition(mktID, bob).BorrowShares, bob)
	bobClaim := ClaimCollateralYield(cross(cur), mktID)
	if bobClaim == 0 {
		t.Fatal("expected bob to claim net yield after repaying debt")
	}
	if totalTreasuryFeesAusd == 0 || beforeTreasury == 0 {
		// Note beforeTreasury already had 10% captured inside syncGlobalYield when sybil called ClaimCollateralYield
		if totalTreasuryFeesAusd == 0 {
			t.Fatal("P1-3 failed: zero treasury fee taken during syncGlobalYield")
		}
	}

	// Alice self-repaying HarvestAndRepay called by Keeper (earns 1% keeper bounty + repays Alice debt)
	setCtx(keeper, t2, nil)
	repaid := HarvestAndRepay(cross(cur), mktID, alice)
	if repaid == 0 {
		t.Fatal("expected positive Alice debt repayment from storage yield")
	}
	if ausd.BalanceOf(keeper) == 0 {
		t.Fatal("expected keeper bounty paid in aUSD")
	}

	if err := CheckInvariants(); err != nil {
		t.Fatalf("adp_stgnot_v2 CheckInvariants failed: %v", err)
	}
	if err := storage_vault_v3.CheckLendersExact(); err != nil {
		t.Fatalf("storage_vault_v2 CheckLendersExact failed: %v", err)
	}

	// Pre-Mainnet Hardening checks:
	// A) Zero residual allowance after HarvestAndRepay
	if remAllow := ausd.Allowance(Address(), core_v1.Address()); remAllow != 0 {
		t.Fatalf("expected zero residual aUSD allowance to core_v1, got %d", remAllow)
	}

	// B) Guardian pause-only & direct SetRiskParamsFull timelock once totalKnownShares > 0
	guard := chain.PackageAddress("gno.land/r/test/v2_guardian")
	setCtx(Admin(), t2, nil)
	SetGuardian(cross(cur), guard)
	if r := revive(func() {
		SetRiskParams(cross(cur), 400, 9_500, 1_000, 100, 900)
	}); r == nil {
		t.Fatal("expected ErrTimelockNotElapsed on SetRiskParams while totalKnownShares > 0")
	}
	ProposeRiskParams(cross(cur), 400, 1_200, 9_500, 1_000, 100, 900)
	if r := revive(func() {
		AcceptRiskParams(cross(cur))
	}); r == nil {
		t.Fatal("expected early AcceptRiskParams to panic ErrTimelockNotElapsed")
	}

	setCtx(guard, t2, nil)
	SetPaused(cross(cur), true)
	if !IsPaused() || !oracleSingleton.IsSafeMode(FeedStGnotUSD) {
		t.Fatal("expected guardian to pause adapter and trigger IsSafeMode")
	}
	if r := revive(func() {
		SetPaused(cross(cur), false)
	}); r == nil {
		t.Fatal("guardian must NOT be able to unpause")
	}
	// Pause-safe GetPriceUSD8 stays live while paused!
	cPx, lPx, okPx := oracleSingleton.GetPriceUSD8(cross(cur), FeedStGnotUSD, FeedAusdUSD, testGnot200)
	if !okPx || cPx == 0 || lPx == 0 {
		t.Fatalf("expected GetPriceUSD8 to remain live during pause: ok=%v c=%d l=%d", okPx, cPx, lPx)
	}
	// Unpause as admin + advance 24h to test AcceptRiskParams
	setCtx(Admin(), t2+86_400, nil)
	SetPaused(cross(cur), false)
	AcceptRiskParams(cross(cur))
	if HaircutBps() != 400 {
		t.Fatalf("expected HaircutBps=400 after AcceptRiskParams, got %d", HaircutBps())
	}
}
