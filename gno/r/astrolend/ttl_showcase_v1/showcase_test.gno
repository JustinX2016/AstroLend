package ttl_showcase_v1

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/bounty_dutch_v1"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/storage_grants_v1"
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
	ctx.Height = 700
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func TestShowcaseSponsoredBindingRevenueRoutingAndDutchSweep(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	dao := chain.PackageAddress("gno.land/r/test/show_dao")
	lender := chain.PackageAddress("gno.land/r/test/show_lender")
	trader := chain.PackageAddress("gno.land/r/test/show_trader")
	keeper := chain.PackageAddress("gno.land/r/test/show_keeper")
	showcasePath := "gno.land/r/astrolend/ttl_showcase_v1"

	// 1. Setup oracle + aUSD + storage_vault_v1 + storage_grants_v1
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
	ausd.Mint(cross(cur), dao, 500_000_000)
	ausd.Mint(cross(cur), trader, 100_000_000)

	setCtx(storage_vault_v1.Admin(), t0, nil)
	storage_vault_v1.ApprovePrunableRealm(cross(cur), showcasePath, true)
	storage_vault_v1.ApproveSponsor(cross(cur), dao, true)
	storage_vault_v1.AuthorizePaymaster(cross(cur), storage_grants_v1.Address(), true)
	storage_vault_v1.SetBountyPolicy(cross(cur), bounty_dutch_v1.PolicyHandle())

	ug40 := chain.Coins{{Denom: "ugnot", Amount: 40_000_000}}
	testing.IssueCoins(storage_vault_v1.Address(), ug40)
	setCtx(lender, t0, ug40)
	storage_vault_v1.DepositGnot(cross(cur))

	// 2. DAO sponsors ttl_showcase_v1 with 5 GNOT & 25 aUSD
	setCtx(dao, t0, nil)
	pid := storage_grants_v1.CreateGrantProgram(cross(cur), "Showcase Incubator", 20_000_000, 100_000_000)
	ausd.Approve(cross(cur), storage_grants_v1.Address(), 100_000_000)
	storage_grants_v1.FundGrantProgram(cross(cur), pid, 50_000_000)
	leaseID := storage_grants_v1.SponsorRealmLease(
		cross(cur), pid, "AstroShowcase", showcasePath, Admin(), dao,
		5_000_000, 25_000_000, 200_000, 1_000_000, 3_000_000, "",
	)

	// 3. Admin binds showcase directly to vault lease & configures 0.20 aUSD fee routed via storage_grants_v1
	setCtx(Admin(), t0, nil)
	BindToVaultLease(cross(cur), leaseID)
	SetRevenueConfig(cross(cur), leaseID, 200_000, true)

	// 4. Trader places ephemeral order (60s TTL), game session (120s TTL), oracle cache (30 days TTL)
	setCtx(trader, t0, nil)
	ausd.Approve(cross(cur), Address(), 5_000_000)
	_, expOrder := PlaceTempOrder(cross(cur), "ord_1", `{"px":"2.01","qty":"50"}`, 60)
	OpenGameSession(cross(cur), "gm_1", `{"players":2}`, 120)
	CacheOracleSnapshot(cross(cur), "GNOT", `{"usd8":"200000000"}`, 30*86_400)

	// Verify 3 * 0.20 aUSD = 600_000 uaUSD routed cleanly through grants paymaster!
	sl, _ := storage_grants_v1.GetSponsoredLease(leaseID)
	if sl.CumulativeRevenueAusd != 600_000 || totalFeesRouted != 600_000 {
		t.Fatalf("expected 600000 revenue routed through storage_grants_v1, got sl=%+v total=%d", sl, totalFeesRouted)
	}

	// 5. Verify OldestExpiredAt matches expOrder once expired & Dutch-auction SweepLease prunes expired entries!
	// t1 = expOrder + grace(300) + halfRamp(1800) => both ord_1 (t0+60) & gm_1 (t0+120) expired!
	t1 := expOrder + 300 + 1800
	oldest, hasOldest := AgedPrunableHandle().OldestExpiredAt(t1)
	if !hasOldest || oldest != expOrder {
		t.Fatalf("expected OldestExpiredAt=%d, got has=%v oldest=%d", expOrder, hasOldest, oldest)
	}

	setCtx(keeper, t1, nil)
	preKeeper := ausd.BalanceOf(keeper)
	pruned, _, payout := storage_vault_v1.SweepLease(cross(cur), leaseID, 10, 400_000, "")
	if pruned != 2 || payout == 0 || uint64(ausd.BalanceOf(keeper))-uint64(preKeeper) != payout {
		t.Fatalf("expected SweepLease pruned=2 payout>0, got pruned=%d payout=%d", pruned, payout)
	}
	if AgedPrunableHandle().OldestExpiredAt(t1); PrunableHandle().ExpiredCount(t1) != 0 {
		t.Fatalf("expected 0 remaining expired entries after sweep, got %d", PrunableHandle().ExpiredCount(t1))
	}

	// 6. Verify invariants hold across both storage_vault_v1 and storage_grants_v1
	if err := storage_vault_v1.CheckInvariants(); err != nil {
		t.Fatalf("storage_vault_v1.CheckInvariants failed: %v", err)
	}
	if err := storage_grants_v1.CheckInvariants(); err != nil {
		t.Fatalf("storage_grants_v1.CheckInvariants failed: %v", err)
	}
	j := ExportShowcaseJSON()
	if !strings.Contains(j, `"total_pruned":2`) || !strings.Contains(j, `"total_fees_routed":600000`) {
		t.Fatalf("unexpected ExportShowcaseJSON: %s", j)
	}
}
