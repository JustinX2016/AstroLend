package ttl_showcase_v3

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/committee"
	"gno.land/r/astrooracle/oracle_v3"
	"gno.land/r/astrolend/oracle_adapter_v3"
	"gno.land/r/astrolend/storage_vault_v3"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "c5db2c53c2bcf3dd886f05e60ac9828ed244e61a4fdc09277d58bdf4af1ba29f"
	testGnot200 = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 700
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func assertPanicErr(t *testing.T, label string, want error, fn func()) {
	t.Helper()
	r := revive(fn)
	if r == nil {
		t.Fatalf("%s: expected panic %v, got nil", label, want)
	}
	err, ok := r.(error)
	if !ok || !errors.Is(err, want) {
		t.Fatalf("%s: expected %v, got %v", label, want, r)
	}
}

func TestTTLShowcaseV2HardeningAndVaultSweepIntegration(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	adm := Admin()
	userA := chain.PackageAddress("gno.land/r/test/sc2_user_a")
	userB := chain.PackageAddress("gno.land/r/test/sc2_user_b")
	lender := chain.PackageAddress("gno.land/r/test/sc2_lender")
	sponsor := chain.PackageAddress("gno.land/r/test/sc2_sponsor")
	keeper := chain.PackageAddress("gno.land/r/test/sc2_keeper")

	setCtx(committee.Admin(), t0, nil)
	committee.AddSigner(cross(cur), testSignerPub, "s1", "o1", "r1", chain.PackageAddress("gno.land/r/test/vp"))
	setCtx(oracle_v3.Admin(), t0, nil)
	oracle_v3.RegisterFeed(cross(cur), 1, "GNOT/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.UpdateBatchBase64(cross(cur), "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAACAAAALpDt0AAIAAAAAAAAAAADAAAAAAX14QAIAAAAAAAAAABDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA")

	setCtx(oracle_adapter_v3.Admin(), t0, nil)
	oracle_adapter_v3.ConfigureFeed(cross(cur), "GNOT/USD", 1_000_000_000, 1_000_000_000, 0)
	oracle_adapter_v3.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), userA, 50_000_000)
	ausd.Mint(cross(cur), userB, 50_000_000)
	ausd.Mint(cross(cur), sponsor, 200_000_000)

	// Setup vault
	svAdm := storage_vault_v3.Admin()
	setCtx(svAdm, t0, nil)
	storage_vault_v3.ApprovePrunableRealm(cross(cur), "gno.land/r/astrolend/ttl_showcase_v3", true)
	storage_vault_v3.ApproveSponsor(cross(cur), sponsor, true)

	ug20 := chain.Coins{{Denom: "ugnot", Amount: 20_000_000}}
	testing.IssueCoins(storage_vault_v3.Address(), ug20)
	setCtx(lender, t0, ug20)
	storage_vault_v3.DepositGnot(cross(cur))

	setCtx(sponsor, t0, nil)
	ausd.Approve(cross(cur), storage_vault_v3.Address(), 200_000_000)
	testing.IssueCoins(sponsor, chain.Coins{{Denom: "ugnot", Amount: 5_000_000}})
	leaseID := storage_vault_v3.OpenLease(cross(cur), "ShowcaseV2", "gno.land/r/astrolend/ttl_showcase_v3", sponsor, 5_000_000, 100_000_000, 200_000, 2_000_000, testGnot200)

	// Wire showcase to vault lease with 0.20 aUSD fee
	setCtx(adm, t0, nil)
	SetRevenueConfig(cross(cur), leaseID, 200_000, false)
	BindToVaultLease(cross(cur), leaseID)

	// Key/payload length enforcement
	setCtx(userA, t0, nil)
	ausd.Approve(cross(cur), Address(), 10_000_000)
	assertPanicErr(t, "MaxKeyLen rejected", ErrKeyTooLong, func() {
		PlaceTempOrder(cross(cur), strings.Repeat("k", 65), "px=2", 60)
	})
	assertPanicErr(t, "MaxPayloadBytes rejected", ErrPayloadTooLarge, func() {
		PlaceTempOrder(cross(cur), "ok1", strings.Repeat("p", 1025), 60)
	})

	// Owner-only live overwrite check (userB cannot overwrite userA's active order!)
	PlaceTempOrder(cross(cur), "ord-1", strings.Repeat("x", 700), 60)
	setCtx(userB, t0+10, nil)
	assertPanicErr(t, "live overwrite by non-owner blocked", types.ErrUnauthorized, func() {
		PlaceTempOrder(cross(cur), "ord-1", "hijack", 60)
	})

	// Fee routing falls back to unroutedFeesAusd safely if lease is cleared, without blocking writes
	// Now advance past expiry + Dutch ramp -> verify OldestExpiredAt + SweepLease on storage_vault_v2!
	tSweep := t0 + 500
	oldest, hasOld := showcaseSingleton.OldestExpiredAt(tSweep)
	if !hasOld || oldest != t0+60 {
		t.Fatalf("unexpected OldestExpiredAt: oldest=%d has=%v want=%d", oldest, hasOld, t0+60)
	}
	setCtx(keeper, tSweep, nil)
	pruned, freed, bounty := storage_vault_v3.SweepLease(cross(cur), leaseID, 10, 100_000, "")
	if pruned != 1 || freed == 0 || bounty == 0 {
		t.Fatalf("SweepLease failed: pruned=%d freed=%d bounty=%d", pruned, freed, bounty)
	}

	j := ExportShowcaseJSON()
	if !strings.Contains(j, `"total_pruned":1`) || !strings.Contains(j, `"total_fees_routed":200000`) {
		t.Fatalf("unexpected ExportShowcaseJSON: %s", j)
	}
}
