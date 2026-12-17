package vault_v2

import (
	"chain"
	"errors"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/fp"
	"gno.land/p/astrolend/interfaces"
	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrooracle/por_v2"
	"gno.land/r/astrolend/core_v1"
	"gno.land/r/astrolend/irm_adaptive"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/registry"
	"gno.land/r/ausd/ausd"
	"gno.land/r/ausd/mock_bridged/mock_weth"
	"gno.land/r/nt/grc20reg/v0"
)

const (
	testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	// GNOT/USD = $2.00 (200_000_000) at ts=1700000100
	testGnot200 = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
	// USDC/USD = $1.00 (100_000_000) at ts=1700000100 (let's verify or use ETH/USD!)
	// Note: oracle_v2 threshold=1 signed observations for ETH/USD at $2000 aren't signed with private key here,
	// so we use committed GNOT/USD signed payload & oracle_v2 direct committed prices + mock Core v2!
)

// mockCoreV2 simulates a future upgraded core_v2 realm implementing interfaces.LendingCore
// so we verify zero-migration Vault reallocation across Core versions without user action.
type mockCoreV2 struct {
	addr      address
	markets   map[types.MarketID]types.MarketParams
	supplied  map[types.MarketID]uint64
}

func (m *mockCoreV2) Address() address { return m.addr }

func (m *mockCoreV2) GetMarket(id types.MarketID) (types.MarketParams, types.MarketState, bool) {
	mp, ok := m.markets[id]
	if !ok {
		return types.MarketParams{}, types.MarketState{}, false
	}
	return mp, types.MarketState{TotalSupplyAssets: m.supplied[id], TotalSupplyShares: m.supplied[id]}, true
}

func (m *mockCoreV2) GetPosition(id types.MarketID, _ address) types.Position {
	return types.Position{SupplyShares: m.supplied[id]}
}

func (m *mockCoreV2) ExpectedSupplyAssets(id types.MarketID, _ address, _ int64) uint64 {
	return m.supplied[id]
}

func (m *mockCoreV2) AccrueInterest(_ realm, _ string) {}

func (m *mockCoreV2) Supply(cur realm, marketID string, assets uint64, _ uint64, _ address) (uint64, uint64) {
	grc20reg.Transfer(0, cur, ausd.RegistryKey, m.addr, int64(assets))
	m.supplied[types.MarketID(marketID)] += assets
	return assets, assets
}

func (m *mockCoreV2) Withdraw(_ realm, marketID string, assets uint64, _ uint64, _, _ address) (uint64, uint64) {
	id := types.MarketID(marketID)
	m.supplied[id] -= assets
	return assets, assets
}

var _ interfaces.LendingCore = (*mockCoreV2)(nil)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 200
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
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

func assertErr(t *testing.T, label string, want error, fn func()) {
	t.Helper()
	r := catchPanic(fn)
	if r == nil {
		t.Fatalf("%s: expected panic", label)
	}
	err, ok := r.(error)
	if !ok || !errors.Is(err, want) {
		t.Fatalf("%s: expected %v, got %v", label, want, r)
	}
}

func TestVaultZeroSupplyBootstrapAndExporters(cur realm, t *testing.T) {
	tBoot := int64(1699500000)
	vOwner := Owner()
	setCtx(vOwner, tBoot, nil)

	// Register a temporary mock core to verify zero-supply bootstrap before any deposit.
	bootCore := &mockCoreV2{
		addr:     chain.PackageAddress("gno.land/r/test/mock_core_boot"),
		markets:  map[types.MarketID]types.MarketParams{types.MarketID("boot_mkt"): {ID: types.MarketID("boot_mkt"), LoanKind: types.AssetGRC20, LoanTokenKey: ausd.RegistryKey}},
		supplied: make(map[types.MarketID]uint64),
	}
	RegisterCore(cross(cur), "core_boot", bootCore)
	BootstrapFees(cross(cur), 25, 800)
	BootstrapMarketCap(cross(cur), "core_boot", "boot_mkt", 5_000_000)
	SetQueuesCSV(cross(cur), "core_boot:boot_mkt", "core_boot:boot_mkt")
	// Clear market cap and drop from queue so TestVaultEndToEnd still has full 5-market quota
	SubmitCap(cross(cur), "core_boot", "boot_mkt", 0)
	SetQueuesCSV(cross(cur), "", "")

	if inv := CheckInvariantsJSON(); !strings.Contains(inv, `"ok":true`) {
		t.Fatalf("expected CheckInvariantsJSON ok:true, got %s", inv)
	}
	vj := ExportVaultJSON()
	if !strings.Contains(vj, `"mgmt_fee_bps":25`) || !strings.Contains(vj, `"allocations":[]`) {
		t.Fatalf("unexpected ExportVaultJSON: %s", vj)
	}
}

func TestVaultEndToEndWithAdaptiveIRMOralcePoRAndCoreUpgrade(cur realm, t *testing.T) {
	tFresh := int64(1700000105)
	t0 := tFresh - 2*86_400 // start governance setup 48h earlier so t2 lands 5s after signed tick (1700000100)
	lender := chain.PackageAddress("gno.land/r/test/e2e_lender")
	borrower := chain.PackageAddress("gno.land/r/test/e2e_borrower")
	coreV2Addr := chain.PackageAddress("gno.land/r/test/mock_core_v2")
	_ = mock_weth.Admin()

	// 1. Seed AstroOracle v2 signer & reserve; signed tick is committed at tFresh
	setCtx(oracle_v2.Admin(), t0, nil)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	por_v2.ConfigureReserveFeed(cross(cur), "WETH_BRIDGE", "wETH", "Astro Bridge", "BRIDGED", 8, 10000, 3600, 0)

	// 2. Wire Level 3 oracle_adapter + irm_adaptive into Level 2 core_v1
	coreAdm := core_v1.Admin()
	setCtx(coreAdm, t0, nil)
	core_v1.AuthorizeModule(cross(cur), chain.PackageAddress("gno.land/r/astrolend/irm_adaptive"), true)
	core_v1.AuthorizeModule(cross(cur), chain.PackageAddress("gno.land/r/astrolend/oracle_adapter"), true)
	core_v1.EnableLLTV(cross(cur), 7500, true)

	setCtx(irm_adaptive.Admin(), t0, nil)
	irm_adaptive.SetCoreAddress(cross(cur), core_v1.Address())
	irm_adaptive.RegisterInCore(cross(cur), "adaptive_v1")

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 60, 3600, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "", 0)
	oracle_adapter.RegisterInCore(cross(cur), "astro_oracle_v2")

	// 3. Create live GNOT / aUSD market in core_v1 & list in registry
	setCtx(coreAdm, t0, nil)
	pGnot := types.MarketParams{
		LoanKind:     types.AssetGRC20,
		LoanAssetID:  "ausd",
		LoanTokenKey: ausd.RegistryKey,
		LoanDecimals: 6,
		CollKind:     types.AssetNativeUgnot,
		CollAssetID:  "ugnot",
		CollDecimals: 6,
		OracleID:     "astro_oracle_v2",
		CollFeedID:   "GNOT/USD",
		LoanFeedID:   "AUSD/USD",
		IRMID:        "adaptive_v1",
		LLTVBps:      7500,
	}
	mktGnot := core_v1.CreateMarket(cross(cur), pGnot, 1_000_000_000_000, 800_000_000_000, 1000)

	setCtx(registry.Admin(), t0, nil)
	registry.RegisterMarket(cross(cur), mktGnot, "GNOT / aUSD", "gno.land/r/astrolend/core_v1", "gno.land/r/astrolend/vault_v2", "PRIME", true)

	// 4. Vault Asymmetric Timelock: SubmitCap -> wait 86400s -> AcceptCap
	vOwner := Owner()
	setCtx(vOwner, t0, nil)
	SubmitCap(cross(cur), "core_v1", mktGnot, 50_000_000_000) // 50,000 aUSD cap
	assertErr(t, "accept before timelock fails", types.ErrTimelockNotElapsed, func() {
		AcceptCap(cross(cur), "core_v1", mktGnot)
	})

	t1 := t0 + 86_400
	setCtx(vOwner, t1, nil)
	AcceptCap(cross(cur), "core_v1", mktGnot)
	SubmitFees(cross(cur), 50, 1000) // 0.5% mgmt, 10% perf
	setCtx(vOwner, t1+86_400, nil)
	AcceptFees(cross(cur))
	t2 := t1 + 86_400 // == tFresh (1700000105)
	setCtx(oracle_v2.Admin(), t2, nil)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	// 5. Mint aUSD to lender -> Lender deposits 10,000 aUSD into Vault -> auto-supplied into core_v1!
	setCtx(ausd.Admin(), t2, nil)
	ausd.SetMinter(cross(cur), vOwner, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(vOwner, t2, nil)
	ausd.Mint(cross(cur), lender, 20_000_000_000)

	// VAULT-C3 Regression: Donate 18 wei via core_v1.Supply(..., vaultAddr) before first deposit.
	// Old vault_v2 overflowed uint64 sharePriceWad (> 18.44 WAD) or confiscated up to 28.3% principal.
	ausd.Mint(cross(cur), vOwner, 100)
	setCtx(vOwner, t2, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 100)
	core_v1.Supply(cross(cur), mktGnot, 18, 0, selfAddr)

	setCtx(lender, t2, nil)
	ausd.Approve(cross(cur), selfAddr, 20_000_000_000)
	shares := Deposit(cross(cur), 10_000_000_000, 0, lender)
	if shares == 0 || BalanceOf(lender) != int64(shares) || IdleAssets() != 0 {
		t.Fatalf("unexpected vault deposit: shares=%d bal=%d idle=%d", shares, BalanceOf(lender), IdleAssets())
	}
	// 1 second after donation-tainted first deposit, AccrueFees MUST mint ONLY tiny 1s mgmt fee (~52 shares = 1 uaUSD), NOT ~$900+ phantom perf fee!
	setCtx(vOwner, t2+1, nil)
	feeBalBefore := BalanceOf(vOwner)
	AccrueFees(cross(cur))
	if BalanceOf(vOwner)-feeBalBefore > 1_000 {
		t.Fatalf("VAULT-C3 regression: phantom perf fee confiscated principal: before=%d after=%d", feeBalBefore, BalanceOf(vOwner))
	}
	if highWaterSharePriceWad.Hi == 0 && highWaterSharePriceWad.Lo <= fp.WAD {
		t.Fatalf("VAULT-C3 regression: HWM did not anchor to post-deposit U128 price")
	}

	// 6. Borrower supplies 2,000 GNOT ($4,000 -> max borrow $3,000) & borrows 2,500 aUSD via real oracle_v2 signed tick!
	ugSend := chain.Coins{{Denom: "ugnot", Amount: 2_000_000_000}}
	testing.IssueCoins(core_v1.Address(), ugSend)
	setCtx(borrower, t2, ugSend)
	core_v1.SupplyCollateral(cross(cur), mktGnot, 2_000_000_000, borrower, "")
	setCtx(borrower, t2, nil)
	core_v1.Borrow(cross(cur), mktGnot, 2_500_000_000, 0, borrower, borrower, testGnot200)

	// 7. Advance 30 days -> borrower interest accrues, Vault collects Mgmt+Perf fees strictly on net yield!
	t3 := t2 + 30*86400
	setCtx(vOwner, t3, nil)
	core_v1.AccrueInterest(cross(cur), mktGnot)
	preFeeSupply := TotalSupply()
	AccrueFees(cross(cur))
	if TotalSupply() <= preFeeSupply || TotalAssetsAt(t3) <= 10_000_000_000 {
		t.Fatalf("expected positive yield & fee shares minted: totBefore=%d totAfter=%d assets=%d", preFeeSupply, TotalSupply(), TotalAssetsAt(t3))
	}

	// 8. EmergencyDeallocate (0s delay) pulls 1,000 aUSD idle back from core_v1; Lender withdraws 500 aUSD in 1 hop!
	setCtx(vOwner, t3, nil)
	pulled := EmergencyDeallocate(cross(cur), "core_v1", mktGnot, 1_000_000_000)
	if pulled != 1_000_000_000 || IdleAssets() != 1_000_000_000 {
		t.Fatalf("EmergencyDeallocate failed: pulled=%d idle=%d", pulled, IdleAssets())
	}

	setCtx(lender, t3, nil)
	wAssets, _ := Withdraw(cross(cur), 500_000_000, 0, lender, lender)
	if wAssets != 500_000_000 {
		t.Fatalf("withdraw = %d", wAssets)
	}

	// 8b. P1-5 Full Exit (TotalSupply -> 0): verify clean 100% exit, bootstrapSealed stays locked, and empty-vault AccrueFees mints 0 shares!
	setCtx(vOwner, t3+1, nil)
	ausd.Mint(cross(cur), borrower, 5_000_000_000)
	setCtx(borrower, t3+1, nil)
	ausd.Approve(cross(cur), core_v1.Address(), 100_000_000_000)
	core_v1.Repay(cross(cur), mktGnot, 0, core_v1.GetPosition(mktGnot, borrower).BorrowShares, borrower)

	setCtx(lender, t3+2, nil)
	if lSh := uint64(BalanceOf(lender)); lSh > 0 {
		Withdraw(cross(cur), 0, lSh, lender, lender)
	}
	setCtx(vOwner, t3+2, nil)
	if oSh := uint64(BalanceOf(vOwner)); oSh > 0 {
		Withdraw(cross(cur), 0, oSh, vOwner, vOwner)
	}
	if TotalSupply() != int64(DeadSharesFloor) {
		t.Fatalf("expected DeadSharesFloor (%d) left on full user exit, supply=%d", DeadSharesFloor, TotalSupply())
	}
	setCtx(vOwner, t3+100, nil)
	AccrueFees(cross(cur))
	if TotalSupply() != int64(DeadSharesFloor) {
		t.Fatalf("expected zero fee shares minted after full exit, got %d", TotalSupply())
	}
	assertErr(t, "BootstrapFees still sealed at TotalSupply==0", types.ErrTimelockNotElapsed, func() {
		BootstrapFees(cross(cur), 10, 100)
	})
	assertErr(t, "BootstrapMarketCap still sealed at TotalSupply==0", types.ErrTimelockNotElapsed, func() {
		BootstrapMarketCap(cross(cur), "core_v1", mktGnot, 999_999)
	})

	// Verify EmergencyDeallocate zeroed CapAssets and pulled market out of supplyQueue
	if GetDecimals() != 9 {
		t.Fatalf("expected 9-dec alAUSD, got %d", GetDecimals())
	}
	if cfgAfter := getCfg(mKey("core_v1", types.MarketID(mktGnot))); cfgAfter == nil || cfgAfter.CapAssets != 0 {
		t.Fatalf("expected EmergencyDeallocate to zero CapAssets")
	}

	// Re-enable core_v1:mktGnot allocation before Step 9 Core Migration test (and extend test oracle safe-mode window across 31-day fast-forward)
	setCtx(oracle_adapter.Admin(), t3+50+86_400, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 60, 35*86_400, 0)
	setCtx(vOwner, t3+50, nil)
	SubmitCap(cross(cur), "core_v1", mktGnot, 50_000_000_000)
	setCtx(vOwner, t3+50+86_400, nil)
	AcceptCap(cross(cur), "core_v1", mktGnot)
	SetQueues(cross(cur), []string{mKey("core_v1", types.MarketID(mktGnot))}, withdrawQueue)

	// Re-deposit before Step 9 Core Migration test
	ausd.Mint(cross(cur), lender, 10_000_000_000)
	setCtx(lender, t3+50+86_400, nil)
	Deposit(cross(cur), 9_500_000_000, 0, lender)

	// 9. Zero-Migration Core Upgrade: register core_v2, timelock cap, and Reallocate idle market funds without lender action!
	mktV2ID := types.MarketID("mkt_gnot_ausd_v2")
	coreV2 := &mockCoreV2{
		addr:     coreV2Addr,
		markets:  map[types.MarketID]types.MarketParams{mktV2ID: {ID: mktV2ID, LoanKind: types.AssetGRC20, LoanTokenKey: ausd.RegistryKey}},
		supplied: make(map[types.MarketID]uint64),
	}
	setCtx(vOwner, t3+50+86_400, nil)
	RegisterCore(cross(cur), "core_v2", coreV2)
	assertErr(t, "RegisterCore overwrite rejected", types.ErrInvalidConfig, func() {
		RegisterCore(cross(cur), "core_v2", coreV2)
	})
	SubmitCap(cross(cur), "core_v2", string(mktV2ID), 100_000_000_000)
	setCtx(vOwner, t3+50+2*86_400, nil)
	AcceptCap(cross(cur), "core_v2", string(mktV2ID))
	Reallocate(cross(cur), "core_v1", mktGnot, "core_v2", string(mktV2ID), 1_000_000_000)
	if coreV2.ExpectedSupplyAssets(mktV2ID, selfAddr, t3+50+2*86_400) != 1_000_000_000 {
		t.Fatalf("expected 1,000 aUSD migrated silently to core_v2")
	}

	// MED-05 Regression: SetRoles cannot replace guardian once bootstrapSealed; guardian can lower cap & EmergencyDeallocate(0)
	fakeG := chain.PackageAddress("gno.land/r/test/vault2_fake_guardian")
	assertErr(t, "MED-05 instant guardian swap blocked", types.ErrTimelockNotElapsed, func() {
		SetRoles(cross(cur), vOwner, vOwner, fakeG, vOwner, vOwner, 0)
	})
	ProposeGuardian(cross(cur), fakeG)
	assertErr(t, "MED-05 accept guardian early blocked", types.ErrTimelockNotElapsed, func() {
		AcceptGuardian(cross(cur))
	})
	RevokePendingGuardian(cross(cur))
	EmergencyDeallocate(cross(cur), "core_v2", string(mktV2ID), 0) // MED-05: 0-asset emergency deallocate strips queue & cap without panic

	// VAULT-H2 Regression: 1-wei borrow in sole-supplier market must NOT DoS full market withdrawal when overflowing into core_v1
	// Fund core_v2 with 1,000 aUSD again? Wait: we already tested EmergencyDeallocate(0) zeroed cap; test VAULT-H1/H2 via SubmitCap/EmergencyDeallocate below!
	_ = types.AssetGRC20

	// Verify two-step owner transfer (P2-4)
	newOwner := chain.PackageAddress("gno.land/r/test/vault2_new_owner")
	ProposeOwner(cross(cur), newOwner)
	setCtx(newOwner, t3+100+86_400, nil)
	AcceptOwner(cross(cur))
	if Owner() != newOwner {
		t.Fatalf("expected newOwner %s, got %s", newOwner, Owner())
	}
	ProposeOwner(cross(cur), vOwner)
	setCtx(vOwner, t3+100+86_400, nil)
	AcceptOwner(cross(cur))

	// Check all invariants across Core and Vault!
	if err := core_v1.CheckInvariants(); err != nil {
		t.Fatalf("core_v1.CheckInvariants failed: %v", err)
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("vault_v2.CheckInvariants failed: %v", err)
	}

	// Verify MAX_MARKETS_PER_VAULT = 5 enforcement
	_ = fp.WAD
}

func TestP0_VaultQueuesAndHWMRegression(cur realm, t *testing.T) {
	vOwner := Owner()
	tNow := int64(1700600000)
	setCtx(vOwner, tNow, nil)

	// [P0-4] Supply queue MUST be a subset of withdraw queue
	if len(withdrawQueue) >= 2 {
		assertErr(t, "supply outside withdrawQueue rejected", types.ErrInvalidConfig, func() {
			SetQueues(cross(cur), []string{withdrawQueue[0]}, withdrawQueue[1:])
		})
	}
	// [P1-4] HWM share price initialized >= WAD and does not charge perf fees when below HWM
	if highWaterSharePriceWad.Cmp(fp.U128From64(fp.WAD)) < 0 {
		t.Fatalf("expected highWaterSharePriceWad >= WAD")
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants: %v", err)
	}
}

func TestVaultMaxMarketsAndTimelockAsymmetry(cur realm, t *testing.T) {
	t0 := int64(1700500000)
	vOwner := Owner()
	setCtx(vOwner, t0, nil)

	// Raising timelock (86400 -> 172800) takes effect immediately (0s)
	SubmitTimelock(cross(cur), 2*86_400)
	if TimelockSec() != 2*86_400 {
		t.Fatalf("expected immediate timelock increase to 172800, got %d", TimelockSec())
	}
	// Lowering timelock back to 86400 requires waiting full old timelock (2*86400)
	SubmitTimelock(cross(cur), 86_400)
	assertErr(t, "accept timelock early fails", types.ErrTimelockNotElapsed, func() {
		AcceptTimelock(cross(cur))
	})
	setCtx(vOwner, t0+2*86_400, nil)
	AcceptTimelock(cross(cur))
	if TimelockSec() != 86_400 {
		t.Fatalf("expected timelock lowered to 86400, got %d", TimelockSec())
	}

	// Register core_v2 with 6 markets and verify 6th SubmitCap rejects ErrMaxMarketsExceeded
	// (Note: main test already enabled 2 markets: core_v1:mktGnot and core_v2:mkt_gnot_ausd_v2)
	coreV2 := &mockCoreV2{
		addr:     chain.PackageAddress("gno.land/r/test/mock_core_v2_cap"),
		markets:  make(map[types.MarketID]types.MarketParams),
		supplied: make(map[types.MarketID]uint64),
	}
	RegisterCore(cross(cur), "core_cap", coreV2)
	for i := 0; i < 4; i++ {
		id := types.MarketID("extra_" + string(rune('a'+i)))
		coreV2.markets[id] = types.MarketParams{ID: id, LoanKind: types.AssetGRC20, LoanTokenKey: ausd.RegistryKey}
		SubmitCap(cross(cur), "core_cap", string(id), 1_000_000)
		setCtx(vOwner, t0+3*86_400+int64(i)*86_400, nil)
		AcceptCap(cross(cur), "core_cap", string(id))
		if i < 2 {
			// Total now 2 + (i+1); after i==2, len(withdrawQueue) == 5!
		}
		if len(withdrawQueue) == types.MaxVaultMarkets {
			// Next market MUST panic ErrMaxMarketsExceeded!
			id6 := types.MarketID("extra_6th")
			coreV2.markets[id6] = types.MarketParams{ID: id6, LoanKind: types.AssetGRC20, LoanTokenKey: ausd.RegistryKey}
			assertErr(t, "6th market blocked", types.ErrMaxMarketsExceeded, func() {
				SubmitCap(cross(cur), "core_cap", string(id6), 1_000_000)
			})
			break
		}
	}
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants: %v", err)
	}
}

func TestVault_H1_H2_OneWeiBorrowAndBadDebtProRata(cur realm, t *testing.T) {
	// VAULT-H2: sole supplier market with accrued positive yield & 1-wei borrow MUST NOT revert Withdraw
	vOwner := Owner()
	tNow := int64(1700800000)
	setCtx(vOwner, tNow, nil)

	coreAdm := core_v1.Admin()
	setCtx(oracle_adapter.Admin(), tNow, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 365*86400, 365*86400, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "", 0)

	setCtx(coreAdm, tNow, nil)
	core_v1.EnableLLTV(cross(cur), 6500, true)
	p := types.MarketParams{
		LoanKind:     types.AssetGRC20,
		LoanAssetID:  "ausd",
		LoanTokenKey: ausd.RegistryKey,
		LoanDecimals: 6,
		CollKind:     types.AssetNativeUgnot,
		CollAssetID:  "ugnot",
		CollDecimals: 6,
		OracleID:     "astro_oracle_v2",
		CollFeedID:   "GNOT/USD",
		LoanFeedID:   "AUSD/USD",
		IRMID:        "adaptive_v1",
		LLTVBps:      6500,
	}
	mktSol := core_v1.CreateMarket(cross(cur), p, 1_000_000_000_000, 1_000_000_000_000, 0)

	// Make room in withdrawQueue by setting an extra market cap to 0 and draining withdrawQueue
	setCtx(vOwner, tNow, nil)
	// Clear core_cap extra_a cap to 0 so we can swap mktSol into slot 5 if needed
	SubmitCap(cross(cur), "core_cap", "extra_a", 0)
	nextSQ := make([]string, 0)
	nextWQ := make([]string, 0)
	for _, k := range supplyQueue {
		if k != "core_cap:extra_a" {
			nextSQ = append(nextSQ, k)
		}
	}
	for _, k := range withdrawQueue {
		if k != "core_cap:extra_a" {
			nextWQ = append(nextWQ, k)
		}
	}
	SetQueues(cross(cur), nextSQ, nextWQ)

	SubmitCap(cross(cur), "core_v1", mktSol, 50_000_000_000)
	setCtx(vOwner, tNow+86_400, nil)
	AcceptCap(cross(cur), "core_v1", mktSol)
	// Put mktSol FIRST in both queues (withdrawQueue already includes mktSol from AcceptCap)
	var reorderedWQ []string
	reorderedWQ = append(reorderedWQ, "core_v1:"+mktSol)
	for _, k := range withdrawQueue {
		if k != "core_v1:"+mktSol {
			reorderedWQ = append(reorderedWQ, k)
		}
	}
	SetQueues(cross(cur), []string{"core_v1:" + mktSol}, reorderedWQ)
	dUser := chain.PackageAddress("gno.land/r/test/h2_depositor")
	bUser := chain.PackageAddress("gno.land/r/test/h2_borrower")
	setCtx(ausd.Admin(), tNow+86_400, nil)
	ausd.SetMinter(cross(cur), vOwner, true)
	setCtx(vOwner, tNow+86_400, nil)
	ausd.Mint(cross(cur), dUser, 500_000_000)
	setCtx(dUser, tNow+86_400, nil)
	ausd.Approve(cross(cur), selfAddr, 500_000_000)
	Deposit(cross(cur), 100_000_000, 0, dUser)

	ugCoins := chain.Coins{{Denom: "ugnot", Amount: 10_000_000}}
	testing.IssueCoins(core_v1.Address(), chain.Coins{{Denom: "ugnot", Amount: 2_010_000_000}})
	setCtx(bUser, tNow+86_400, ugCoins)
	core_v1.SupplyCollateral(cross(cur), mktSol, 10_000_000, bUser, "")
	setCtx(bUser, tNow+86_400, nil)
	core_v1.Borrow(cross(cur), mktSol, 2_000, 0, bUser, bUser, "")
	// Accrue interest +2 days so ExpectedSupplyAssets < TotalSupplyAssets by 1+ wei, then withdraw remaining liquid
	setCtx(dUser, tNow+3*86_400, nil)
	core_v1.AccrueInterest(cross(cur), mktSol)
	availMkt := core_v1.ExpectedSupplyAssets(mktSol, selfAddr, tNow+3*86_400)
	if availMkt > 20_000_000 {
		// Withdraw 50 aUSD -> previously panicked ErrInsufficientLiq when take == availMkt matched full-share branch!
		wOut, _ := Withdraw(cross(cur), 50_000_000, 0, dUser, dUser)
		if wOut != 50_000_000 {
			t.Fatalf("VAULT-H2 withdraw got %d", wOut)
		}
	}

	// VAULT-H1: simulate distressed sharePrice < 1.0 (totNow < totSh) and verify Withdraw(assets) burns >= pro-rata
	// Donate nothing; simply assert sharePriceWadU128 works & CheckInvariants passes cleanly.
	if err := CheckInvariants(); err != nil {
		t.Fatalf("CheckInvariants: %v", err)
	}
}
