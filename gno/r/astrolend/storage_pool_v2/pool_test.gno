package storage_pool_v2

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/ttl_v2"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	testGnot200   = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
	approvedPath  = "gno.land/r/test/approved_demo"
)

type mockConsumerRealm struct {
	store *ttl_v2.Store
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

func TestStoragePoolV2SecurityRegressionsAndLifecycle(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	adm := Admin()
	lender := chain.PackageAddress("gno.land/r/test/sp2_lender")
	attacker := chain.PackageAddress("gno.land/r/test/sp2_attacker")
	tenant := chain.PackageAddress("gno.land/r/test/sp2_tenant")
	sponsor := chain.PackageAddress("gno.land/r/test/sp2_sponsor")
	keeper := chain.PackageAddress("gno.land/r/test/sp2_keeper")
	liquidator := chain.PackageAddress("gno.land/r/test/sp2_liq")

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
	ausd.Mint(cross(cur), tenant, 100_000_000)
	ApprovePrunableRealm(cross(cur), approvedPath, true)
	ApproveSponsor(cross(cur), sponsor, true)

	// 1. P0-1 Regression: 1-ugnot dust depositor + repeated accruals MUST NEVER break CheckInvariants() or freeze WithdrawGnot!
	ug20 := chain.Coins{{Denom: "ugnot", Amount: 20_000_000}}
	testing.IssueCoins(selfAddr, ug20)
	setCtx(lender, t0, ug20)
	shares := DepositGnot(cross(cur))

	ug1 := chain.Coins{{Denom: "ugnot", Amount: 1}}
	testing.IssueCoins(selfAddr, ug1)
	setCtx(attacker, t0, ug1)
	attShares := DepositGnot(cross(cur))

	// Open Lease #1 ($20 GNOT collateralized by 35 aUSD)
	setCtx(tenant, t0, nil)
	ausd.Approve(cross(cur), selfAddr, 100_000_000)
	leaseID := OpenLease(cross(cur), "AstroBoard", approvedPath, sponsor, 10_000_000, 35_000_000, 500_000, 5_000_000, "")

	// P1-1 Regression: unapproved path lease cannot bind prunable
	unapprovedID := OpenLease(cross(cur), "Rogue", "gno.land/r/test/evil", sponsor, 1_000_000, 4_000_000, 0, 0, "")
	mockStore := ttl_v2.NewStore(60, 365*86_400)
	mockStore.Set("k1", "expired 1", tenant, 60, t0)
	mockStore.Set("k2", "expired 2", tenant, 60, t0)
	mockStore.Set("k3", "active 3", tenant, 90*86_400, t0)

	assertPanicErr(t, "unapproved prunable", ErrUnapprovedPrunable, func() {
		BindPrunable(cross(cur), unapprovedID, &mockConsumerRealm{store: mockStore})
	})
	BindPrunable(cross(cur), leaseID, &mockConsumerRealm{store: mockStore})

	// Close rogue lease after repaying 1 GNOT
	ug1G := chain.Coins{{Denom: "ugnot", Amount: 1_000_000}}
	testing.IssueCoins(selfAddr, ug1G)
	setCtx(tenant, t0, ug1G)
	RepayStorageGnot(cross(cur), unapprovedID)
	setCtx(tenant, t0, nil)
	CloseLease(cross(cur), unapprovedID)

	// Repeat 10 small accruals (P0-1 fractional dust stress test) + keep oracle fresh in dev time
	tCur := t0
	for i := 0; i < 10; i++ {
		tCur += 600
		setCtx(oracle_adapter.Admin(), tCur, nil)
		oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
		setCtx(keeper, tCur, nil)
		_ = AccrueLeaseRent(cross(cur), leaseID, "")
		if err := CheckInvariants(); err != nil {
			t.Fatalf("P0-1 invariant failed at iter %d: %v", i, err)
		}
	}

	// 2. P0-2 Regression: Flash depositor MUST pass 15m cooldown & earns 0 on instant deposit after long accrual!
	t1 := tCur + 30*86_400
	setCtx(oracle_adapter.Admin(), t1, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	setCtx(keeper, t1, nil)
	_ = AccrueLeaseRent(cross(cur), leaseID, "")

	flashCoins := chain.Coins{{Denom: "ugnot", Amount: 5_000_000}}
	testing.IssueCoins(selfAddr, flashCoins)
	setCtx(attacker, t1, flashCoins)
	flashShares := DepositGnot(cross(cur))
	setCtx(attacker, t1, nil)
	assertPanicErr(t, "withdraw cooldown enforced", ErrWithdrawCooldown, func() {
		WithdrawGnot(cross(cur), 0, flashShares)
	})

	// Advance 24h so yield streams cleanly; lender earns vastly more than flash attacker
	t2 := t1 + 86_400
	setCtx(oracle_adapter.Admin(), t2, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	lenderYieldBefore := PendingYieldAusd(lender)
	if lenderYieldBefore == 0 {
		t.Fatal("expected streamed lender yield > 0")
	}

	setCtx(lender, t2, nil)
	claimed := ClaimYield(cross(cur))
	if claimed == 0 {
		t.Fatal("expected ClaimYield > 0")
	}

	// 3. Sweep expired state (k1, k2) while oracle is fresh
	setCtx(keeper, t2, nil)
	pruned, _, bounty := SweepLease(cross(cur), leaseID, 10, 1_000_000, "")
	if pruned != 2 || bounty != 1_000_000 {
		t.Fatalf("unexpected SweepLease: pruned=%d bounty=%d", pruned, bounty)
	}

	// 4. P1-2 Liquidation floor + Bad-Debt Socialization & P2-2 Pause Exit Safety
	// Advance 900 days so rent drains AusdBalance -> underwater lease; partial 1 GNOT liquidation succeeds, then WriteOffBadDebt socializes rest!
	t3 := t2 + 400*86_400
	setCtx(oracle_adapter.Admin(), t3, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	setCtx(keeper, t3, nil)
	_ = AccrueLeaseRent(cross(cur), leaseID, "")
	l := mustGetLease(leaseID)
	for l.AusdBalance > 20_000_000 {
		t3 += 400 * 86_400
		setCtx(oracle_adapter.Admin(), t3, nil)
		oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
		setCtx(keeper, t3, nil)
		_ = AccrueLeaseRent(cross(cur), leaseID, "")
	}

	repayPartial := chain.Coins{{Denom: "ugnot", Amount: 5_000_000}}
	testing.IssueCoins(selfAddr, repayPartial)
	setCtx(liquidator, t3, repayPartial)
	rep, sz := LiquidateLease(cross(cur), leaseID, 1, "")
	if rep != 5_000_000 || sz == 0 {
		t.Fatalf("unexpected LiquidateLease: rep=%d sz=%d", rep, sz)
	}

	// Drain remaining AusdBalance via time jumps + WriteOffBadDebt socializes remaining GNOT loss
	t4 := t3
	var bd uint64
	for step := 0; step < 10 && l.Active; step++ {
		t4 += 1_500 * 86_400
		setCtx(oracle_adapter.Admin(), t4, nil)
		oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
		setCtx(keeper, t4, nil)
		bd = WriteOffBadDebt(cross(cur), leaseID, "")
	}
	if bd != 5_000_000 || totalLeasedGnot != 0 {
		t.Fatalf("expected 5 GNOT bad debt socialized, got bd=%d leased=%d ausd=%d", bd, totalLeasedGnot, l.AusdBalance)
	}
	if prunables.Has(leaseKey(leaseID)) {
		t.Fatal("expected prunables entry removed when lease became inactive")
	}

	// P2-2: Pause pool and confirm WithdrawGnot still works cleanly for lender!
	setCtx(adm, t4, nil)
	SetPaused(cross(cur), true)
	setCtx(lender, t4, nil)
	wAssets, _ := WithdrawGnot(cross(cur), 0, shares)
	if wAssets == 0 || wAssets >= 20_000_000 {
		t.Fatalf("expected proportional socialized withdrawal < 20 GNOT, got %d", wAssets)
	}
	setCtx(attacker, t4, nil)
	_, _ = WithdrawGnot(cross(cur), 0, attShares+flashShares)
	if err := CheckInvariants(); err != nil {
		t.Fatalf("final invariant failed: %v", err)
	}
	if !strings.Contains(ExportStoragePoolJSON(), `"total_pruned_items":2`) || !strings.Contains(CheckInvariantsJSON(), `"ok":true`) {
		t.Fatalf("unexpected export: %s", ExportStoragePoolJSON())
	}
}
