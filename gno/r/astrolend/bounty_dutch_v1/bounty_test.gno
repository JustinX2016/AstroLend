package bounty_dutch_v1

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/storage_if"
	"gno.land/p/astrolend/types"
)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 100
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func TestDutchAuctionBountyCurveAndGuards(cur realm, t *testing.T) {
	t0 := int64(1_700_000_000)
	adm := Admin()
	nonAdmin := chain.PackageAddress("gno.land/r/test/bounty_attacker")
	p := PolicyHandle()
	cfg := storage_if.BountyConfig{
		BaseBountyPerItemAusd: 200_000,   // $0.20
		MaxBountyPerItemAusd:  1_000_000, // $1.00
		MaxBountySweepAusd:    2_500_000, // $2.50 cap
	}

	// Zero / legacy fallback (oldestExpiredAt == 0)
	if q := p.QuoteSweepBounty(cfg, 0, 500, t0-1000, t0); q != 0 {
		t.Fatalf("pruned=0 should return 0, got %d", q)
	}
	if q := p.QuoteSweepBounty(cfg, 2, 500, 0, t0); q != 400_000 {
		t.Fatalf("legacy oldestExpiredAt==0 expected 400000, got %d", q)
	}

	// Inside grace window (<= 300s): base bounty only
	if q := p.QuoteSweepBounty(cfg, 2, 500, t0-299, t0); q != 400_000 {
		t.Fatalf("within grace window expected 400000, got %d", q)
	}
	if q := p.QuoteSweepBounty(cfg, 2, 500, t0-300, t0); q != 400_000 {
		t.Fatalf("exact grace boundary expected 400000, got %d", q)
	}

	// Midpoint of 3600s ramp (overdue = 300 + 1800 = 2100s -> 50% between 0.20 and 1.00 = 0.60/item)
	if q := p.QuoteSweepBounty(cfg, 2, 500, t0-2100, t0); q != 1_200_000 {
		t.Fatalf("50pct ramp expected 1200000, got %d", q)
	}

	// Saturated beyond grace + ramp -> capped at MaxBountySweepAusd ($2.50 even for 5 items)
	if q := p.QuoteSweepBounty(cfg, 2, 500, t0-5000, t0); q != 2_000_000 {
		t.Fatalf("saturated 2 items expected 2000000, got %d", q)
	}
	if q := p.QuoteSweepBounty(cfg, 5, 1500, t0-5000, t0); q != 2_500_000 {
		t.Fatalf("sweep cap expected 2500000, got %d", q)
	}

	// Overflow resilience when pruned is huge
	if q := p.QuoteSweepBounty(cfg, fp.MaxUint64/2, 0, t0-5000, t0); q != 2_500_000 {
		t.Fatalf("overflow prune expected capped 2500000, got %d", q)
	}

	// Unauthorized & invalid bounds guards
	setCtx(nonAdmin, t0, nil)
	r := revive(func() { SetParams(cross(cur), 60, 120) })
	if r == nil || !errors.Is(r.(error), types.ErrUnauthorized) {
		t.Fatalf("expected ErrUnauthorized for non-admin SetParams, got %v", r)
	}

	setCtx(adm, t0, nil)
	if r := revive(func() { SetParams(cross(cur), 60, 10) }); r == nil {
		t.Fatal("expected panic on rampSec < MinRampSec")
	}
	SetParams(cross(cur), 120, 600)
	if !strings.Contains(ExportPolicyJSON(), `"grace_sec":120`) || !strings.Contains(ExportPolicyJSON(), `"ramp_sec":600`) {
		t.Fatalf("unexpected policy JSON: %s", ExportPolicyJSON())
	}
}
