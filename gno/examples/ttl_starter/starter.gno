// Starter template: make any Gno realm compatible with AstroLend Storage Pool v2
// (TTL auto-pruning + Dutch-auction keeper sweeps + zero-upfront DAO sponsorship).
package starter

import (
	"time"

	"gno.land/p/astrolend/ttl_v2"
	"gno.land/r/astrolend/storage_vault_v1"
)

var (
	ttlStore         = ttl_v2.NewStore(60, 90*86_400)
	prunableInstance = &myPrunable{}
)

type myPrunable struct{}

func (p *myPrunable) PruneExpired(_ realm, maxItems int) (uint64, uint64) {
	return ttlStore.Prune(maxItems, time.Now().Unix())
}

func (p *myPrunable) ExpiredCount(now int64) uint64 {
	return ttlStore.ExpiredCount(now)
}

func (p *myPrunable) StatsJSON(now int64) string {
	return ttlStore.StatsJSON(now)
}

// OldestExpiredAt enables Dutch-auction keeper bounty escalation in storage_vault_v1.
func (p *myPrunable) OldestExpiredAt(now int64) (int64, bool) {
	var oldest int64
	var found bool
	for _, e := range ttlStore.ListEntries(0, 50) {
		if now >= e.ExpiresAt && (!found || e.ExpiresAt < oldest) {
			oldest = e.ExpiresAt
			found = true
		}
	}
	return oldest, found
}

// BindToVaultLease registers this realm's Prunable handle on storage_vault_v1.
func BindToVaultLease(cur realm, leaseID uint64) {
	storage_vault_v1.BindPrunable(cross(cur), leaseID, prunableInstance)
}
