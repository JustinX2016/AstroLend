// Package store provides a thread-safe, stdlib-only atomic JSON state store.
package store

import (
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
)

type Store struct {
	path string
	mu   sync.RWMutex
	snap ProtocolSnapshot
}

func New(path string) (*Store, error) {
	s := &Store{path: path}
	if path != "" {
		raw, err := os.ReadFile(path)
		if err == nil {
			var loaded ProtocolSnapshot
			if err := json.Unmarshal(raw, &loaded); err == nil {
				s.snap = loaded
			}
		} else if !os.IsNotExist(err) {
			return nil, err
		}
	}
	return s, nil
}

func (s *Store) Snapshot() ProtocolSnapshot {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.snap
}

func (s *Store) Save(next ProtocolSnapshot) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.path == "" {
		s.snap = next
		return nil
	}
	dir := filepath.Dir(s.path)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return err
	}
	data, err := json.MarshalIndent(next, "", "  ")
	if err != nil {
		return err
	}
	tmp, err := os.CreateTemp(dir, ".astrolend-store-*.tmp")
	if err != nil {
		return err
	}
	tmpPath := tmp.Name()
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		_ = os.Remove(tmpPath)
		return err
	}
	if err := tmp.Close(); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	if err := os.Rename(tmpPath, s.path); err != nil {
		_ = os.Remove(tmpPath)
		return err
	}
	s.snap = next
	return nil
}
