package storage_pool_v1

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/ttl"
	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	testGnot200   = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
	// GNOT/USD = $20.00 (signed price = 2000000000? no, use safeMode / verified price = $2.00 first, then simulate price surge in mock or configure oracle)
)

type mockConsumerRealm struct {
	store *ttl.Store
}

func (m *mockConsumerRealm) PruneExpired(_ realm, maxItems int) (uint64, uint64) {
	return m.store.Prune(maxItems, time.Now().Unix())
}

func (m *mockConsumerRealm) ExpiredCount(now int64) uint64 {
	return m.store.ExpiredCount(now)
}

func (m *mockConsumerRealm) StatsJSON(now int64) string {
	return m.store.StatsJSON(now)
}

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 300
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func assertPanicErr(t *testing.T, label string, want error, fn func()) {
	t.Helper()
	r := revive(fn)
	if r == nil {
		t.Fatalf("%s: expected panic %v, got nil", label, want)
	}
	err, ok := r.(error)
	if !ok || !errors.Is(err, want) {
		t.Fatalf("%s: expected %v, got %v", label, want, r)
	}
}

func TestStoragePoolFullLifecycleRentSweepBountyAndLiquidation(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	adm := Admin()
	lender := chain.PackageAddress("gno.land/r/test/sp_lender")
	tenant := chain.PackageAddress("gno.land/r/test/sp_tenant")
	sponsor := chain.PackageAddress("gno.land/r/test/sp_sponsor")
	keeper := chain.PackageAddress("gno.land/r/test/sp_keeper")
	liquidator := chain.PackageAddress("gno.land/r/test/sp_liq")

	// 1. Setup Oracle ($2.00 GNOT, $1.00 AUSD fixed peg) & mint aUSD
	setCtx(oracle_v2.Admin(), t0, nil)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), tenant, 100_000_000) // 100 aUSD

	// 2. Lender deposits 20 GNOT (20_000_000 ugnot)
	ug20 := chain.Coins{{Denom: "ugnot", Amount: 20_000_000}}
	testing.IssueCoins(selfAddr, ug20)
	setCtx(lender, t0, ug20)
	shares := DepositGnot(cross(cur))
	if shares != 20_000_000 || totalGnotAssets != 20_000_000 || idleUgnot != 20_000_000 {
		t.Fatalf("unexpected DepositGnot state: shares=%d assets=%d idle=%d", shares, totalGnotAssets, idleUgnot)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("invariant failed after DepositGnot: %v", err)
	}

	// 3. Tenant opens lease for 10 GNOT ($20 USD @ $2 GNOT) with under-collateralized 20 aUSD -> MUST panic!
	setCtx(tenant, t0, nil)
	ausd.Approve(cross(cur), selfAddr, 100_000_000)
	assertPanicErr(t, "undercollateralized lease", types.ErrInsufficientHealth, func() {
		OpenLease(cross(cur), "UnderColl", "gno.land/r/test/demo", sponsor, 10_000_000, 20_000_000, 500_000, 5_000_000, "")
	})

	// Open properly collateralized lease: 10 GNOT ($20) backed by 35 aUSD (175% >= 135%), bounty $0.50/item
	leaseID := OpenLease(cross(cur), "AstroBoard", "gno.land/r/test/demo", sponsor, 10_000_000, 35_000_000, 500_000, 5_000_000, "")
	if leaseID != 1 || totalLeasedGnot != 10_000_000 || idleUgnot != 10_000_000 {
		t.Fatalf("unexpected OpenLease state: id=%d leased=%d idle=%d", leaseID, totalLeasedGnot, idleUgnot)
	}

	// Bind ttl.Prunable consumer store with 2 short TTL entries (60s) + 1 long entry (1d)
	mockStore := ttl.NewStore(60, 365*86_400)
	b1, _ := mockStore.Set("k1", "expired order 1", tenant, 60, t0)
	b2, _ := mockStore.Set("k2", "expired order 2", tenant, 60, t0)
	_, _ = mockStore.Set("k3", "active order 3", tenant, 90*86_400, t0)
	BindPrunable(cross(cur), leaseID, &mockConsumerRealm{store: mockStore})

	// Cannot withdraw leased GNOT beyond idleUgnot
	setCtx(lender, t0, nil)
	assertPanicErr(t, "withdraw > idle", types.ErrInsufficientLiq, func() {
		WithdrawGnot(cross(cur), 15_000_000, 0)
	})

	// 4. Advance 30 days -> Accrue rent & Lender claims real aUSD yield!
	t1 := t0 + 30*86_400
	setCtx(keeper, t1, nil)
	rentCharged := AccrueLeaseRent(cross(cur), leaseID)
	if rentCharged == 0 {
		t.Fatal("expected positive rent accrued after 30 days")
	}
	pending := PendingYieldAusd(lender)
	if pending == 0 {
		t.Fatal("expected positive pending aUSD yield for spGNOT lender")
	}
	setCtx(lender, t1, nil)
	claimed := ClaimYield(cross(cur))
	if claimed != pending || uint64(ausd.BalanceOf(lender)) != claimed {
		t.Fatalf("ClaimYield mismatch: claimed=%d pending=%d bal=%d", claimed, pending, ausd.BalanceOf(lender))
	}

	// 5. Sweep expired TTL records as permissionless keeper -> physically prunes 2 entries + pays aUSD bounty!
	setCtx(keeper, t1, nil)
	pruned, freedBytes, bounty := SweepLease(cross(cur), leaseID, 10)
	if pruned != 2 || freedBytes != b1+b2 || bounty != 1_000_000 {
		t.Fatalf("unexpected SweepLease result: pruned=%d freed=%d wantFreed=%d bounty=%d", pruned, freedBytes, b1+b2, bounty)
	}
	if uint64(ausd.BalanceOf(keeper)) != bounty {
		t.Fatalf("keeper did not receive aUSD bounty: got %d want %d", ausd.BalanceOf(keeper), bounty)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("invariant failed after SweepLease: %v", err)
	}

	// 6. Advance another 500 days so rent drains AusdBalance below 110% maintenance -> LiquidateLease!
	t2 := t1 + 500*86_400
	setCtx(keeper, t2, nil)
	_ = AccrueLeaseRent(cross(cur), leaseID)
	l := mustGetLease(leaseID)
	// Ensure health < 110% by advancing once more if buffer is still slightly above $22
	for l.AusdBalance >= 22_000_000 {
		t2 += 200 * 86_400
		setCtx(keeper, t2, nil)
		_ = AccrueLeaseRent(cross(cur), leaseID)
	}

	setCtx(oracle_adapter.Admin(), t2, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0) // keep dev timestamp valid

	repayCoins := chain.Coins{{Denom: "ugnot", Amount: 10_000_000}}
	testing.IssueCoins(selfAddr, repayCoins)
	setCtx(liquidator, t2, repayCoins)
	repaid, seized := LiquidateLease(cross(cur), leaseID, "")
	if repaid != 10_000_000 || seized == 0 {
		t.Fatalf("unexpected LiquidateLease: repaid=%d seized=%d", repaid, seized)
	}
	if totalLeasedGnot != 0 || idleUgnot != 20_000_000 {
		t.Fatalf("expected full principal repaid: leased=%d idle=%d", totalLeasedGnot, idleUgnot)
	}

	// 7. Tenant closes lease & reclaims remaining aUSD; Lender withdraws all 20 GNOT!
	setCtx(tenant, t2, nil)
	_ = CloseLease(cross(cur), leaseID)

	setCtx(lender, t2, nil)
	withdrawn, burned := WithdrawGnot(cross(cur), 0, shares)
	if withdrawn != 20_000_000 || burned != shares || totalGnotAssets != 0 || totalShares != 0 {
		t.Fatalf("WithdrawGnot mismatch: withdrawn=%d burned=%d assets=%d shares=%d", withdrawn, burned, totalGnotAssets, totalShares)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("final invariant check failed: %v", err)
	}
	export := ExportStoragePoolJSON()
	if !strings.Contains(export, `"total_pruned_items":2`) || !strings.Contains(CheckInvariantsJSON(), `"ok":true`) {
		t.Fatalf("unexpected export JSON: %s", export)
	}
}
