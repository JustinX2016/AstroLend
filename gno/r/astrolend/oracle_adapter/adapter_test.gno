package oracle_adapter

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/core_v1"
)

const (
	unitSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	unitGnot200T0 = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
)

func setCtx(caller address, ts int64) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	testing.SetContext(ctx)
}

func catchPanic(fn func()) (recovered any) {
	defer func() {
		if r := recover(); r != nil {
			recovered = r
		}
	}()
	return revive(fn)
}

func TestOracleAdapterSignedVerifyFixedPegAndSafeMode(cur realm, t *testing.T) {
	t0 := int64(1700000105)
	setCtx(oracle_v2.Admin(), t0)
	oracle_v2.AddSigner(cross(cur), unitSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", unitGnot200T0)

	if Address() != chain.PackageAddress("gno.land/r/astrolend/oracle_adapter") {
		t.Fatalf("unexpected Address(): %s", Address())
	}
	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t0)
	core_v1.AuthorizeModule(cross(cur), Address(), true)

	setCtx(Admin(), t0)
	ConfigureFeed(cross(cur), "GNOT/USD", 60, 3600, 0)
	ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "", 0)
	RegisterInCore(cross(cur), "astro_oracle_v2")

	expJSON := ExportOracleAdapterJSON()
	if !strings.Contains(expJSON, `"GNOT/USD"`) || !strings.Contains(expJSON, `"fixed_usd8":100000000`) {
		t.Fatalf("unexpected ExportOracleAdapterJSON: %s", expJSON)
	}

	ora := OracleHandle()
	if ora.IsSafeMode("GNOT/USD") || ora.IsSafeMode("AUSD/USD") {
		t.Fatal("unexpected SafeMode on fresh feeds")
	}

	cUSD8, lUSD8, ok := ora.GetPriceUSD8(cross(cur), "GNOT/USD", "AUSD/USD", unitGnot200T0)
	if !ok || cUSD8 != 200_000_000 || lUSD8 != 100_000_000 {
		t.Fatalf("GetPriceUSD8 = (%d, %d, %v)", cUSD8, lUSD8, ok)
	}

	// SafeMode triggers after 3600s staleness
	setCtx(Admin(), t0+4000)
	if !ora.IsSafeMode("GNOT/USD") {
		t.Fatal("expected SafeMode after 4000s staleness")
	}

	// Empty / unconfigured bridge reserve panics ErrBridgeUnhealthy
	r := catchPanic(func() {
		ora.AssertBridgeHealthy("MISSING_BRIDGE")
	})
	err, eOk := r.(error)
	if !eOk || !errors.Is(err, types.ErrBridgeUnhealthy) {
		t.Fatalf("expected ErrBridgeUnhealthy, got %v", r)
	}

	// [P0-8] Per-feed pause in oracle_v2 MUST reject even when obs == "" AND trigger SafeMode
	setCtx(oracle_v2.Admin(), t0+5)
	oracle_v2.EmergencyPauseFeed(cross(cur), "GNOT/USD")
	if !ora.IsSafeMode("GNOT/USD") {
		t.Fatal("expected SafeMode when oracle_v2 feed is paused")
	}
	if _, _, okPaused := ora.GetPriceUSD8(cross(cur), "GNOT/USD", "AUSD/USD", ""); okPaused {
		t.Fatal("expected GetPriceUSD8 ok=false when feed paused in oracle_v2")
	}
	oracle_v2.SetFeedPaused(cross(cur), "GNOT/USD", false)

	// [P0-8] Fixed-peg DepegGuardFeedID staleness MUST trigger SafeMode
	setCtx(Admin(), t0+5)
	ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 150_000_000)
	if ora.IsSafeMode("AUSD/USD") {
		t.Fatal("expected AUSD/USD healthy when GNOT/USD guard=$2.00 >= $1.50")
	}
	setCtx(Admin(), t0+4000)
	if !ora.IsSafeMode("AUSD/USD") {
		t.Fatal("expected AUSD/USD SafeMode when DepegGuardFeedID is stale")
	}

	// GOV-H4: Cannot overwrite an existing live feed ("GNOT/USD") with a fixed-peg feed
	setCtx(Admin(), t0+10)
	rConv := catchPanic(func() {
		ConfigureFixedPegFeed(cross(cur), "GNOT/USD", 200_000_000, "", 0)
	})
	if errConv, okC := rConv.(error); !okC || !errors.Is(errConv, types.ErrInvalidConfig) {
		t.Fatalf("GOV-H4 expected ErrInvalidConfig converting live feed to fixed peg, got %v", rConv)
	}
	// Modifying FixedUSD8 on existing fixed-peg feed requires 24h timelock
	rImm := catchPanic(func() {
		ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 99_000_000, "GNOT/USD", 150_000_000)
	})
	if errImm, okI := rImm.(error); !okI || !errors.Is(errImm, types.ErrTimelockNotElapsed) {
		t.Fatalf("GOV-H4 expected ErrTimelockNotElapsed on direct FixedUSD8 change, got %v", rImm)
	}

	// MED-01: Local price anchor blocks direct oracle_v2 jump exceeding MaxDevOverrideBp even when obs == ""
	setCtx(Admin(), t0+20)
	ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 500) // 5% dev override
	if cJ, _, okJ := ora.GetPriceUSD8(cross(cur), "GNOT/USD", "AUSD/USD", unitGnot200T0); !okJ || cJ != 200_000_000 {
		t.Fatalf("expected GNOT/USD anchored at $2.00, got (%d, %v)", cJ, okJ)
	}
	// Simulate oracle_v2 resting at $2.00 while adapter-local accepted anchor was $1.50 (+33% > 5% dev):
	// obs == "" MUST be rejected by adapter-local anchor!
	lastAcceptedPrices.Set("GNOT/USD", &priceAnchor{Price: 150_000_000, Timestamp: t0 + 15})
	if _, _, okBypass := ora.GetPriceUSD8(cross(cur), "GNOT/USD", "AUSD/USD", ""); okBypass {
		t.Fatal("MED-01 regression: obs == \"\" bypassed MaxDevOverrideBp against adapter-local anchor")
	}
}
