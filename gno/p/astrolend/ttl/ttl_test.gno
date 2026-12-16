package ttl

import (
	"chain"
	"strings"
	"testing"
)

func TestTTLStoreLifecycleBatchPruneAndBytes(t *testing.T) {
	owner := chain.PackageAddress("gno.land/r/test/ttl_user")
	s := NewStore(120, 86_400)
	t0 := int64(1_750_000_000)

	b1, exp1 := s.Set("ord-1", "buy 100 wETH @ 2000", owner, 60, t0)
	b2, exp2 := s.Set("ord-2", "sell 50 GNOT @ 0.05", owner, 90, t0)
	b3, exp3 := s.Set("ord-3", "long session state", owner, 3_600, t0)

	if exp1 != t0+60 || exp2 != t0+90 || exp3 != t0+3_600 {
		t.Fatalf("unexpected expiry timestamps: %d %d %d", exp1, exp2, exp3)
	}
	if s.TotalEntries() != 3 || s.TotalStoredBytes() != b1+b2+b3 {
		t.Fatalf("unexpected store totals: entries=%d bytes=%d", s.TotalEntries(), s.TotalStoredBytes())
	}

	// Overwrite ord-2 extending TTL -> index must move cleanly
	b2New, _ := s.Set("ord-2", "updated short payload", owner, 120, t0)
	if s.TotalStoredBytes() != b1+b2New+b3 {
		t.Fatalf("byte counter mismatch after overwrite: got %d want %d", s.TotalStoredBytes(), b1+b2New+b3)
	}

	// At t0+70: ord-1 is expired (lazy Get fails), ord-2 & ord-3 still active
	if _, ok := s.Get("ord-1", t0+70); ok {
		t.Fatal("expected ord-1 to be lazily expired at t0+70")
	}
	if e2, ok := s.Get("ord-2", t0+70); !ok || e2.Payload != "updated short payload" {
		t.Fatalf("expected ord-2 active at t0+70, got ok=%v", ok)
	}
	if got := s.ExpiredCount(t0 + 70); got != 1 {
		t.Fatalf("expected 1 expired at t0+70, got %d", got)
	}

	// Touch ord-3 extending to t0+7200
	if _, ok := s.Touch("ord-3", 7_200, t0+70); !ok {
		t.Fatal("expected Touch on active ord-3 to succeed")
	}
	if _, ok := s.Touch("ord-1", 600, t0+70); ok {
		t.Fatal("expected Touch on expired ord-1 to fail")
	}

	// Advance to t0+200 -> ord-1 and ord-2 expired (2 total). Prune maxItems=1 first!
	if got := s.ExpiredCount(t0 + 200); got != 2 {
		t.Fatalf("expected 2 expired at t0+200, got %d", got)
	}
	p1, f1 := s.Prune(1, t0+200)
	if p1 != 1 || f1 != b1 {
		t.Fatalf("first batch prune mismatch: pruned=%d freed=%d want b1=%d", p1, f1, b1)
	}
	p2, f2 := s.Prune(10, t0+200)
	if p2 != 1 || f2 != b2New {
		t.Fatalf("second batch prune mismatch: pruned=%d freed=%d want b2New=%d", p2, f2, b2New)
	}

	if s.TotalEntries() != 1 || s.ActiveCount(t0+200) != 1 || s.ExpiredCount(t0+200) != 0 {
		t.Fatalf("expected 1 active entry remaining, stats=%s", s.StatsJSON(t0+200))
	}
	if s.TotalStoredBytes() != b3 || s.TotalPrunedCount() != 2 || s.TotalFreedBytes() != b1+b2New {
		t.Fatalf("unexpected byte telemetry: %s", s.StatsJSON(t0+200))
	}

	// Manual Delete on active ord-3 frees b3 bytes cleanly
	fb, ok := s.Delete("ord-3")
	if !ok || fb != b3 || s.TotalEntries() != 0 || s.TotalStoredBytes() != 0 {
		t.Fatalf("Delete failed: ok=%v fb=%d remainingBytes=%d", ok, fb, s.TotalStoredBytes())
	}
	if !strings.Contains(s.StatsJSON(t0+200), `"total_pruned":3`) {
		t.Fatalf("unexpected StatsJSON: %s", s.StatsJSON(t0+200))
	}
}
