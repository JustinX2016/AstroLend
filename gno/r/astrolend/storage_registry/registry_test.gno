package storage_registry

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
)

func setCtx(caller address) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Time = time.Unix(1_700_000_200, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = nil
	testing.SetContext(ctx)
}

func TestStorageRegistryWiringAndUpgradeSlots(cur realm, t *testing.T) {
	adm := Admin()
	outsider := chain.PackageAddress("gno.land/r/test/reg_outsider")
	newAdm := chain.PackageAddress("gno.land/r/test/reg_new_adm")

	// Unauthorized SetModules panics
	setCtx(outsider)
	if r := revive(func() {
		SetModules(cross(cur), "gno.land/r/a/v", "gno.land/r/a/b", "gno.land/r/a/s", "gno.land/r/a/g", "", "gno.land/r/a/t", "")
	}); r == nil {
		t.Fatal("expected ErrUnauthorized from non-admin")
	}

	// Admin sets canonical modules with empty reserved activeBonds slot
	setCtx(adm)
	SetModules(
		cross(cur),
		"gno.land/r/astrolend/storage_vault_v1",
		"gno.land/r/astrolend/bounty_dutch_v1",
		"gno.land/r/astrolend/adp_stgnot_v1",
		"gno.land/r/astrolend/storage_grants_v1",
		"",
		"gno.land/r/astrolend/ttl_showcase_v1",
		"gno.land/r/astrolend/storage_pool_v2",
	)
	if ActiveVault() != "gno.land/r/astrolend/storage_vault_v1" || ActiveBonds() != "" {
		t.Fatalf("unexpected registry state: vault=%s bonds=%s", ActiveVault(), ActiveBonds())
	}

	// Hot-swap Future Fixed Bonds slot cleanly without redeploy
	SetActiveBonds(cross(cur), "gno.land/r/astrolend/storage_bonds_v1")
	if ActiveBonds() != "gno.land/r/astrolend/storage_bonds_v1" {
		t.Fatal("expected bonds slot hot-swap")
	}

	// Two-step admin transfer
	TransferAdmin(cross(cur), newAdm)
	setCtx(newAdm)
	AcceptAdmin(cross(cur))
	if Admin() != newAdm {
		t.Fatal("expected AcceptAdmin to rotate admin")
	}

	j := ExportStorageRegistryJSON()
	if !strings.Contains(j, `"active_grants":"gno.land/r/astrolend/storage_grants_v1"`) || !strings.Contains(j, `"active_bonds":"gno.land/r/astrolend/storage_bonds_v1"`) {
		t.Fatalf("unexpected ExportStorageRegistryJSON: %s", j)
	}
	_ = types.ErrUnauthorized
}
