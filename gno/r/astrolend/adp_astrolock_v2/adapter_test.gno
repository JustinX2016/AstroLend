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
	"gno.land/r/nt/grc20reg/v0"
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
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 200_000, 300_000, 0)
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
	if DefaultMinPledgeUSD6 != 100_000_000 {
		t.Fatalf("expected DefaultMinPledgeUSD6=$100, got %d", DefaultMinPledgeUSD6)
	}
	SetMinPledgeUSD6(cross(cur), 10_000_000)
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
	if rDirect := revive(func() {
		ConfigurePool(cross(cur), poolKey, mock_weth.RegistryKey, 8, "GNOT/USD", "weth", ausd.RegistryKey, 6, "AUSD/USD", "", 4500, 0, true)
	}); rDirect == nil {
		t.Fatal("expected direct ConfigurePool haircut change while totalSupply>0 to panic timelock")
	}
	ProposePoolHaircut(cross(cur), poolKey, 4500)
	tBase := t0 + 30 + DefaultGovTimelockSec
	setCtx(Admin(), tBase)
	AcceptPoolHaircut(cross(cur))

	setCtx(liq, tBase+5)
	ausd.Approve(cross(cur), core_v1.Address(), 20_000_000_000)
	seized, liqRepaid := core_v1.Liquidate(cross(cur), mktAllp, alice, 0, postPos.BorrowShares, liq, testGnot200+"||"+testGnot200)
	if seized == 0 || liqRepaid == 0 {
		t.Fatalf("expected full liquidation of allp_v2 collateral, got seized=%d repaid=%d", seized, liqRepaid)
	}

	setCtx(alice, tBase+10)
	remPos := core_v1.GetPosition(mktAllp, alice)
	if remPos.Collateral > 0 {
		core_v1.WithdrawCollateral(cross(cur), mktAllp, remPos.Collateral, alice, liq, "")
	}
	setCtx(coreAdm, tBase+11)
	if admBal := BalanceOf(coreAdm); admBal > 0 {
		TransferReceipt(cross(cur), liq, admBal)
	}
	aliceWethPreClaim := mock_weth.BalanceOf(alice)
	setCtx(liq, tBase+12)
	ClaimLock(cross(cur), lockID)
	if mock_weth.BalanceOf(alice) <= aliceWethPreClaim {
		t.Fatalf("expected ClaimLock to sweep unclaimed LP fees to Alice before transferring lock")
	}

	// Two-step admin handover check
	setCtx(Admin(), tBase+13)
	ProposeAdmin(cross(cur), trader)
	setCtx(trader, tBase+13)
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

func TestAstroLockV2SecurityRegressions(cur realm, t *testing.T) {
	t1 := int64(1700000100) + 88_000
	bob := chain.PackageAddress("gno.land/r/test/lock_bob_reg")
	eve := chain.PackageAddress("gno.land/r/test/lock_eve_reg")
	liq := chain.PackageAddress("gno.land/r/test/lock_liq")
	trader := chain.PackageAddress("gno.land/r/test/lock_trader")
	buyer := chain.PackageAddress("gno.land/r/test/lock_buyer_reg")
	poolKey := PrimaryPoolKey()
	mktAllp := BoundMarketID()

	// Restore $100 DefaultMinPledgeUSD6 & fund test actors.
	setCtx(Admin(), t1)
	SetMinPledgeUSD6(cross(cur), DefaultMinPledgeUSD6)

	setCtx(mock_weth.Admin(), t1)
	mock_weth.AdminMint(cross(cur), bob, 15_000_000_000)
	mock_weth.AdminMint(cross(cur), eve, 15_000_000_000)

	setCtx(core_v1.Admin(), t1)
	ausd.Mint(cross(cur), bob, 500_000_000)
	ausd.Mint(cross(cur), eve, 500_000_000)
	ausd.Mint(cross(cur), buyer, 2_000_000_000)

	// ALK-H7: Reject locks exceeding MaxRemainingLockSec (4y)
	setCtx(bob, t1)
	mock_weth.Approve(cross(cur), astroswap.VaultAddress(), 6_000_000_000)
	ausd.Approve(cross(cur), astroswap.VaultAddress(), 120_000_000)
	badNft := astroswap.AddLiquidity(cross(cur), mock_weth.RegistryKey, ausd.RegistryKey, 30, 5_000_000_000, 100_000_000, 0, 0)
	astroswap.Approve(cross(cur), astroswap.VaultAddress(), badNft)
	badLock := astrolock.LockLPPosition(cross(cur), "astroswap", badNft, t1+MaxRemainingLockSec+3600, false, 0, bob, "TooLong", "ALK-H7")
	if rLong := revive(func() {
		ReservePledge(cross(cur), badLock)
	}); rLong == nil {
		t.Fatal("ALK-H7: expected >4y lock ReservePledge to panic")
	}

	// Bob pledges a valid >$100 LP position
	mock_weth.Approve(cross(cur), astroswap.VaultAddress(), 6_000_000_000)
	ausd.Approve(cross(cur), astroswap.VaultAddress(), 120_000_000)
	nftBob := astroswap.AddLiquidity(cross(cur), mock_weth.RegistryKey, ausd.RegistryKey, 30, 5_000_000_000, 100_000_000, 0, 0)
	astroswap.Approve(cross(cur), astroswap.VaultAddress(), nftBob)
	bobLock := astrolock.LockLPPosition(cross(cur), "astroswap", nftBob, t1+86400*180, false, 0, bob, "BobLP", "ALK-C1")
	ReservePledge(cross(cur), bobLock)
	astrolock.TransferLockOwnership(cross(cur), bobLock, Address())
	bobShares := PledgeLock(cross(cur), bobLock, testGnot200+"||"+testGnot200)
	if bobShares < DefaultMinPledgeUSD6 {
		t.Fatalf("expected bobShares >= $100, got %d", bobShares)
	}

	// ALK-H7: Pause-safe oracle pricing must still succeed while paused
	setCtx(Admin(), t1+1)
	SetPaused(cross(cur), true)
	_, _, okPaused := OracleHandle().GetPriceUSD8(cross(cur), FeedID, AusdFeedID, testGnot200+"||"+testGnot200)
	if !okPaused {
		t.Fatal("ALK-H7: expected GetPriceUSD8 to remain functional while adapter paused")
	}
	SetPaused(cross(cur), false)

	// ALK-C3: Depositor with pledged shares cannot TransferReceipt
	setCtx(bob, t1+2)
	if rXfer := revive(func() {
		TransferReceipt(cross(cur), eve, 1_000_000)
	}); rXfer == nil {
		t.Fatal("ALK-C3: expected TransferReceipt while getUserPledged(bob)>0 to panic")
	}

	// Bob supplies & borrows near LLTV (40% of ~$110 = $44 max -> borrow $42)
	core_v1.SupplyCollateral(cross(cur), mktAllp, bobShares, bob, "")
	core_v1.Borrow(cross(cur), mktAllp, 42_000_000, 0, bob, bob, testGnot200+"||"+testGnot200)

	// Timelock haircut raise 4500 -> 5000 pushes Bob into liquidation ($100 * 40% = $40 < $42)
	setCtx(Admin(), t1+3)
	ProposePoolHaircut(cross(cur), poolKey, 5000)
	tAfter := t1 + 3 + DefaultGovTimelockSec
	setCtx(Admin(), tAfter)
	AcceptPoolHaircut(cross(cur))

	// ALK-C1: Execute ~46% partial liquidation on Bob
	setCtx(liq, tAfter+5)
	posBob := core_v1.GetPosition(mktAllp, bob)
	halfDebtShares := posBob.BorrowShares / 2
	ausd.Approve(cross(cur), core_v1.Address(), 100_000_000)
	seizedPart, _ := core_v1.Liquidate(cross(cur), mktAllp, bob, 0, halfDebtShares, liq, testGnot200+"||"+testGnot200)
	if seizedPart == 0 || seizedPart >= bobShares {
		t.Fatalf("expected partial seizure, got seizedPart=%d bobShares=%d", seizedPart, bobShares)
	}
	// ClaimLock must fail with partial shares, while BuyoutSeizedLock succeeds at Dutch auction price
	if rPartialClaim := revive(func() {
		ClaimLock(cross(cur), bobLock)
	}); rPartialClaim == nil {
		t.Fatal("expected ClaimLock on partial shares to panic")
	}

	setCtx(buyer, tAfter+5+1800) // 50% through DefaultBuyoutAuctionSec (3600s)
	ausd.Approve(cross(cur), Address(), 500_000_000)
	ausdPaid := BuyoutSeizedLock(cross(cur), bobLock, 0, testGnot200+"||"+testGnot200)
	if ausdPaid < 105_000_000 {
		t.Fatalf("ALK-C1: expected Dutch auction buyout above 50%% floor, got %d", ausdPaid)
	}

	// ALK-C2: While buyoutPoolAusd > 0, fresh pledger Eve mints against active locks only & cannot redeem buyout
	setCtx(eve, tAfter+5+1801)
	mock_weth.Approve(cross(cur), astroswap.VaultAddress(), 6_000_000_000)
	ausd.Approve(cross(cur), astroswap.VaultAddress(), 120_000_000)
	nftEve := astroswap.AddLiquidity(cross(cur), mock_weth.RegistryKey, ausd.RegistryKey, 30, 5_500_000_000, 110_000_000, 0, 0)
	astroswap.Approve(cross(cur), astroswap.VaultAddress(), nftEve)
	eveLock := astrolock.LockLPPosition(cross(cur), "astroswap", nftEve, tAfter+86400*180, false, 0, eve, "EveLP", "ALK-C2")
	ReservePledge(cross(cur), eveLock)
	astrolock.TransferLockOwnership(cross(cur), eveLock, Address())
	eveShares := PledgeLock(cross(cur), eveLock, testGnot200+"||"+testGnot200)
	if eveShares < 100_000_000 || eveShares > 120_000_000 {
		t.Fatalf("ALK-C2: expected eveShares ~110M unaffected by buyout pool, got %d", eveShares)
	}
	if rStealBuyout := revive(func() {
		RedeemBuyoutAusd(cross(cur), eveShares)
	}); rStealBuyout == nil {
		t.Fatal("ALK-C2: expected non-seized fresh pledger RedeemBuyoutAusd to panic ErrUnauthorized")
	}

	// Both liquidator and partially-liquidated Bob redeem their pro-rata buyout shares cleanly
	setCtx(liq, tAfter+5+1802)
	liqBal := BalanceOf(liq)
	liqAusdOut := RedeemBuyoutAusd(cross(cur), liqBal)
	if liqAusdOut == 0 {
		t.Fatal("expected liquidator to redeem buyout aUSD")
	}
	setCtx(bob, tAfter+5+1803)
	bobCorePos := core_v1.GetPosition(mktAllp, bob)
	ausd.Approve(cross(cur), core_v1.Address(), 100_000_000)
	core_v1.Repay(cross(cur), mktAllp, 0, bobCorePos.BorrowShares, bob)
	bobCoreAfter := core_v1.GetPosition(mktAllp, bob)
	if bobCoreAfter.Collateral > 0 {
		core_v1.WithdrawCollateral(cross(cur), mktAllp, bobCoreAfter.Collateral, bob, bob, "")
	}
	bobAusdOut := RedeemBuyoutAusd(cross(cur), BalanceOf(bob))
	coreAdm := core_v1.Admin()
	if admBal := BalanceOf(coreAdm); admBal > 0 {
		setCtx(coreAdm, tAfter+5+1804)
		RedeemBuyoutAusd(cross(cur), admBal)
	}
	if bobAusdOut == 0 || buyoutPoolShares != 0 || buyoutPoolAusd != 0 {
		t.Fatalf("expected Bob+feeRecipient residual buyout redemption to drain pool, bobAusdOut=%d poolShares=%d poolAusd=%d", bobAusdOut, buyoutPoolShares, buyoutPoolAusd)
	}

	// ALK-H6: HarvestAndRepay resets approvals to zero & enforces harvestCooldownSec
	setCtx(eve, tAfter+5+1805)
	core_v1.SupplyCollateral(cross(cur), mktAllp, eveShares, eve, "")
	core_v1.Borrow(cross(cur), mktAllp, 10_000_000, 0, eve, eve, testGnot200+"||"+testGnot200)
	setCtx(trader, tAfter+5+1810)
	astroswap.SwapExactIn(cross(cur), poolKey, false, 50_000_000, 1)
	setCtx(liq, tAfter+5+1820)
	hRepaid := HarvestAndRepay(cross(cur), eveLock, mktAllp, testGnot200+"||"+testGnot200)
	if hRepaid == 0 {
		t.Fatal("expected non-zero harvest repayment")
	}
	if al := grc20reg.MustGet(ausd.RegistryKey).Allowance(Address(), core_v1.Address()); al != 0 {
		t.Fatalf("ALK-H6: expected zero residual core_v1 allowance after HarvestAndRepay, got %d", al)
	}
	if rCooldown := revive(func() {
		HarvestAndRepay(cross(cur), eveLock, mktAllp, testGnot200+"||"+testGnot200)
	}); rCooldown == nil {
		t.Fatal("ALK-H6: expected repeat HarvestAndRepay within cooldown to panic")
	}

	if err := CheckInvariants(); err != nil {
		t.Fatalf("regression adp_astrolock_v2 CheckInvariants failed: %v", err)
	}
	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("regression core_v1 CheckInvariants failed: %v", err)
	}
}
