package ttl_demo_v1

import (
	"chain"
	"strings"
	"testing"
	"time"

	"gno.land/r/astrooracle/oracle_v2"
	"gno.land/r/astrolend/oracle_adapter"
	"gno.land/r/astrolend/storage_pool_v1"
	"gno.land/r/ausd/ausd"
)

const (
	testSignerPub = "8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388"
	testGnot200   = "200000000,1700000100,8923e454c89e2083e155b924b53fe9d433bba8fd553b04930f447729555f2388,8ab9aa6fb9209c41e6a3ebb7a95d672791def3fe502195c1733988ba2a737986580335bce0a7a904ada6239544ff1c6c093cf65f7c6296383d96aafce7e3ef0c"
)

func setCtx(caller address, ts int64, send chain.Coins) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 400
	ctx.Time = time.Unix(ts, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	ctx.OriginSend = send
	testing.SetContext(ctx)
}

func TestAstroBoardPostBindAndSweepIntegration(cur realm, t *testing.T) {
	t0 := int64(1_700_000_105)
	adm := Admin()
	lender := chain.PackageAddress("gno.land/r/test/bd_lender")
	keeper := chain.PackageAddress("gno.land/r/test/bd_keeper")

	setCtx(oracle_v2.Admin(), t0, nil)
	oracle_v2.AddSigner(cross(cur), testSignerPub, "s1")
	oracle_v2.SetThreshold(cross(cur), 1)
	oracle_v2.RegisterFeed(cross(cur), "GNOT/USD", 8, 300, 1500, 3000, 300, 300, 30, 60, 32)
	oracle_v2.UpdatePricePacked(cross(cur), "GNOT/USD", testGnot200)

	setCtx(oracle_adapter.Admin(), t0, nil)
	oracle_adapter.ConfigureFeed(cross(cur), "GNOT/USD", 3600, 7200, 0)
	oracle_adapter.ConfigureFixedPegFeed(cross(cur), "AUSD/USD", 100_000_000, "GNOT/USD", 100_000_000)

	setCtx(ausd.Admin(), t0, nil)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 100_000_000_000_000)
	setCtx(adm, t0, nil)
	ausd.Mint(cross(cur), adm, 50_000_000)

	ug10 := chain.Coins{{Denom: "ugnot", Amount: 10_000_000}}
	testing.IssueCoins(storage_pool_v1.Address(), ug10)
	setCtx(lender, t0, ug10)
	storage_pool_v1.DepositGnot(cross(cur))

	setCtx(adm, t0, nil)
	ausd.Approve(cross(cur), storage_pool_v1.Address(), 50_000_000)
	leaseID := storage_pool_v1.OpenLease(cross(cur), "AstroBoard", "gno.land/r/astrolend/ttl_demo_v1", adm, 5_000_000, 20_000_000, 250_000, 2_500_000, "")
	BindToStoragePool(cross(cur), leaseID)

	k1 := PostEphemeral(cross(cur), "LIMIT_ORDER", "Buy wETH 60s TTL", "amount=0.5,limit=1850", 60)
	k2 := PostEphemeral(cross(cur), "SESSION", "Arena Match #42", "players=2,stakes=10ausd", 86_400)
	if k1 != "p-00000001" || k2 != "p-00000002" {
		t.Fatalf("unexpected keys: %s %s", k1, k2)
	}

	// Advance 90s -> k1 expired, k2 active -> Sweep via storage_pool_v1!
	setCtx(keeper, t0+90, nil)
	pruned, freed, bounty := storage_pool_v1.SweepLease(cross(cur), leaseID, 10)
	if pruned != 1 || freed == 0 || bounty != 250_000 {
		t.Fatalf("SweepLease integration failed: pruned=%d freed=%d bounty=%d", pruned, freed, bounty)
	}
	boardJSON := ExportBoardJSON()
	if !strings.Contains(boardJSON, `"active_entries":1`) || !strings.Contains(boardJSON, `"total_pruned":1`) {
		t.Fatalf("unexpected ExportBoardJSON: %s", boardJSON)
	}
	if err := storage_pool_v1.CheckInvariants(); err != nil {
		t.Fatalf("storage_pool_v1 invariant failed: %v", err)
	}
}
