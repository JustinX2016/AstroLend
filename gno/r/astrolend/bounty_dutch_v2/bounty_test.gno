package bounty_dutch_v2

import (
	"chain"
	"testing"
	"time"

	"gno.land/p/astrolend/storage_if"
)

func setCtx(caller address, ts int64) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 100
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = nil
	testing.SetContext(ctx)
}

func TestDutchV2OldestOnlyAndByteWeighting(cur realm, t *testing.T) {
	pol := PolicyHandle()
	if pol.PolicyID() != "dutch_v2" {
		t.Fatalf("PolicyID=%s", pol.PolicyID())
	}

	cfg := storage_if.BountyConfig{
		BaseBountyPerItemAusd: 100_000,    // $0.10
		MaxBountyPerItemAusd:  1_000_000,  // $1.00
		MaxBountySweepAusd:    20_000_000, // $20.00
	}
	now := int64(1_760_000_000)

	// Read-only live preview uses QuoteLiveItemBounty cleanly; QuoteSweepBounty with freedBytes == 0 MUST return 0!
	if q := QuoteLiveItemBounty(cfg, now-3_900, now); q != 1_000_000 {
		t.Fatalf("read-only live quote=%d want 1000000", q)
	}
	if q0 := pol.QuoteSweepBounty(cfg, 1, 0, now-3_900, now); q0 != 0 {
		t.Fatalf("STR-H12 regression: pruned=1 freedBytes=0 returned %d, want 0", q0)
	}

	// P1-1 fix: 1 ancient item (escalated to $1.00) + 9 freshly expired items ($0.10 each) = $1.90, NOT $10.00!
	qBatch := pol.QuoteSweepBounty(cfg, 10, 10*DefaultTargetBytesPerItem, now-4_000, now)
	if qBatch != 1_900_000 {
		t.Fatalf("1-old + 9-fresh batch=%d want 1900000", qBatch)
	}

	// STR-H12: 257-byte spam payload (1-byte content + ttl_v2 overhead) is discounted against 640 target bytes!
	qTiny := pol.QuoteSweepBounty(cfg, 10, 10*257, now-4_000, now)
	wantTiny := uint64(1_900_000) * (10 * 257) / (10 * DefaultTargetBytesPerItem)
	if qTiny != wantTiny {
		t.Fatalf("tiny-byte batch=%d want %d", qTiny, wantTiny)
	}

	// Zero freedBytes on pruned > 1 returns 0.
	if qZero := pol.QuoteSweepBounty(cfg, 2, 0, now-4_000, now); qZero != 0 {
		t.Fatalf("zero bytes=%d want 0", qZero)
	}

	// Gov sanity: CancelPendingAdmin clears pending (cross-realm via SetParamsFull/ProposeAdmin).
	adm := Admin()
	setCtx(adm, now)
	other := chain.PackageAddress("gno.land/r/test/newadmin")
	ProposeAdmin(cross(cur), other)
	if PendingAdmin() != other {
		t.Fatal("pending admin not set")
	}
	CancelPendingAdmin(cross(cur))
	if PendingAdmin() != address("") {
		t.Fatal("pending admin not cleared")
	}
}
