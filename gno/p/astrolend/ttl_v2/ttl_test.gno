package ttl_v2

import (
	"chain"
	"strings"
	"testing"
)

func TestTTLStoreUTF8ExactBoundaryAndBoundedScan(t *testing.T) {
	owner := chain.PackageAddress("gno.land/r/test/ttl2_user")
	s := NewStore(120, 999*86_400*365) // must clamp to HardMaxTTLSec
	t0 := int64(1_750_000_000)

	b1, exp1 := s.Set("~tilde-key", "high ascii payload", owner, 60, t0)
	b2, exp2 := s.Set("đơn-utf8-1", "utf8 key payload", owner, 60, t0)
	b3, _ := s.Set("ord-active", "keep alive", owner, 3_600, t0)

	if exp1 != t0+60 || exp2 != t0+60 {
		t.Fatalf("unexpected expiry timestamps: %d %d", exp1, exp2)
	}
	if s.TotalEntries() != 3 || s.TotalStoredBytes() != b1+b2+b3 {
		t.Fatalf("unexpected totals: %d %d", s.TotalEntries(), s.TotalStoredBytes())
	}

	// Exactly at t == exp1 (now == ExpiresAt): MUST match both ~tilde and UTF-8 keys!
	expCnt, capped := s.ExpiredCountCapped(exp1, 10)
	if expCnt != 2 || capped {
		t.Fatalf("expected 2 expired at exact boundary (including '~' and UTF-8), got count=%d capped=%v", expCnt, capped)
	}
	expCap1, isCap1 := s.ExpiredCountCapped(exp1, 1)
	if expCap1 != 1 || !isCap1 {
		t.Fatalf("expected capped scan (1, true), got (%d, %v)", expCap1, isCap1)
	}

	pruned, freed := s.Prune(10, exp1)
	if pruned != 2 || freed != b1+b2 {
		t.Fatalf("Prune failed on high-ASCII / UTF-8 keys: pruned=%d freed=%d want=%d", pruned, freed, b1+b2)
	}
	if s.TotalEntries() != 1 || s.ActiveCount(exp1) != 1 || s.ExpiredCount(exp1) != 0 {
		t.Fatalf("expected 1 active entry remaining, stats=%s", s.StatsJSON(exp1))
	}
	if !strings.Contains(s.StatsJSON(exp1), `"total_pruned":2`) {
		t.Fatalf("unexpected StatsJSON: %s", s.StatsJSON(exp1))
	}

	// Verify OldestExpiredAt & bounded ListActiveEntries
	s.Set("backlog-1", "x", owner, 60, t0+100)
	s.Set("backlog-2", "y", owner, 90, t0+100)
	if old := s.OldestExpiredAt(t0 + 200); old != t0+160 {
		t.Fatalf("OldestExpiredAt=%d want %d", old, t0+160)
	}
	active := s.ListActiveEntries(0, 10, t0+200)
	if len(active) != 1 || active[0].Key != "ord-active" {
		t.Fatalf("expected 1 active entry ord-active, got %v", active)
	}
}
