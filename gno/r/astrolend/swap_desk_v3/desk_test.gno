package swap_desk_v3

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/p/astrolend/types"
	"gno.land/r/astrooracle/committee"
	"gno.land/r/astrooracle/oracle_v3"
	"gno.land/r/astrolend/oracle_adapter_v3"
	"gno.land/r/ausd/ausd"
	"gno.land/r/ausd/mock_bridged/mock_weth"
)

const (
	testSignerPub = "c5db2c53c2bcf3dd886f05e60ac9828ed244e61a4fdc09277d58bdf4af1ba29f"
	testGnot200 = "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAAAAAMCojJo8VfssTem0LdKmIc9d2iiCPpuCr9Mso1nLZ/33+OJrGpTvP+14mW0ySnX0Pl21pEhwM0Y5LxWZeoqQooSAQBDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA"
)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 150
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func TestSwapDeskQuotesSwapsAndInvariants(cur realm, t *testing.T) {
	t0 := int64(1700000105)
	adm := Admin()
	trader := chain.PackageAddress("gno.land/r/test/desk_trader")

	setCtx(committee.Admin(), t0, nil)
	committee.AddSigner(cross(cur), testSignerPub, "s1", "o1", "r1", chain.PackageAddress("gno.land/r/test/vp"))
	setCtx(oracle_v3.Admin(), t0, nil)
	oracle_v3.RegisterFeed(cross(cur), 1, "GNOT/USD", 8, 300, 1500, 3000, 300, 32)
	oracle_v3.UpdateBatchBase64(cross(cur), "AQEAAAAAAAAAAgAAAABlU/FkAAOrjJdq6bpWXezFWh9Eei2AeH6XQEXpUcGii73O7r3e0gABAAAAAAvrwgAIAAAAAAAAAAACAAAALpDt0AAIAAAAAAAAAAADAAAAAAX14QAIAAAAAAAAAABDAQAA6ItPRVYWS2rVYTOJ5ebmAhbJk4XX2IAq87qG69G0NXYUbC+Lk8kKpAJRKGdg6Er0wqQ+I9sbrlLM2aM1wVCmDA")

	setCtx(oracle_adapter_v3.Admin(), t0, nil)
	oracle_adapter_v3.ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 0)
	oracle_adapter_v3.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), adm, 20_000_000_000)
	ausd.Mint(cross(cur), trader, 5_000_000_000)

	setCtx(mock_weth.Admin(), t0, nil)
	mock_weth.AdminMint(cross(cur), adm, 1_000_000_000) // 10 wETH

	// Configure ugnot ($2) & weth (GRC20, using GNOT/USD as signed test feed)
	setCtx(adm, t0, nil)
	ConfigureAsset(cross(cur), "ugnot", uint8(types.AssetNativeUgnot), "", 6, "GNOT/USD", "adapter", 20, 50_000_000_000, true)
	ConfigureAsset(cross(cur), "weth", uint8(types.AssetGRC20), mock_weth.RegistryKey, 8, "GNOT/USD", "adapter", 20, 50_000_000_000, true)

	ausd.Approve(cross(cur), selfAddr, 20_000_000_000)
	FundAusd(cross(cur), 10_000_000_000) // 10,000 aUSD

	// Fund 1,000 GNOT with overpay refund check
	ugFund := chain.Coins{{Denom: "ugnot", Amount: 1_200_000_000}}
	testing.IssueCoins(selfAddr, ugFund)
	setCtx(adm, t0, ugFund)
	FundAsset(cross(cur), "ugnot", 1_000_000_000)

	setCtx(adm, t0, nil)
	mock_weth.Approve(cross(cur), selfAddr, 500_000_000)
	FundAsset(cross(cur), "weth", 500_000_000)

	// Quote & verify permissionless callers CANNOT swap directly
	qGnot, okQ := QuoteAusdToAsset("ugnot", 1_000_000_000)
	if !okQ || qGnot != 499_000_000 {
		t.Fatalf("QuoteAusdToAsset = (%d, %v), want 499000000", qGnot, okQ)
	}
	setCtx(trader, t0, nil)
	ausd.Approve(cross(cur), selfAddr, 2_000_000_000)
	if rUnauth := revive(func() {
		SwapAusdToAsset(cross(cur), "ugnot", 1_000_000_000, 498_000_000, testGnot200+"||"+testGnot200)
	}); rUnauth == nil {
		t.Fatal("expected unauthorized caller swap to panic")
	}

	// Whitelist trader as authorized protocol caller
	setCtx(adm, t0, nil)
	AuthorizeCaller(cross(cur), trader, true)

	// Reject empty packedObs on "adapter" oracle source even when oracle has recent price
	setCtx(trader, t0, nil)
	if rEmptyObs := revive(func() {
		SwapAusdToAsset(cross(cur), "ugnot", 100_000_000, 1, "")
	}); rEmptyObs == nil {
		t.Fatal("expected empty packedObs swap to panic ErrStalePrice")
	}
	// LOW-02: Reject "||" left-hand empty observation bypass
	if rPipeObs := revive(func() {
		SwapAusdToAsset(cross(cur), "ugnot", 100_000_000, 1, "||"+testGnot200)
	}); rPipeObs == nil {
		t.Fatal("LOW-02 regression: || left-empty packedObs must panic ErrStalePrice")
	}

	gnotOut := SwapAusdToAsset(cross(cur), "ugnot", 1_000_000_000, 498_000_000, testGnot200+"||"+testGnot200)
	if gnotOut != 499_000_000 {
		t.Fatalf("gnotOut = %d, want 499000000", gnotOut)
	}

	// Slippage check must panic ErrSlippageExceeded
	r := revive(func() {
		SwapAusdToAsset(cross(cur), "ugnot", 100_000_000, 999_000_000, testGnot200+"||"+testGnot200)
	})
	if r == nil {
		t.Fatal("expected slippage panic")
	}

	// Swap back 100 GNOT -> 199.60 aUSD
	ugSwap := chain.Coins{{Denom: "ugnot", Amount: 100_000_000}}
	testing.IssueCoins(selfAddr, ugSwap)
	setCtx(trader, t0, ugSwap)
	ausdOut := SwapAssetToAusd(cross(cur), "ugnot", 100_000_000, 199_000_000, testGnot200+"||"+testGnot200)
	if ausdOut != 199_600_000 {
		t.Fatalf("ausdOut = %d, want 199600000", ausdOut)
	}

	// Disable weth and confirm admin can still WithdrawAsset
	setCtx(adm, t0, nil)
	ConfigureAsset(cross(cur), "weth", uint8(types.AssetGRC20), mock_weth.RegistryKey, 8, "GNOT/USD", "adapter", 20, 50_000_000_000, false)
	WithdrawAsset(cross(cur), "weth", adm, 100_000_000)

	// Two-step admin handover
	bob := chain.PackageAddress("gno.land/r/test/desk2_new_admin")
	ProposeAdmin(cross(cur), bob)
	setCtx(bob, t0, nil)
	AcceptAdmin(cross(cur))
	if Admin() != bob {
		t.Fatalf("expected bob Admin(), got %s", Admin())
	}

	if err := CheckInvariants(); err != nil {
		t.Fatalf("swap_desk_v2 CheckInvariants failed: %v", err)
	}
	if !strings.Contains(ExportSwapDeskJSON(), `"ugnot_inventory"`) {
		t.Fatal("missing ugnot_inventory in JSON")
	}
}
