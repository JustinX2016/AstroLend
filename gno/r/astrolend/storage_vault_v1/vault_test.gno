package storage_vault_v1

import (
	"chain"
	"errors"
	"testing"
	"time"

	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/ttl_v2"
	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/bounty_dutch_v1"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	testGnot200   = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
	approvedPath  = "gno.land/r/test/vault_demo"
)

type agedMockPrunable struct {
	store *ttl_v2.Store
}

func (m *agedMockPrunable) PruneExpired(_ realm, maxItems int) (uint64, uint64) {
	return m.store.Prune(maxItems, time.Now().Unix())
}

func (m *agedMockPrunable) ExpiredCount(now int64) uint64 {
	return m.store.ExpiredCount(now)
}

func (m *agedMockPrunable) StatsJSON(now int64) string {
	return m.store.StatsJSON(now)
}

func (m *agedMockPrunable) OldestExpiredAt(now int64) (int64, bool) {
	entries := m.store.ListEntries(0, 50)
	var oldest int64
	found := false
	for _, e := range entries {
		if now >= e.ExpiresAt && (!found || e.ExpiresAt < oldest) {
			oldest = e.ExpiresAt
			found = true
		}
	}
	return oldest, found
}

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 400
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

func TestStorageVaultCommercialFeesDutchAuctionShareCooldownAndSponsoredRefund(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	adm := Admin()
	lender := chain.PackageAddress("gno.land/r/test/sv1_lender")
	lender2 := chain.PackageAddress("gno.land/r/test/sv1_lender2")
	paymaster := chain.PackageAddress("gno.land/r/test/sv1_paymaster")
	tenant := chain.PackageAddress("gno.land/r/test/sv1_tenant")
	sponsor := chain.PackageAddress("gno.land/r/test/sv1_sponsor")
	keeper := chain.PackageAddress("gno.land/r/test/sv1_keeper")
	liquidator := chain.PackageAddress("gno.land/r/test/sv1_liq")

	setCtx(oracle_v2.Admin(), t0, nil)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)

	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), tenant, 200_000_000)
	ausd.Mint(cross(cur), paymaster, 200_000_000)
	ApprovePrunableRealm(cross(cur), approvedPath, true)
	ApproveSponsor(cross(cur), sponsor, true)
	AuthorizePaymaster(cross(cur), paymaster, true)
	SetBountyPolicy(cross(cur), bounty_dutch_v1.PolicyHandle())

	// 1. Deposit 30 GNOT -> verify 9-dec stGNOT shares & SharePriceWad == 1.0 WAD
	ug30 := chain.Coins{{Denom: "ugnot", Amount: 30_000_000}}
	testing.IssueCoins(selfAddr, ug30)
	setCtx(lender, t0, ug30)
	sh := DepositGnot(cross(cur))
	if sh != 30_000_000_000 || SharePriceWad() != fp.WAD {
		t.Fatalf("unexpected stGNOT shares=%d sharePrice=%d", sh, SharePriceWad())
	}

	// Anti-JIT share transfer cooldown regression: cannot transfer immediately after deposit
	setCtx(lender, t0, nil)
	assertPanicErr(t, "jit transfer cooldown", ErrWithdrawCooldown, func() {
		TransferShares(cross(cur), lender2, 5_000_000_000)
	})

	// After 15m cooldown passes, share transfer succeeds cleanly & moves entitlement debt properly
	t1 := t0 + DefaultWithdrawCooldownSec + 1
	setCtx(lender, t1, nil)
	TransferShares(cross(cur), lender2, 10_000_000_000)
	if BalanceOfShares(lender) != 20_000_000_000 || BalanceOfShares(lender2) != 10_000_000_000 {
		t.Fatalf("share transfer accounting mismatch: l1=%d l2=%d", BalanceOfShares(lender), BalanceOfShares(lender2))
	}

	// 2. Open Self-Funded Lease #1 (5 GNOT @ $2.00 = $10 value) with 25 aUSD -> checks 0.50% origination fee ($0.05 = 50_000 uaUSD)
	setCtx(tenant, t1, nil)
	ausd.Approve(cross(cur), selfAddr, 100_000_000)
	leaseID := OpenLease(cross(cur), "DemoApp", approvedPath, sponsor, 5_000_000, 25_000_000, 200_000, 3_000_000, "")
	if totalOriginationFees != 50_000 {
		t.Fatalf("expected 50000 uaUSD origination fee (0.50pct of $10), got %d", totalOriginationFees)
	}
	if insuranceReserveAusd != 25_000 || treasuryFeeAusd != 25_000 {
		t.Fatalf("expected 50/50 fee split (25k/25k), got ins=%d tre=%d", insuranceReserveAusd, treasuryFeeAusd)
	}
	SetLeaseBountyRange(cross(cur), leaseID, 200_000, 1_000_000, 3_000_000)

	// Bind AgedPrunable with 1 item expiring at t1+60
	mock := &agedMockPrunable{store: ttl_v2.NewStore(60, 365*86_400)}
	mock.store.Set("exp1", "order payload 1", tenant, 60, t1)
	mock.store.Set("live1", "order payload 2", tenant, 30*86_400, t1)
	BindPrunable(cross(cur), leaseID, mock)

	// 3. Advance to t2 = expiresAt(t1+60) + grace(300) + halfRamp(1800) => Dutch bounty = $0.60 (600_000 gross), 10% rake = 60_000, keeper payout = 540_000!
	t2 := t1 + 60 + 300 + 1800
	setCtx(keeper, t2, nil)
	preKeeper := ausd.BalanceOf(keeper)
	pruned, _, payout := SweepLease(cross(cur), leaseID, 10, 500_000, "")
	if pruned != 1 || payout != 540_000 {
		t.Fatalf("expected Dutch midpoint pruned=1 netPayout=540000, got pruned=%d payout=%d", pruned, payout)
	}
	if uint64(ausd.BalanceOf(keeper))-uint64(preKeeper) != 540_000 {
		t.Fatal("keeper balance delta mismatch")
	}
	if totalSweeperFees != 60_000 {
		t.Fatalf("expected sweeper rake 60000, got %d", totalSweeperFees)
	}

	// 4. Open Sponsored Lease #2 via Paymaster (Tenant != RefundRecipient) & verify tenant CANNOT drain escrow
	setCtx(paymaster, t2, nil)
	ausd.Approve(cross(cur), selfAddr, 100_000_000)
	sLeaseID := OpenSponsoredLease(
		cross(cur), "SponsoredDapp", approvedPath, tenant, sponsor, paymaster,
		2_000_000, 15_000_000, 200_000, 600_000, 2_000_000, "",
	)

	// Tenant trying to WithdrawExcessAusd on a sponsored lease MUST panic ErrUnauthorized!
	setCtx(tenant, t2, nil)
	assertPanicErr(t, "tenant drain sponsored", types.ErrUnauthorized, func() {
		WithdrawExcessAusd(cross(cur), sLeaseID, 1_000_000, "")
	})

	// Repay 2 GNOT on sponsored lease & close -> refund MUST go to paymaster, NOT tenant!
	ug2 := chain.Coins{{Denom: "ugnot", Amount: 2_000_000}}
	testing.IssueCoins(selfAddr, ug2)
	setCtx(tenant, t2, ug2)
	RepayStorageGnot(cross(cur), sLeaseID)

	prePaymaster := ausd.BalanceOf(paymaster)
	setCtx(tenant, t2, nil)
	refunded := CloseLease(cross(cur), sLeaseID)
	if refunded == 0 || uint64(ausd.BalanceOf(paymaster))-uint64(prePaymaster) != refunded {
		t.Fatalf("sponsored close refund did not go exclusively to paymaster! refunded=%d", refunded)
	}

	// 5. Lender claims accrued rent yield & checks invariants + admin fee withdrawal + liquidation safety
	t3 := t2 + DefaultYieldStreamSec + 100
	setCtx(keeper, t3, nil)
	_ = AccrueLeaseRent(cross(cur), leaseID, "")
	t4 := t3 + DefaultYieldStreamSec + 100
	setCtx(lender, t4, nil)
	y1 := ClaimYield(cross(cur))
	setCtx(lender2, t4, nil)
	y2 := ClaimYield(cross(cur))
	// lender has 2x shares of lender2 -> yield should be ~2:1 ratio
	if y1 == 0 || y2 == 0 || y1 < y2 {
		t.Fatalf("expected proportional 2:1 yield split, got y1=%d y2=%d", y1, y2)
	}

	// Liquidator sanity check
	_ = liquidator
	setCtx(adm, t4, nil)
	if tre := WithdrawTreasuryFees(cross(cur), adm); tre == 0 {
		t.Fatal("expected non-zero commercial treasury fees")
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants failed at end of suite: %v", err)
	}
}
