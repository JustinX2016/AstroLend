package storage_grants_v1

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/bounty_dutch_v1"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/storage_vault_v1"
	"gno.land/r/ausd/ausd"
)

const testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"

var (
	testGnot200 = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 600
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func TestDaoGrantRevShareRecoupmentAndRefundIsolation(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	dao := chain.PackageAddress("gno.land/r/test/grants_dao")
	lender := chain.PackageAddress("gno.land/r/test/grants_lender")
	dappDev := chain.PackageAddress("gno.land/r/test/grants_dapp")
	payer := chain.PackageAddress("gno.land/r/test/grants_user")
	approvedPath := "gno.land/r/demo/dapp_sponsored"

	// 1. Setup oracle + aUSD + storage_vault_v1
	setCtx(oracle_v2.Admin(), t0, nil)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), dao, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(dao, t0, nil)
	ausd.Mint(cross(cur), dao, 1_000_000_000)   // 1,000 aUSD
	ausd.Mint(cross(cur), payer, 2_000_000_000) // 2,000 aUSD

	setCtx(storage_vault_v1.Admin(), t0, nil)
	storage_vault_v1.ApprovePrunableRealm(cross(cur), approvedPath, true)
	storage_vault_v1.ApproveSponsor(cross(cur), dao, true)
	storage_vault_v1.AuthorizePaymaster(cross(cur), Address(), true)
	storage_vault_v1.SetBountyPolicy(cross(cur), bounty_dutch_v1.PolicyHandle())

	// Lender funds vault with 50 GNOT
	ug50 := chain.Coins{{Denom: "ugnot", Amount: 50_000_000}}
	testing.IssueCoins(storage_vault_v1.Address(), ug50)
	setCtx(lender, t0, ug50)
	storage_vault_v1.DepositGnot(cross(cur))

	// 2. DAO creates program & funds 100 aUSD (0% fee)
	setCtx(dao, t0, nil)
	pid := CreateGrantProgram(cross(cur), "Gno Ecosystem Incubator", 20_000_000, 100_000_000)
	ausd.Approve(cross(cur), Address(), 200_000_000)
	FundGrantProgram(cross(cur), pid, 100_000_000)
	prog, ok := GetProgram(pid)
	if !ok || prog.BudgetAusd != 100_000_000 || TreasuryFeeAusd() != 0 {
		t.Fatalf("expected 100M budget & 0 treasury fee on DAO funding: %+v", prog)
	}

	// 3. DAO sponsors a zero-upfront 5 GNOT ($10 value -> min 16 aUSD) lease with 30 aUSD deposit
	leaseID := SponsorRealmLease(
		cross(cur), pid, "ZeroUpfrontDapp", approvedPath, dappDev, dao,
		5_000_000, 30_000_000, 200_000, 1_000_000, 3_000_000, "",
	)
	prog, _ = GetProgram(pid)
	if prog.BudgetAusd != 70_000_000 || prog.AllocatedAusd != 30_000_000 {
		t.Fatalf("unexpected program state after sponsor: %+v", prog)
	}

	// Verify tenant CANNOT hijack or withdraw excess from sponsored lease on storage_vault_v1
	setCtx(dappDev, t0, nil)
	if r := revive(func() {
		storage_vault_v1.WithdrawExcessAusd(cross(cur), leaseID, 1_000_000, "")
	}); r == nil {
		t.Fatal("expected tenant WithdrawExcessAusd on sponsored lease to fail")
	}

	// 4. Route 100 aUSD of protocol revenue:
	//    5% platform fee = 5 aUSD (5_000_000)
	//    Net = 95 aUSD -> 60% TopUp = 57 aUSD, 40% DAO recoupment = 38 aUSD, capped at 30 aUSD InitialDeposit!
	//    So RecoupedAusd = 30 aUSD (30_000_000), TopUpAusd = 65 aUSD (65_000_000)!
	//    And cumulative 100 aUSD >= Tier2 (100 aUSD)!
	setCtx(payer, t0, nil)
	ausd.Approve(cross(cur), Address(), 500_000_000)
	topUp1, rec1, fee1 := RouteProtocolRevenue(cross(cur), leaseID, 100_000_000)
	if fee1 != 5_000_000 || rec1 != 30_000_000 || topUp1 != 65_000_000 {
		t.Fatalf("unexpected rev split #1: fee=%d rec=%d topUp=%d", fee1, rec1, topUp1)
	}
	sl, _ := GetSponsoredLease(leaseID)
	if sl.CreditTier != 2 || sl.RecoupedAusd != 30_000_000 {
		t.Fatalf("expected CreditTier=2 & full recoupment, got %+v", sl)
	}

	// Route second revenue batch (20 aUSD): since 100% recouped, recouped2 == 0, net 19 aUSD goes 100% to TopUpRentAusd!
	topUp2, rec2, fee2 := RouteProtocolRevenue(cross(cur), leaseID, 20_000_000)
	if fee2 != 1_000_000 || rec2 != 0 || topUp2 != 19_000_000 {
		t.Fatalf("unexpected rev split #2 post-recoupment: fee=%d rec=%d topUp=%d", fee2, rec2, topUp2)
	}

	// 5. Repay 5 GNOT storage & close sponsored lease -> 100% of refund goes to DAO program budget (0% fee), NOT dappDev!
	ug5 := chain.Coins{{Denom: "ugnot", Amount: 5_000_000}}
	testing.IssueCoins(storage_vault_v1.Address(), ug5)
	setCtx(dappDev, t0+10, ug5)
	storage_vault_v1.RepayStorageGnot(cross(cur), leaseID)

	preDappAusd := ausd.BalanceOf(dappDev)
	preProg, _ := GetProgram(pid)
	setCtx(dao, t0+10, nil)
	refunded := CloseSponsoredLease(cross(cur), leaseID)
	postProg, _ := GetProgram(pid)
	if refunded == 0 || postProg.BudgetAusd != preProg.BudgetAusd+refunded || ausd.BalanceOf(dappDev) != preDappAusd {
		t.Fatalf("expected full refund %d routed exclusively to DAO budget: pre=%d post=%d dapp=%d", refunded, preProg.BudgetAusd, postProg.BudgetAusd, ausd.BalanceOf(dappDev))
	}

	// DAO withdraws 10 aUSD unallocated grant cleanly (0% fee)
	preDao := ausd.BalanceOf(dao)
	WithdrawUnallocatedGrant(cross(cur), pid, 10_000_000, dao)
	if ausd.BalanceOf(dao)-preDao != 10_000_000 {
		t.Fatal("expected exact 10 aUSD DAO budget withdrawal")
	}

	// 6. Check invariants on both realms!
	if err := CheckInvariants(); err != nil {
		t.Fatalf("storage_grants_v1.CheckInvariants failed: %v", err)
	}
	if err := storage_vault_v1.CheckInvariants(); err != nil {
		t.Fatalf("storage_vault_v1.CheckInvariants failed: %v", err)
	}

	j := ExportGrantsJSON()
	if !strings.Contains(j, `"platform_fee_bps":500`) || !strings.Contains(j, `"credit_tier":2`) {
		t.Fatalf("unexpected ExportGrantsJSON: %s", j)
	}
	_ = types.ErrInvalidConfig
}
