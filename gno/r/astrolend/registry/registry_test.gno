package registry

import (
	"testing"
	"time"
)

func setCtx(caller address) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 100
	ctx.Time = time.Unix(1_760_000_000, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	testing.SetContext(ctx)
}

func TestRegistryLifecycle(cur realm, t *testing.T) {
	adm := Admin()
	setCtx(adm)

	RegisterMarket(cross(cur), "mkt1", "wETH / aUSD", ActiveCorePath(), ActiveVaultPath(), "PRIME", true)
	SetActiveCore(cross(cur), "gno.land/r/astrolend/core_v2")
	if ActiveCorePath() != "gno.land/r/astrolend/core_v2" {
		t.Fatalf("unexpected core path: %s", ActiveCorePath())
	}
	j := ExportRegistryJSON()
	if len(j) < 40 {
		t.Fatalf("unexpected JSON: %s", j)
	}
}
