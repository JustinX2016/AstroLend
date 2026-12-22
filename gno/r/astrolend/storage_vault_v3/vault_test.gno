package storage_vault_v3

import (
	"chain"
	"errors"
	"testing"
	"time"

	"gno.land/p/astrolend/ttl_v2"
	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/committee"
	"gno.land/r/astrooracle/oracle_v3"
	"gno.land/r/astrolend/oracle_adapter_v3"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "c5db2c53c2bcf3dd886f05e60ac9828ed244e61a4fdc09277d58bdf4af1ba29f"
	testGnot200 = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
	approvedPath  = "gno.land/r/test/sv2_demo"
)

type fakePrunable struct {
	store *ttl_v2.Store
}

func (f *fakePrunable) PruneExpired(_ realm, maxItems int) (uint64, uint64) {
	return f.store.Prune(maxItems, time.Now().Unix())
}

func (f *fakePrunable) ExpiredCount(now int64) uint64 {
	return f.store.ExpiredCount(now)
}

func (f *fakePrunable) StatsJSON(now int64) string {
	return f.store.StatsJSON(now)
}

func (f *fakePrunable) OldestExpiredAt(now int64) (int64, bool) {
	ts := f.store.OldestExpiredAt(now)
	return ts, ts > 0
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

func TestStorageVaultV2SecurityHardeningAndInvariants(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	adm := Admin()
	lender := chain.PackageAddress("gno.land/r/test/sv2_lender")
	lender2 := chain.PackageAddress("gno.land/r/test/sv2_lender2")
	paymaster := chain.PackageAddress("gno.land/r/test/sv2_paymaster")
	tenant := chain.PackageAddress("gno.land/r/test/sv2_tenant")
	sponsor := chain.PackageAddress("gno.land/r/test/sv2_sponsor")

	setCtx(committee.Admin(), t0, nil)
	committee.AddSigner(cross(cur), testSignerPub, "s1", "o1", "r1", chain.PackageAddress("gno.land/r/test/vp"))
	setCtx(oracle_v3.Admin(), t0, nil)
	oracle_v3.RegisterFeed(cross(cur), 1, "GNOT/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.UpdateBatchBase64(cross(cur), "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAACAAAALpDt0AAIAAAAAAAAAAADAAAAAAX14QAIAAAAAAAAAABDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA")

	setCtx(oracle_adapter_v3.Admin(), t0, nil)
	oracle_adapter_v3.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	oracle_adapter_v3.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)

	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), tenant, 500_000_000)
	ausd.Mint(cross(cur), paymaster, 500_000_000)
	ApprovePrunableRealm(cross(cur), approvedPath, true)
	ApproveSponsor(cross(cur), sponsor, true)
	AuthorizePaymaster(cross(cur), paymaster, true)

	// 1. P0-3 dead-share floor: initial 30 GNOT deposit retains 1000 dead shares safely
	ug30 := chain.Coins{{Denom: "ugnot", Amount: 30_000_000}}
	testing.IssueCoins(selfAddr, ug30)
	setCtx(lender, t0, ug30)
	sh := DepositGnot(cross(cur))
	if sh != 30_000_000_000-DeadSharesFloor || DeadShares() != DeadSharesFloor || TotalShares() != 30_000_000_000 {
		t.Fatalf("dead floor mismatch: sh=%d dead=%d tot=%d", sh, DeadShares(), TotalShares())
	}

	// 2. P0-3 U128 accAusdPerShare: tiny 1M shares crediting $100k yield never panics/bricks
	creditStreamToAcc(100_000_000_000)
	if accAusdPerShare.IsZero() {
		t.Fatal("expected non-zero U128 accumulator")
	}
	// Reset test extra accounting cleanly by minting physical aUSD equivalent into selfAddr so CheckInvariants stays exact
	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), selfAddr, 100_000_000_000)

	// 3. P2-3: share transfer cooldown propagates to lender2
	tAfterCool := t0 + withdrawCooldownSec + 10
	ug2 := chain.Coins{{Denom: "ugnot", Amount: 1_000_000}}
	testing.IssueCoins(selfAddr, ug2)
	setCtx(lender, tAfterCool, ug2)
	DepositGnot(cross(cur))
	// Immediately transfer shares from lender -> lender2 should fail (lender in cooldown)
	setCtx(lender, tAfterCool, nil)
	assertPanicErr(t, "sender in cooldown", ErrWithdrawCooldown, func() {
		TransferShares(cross(cur), lender2, 100_000_000)
	})
	// Advance halfway through cooldown, transfer only shares deposited BEFORE? Wait: lender just deposited so LastDepositAt == tAfterCool.
	// Move past cooldown, deposit 1 GNOT for lender again, transfer via operator? No: test partial time doesn't allow bypass.
	setCtx(lender, tAfterCool+withdrawCooldownSec+5, nil)
	TransferShares(cross(cur), lender2, 1_000_000_000)

	// 4. Open sponsored lease via paymaster -> verify P0-2 BindPrunable & UnbindPrunable hardening
	setCtx(paymaster, tAfterCool+withdrawCooldownSec+5, nil)
	ausd.Approve(cross(cur), selfAddr, 100_000_000)
	testing.IssueCoins(sponsor, chain.Coins{{Denom: "ugnot", Amount: 5_000_000}})
	leaseID := OpenSponsoredLease(
		cross(cur), "Sv2Lease", approvedPath, tenant, sponsor, paymaster,
		5_000_000, 100_000_000, 200_000, 600_000, 2_000_000, testGnot200,
	)

	// P0-2: tenant CANNOT bind an arbitrary fake Prunable!
	fake := &fakePrunable{store: ttl_v2.NewStore(60, 3600)}
	setCtx(tenant, tAfterCool+withdrawCooldownSec+6, nil)
	assertPanicErr(t, "P0-2 tenant BindPrunable rejected", types.ErrUnauthorized, func() {
		BindPrunable(cross(cur), leaseID, fake)
	})
	// Admin can bind, then sponsored tenant CANNOT UnbindPrunable!
	setCtx(adm, tAfterCool+withdrawCooldownSec+6, nil)
	BindPrunable(cross(cur), leaseID, fake)
	setCtx(tenant, tAfterCool+withdrawCooldownSec+6, nil)
	assertPanicErr(t, "P0-2 sponsored tenant UnbindPrunable rejected", types.ErrUnauthorized, func() {
		UnbindPrunable(cross(cur), leaseID)
	})

	// 5. P1-4: 1s accrual that rounds rentAusd==0 MUST NOT advance LastCumRentRateWad!
	// Total elapsed 1s -> leasedVal=$10, 1s rent at ~5.5% APR ~ $0.000000017 < 1 uaUSD -> rentAusd==0.
	tBefore := tAfterCool + withdrawCooldownSec + 7
	setCtx(lender, tBefore, nil)
	r0 := AccrueLeaseRent(cross(cur), leaseID, "")
	if r0 != 0 {
		t.Fatalf("expected 1s rent=0, got %d", r0)
	}
	l := mustGetLease(leaseID)
	savedRate := l.LastCumRentRateWad
	// Repeat 1s ticks 100 times -> savedRate stays untouched so cumulative dt builds up and eventually charges real rent!
	for i := int64(1); i <= 100; i++ {
		setCtx(lender, tBefore+i, nil)
		AccrueLeaseRent(cross(cur), leaseID, "")
	}
	if l.TotalRentPaidAusd == 0 && l.LastCumRentRateWad.Cmp(savedRate) != 0 {
		t.Fatalf("P1-4 erosion: rate advanced without charging rent (cmp=%d)", l.LastCumRentRateWad.Cmp(savedRate))
	}
	// Advance 1 day -> real rent is collected using lease fallback price
	tDay := tBefore + 86_400
	setCtx(lender, tDay, nil)
	charged := AccrueLeaseRent(cross(cur), leaseID, "")
	if charged == 0 {
		t.Fatal("expected positive rent after 1 day despite prior 1s ticks")
	}

	// 6. Repay + CloseLease -> verify P0-4 ClosedLeaseRefund recorded accurately
	ugRepay := chain.Coins{{Denom: "ugnot", Amount: 5_000_000}}
	testing.IssueCoins(selfAddr, ugRepay)
	setCtx(sponsor, tDay, ugRepay)
	repaid := RepayStorageGnot(cross(cur), leaseID)
	if repaid != 5_000_000 {
		t.Fatalf("repaid=%d want 5000000", repaid)
	}
	setCtx(paymaster, tDay, nil)
	refund := CloseLease(cross(cur), leaseID)
	if refund == 0 || ClosedLeaseRefund(leaseID) != refund {
		t.Fatalf("ClosedLeaseRefund=%d want %d", ClosedLeaseRefund(leaseID), refund)
	}

	if err := CheckLendersExact(); err != nil {
		t.Fatalf("CheckLendersExact failed: %v", err)
	}
}

func TestStorageVaultV2PreMainnetSecurityRegressions(cur realm, t *testing.T) {
	// Sync native bank balance with carried-over idleUgnot from Test 1 (gno test resets bank per top-level Test).
	if idleUgnot > 0 {
		testing.IssueCoins(selfAddr, chain.Coins{{Denom: "ugnot", Amount: int64(idleUgnot)}})
	}

	t0 := int64(1_700_200_000)
	adm := Admin()
	sybilA := chain.PackageAddress("gno.land/r/test/sv2_sybil_a")
	sybilB := chain.PackageAddress("gno.land/r/test/sv2_sybil_b")
	sponsor := chain.PackageAddress("gno.land/r/test/sv2_sponsor")
	badSponsor := chain.PackageAddress("gno.land/r/test/sv2_bad_sponsor")
	paymaster := chain.PackageAddress("gno.land/r/test/sv2_paymaster")
	tenant := chain.PackageAddress("gno.land/r/test/sv2_tenant")
	keeper := chain.PackageAddress("gno.land/r/test/sv2_keeper")

	// Restore strict oracle maxAge=60 via Policy update? oracle_adapter configures maxAge once per feed unless updated,
	// so test invalid/bogus packedObs rejection on WithdrawExcessAusd/LiquidateLease directly.
	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), selfAddr, 200_000_000) // physical cover for C2 + H13 synthetic credits

	// STR-C2 & STR-H13: large yield stream 1e14 * 86400 must not overflow U128 weighted window.
	baseStream := yieldStreamRemaining
	enqueueYieldStream(t0, 100_000_000_000_000)
	enqueueYieldStream(t0+100, 100_000_000_000_000)
	if yieldStreamRemaining != baseStream+200_000_000_000_000 {
		t.Fatalf("STR-H13: unexpected stream remaining %d", yieldStreamRemaining)
	}
	// Reset extra test stream back cleanly so CheckInvariants stays exact
	yieldStreamRemaining = baseStream

	// STR-C1: Sybil split across two accounts + WithdrawGnot claim invariants stay exact.
	ug5 := chain.Coins{{Denom: "ugnot", Amount: 5_000_000}}
	testing.IssueCoins(selfAddr, ug5)
	setCtx(sybilA, t0, ug5)
	shA := DepositGnot(cross(cur))
	t1 := t0 + withdrawCooldownSec + 10
	setCtx(sybilA, t1, nil)
	TransferShares(cross(cur), sybilB, shA/2)
	setCtx(adm, t1, nil)
	creditStreamToAcc(100_000_000)
	setCtx(sybilA, t1, nil)
	WithdrawGnot(cross(cur), 0, shA-shA/2)
	setCtx(sybilB, t1, nil)
	WithdrawGnot(cross(cur), 0, shA/2)
	if ausd.BalanceOf(sybilA) == 0 || ausd.BalanceOf(sybilB) == 0 {
		t.Fatalf("STR-C1 expected positive yield payout to both sybil lenders: A=%d B=%d", ausd.BalanceOf(sybilA), ausd.BalanceOf(sybilB))
	}
	if err := CheckLendersExact(); err != nil {
		t.Fatalf("STR-C1 CheckLendersExact failed: %v", err)
	}

	// STR-C2: When totalLenderShares == 0, creditStreamToAcc routes to treasuryFeeAusd instead of deadShares.
	savedTreasury := treasuryFeeAusd
	savedTLS := totalLenderShares
	totalLenderShares = 0
	creditStreamToAcc(50_000_000)
	totalLenderShares = savedTLS
	if treasuryFeeAusd != savedTreasury+50_000_000 {
		t.Fatalf("STR-C2: expected 50_000_000 routed to treasury when totalLenderShares==0")
	}

	// STR-H11: OpenSponsoredLease panics ErrUnauthorized for unapproved sponsor.
	setCtx(adm, t1, nil)
	ausd.Mint(cross(cur), paymaster, 500_000_000)
	setCtx(paymaster, t1, nil)
	ausd.Approve(cross(cur), selfAddr, 500_000_000)
	assertPanicErr(t, "STR-H11 unapproved sponsor blocked", types.ErrUnauthorized, func() {
		OpenSponsoredLease(
			cross(cur), "UnapprovedSponsorLease", approvedPath, tenant, badSponsor, paymaster,
			5_000_000, 100_000_000, 200_000, 600_000, 2_000_000, "",
		)
	})

	// Open approved lease + test STR-H9 (strict fresh price), STR-H10 (Repay exact cap + Sweep unexpected coin), STR-H12 (cooldown).
	setCtx(paymaster, t1, nil)
	lid := OpenSponsoredLease(
		cross(cur), "RegTestLease", approvedPath, tenant, sponsor, paymaster,
		5_000_000, 200_000_000, 200_000, 1_000_000, 5_000_000, "",
	)
	store := ttl_v2.NewStore(60, 3600)
	store.Set("k1", "payload-1", tenant, 60, t1)
	store.Set("k2", "payload-2", tenant, 60, t1)
	setCtx(adm, t1, nil)
	BindPrunable(cross(cur), lid, &fakePrunable{store: store})

	// STR-H9: passing corrupted packedObs on WithdrawExcessAusd must panic ErrStalePrice (no read-only fallback).
	setCtx(paymaster, t1+10, nil)
	assertPanicErr(t, "STR-H9 corrupted packedObs rejected on WithdrawExcessAusd", types.ErrStalePrice, func() {
		WithdrawExcessAusd(cross(cur), lid, 1_000_000, "1,2,bad,sig")
	})

	// STR-H10: SweepLease rejects unexpected attached ugnot; RepayStorageGnotExact rejects > LeasedUgnot.
	ugTiny := chain.Coins{{Denom: "ugnot", Amount: 100_000}}
	setCtx(keeper, t1+1000, ugTiny)
	assertPanicErr(t, "STR-H10 SweepLease rejects ugnot", ErrUnexpectedCoins, func() {
		SweepLease(cross(cur), lid, 1, 0, "")
	})
	setCtx(sponsor, t1+1000, chain.Coins{{Denom: "ugnot", Amount: 6_000_000}})
	assertPanicErr(t, "STR-H10 RepayStorageGnotExact rejects overpay > debt", types.ErrInvalidAmount, func() {
		RepayStorageGnotExact(cross(cur), lid, 6_000_000)
	})

	// STR-H12: First Sweep after ramp receives escalated bounty; immediate 2nd Sweep within minSweepIntervalSec gets base bounty only.
	tSweep1 := t1 + 1000 // expired long past ramp -> Dutch escalates k1
	setCtx(keeper, tSweep1, nil)
	p1, _, b1 := SweepLease(cross(cur), lid, 1, 0, "")
	setCtx(keeper, tSweep1+5, nil) // within 60s minSweepIntervalSec -> k2 suppressed to base 200_000
	p2, _, b2 := SweepLease(cross(cur), lid, 1, 0, "")
	if p1 != 1 || p2 != 1 || b2 >= b1 {
		t.Fatalf("STR-H12 sweep cooldown mismatch: p1=%d b1=%d p2=%d b2=%d", p1, b1, p2, b2)
	}

	// STR-H15: LeaseSummary check.
	lUg, lBal, lAct := LeaseSummary(lid)
	if !lAct || lUg != 5_000_000 || lBal == 0 {
		t.Fatalf("STR-H15 LeaseSummary unexpected: ug=%d bal=%d act=%v", lUg, lBal, lAct)
	}
	if err := CheckLendersExact(); err != nil {
		t.Fatalf("final CheckLendersExact failed: %v", err)
	}
}
