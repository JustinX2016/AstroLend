package storage_grants_v3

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
	ctx.Height = 600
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

func TestStorageGrantsV2ExactRefundAndSecurityIsolation(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	adm := Admin()
	daoA := chain.PackageAddress("gno.land/r/test/sg2_dao_a")
	daoB := chain.PackageAddress("gno.land/r/test/sg2_dao_b")
	outsider := chain.PackageAddress("gno.land/r/test/sg2_outsider")
	lender := chain.PackageAddress("gno.land/r/test/sg2_lender")
	tenantA := chain.PackageAddress("gno.land/r/test/sg2_tenant_a")
	tenantB := chain.PackageAddress("gno.land/r/test/sg2_tenant_b")
	vaultAdm := storage_vault_v3.Admin()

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
	ausd.Mint(cross(cur), daoA, 500_000_000)
	ausd.Mint(cross(cur), daoB, 500_000_000)
	ausd.Mint(cross(cur), tenantA, 100_000_000)

	// Configure vault approvals: authorize storage_grants_v2 as paymaster & approve daoA/daoB sponsors
	setCtx(vaultAdm, t0, nil)
	storage_vault_v3.AuthorizePaymaster(cross(cur), Address(), true)
	storage_vault_v3.ApproveSponsor(cross(cur), daoA, true)
	storage_vault_v3.ApproveSponsor(cross(cur), daoB, true)
	storage_vault_v3.ApprovePrunableRealm(cross(cur), "gno.land/r/test/sg2_app", true)

	ug50 := chain.Coins{{Denom: "ugnot", Amount: 50_000_000}}
	testing.IssueCoins(storage_vault_v3.Address(), ug50)
	setCtx(lender, t0, ug50)
	storage_vault_v3.DepositGnot(cross(cur))

	// Unapproved outsider cannot create a grant program
	setCtx(outsider, t0, nil)
	assertPanicErr(t, "unapproved sponsor blocked from CreateGrantProgram", types.ErrUnauthorized, func() {
		CreateGrantProgram(cross(cur), "SpamDAO", 10_000_000, 100_000_000)
	})

	// DAO A & DAO B create and fund separate programs
	setCtx(daoA, t0, nil)
	pidA := CreateGrantProgram(cross(cur), "DAO \"Alpha\"", 10_000_000, 200_000_000)
	ausd.Approve(cross(cur), Address(), 200_000_000)
	FundGrantProgram(cross(cur), pidA, 200_000_000)

	setCtx(daoB, t0, nil)
	pidB := CreateGrantProgram(cross(cur), "DAO Beta", 10_000_000, 200_000_000)
	ausd.Approve(cross(cur), Address(), 200_000_000)
	FundGrantProgram(cross(cur), pidB, 200_000_000)

	// Admin CANNOT withdraw DAO A's unallocated grant budget!
	setCtx(adm, t0, nil)
	assertPanicErr(t, "admin blocked from withdrawing sponsor budget", types.ErrUnauthorized, func() {
		WithdrawUnallocatedGrant(cross(cur), pidA, 10_000_000, adm)
	})

	// DAO A & DAO B open sponsored leases
	setCtx(daoA, t0, nil)
	lidA := SponsorRealmLease(cross(cur), pidA, "Lease A", "gno.land/r/test/sg2_app", tenantA, daoA, 5_000_000, 100_000_000, 0, 0, 0, testGnot200)

	setCtx(daoB, t0, nil)
	lidB := SponsorRealmLease(cross(cur), pidB, "Lease B", "gno.land/r/test/sg2_app", tenantB, daoB, 5_000_000, 100_000_000, 0, 0, 0, testGnot200)

	// Route revenue on Lease A -> collects 5% platform fee + 60% TopUp + 40% DAO recoupment
	setCtx(tenantA, t0+10, nil)
	ausd.Approve(cross(cur), Address(), 20_000_000)
	topUp, recouped, fee := RouteProtocolRevenue(cross(cur), lidA, 20_000_000)
	if fee != 1_000_000 || topUp == 0 || recouped == 0 {
		t.Fatalf("unexpected revenue routing: fee=%d topUp=%d recouped=%d", fee, topUp, recouped)
	}

	// Withdraw excess aUSD on Lease A back into Program A budget
	setCtx(daoA, t0+15, nil)
	progABefore, _ := GetProgram(pidA)
	WithdrawLeaseExcessAusd(cross(cur), lidA, 20_000_000, testGnot200)
	progAAfter, _ := GetProgram(pidA)
	if progAAfter.BudgetAusd != progABefore.BudgetAusd+20_000_000 {
		t.Fatalf("expected budget +20M, got before=%d after=%d", progABefore.BudgetAusd, progAAfter.BudgetAusd)
	}

	// Exact refund isolation: repay BOTH leases, close lidB DIRECTLY on storage_vault_v2 (creating pending refund on grants selfAddr),
	// then call CloseSponsoredLease on lidB and verify ONLY lidB's exact ClosedLeaseRefund is credited (and 2nd call panics!).
	testing.IssueCoins(storage_vault_v3.Address(), chain.Coins{{Denom: "ugnot", Amount: 5_000_000}})
	setCtx(daoB, t0+20, chain.Coins{{Denom: "ugnot", Amount: 5_000_000}})
	storage_vault_v3.RepayStorageGnot(cross(cur), lidB)
	setCtx(daoB, t0+20, nil)
	assertPanicErr(t, "tenant/dao cannot CloseLease directly on vault when refundRecipient is grants", types.ErrUnauthorized, func() {
		storage_vault_v3.CloseLease(cross(cur), lidB)
	})
	// Admin closes lidB directly on vault -> refund goes to grants selfAddr
	setCtx(vaultAdm, t0+20, nil)
	directRefundB := storage_vault_v3.CloseLease(cross(cur), lidB)

	setCtx(daoB, t0+21, nil)
	progBBefore, _ := GetProgram(pidB)
	recRefundB := CloseSponsoredLease(cross(cur), lidB)
	progBAfter, _ := GetProgram(pidB)
	if recRefundB != directRefundB || progBAfter.BudgetAusd != progBBefore.BudgetAusd+directRefundB {
		t.Fatalf("exact ClosedLeaseRefund mismatch: direct=%d rec=%d", directRefundB, recRefundB)
	}
	assertPanicErr(t, "inactive lease cannot double-close refund", ErrSponsoredInactive, func() {
		CloseSponsoredLease(cross(cur), lidB)
	})

	// JSON escaping check (quotes in DAO "Alpha") & CheckInvariants
	j := ExportGrantsJSON(0, 10)
	if !strings.Contains(j, `"DAO \"Alpha\""`) {
		t.Fatalf("expected JSON-quoted name, got: %s", j)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("storage_grants_v2 CheckInvariants failed: %v", err)
	}
	if err := storage_vault_v3.CheckLendersExact(); err != nil {
		t.Fatalf("storage_vault_v2 CheckLendersExact failed: %v", err)
	}
}
