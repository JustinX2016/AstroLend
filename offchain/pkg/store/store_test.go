package store

import (
	"path/filepath"
	"testing"
)

func TestStoreSaveAndReload(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "snapshot.json")
	s, err := New(path)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	want := ProtocolSnapshot{
		ChainID:       "onyx-1",
		BlockHeight:   12345,
		CoreInvariant: InvariantResult{OK: true},
	}
	if err := s.Save(want); err != nil {
		t.Fatalf("Save: %v", err)
	}
	s2, err := New(path)
	if err != nil {
		t.Fatalf("reload New: %v", err)
	}
	got := s2.Snapshot()
	if got.ChainID != "onyx-1" || got.BlockHeight != 12345 || !got.CoreInvariant.OK {
		t.Fatalf("reloaded snapshot mismatch: %+v", got)
	}
}
