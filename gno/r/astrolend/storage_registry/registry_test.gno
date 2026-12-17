package storage_registry

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
)

func setCtx(caller address, ts int64) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = nil
	testing.SetContext(ctx)
}

func TestStorageRegistryWiringAndUpgradeSlots(cur realm, t *testing.T) {
	const baseTs int64 = 1_700_000_200
	adm := Admin()
	outsider := chain.PackageAddress("gno.land/r/test/reg_outsider")
	newAdm := chain.PackageAddress("gno.land/r/test/reg_new_adm")

	// Unauthorized SetModules panics
	setCtx(outsider, baseTs)
	if r := revive(func() {
		SetModules(cross(cur), "gno.land/r/a/v", "gno.land/r/a/b", "gno.land/r/a/s", "gno.land/r/a/g", "", "gno.land/r/a/t", "")
	}); r == nil {
		t.Fatal("expected ErrUnauthorized from non-admin")
	}

	// Admin sets initial modules with empty reserved activeBonds slot (seals registry for subsequent changes)
	setCtx(adm, baseTs)
	SetModules(
		cross(cur),
		"gno.land/r/astrolend/storage_vault_v2",
		"gno.land/r/astrolend/bounty_dutch_v2",
		"gno.land/r/astrolend/adp_stgnot_v2",
		"gno.land/r/astrolend/storage_grants_v2",
		"",
		"gno.land/r/astrolend/ttl_showcase_v2",
		"gno.land/r/astrolend/storage_pool_v2",
	)
	if ActiveVault() != "gno.land/r/astrolend/storage_vault_v2" || ActiveBonds() != "" {
		t.Fatalf("unexpected registry state: vault=%s bonds=%s", ActiveVault(), ActiveBonds())
	}

	// M-5: Once sealed, direct single-slot setter must panic with ErrTimelockNotElapsed
	if r := revive(func() {
		SetActiveBonds(cross(cur), "gno.land/r/astrolend/storage_bonds_v1")
	}); r == nil {
		t.Fatal("expected ErrTimelockNotElapsed on direct SetActiveBonds after seal")
	}

	// Timelocked ProposeModules -> early AcceptModules fails -> +24h AcceptModules succeeds
	ProposeModules(
		cross(cur),
		"gno.land/r/astrolend/storage_vault_v2",
		"gno.land/r/astrolend/bounty_dutch_v2",
		"gno.land/r/astrolend/adp_stgnot_v2",
		"gno.land/r/astrolend/storage_grants_v2",
		"gno.land/r/astrolend/storage_bonds_v1",
		"gno.land/r/astrolend/ttl_showcase_v2",
		"gno.land/r/astrolend/storage_pool_v2",
	)
	if r := revive(func() {
		AcceptModules(cross(cur))
	}); r == nil {
		t.Fatal("expected ErrTimelockNotElapsed before 24h timelock")
	}
	setCtx(adm, baseTs+86_400)
	AcceptModules(cross(cur))
	if ActiveBonds() != "gno.land/r/astrolend/storage_bonds_v1" {
		t.Fatal("expected bonds slot timelocked update")
	}

	// Two-step admin transfer
	TransferAdmin(cross(cur), newAdm)
	setCtx(newAdm, baseTs+86_401)
	AcceptAdmin(cross(cur))
	if Admin() != newAdm {
		t.Fatal("expected AcceptAdmin to rotate admin")
	}

	j := ExportStorageRegistryJSON()
	if !strings.Contains(j, `"active_grants":"gno.land/r/astrolend/storage_grants_v2"`) || !strings.Contains(j, `"active_bonds":"gno.land/r/astrolend/storage_bonds_v1"`) {
		t.Fatalf("unexpected ExportStorageRegistryJSON: %s", j)
	}
	_ = types.ErrUnauthorized
}
