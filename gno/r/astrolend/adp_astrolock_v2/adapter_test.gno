package adp_astrolock_v2

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/swap_desk_v2"
	"gno.land/r/astrolock/astrolock"
	"gno.land/r/astrolock/astroswap"
	"gno.land/r/ausd/ausd"
	"gno.land/r/ausd/mock_bridged/mock_weth"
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

func TestJSONParsingRealOnyxFormatAndFairLPManipulationResistance(t *testing.T) {
	onyxLock := `{"id":1,"kind":"lp_nft","status":"locked","owner":"` + selfAddr.String() + `","creator":"g1abc","feeRecipient":"` + selfAddr.String() + `","adapterId":"astroswap","tokenId":"1","position":{"poolKey":"k1:k2:30","liquidity":"632455532"}}`
	if jsonGetString(onyxLock, "kind") != "lp_nft" || jsonGetString(onyxLock, "poolKey") != "k1:k2:30" {
		t.Fatal("failed to parse Onyx GetLockJSON")
	}
	liq, ok := jsonGetU64(onyxLock, "liquidity")
	if !ok || liq != 632455532 || jsonGetBool(onyxLock, "withdrawn") {
		t.Fatalf("unexpected lock JSON parse: liq=%d ok=%v", liq, ok)
	}

	cfg := &PoolConfig{
		PoolKey:        "weth:ausd:30",
		Token0Decimals: 8,
		Token0FeedID:   "ETH/USD",
		Token1Decimals: 6,
		Token1FeedID:   "AUSD/USD",
		HaircutBps:     1500,
		Enabled:        true,
	}
	balVal, ok1 := computeFairLPValueUSD6(cfg, poolSnapshot{Reserve0: 100_000_000, Reserve1: 200_000_000_000, TotalLiquidity: 1_000_000}, 1_000_000, 2000_00000000, 1_00000000)
	skewVal, ok2 := computeFairLPValueUSD6(cfg, poolSnapshot{Reserve0: 400_000_000, Reserve1: 50_000_000_000, TotalLiquidity: 1_000_000}, 1_000_000, 2000_00000000, 1_00000000)
	if !ok1 || !ok2 {
		t.Fatal("fair LP valuation failed")
	}
	if skewVal > balVal+2 || balVal > skewVal+2 {
		t.Fatalf("geometric mean violated manipulation resistance: bal=%d skew=%d", balVal, skewVal)
	}
	// 1 ETH ($2,000) + 200,000 aUSD ($200,000) => 2*sqrt(2000*200000) = $40,000 raw, * 0.85 = $34,000
	if balVal < 33_999_000_000 || balVal > 34_001_000_000 {
		t.Fatalf("unexpected fair LP value: got %d", balVal)
	}
}

func TestSelfRepayingLPLoanAndNonDestructiveLiquidation(cur realm, t *testing.T) {
	t0 := int64(1700000105)
	alice := chain.PackageAddress("gno.land/r/test/lock_alice")
	trader := chain.PackageAddress("gno.land/r/test/lock_trader")
	lender := chain.PackageAddress("gno.land/r/test/lock_lender")
	liq := chain.PackageAddress("gno.land/r/test/lock_liq")

	setCtx(oracle_v2.Admin(), t0)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	setCtx(astrolock.Admin(), t0)
	astrolock.RegisterAdapter(cross(cur), "astroswap", astroswap.AdapterHandle())

	setCtx(mock_weth.Admin(), t0)
	mock_weth.AdminMint(cross(cur), alice, 2_000_000_000)
	mock_weth.AdminMint(cross(cur), trader, 5_000_000_000)
	mock_weth.AdminMint(cross(cur), Admin(), 5_000_000_000)

	setCtx(ausd.Admin(), t0)
	ausd.SetMinter(cross(cur), core_v1.Admin(), true)
	ausd.SetGlobalDebtCap(cross(cur), 1_000_000_000_000_000)
	setCtx(core_v1.Admin(), t0)
	ausd.Mint(cross(cur), alice, 50_000_000_000)
	ausd.Mint(cross(cur), trader, 50_000_000_000)
	ausd.Mint(cross(cur), lender, 50_000_000_000)
	ausd.Mint(cross(cur), liq, 20_000_000_000)
	ausd.Mint(cross(cur), Admin(), 50_000_000_000)

	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t0)
	core_v1.AuthorizeModule(cross(cur), irm_adaptive.Address(), true)
	core_v1.AuthorizeModule(cross(cur), oracle_adapter.Address(), true)
	core_v1.AuthorizeModule(cross(cur), Address(), true)
	core_v1.EnableLLTV(cross(cur), 4000, true)

	setCtx(irm_adaptive.Admin(), t0)
	irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")

	setCtx(oracle_adapter.Admin(), t0)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)
	oracle_adapter.RegisterInCore(cross(cur), "astro_oracle_v2")

	setCtx(swap_desk_v2.Admin(), t0)
	swap_desk_v2.AuthorizeCaller(cross(cur), Address(), true)
	swap_desk_v2.ConfigureAsset(cross(cur), "weth", uint8(types.AssetGRC20), mock_weth.RegistryKey, 8, "GNOT/USD", "adapter", 20, 100_000_000_000, true)
	setCtx(coreAdm, t0)
	ausd.Approve(cross(cur), swap_desk_v2.Address(), 20_000_000_000)
	swap_desk_v2.FundAusd(cross(cur), 20_000_000_000)
	mock_weth.Approve(cross(cur), swap_desk_v2.Address(), 1_000_000_000)
	swap_desk_v2.FundAsset(cross(cur), "weth", 1_000_000_000)

	poolKey := mock_weth.RegistryKey + ":" + ausd.RegistryKey + ":30"
	setCtx(Admin(), t0)
	ConfigurePool(cross(cur), poolKey, mock_weth.RegistryKey, 8, "GNOT/USD", "weth", ausd.RegistryKey, 6, "AUSD/USD", "", DefaultHaircutBps, 0, true)

	// P0-4 regression: configuring a second enabled pool on the same adapter MUST panic
	if rSecondPool := revive(func() {
		ConfigurePool(cross(cur), "second:pool:30", mock_weth.RegistryKey, 8, "GNOT/USD", "weth", ausd.RegistryKey, 6, "AUSD/USD", "", DefaultHaircutBps, 0, true)
	}); rSecondPool == nil {
		t.Fatal("expected configuring second enabled pool on single-pool adapter to panic")
	}

	RegisterInCore(cross(cur))
	if !core_v1.HasAssetAdapter(AdapterID) || !core_v1.HasOracle(OracleID) {
		t.Fatal("adp_astrolock adapter or oracle not registered in core_v1")
	}

	setCtx(coreAdm, t0)
	mktAllp := core_v1.CreateMarketParams(
		cross(cur),
		uint8(types.AssetGRC20), "ausd", ausd.RegistryKey, 6,
		uint8(types.AssetCustomAdapter), AdapterID, AdapterID, 6,
		OracleID, FeedID, AusdFeedID, "", "", "adaptive_v1",
		4000, 100_000_000_000, 80_000_000_000, 1000,
	)
	setCtx(Admin(), t0)
	SetBoundMarket(cross(cur), mktAllp)

	setCtx(lender, t0)
	ausd.Approve(cross(cur), core_v1.Address(), 20_000_000_000)
	core_v1.Supply(cross(cur), mktAllp, 20_000_000_000, 0, lender)

	setCtx(alice, t0)
	mock_weth.Approve(cross(cur), astroswap.VaultAddress(), 1_000_000_000)
	ausd.Approve(cross(cur), astroswap.VaultAddress(), 20_000_000)
	nftID := astroswap.AddLiquidity(cross(cur), mock_weth.RegistryKey, ausd.RegistryKey, 30, 1_000_000_000, 20_000_000, 0, 0)
	astroswap.Approve(cross(cur), astroswap.VaultAddress(), nftID)
	// Intentionally set initial feeRecipient = trader (third party) to verify PledgeLock forces FeeRecipient = Address().
	lockID := astrolock.LockLPPosition(cross(cur), "astroswap", nftID, t0+86400*180, false, 0, trader, "Test LP", "Self-repaying")
	ReservePledge(cross(cur), lockID)
	astrolock.TransferLockOwnership(cross(cur), lockID, Address())

	// Front-runner trying to steal Alice's newly transferred lock MUST fail ErrNotReserved.
	setCtx(liq, t0+1)
	rFrontRun := revive(func() {
		PledgeLock(cross(cur), lockID, testGnot200)
	})
	if rFrontRun == nil {
		t.Fatal("expected front-runner PledgeLock without reservation to fail")
	}

	setCtx(alice, t0+1)
	shares := PledgeLock(cross(cur), lockID, testGnot200+"||"+testGnot200)
	if jsonGetString(astrolock.GetLockJSON(lockID), "feeRecipient") != Address().String() {
		t.Fatalf("expected PledgeLock to normalize feeRecipient to adapter %s, got %s", Address().String(), astrolock.GetLockJSON(lockID))
	}
	if shares == 0 || BalanceOf(alice) != shares {
		t.Fatalf("unexpected pledged shares: %d bal=%d", shares, BalanceOf(alice))
	}
	if shares < 33_000_000 || shares > 35_000_000 {
		t.Fatalf("expected ~34M shares ($34), got %d", shares)
	}

	// P0-4 dust pledge rejection (< $10 MinPledgeUSD6)
	mock_weth.Approve(cross(cur), astroswap.VaultAddress(), 50_000_000)
	ausd.Approve(cross(cur), astroswap.VaultAddress(), 1_000_000)
	dustNftID := astroswap.AddLiquidity(cross(cur), mock_weth.RegistryKey, ausd.RegistryKey, 30, 50_000_000, 1_000_000, 0, 0)
	astroswap.Approve(cross(cur), astroswap.VaultAddress(), dustNftID)
	dustLockID := astrolock.LockLPPosition(cross(cur), "astroswap", dustNftID, t0+86400*180, false, 0, alice, "Dust LP", "Dust")
	ReservePledge(cross(cur), dustLockID)
	astrolock.TransferLockOwnership(cross(cur), dustLockID, Address())
	if rDust := revive(func() {
		PledgeLock(cross(cur), dustLockID, testGnot200+"||"+testGnot200)
	}); rDust == nil {
		t.Fatal("expected <$10 dust pledge to panic MinPledgeUSD6")
	}
	if rCancel := revive(func() {
		CancelReservePledge(cross(cur), dustLockID)
	}); rCancel == nil {
		t.Fatal("expected CancelReservePledge after ownership transfer to selfAddr to panic ErrInvalidLock")
	}
	ReclaimUnpledgedLock(cross(cur), dustLockID)

	setCtx(alice, t0+2)
	core_v1.SupplyCollateral(cross(cur), mktAllp, shares, alice, "")
	core_v1.Borrow(cross(cur), mktAllp, 12_000_000, 0, alice, alice, testGnot200+"||"+testGnot200)

	setCtx(trader, t0+10)
	mock_weth.Approve(cross(cur), astroswap.VaultAddress(), 2_000_000_000)
	ausd.Approve(cross(cur), astroswap.VaultAddress(), 50_000_000_000)
	astroswap.SwapExactIn(cross(cur), poolKey, true, 1_000_000_000, 1)
	astroswap.SwapExactIn(cross(cur), poolKey, false, 100_000_000, 1)

	prePos := core_v1.GetPosition(mktAllp, alice)
	setCtx(liq, t0+20)
	repaid := HarvestAndRepay(cross(cur), lockID, mktAllp, testGnot200+"||"+testGnot200)
	postPos := core_v1.GetPosition(mktAllp, alice)
	if repaid == 0 || postPos.BorrowShares >= prePos.BorrowShares {
		t.Fatalf("expected auto-repay > 0, got repaid=%d preShares=%d postShares=%d", repaid, prePos.BorrowShares, postPos.BorrowShares)
	}

	setCtx(liq, t0+25)
	rSteal := revive(func() {
		ClaimLock(cross(cur), lockID)
	})
	if rSteal == nil {
		t.Fatal("expected ClaimLock by third party to fail while Alice is solvent")
	}

	// Generate fresh unclaimed fees & confirm full-lock ClaimLock sweeps them to Alice before transfer
	setCtx(trader, t0+26)
	astroswap.SwapExactIn(cross(cur), poolKey, true, 500_000_000, 1)

	setCtx(Admin(), t0+30)
	ConfigurePool(cross(cur), poolKey, mock_weth.RegistryKey, 8, "GNOT/USD", "weth", ausd.RegistryKey, 6, "AUSD/USD", "", 4500, 0, true)

	setCtx(liq, t0+35)
	ausd.Approve(cross(cur), core_v1.Address(), 20_000_000_000)
	seized, liqRepaid := core_v1.Liquidate(cross(cur), mktAllp, alice, 0, postPos.BorrowShares, liq, testGnot200+"||"+testGnot200)
	if seized == 0 || liqRepaid == 0 {
		t.Fatalf("expected full liquidation of allp_v2 collateral, got seized=%d repaid=%d", seized, liqRepaid)
	}

	setCtx(alice, t0+40)
	remPos := core_v1.GetPosition(mktAllp, alice)
	if remPos.Collateral > 0 {
		core_v1.WithdrawCollateral(cross(cur), mktAllp, remPos.Collateral, alice, liq, "")
	}
	setCtx(coreAdm, t0+41)
	if admBal := BalanceOf(coreAdm); admBal > 0 {
		TransferReceipt(cross(cur), liq, admBal)
	}
	aliceWethPreClaim := mock_weth.BalanceOf(alice)
	setCtx(liq, t0+42)
	ClaimLock(cross(cur), lockID)
	if mock_weth.BalanceOf(alice) <= aliceWethPreClaim {
		t.Fatalf("expected ClaimLock to sweep unclaimed LP fees to Alice before transferring lock")
	}

	// Two-step admin handover check
	setCtx(Admin(), t0+43)
	ProposeAdmin(cross(cur), trader)
	setCtx(trader, t0+43)
	AcceptAdmin(cross(cur))
	if Admin() != trader {
		t.Fatalf("expected trader Admin(), got %s", Admin())
	}

	lj := astrolock.GetLockJSON(lockID)
	if jsonGetString(lj, "owner") != liq.String() || jsonGetBool(lj, "withdrawn") {
		t.Fatalf("expected non-destructive lock transfer to liq without unlocking, got %s", lj)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("adp_astrolock CheckInvariants failed: %v", err)
	}
	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("core_v1 CheckInvariants failed: %v", err)
	}
	if !strings.Contains(ExportAstroLockAdapterJSON(), `"active_lock_count":0`) {
		t.Fatalf("expected 0 active locks after claim, got %s", ExportAstroLockAdapterJSON())
	}
	_ = fp.WAD
}
