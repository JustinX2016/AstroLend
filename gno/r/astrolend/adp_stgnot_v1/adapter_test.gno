package adp_stgnot_v1

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/bounty_dutch_v1"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/storage_vault_v1"
	"gno.land/r/ausd/ausd"
)

const testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"

var (
	// Signer payload matching oracle_v2 threshold=1 @ t=1700000100: GNOT/USD = $2.00 (200_000_000)
	testGnot200 = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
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

func TestStGnotAdapterBorrowSelfRepayHarvestAndLiquidation(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	alice := chain.PackageAddress("gno.land/r/test/stgnot_alice")
	lender := chain.PackageAddress("gno.land/r/test/stgnot_lender")
	tenant := chain.PackageAddress("gno.land/r/test/stgnot_tenant")
	keeper := chain.PackageAddress("gno.land/r/test/stgnot_keeper")
	liq := chain.PackageAddress("gno.land/r/test/stgnot_liq")
	sponsor := chain.PackageAddress("gno.land/r/test/stgnot_sponsor")
	approvedPath := "gno.land/r/demo/app_stgnot"

	// 1. Setup oracle_v2 + oracle_adapter (large staleness window so +20d time jump tests rent cleanly)
	setCtx(oracle_v2.Admin(), t0, nil)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	// 2. Setup aUSD minting
	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), core_v1.Admin(), true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)

	setCtx(core_v1.Admin(), t0, nil)
	ausd.Mint(cross(cur), lender, 50_000_000_000) // 50,000 aUSD
	ausd.Mint(cross(cur), tenant, 10_000_000_000) // 10,000 aUSD
	ausd.Mint(cross(cur), liq, 10_000_000_000)    // 10,000 aUSD

	// 3. Setup storage_vault_v1 & bounty_dutch_v1
	svAdm := storage_vault_v1.Admin()
	setCtx(svAdm, t0, nil)
	storage_vault_v1.ApprovePrunableRealm(cross(cur), approvedPath, true)
	storage_vault_v1.ApproveSponsor(cross(cur), sponsor, true)
	storage_vault_v1.SetBountyPolicy(cross(cur), bounty_dutch_v1.PolicyHandle())

	// 4. Register irm_adaptive, oracle_adapter, adp_stgnot_v1 in core_v1 & create stGNOT/aUSD market (60% LLTV)
	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t0, nil)
	core_v1.AuthorizeModule(cross(cur), irm_adaptive.Address(), true)
	core_v1.AuthorizeModule(cross(cur), oracle_adapter.Address(), true)
	core_v1.AuthorizeModule(cross(cur), Address(), true)
	core_v1.EnableLLTV(cross(cur), 6_000, true)

	setCtx(irm_adaptive.Admin(), t0, nil)
	irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.RegisterInCore(cross(cur), "astro_oracle_v2")

	setCtx(Admin(), t0, nil)
	RegisterInCore(cross(cur))
	if !core_v1.HasAssetAdapter(AdapterID) || !core_v1.HasOracle(OracleID) {
		t.Fatal("expected stgnot adapter & stgnot_nav_v1 registered in core_v1")
	}

	setCtx(coreAdm, t0, nil)
	mktID := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), AdapterID, AdapterID, StGnotDecimals,
		OracleID, FeedStGnotUSD, FeedAusdUSD, "", "", "adaptive_v1",
		6_000, 100_000_000_000, 80_000_000_000, 1_500,
	)
	setCtx(Admin(), t0, nil)
	TrackMarket(cross(cur), mktID)

	setCtx(lender, t0, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 50_000_000_000)
	core_v1.Supply(cross(cur), mktID, 10_000_000_000, 0, lender) // 10,000 aUSD supply

	// 5. Alice deposits 500 GNOT into storage_vault_v1 -> 500 stGNOT (500_000_000_000 shares, 9 dec)
	ug500 := chain.Coins{{Denom: "ugnot", Amount: 500_000_000}}
	testing.IssueCoins(storage_vault_v1.Address(), ug500)
	setCtx(alice, t0, ug500)
	sh := storage_vault_v1.DepositGnot(cross(cur))
	if sh != 500_000_000_000 {
		t.Fatalf("expected 500e9 stGNOT shares, got %d", sh)
	}

	// Anti-JIT check: immediate SupplyCollateral rejected while inside vault cooldown
	setCtx(alice, t0, nil)
	storage_vault_v1.ApproveShares(cross(cur), Address(), sh)
	if r := revive(func() {
		core_v1.SupplyCollateral(cross(cur), mktID, sh, alice, "")
	}); r == nil {
		t.Fatal("expected cooldown rejection inside vault withdrawCooldownSec")
	}

	// 6. Past cooldown (t1): Supply 500 stGNOT as collateral & borrow 400 aUSD
	// 500 stGNOT @ $2.00 * 0.97 (3% haircut) = $970; 60% LLTV => $582 max borrow!
	t1 := t0 + storage_vault_v1.DefaultWithdrawCooldownSec + 5
	setCtx(alice, t1, nil)
	core_v1.SupplyCollateral(cross(cur), mktID, sh, alice, "")
	core_v1.Borrow(cross(cur), mktID, 400_000_000, 0, alice, alice, "") // 400 aUSD

	// 7. Open a storage lease using 100 GNOT ($200 value @ $2/GNOT => 160% min = 320 aUSD) with 400 aUSD deposit!
	setCtx(tenant, t1, nil)
	ausd.Approve(cross(cur), storage_vault_v1.Address(), 500_000_000)
	leaseID := storage_vault_v1.OpenLease(cross(cur), "HighTrafficApp", approvedPath, sponsor, 100_000_000, 400_000_000, 200_000, 2_000_000, "")

	t2 := t1 + 20*86_400
	setCtx(keeper, t2, nil)
	storage_vault_v1.AccrueLeaseRent(cross(cur), leaseID, "")

	t2b := t2 + storage_vault_v1.DefaultYieldStreamSec + 10
	setCtx(keeper, t2b, nil)
	pendingBefore := PendingYieldAusd(alice)
	if pendingBefore == 0 {
		t.Fatal("expected non-zero stGNOT collateral yield after 20 days of storage lease rent")
	}

	// Fee-bypass guard: alice cannot claim yield directly via ClaimCollateralYield while holding active debt
	setCtx(alice, t2b, nil)
	if r := revive(func() {
		ClaimCollateralYield(cross(cur), mktID)
	}); r == nil {
		t.Fatal("expected ErrActiveDebtUseHarvest when claiming yield with active debt")
	}

	setCtx(keeper, t2b, nil)
	// 8. Permissionless Keeper calls HarvestAndRepay -> auto-repays part of alice's 400 aUSD debt,
	// charging 10% protocol harvest fee and 1% keeper bounty!
	posBefore := core_v1.GetPosition(mktID, alice)
	repaid := HarvestAndRepay(cross(cur), mktID, alice)
	if repaid == 0 {
		t.Fatal("expected positive HarvestAndRepay repayment")
	}
	posAfter := core_v1.GetPosition(mktID, alice)
	if posAfter.BorrowShares >= posBefore.BorrowShares {
		t.Fatalf("expected borrow shares to shrink after harvest: before=%d after=%d", posBefore.BorrowShares, posAfter.BorrowShares)
	}
	if safeAusdBalance(keeper) == 0 || treasuryFeeAusd == 0 {
		t.Fatalf("expected keeper bounty & treasury harvest fee > 0: keeper=%d tre=%d", safeAusdBalance(keeper), treasuryFeeAusd)
	}

	// Anti-JIT spam: immediate second HarvestAndRepay inside 900s cooldown panics
	if r := revive(func() {
		HarvestAndRepay(cross(cur), mktID, alice)
	}); r == nil {
		t.Fatal("expected harvest cooldown rejection")
	}

	// 9. Verify Liquidation works smoothly with ZERO cooldown lock on adp_stgnot_v1!
	// Borrow up near limit ($540 total vs $582 cap), then raise haircut from 3% -> 25% ($750 value -> $450 maxBorrow < debt!)
	t3 := t2b + 100
	setCtx(alice, t3, nil)
	core_v1.Borrow(cross(cur), mktID, 140_000_000, 0, alice, alice, "")

	setCtx(Admin(), t3, nil)
	SetRiskParams(cross(cur), 2_500, DefaultMaxSafeUtilBps, DefaultHarvestFeeBps, DefaultKeeperBountyBps, DefaultHarvestCooldownSec)

	setCtx(liq, t3, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 1_000_000_000)
	seized, repaidLiq := core_v1.Liquidate(cross(cur), mktID, alice, 0, 100_000_000, liq, "")
	liqBal := storage_vault_v1.BalanceOfShares(liq)
	feeBal := storage_vault_v1.BalanceOfShares(coreAdm)
	if seized == 0 || repaidLiq == 0 || liqBal == 0 || liqBal+feeBal != seized {
		t.Fatalf("expected stGNOT liquidation to succeed cleanly: seized=%d liqBal=%d feeBal=%d", seized, liqBal, feeBal)
	}

	// 10. All 3 realms' CheckInvariants() MUST hold simultaneously!
	if err := CheckInvariants(); err != nil {
		t.Fatalf("adp_stgnot_v1.CheckInvariants failed: %v", err)
	}
	if err := storage_vault_v1.CheckInvariants(); err != nil {
		t.Fatalf("storage_vault_v1.CheckInvariants failed: %v", err)
	}
	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("core_v1.CheckInvariants failed: %v", err)
	}

	j := ExportStGnotAdapterJSON()
	if !strings.Contains(j, `"adapter_id":"stgnot"`) || !strings.Contains(j, `"total_harvests":1`) {
		t.Fatalf("unexpected ExportStGnotAdapterJSON: %s", j)
	}
}
