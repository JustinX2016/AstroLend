package oracle_adapter_v3

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/committee"
	"gno.land/r/astrooracle/oracle_v3"
	"gno.land/r/astrolend/core_v1"
)

const (
	v3TestPub     = "c5db2c53c2bcf3dd886f05e60ac9828ed244e61a4fdc09277d58bdf4af1ba29f"
	v3BatchT0     = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAACAAAALpDt0AAIAAAAAAAAAAADAAAAAAX14QAIAAAAAAAAAABDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
	v3PullGnotT0  = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
	v3PullEthT0   = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gACAAAALpDt0AAIAAAAAAAAAAABAAMCNlKKfr42N8nRrDlhykDBEslQS5FevuJiM2/HyJHKlh6JrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
	v3PullUsdcT0  = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gADAAAAAAX14QAIAAAAAAAAAAACAAMBmrMUqr2731o9xJxnQbuyWov/4xgA4tv3NZ1dpaCQL9kAQwEAAOiLT0VWFktq1WEzieXm5gIWyZOF19iAKvO6huvRtDV2FGwvi5PJCqQCUShnYOhK9MKkPiPbG65SzNmjNcFQpgw"
	v3PullGnotJump = "AQEAAAAAAAAAAgAAAABlU/F4AAO7rLOaQh2Ehi5bDlnDkT72x2sxxyTPL2LVlIi2lkte+wABAAAAAB3NZQAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+M86w3TbuZFM2+NpLct/GKUlw41ycwb/OpUGxrIJhFjOQBDAQAAYwPXRAoy0JYLS+QHLt1mU82hNaeEp21UhpKjipjPBt1BZHzWPe6xPW90hHaqOylfcsb2mc64bwqTaeWO1F+qCA"
	v3PullUsdcDepeg = "AQEAAAAAAAAAAgAAAABlU/F4AAO7rLOaQh2Ehi5bDlnDkT72x2sxxyTPL2LVlIi2lkte+wADAAAAAAVdSoAIAAAAAAAAAAACAAMBkrCiKyf/tVZloYUIup53sx3BATL/4ObAMJj92UUVV3sAQwEAAGMD10QKMtCWC0vkBy7dZlPNoTWnhKdtVIaSo4qYzwbdQWR81j3usT1vdIR2qjspX3LG9pnOuG8Kk2nljtRfqgg"
	v3PullGnotReplayBad = "AQEAAAAAAAAAAgAAAABlU/FkAANiBOy/PkvI8UcNMdhQ1YEv4SklRv+/+tKI9LlhsRLSDQABAAAAAAyEWIAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAAnU5Qivi+Dbe39P9dFlmCJcS3iziaFIQ8TmCMKvAECRgJpsxfMtTtE6P5x7t8TwHWmsJb2IiXamF6FuDqiG0dAg"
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

func TestOracleAdapterV3MerkleProofsSpoofGuardAndSafeMode(cur realm, t *testing.T) {
	t0 := int64(1700000105)
	payout := chain.PackageAddress("gno.land/r/test/v3_val_payout")

	// Setup committee + oracle_v3
	setCtx(committee.Admin(), t0)
	committee.AddSigner(cross(cur), v3TestPub, "s1", "org1", "reg1", payout)

	setCtx(oracle_v3.Admin(), t0)
	oracle_v3.RegisterFeed(cross(cur), 1, "GNOT/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.RegisterFeed(cross(cur), 2, "ETH/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.RegisterFeed(cross(cur), 3, "USDC/USD", 8, 300, 1500, 3000, 300, 32)
	upd, skip := oracle_v3.UpdateBatchBase64(cross(cur), v3BatchT0)
	if upd != 3 || skip != 0 {
		t.Fatalf("UpdateBatchBase64 = (%d, %d), want (3, 0)", upd, skip)
	}

	if Address() != chain.PackageAddress("gno.land/r/astrolend/oracle_adapter_v3") {
		t.Fatalf("unexpected Address(): %s", Address())
	}

	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t0)
	core_v1.AuthorizeModule(cross(cur), Address(), true)

	setCtx(Admin(), t0)
	ConfigureFeed(cross(cur), "GNOT/USD", 60, 3600, 500)
	ConfigureFeed(cross(cur), "ETH/USD", 60, 3600, 0)
	ConfigureFeed(cross(cur), "USDC/USD", 60, 3600, 0)
	ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "", 0)
	RegisterInCore(cross(cur), "astro_oracle_v3")

	expJSON := ExportOracleAdapterJSON()
	if !strings.Contains(expJSON, `"oracle_version":"v3"`) || !strings.Contains(expJSON, `"GNOT/USD"`) || !strings.Contains(expJSON, `"fixed_usd8":100000000`) {
		t.Fatalf("unexpected ExportOracleAdapterJSON: %s", expJSON)
	}

	ora := OracleHandle()
	if ora.IsSafeMode("GNOT/USD") || ora.IsSafeMode("ETH/USD") || ora.IsSafeMode("AUSD/USD") {
		t.Fatal("unexpected SafeMode on fresh v3 feeds")
	}

	// 1. Valid v3 Base64 Merkle pull proof updates/verifies cleanly (same-tick exact replay)
	cUSD8, lUSD8, ok := ora.GetPriceUSD8(cross(cur), "GNOT/USD", "AUSD/USD", v3PullGnotT0)
	if !ok || cUSD8 != 200_000_000 || lUSD8 != 100_000_000 {
		t.Fatalf("GetPriceUSD8(GNOT/USD, AUSD/USD) = (%d, %d, %v)", cUSD8, lUSD8, ok)
	}
	eUSD8, _, okE := ora.GetPriceUSD8(cross(cur), "ETH/USD", "AUSD/USD", v3PullEthT0)
	if !okE || eUSD8 != 200_000_000_000 {
		t.Fatalf("GetPriceUSD8(ETH/USD) = (%d, %v), want 200000000000", eUSD8, okE)
	}

	// 2. CRITICAL: Cross-feed spoofing rejection (GNOT/USD proof passed for ETH/USD)
	if _, _, okSpoof := ora.GetPriceUSD8(cross(cur), "ETH/USD", "AUSD/USD", v3PullGnotT0); okSpoof {
		t.Fatal("SECURITY FAILURE: accepted GNOT/USD Merkle proof for ETH/USD feed!")
	}
	if _, okSpoofSingle := VerifyFreshSingleFeed(cross(cur), "ETH/USD", v3PullGnotT0, 60); okSpoofSingle {
		t.Fatal("SECURITY FAILURE: VerifyFreshSingleFeed accepted GNOT/USD proof for ETH/USD!")
	}

	// 3. GNO-C4: Same-timestamp replay with mismatched price MUST be rejected
	if _, okBadRep := VerifyFreshSingleFeed(cross(cur), "GNOT/USD", v3PullGnotReplayBad, 60); okBadRep {
		t.Fatal("SECURITY FAILURE: accepted tampered same-timestamp replay proof!")
	}

	// 4. Local deviation guard (MaxDevOverrideBp = 500 bps rejects 150% jump $2 -> $5)
	setCtx(Admin(), t0+20)
	if _, okDev := VerifyFreshSingleFeed(cross(cur), "GNOT/USD", v3PullGnotJump, 60); okDev {
		t.Fatal("expected deviation guard to reject $2 -> $5 jump (>500 bps)")
	}

	// 5. Global & per-feed pause in oracle_v3 trigger IsSafeMode and reject GetPriceUSD8
	setCtx(oracle_v3.Admin(), t0+5)
	oracle_v3.EmergencyPause(cross(cur))
	if !ora.IsSafeMode("GNOT/USD") || !ora.IsSafeMode("AUSD/USD") {
		t.Fatal("expected SafeMode when oracle_v3 is globally paused")
	}
	if _, _, okGlobPaused := ora.GetPriceUSD8(cross(cur), "GNOT/USD", "AUSD/USD", ""); okGlobPaused {
		t.Fatal("expected ok=false when oracle_v3 is globally paused")
	}
	oracle_v3.SetPaused(cross(cur), false)

	oracle_v3.EmergencyPauseFeed(cross(cur), "GNOT/USD")
	if !ora.IsSafeMode("GNOT/USD") {
		t.Fatal("expected SafeMode when GNOT/USD feed is paused in oracle_v3")
	}
	if _, _, okFeedPaused := ora.GetPriceUSD8(cross(cur), "GNOT/USD", "AUSD/USD", ""); okFeedPaused {
		t.Fatal("expected ok=false when GNOT/USD feed is paused in oracle_v3")
	}
	oracle_v3.SetFeedPaused(cross(cur), "GNOT/USD", false)

	// 6. Stale feed triggers SafeMode while GetPriceReadOnly still returns last price with stale=true
	setCtx(Admin(), t0+4000)
	if !ora.IsSafeMode("GNOT/USD") {
		t.Fatal("expected SafeMode after 4000s staleness")
	}
	roPx, _, roStale := ora.GetPriceReadOnly("GNOT/USD", "AUSD/USD")
	if !roStale || roPx != 200_000_000 {
		t.Fatalf("GetPriceReadOnly stale = (%d, %v), want (200000000, true)", roPx, roStale)
	}

	// 7. Fixed-peg DepegGuardFeedID: healthy -> depeg returns min(fixed, guard) without freezing while SafeMode=true
	setCtx(Admin(), t0+20)
	ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "USDC/USD", 98_500_000)
	if ora.IsSafeMode("AUSD/USD") {
		t.Fatal("expected AUSD/USD healthy when USDC/USD=$1.00 >= $0.985")
	}
	ausdDepPx, okDep := VerifyFreshSingleFeed(cross(cur), "AUSD/USD", v3PullUsdcDepeg, 60)
	if !okDep || ausdDepPx != 90_000_000 {
		t.Fatalf("depeg AUSD/USD valuation = (%d, %v), want (90000000, true)", ausdDepPx, okDep)
	}
	if !ora.IsSafeMode("AUSD/USD") {
		t.Fatal("expected AUSD/USD SafeMode after USDC/USD depegged to $0.90")
	}

	// 8. Empty / unconfigured bridge reserve panics ErrBridgeUnhealthy
	r := catchPanic(func() {
		ora.AssertBridgeHealthy("MISSING_BRIDGE")
	})
	if err, eOk := r.(error); !eOk || !errors.Is(err, types.ErrBridgeUnhealthy) {
		t.Fatalf("expected ErrBridgeUnhealthy, got %v", r)
	}

	// 9. GOV-H4: Cannot overwrite an existing live feed with fixed-peg
	rConv := catchPanic(func() {
		ConfigureFixedPegFeed(cross(cur), "GNOT/USD", 200_000_000, "", 0)
	})
	if errConv, okC := rConv.(error); !okC || !errors.Is(errConv, types.ErrInvalidConfig) {
		t.Fatalf("GOV-H4 expected ErrInvalidConfig converting live feed, got %v", rConv)
	}
}
