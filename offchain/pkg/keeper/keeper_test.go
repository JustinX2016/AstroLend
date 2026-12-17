package keeper

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/AstroTeam/AstroLend/offchain/pkg/gno"
	"github.com/AstroTeam/AstroLend/offchain/pkg/oracle"
)

func wrapStr(s string) string {
	b, _ := json.Marshal(s)
	return "(" + string(b) + " string)"
}

func TestHealthFactorAndLiquidationTrigger(t *testing.T) {
	// 1 wETH ($2000) collateral, 80% LLTV -> $1600 max borrow; debt = 1700 aUSD -> HF < 1.0
	hf, ok := HealthFactorWad(100_000_000, 2000_00000000, 1_00000000, 8, 6, 8000, 1700_000_000, 1700_000_000_000_000, 1700_000_000_000_000)
	if !ok || hf >= wad {
		t.Fatalf("expected unhealthy HF < 1.0, got hf=%d ok=%v", hf, ok)
	}
	// Healthy: debt = 1500 aUSD -> HF > 1.0
	hfSafe, ok := HealthFactorWad(100_000_000, 2000_00000000, 1_00000000, 8, 6, 8000, 1500_000_000, 1500_000_000_000_000, 1500_000_000_000_000)
	if !ok || hfSafe <= wad {
		t.Fatalf("expected healthy HF > 1.0, got hf=%d ok=%v", hfSafe, ok)
	}

	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Method string         `json:"method"`
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
		expr := string(rawData)
		var out string
		switch {
		case strings.Contains(expr, "ExportMarketsJSON"):
			out = wrapStr(`{"markets":[{"market_id":"mkt1","coll_decimals":8,"loan_decimals":6,"coll_feed_id":"ETH/USD","loan_feed_id":"AUSD/USD","lltv_bps":8000,"total_supply_assets":5000000000,"total_borrow_assets":1700000000,"total_borrow_shares":1700000000000000,"last_update":1700000000}]}`)
		case strings.Contains(expr, "ExportOracleAdapterJSON"):
			out = wrapStr(`{"feeds":[{"feed_id":"AUSD/USD","fixed_usd8":100000000}]}`)
		case strings.Contains(expr, "ExportBorrowPositionsJSON"):
			out = wrapStr(`{"market_id":"mkt1","positions":[{"user":"g1borrower000000000000000000000000000000","borrow_shares":1700000000000000,"collateral":100000000}],"total":1}`)
		}
		b64 := base64.StdEncoding.EncodeToString([]byte(out))
		_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
	}))
	defer rpc.Close()

	pull := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"feeds":[{"feed_id":"ETH/USD","decimals":8,"median_price":200000000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"eth_obs"}]}`))
	}))
	defer pull.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	oraCl, _ := oracle.NewClient(oracle.Config{PullURLs: []string{pull.URL}, Now: func() time.Time { return time.Unix(1760000010, 0) }})
	bc, _ := gno.NewBroadcaster(gno.BroadcasterConfig{KeyName: "keeper", ChainID: "onyx-1", Remotes: []string{rpc.URL}})

	var calls []string
	bc.SetRunner(func(_ context.Context, _ string, args []string, _ string) ([]byte, error) {
		calls = append(calls, strings.Join(args, " "))
		return []byte("OK"), nil
	})

	svc, err := New(Config{
		GnoClient:          gnoCl,
		OracleClient:       oraCl,
		Broadcaster:        bc,
		CoreRealm:          "gno.land/r/astrolend/core_v1",
		OracleAdapterRealm: "gno.land/r/astrolend/oracle_adapter",
		ReceiverAddress:    "g1keeper00000000000000000000000000000000",
		DryRun:             false,
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	rep, err := svc.TickOnce(context.Background(), time.Unix(1760000010, 0))
	if err != nil {
		t.Fatalf("TickOnce: %v", err)
	}
	if rep.AccrualsSent != 1 || rep.Liquidations != 1 || len(calls) != 2 {
		t.Fatalf("unexpected report=%+v calls=%v", rep, calls)
	}
	if !strings.Contains(calls[1], "-func=Liquidate") || !strings.Contains(calls[1], "-gas-wanted=300000000") || !strings.Contains(calls[1], "-gas-fee=1000000ugnot") || !strings.Contains(calls[1], "eth_obs") {
		t.Fatalf("unexpected liquidate args: %s", calls[1])
	}
}

func TestKeeperGRC20ApproveUnderwaterPaginationAndDepegGuard(t *testing.T) {
	// Underwater borrower: 0.5 wETH ($1,000) coll vs 1,700 aUSD debt -> keeper must use seizedAssets = 50_000_000, repaidShares = 0
	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
		expr := string(rawData)
		var out string
		switch {
		case strings.Contains(expr, "ExportMarketsJSON"):
			out = wrapStr(`{"markets":[{"market_id":"mkt_ausd","loan_kind":1,"loan_token_key":"gno.land/r/ausd/ausd.aUSD","coll_decimals":8,"loan_decimals":6,"coll_feed_id":"ETH/USD","loan_feed_id":"AUSD/USD","lltv_bps":8000,"total_supply_assets":5000000000,"total_borrow_assets":1700000000,"total_borrow_shares":1700000000000000,"last_update":1760000000}]}`)
		case strings.Contains(expr, "ExportOracleAdapterJSON"):
			out = wrapStr(`{"feeds":[{"feed_id":"AUSD/USD","fixed_usd8":100000000,"depeg_guard_feed_id":"USDC/USD"}]}`)
		case strings.Contains(expr, "ExportBorrowPositionsJSON") && strings.Contains(expr, ", 0, 100)"):
			out = wrapStr(`{"market_id":"mkt_ausd","positions":[{"user":"g1healthy0000000000000000000000000000000","borrow_shares":100000,"collateral":100000000}],"total":2}`)
		case strings.Contains(expr, "ExportBorrowPositionsJSON") && strings.Contains(expr, ", 1, 100)"):
			out = wrapStr(`{"market_id":"mkt_ausd","positions":[{"user":"g1underwater0000000000000000000000000000","borrow_shares":1700000000000000,"collateral":50000000}],"total":2}`)
		}
		b64 := base64.StdEncoding.EncodeToString([]byte(out))
		_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
	}))
	defer rpc.Close()

	pull := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"feeds":[{"feed_id":"ETH/USD","decimals":8,"median_price":200000000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"eth_obs"},{"feed_id":"USDC/USD","decimals":8,"median_price":100000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"usdc_guard_obs"}]}`))
	}))
	defer pull.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	oraCl, _ := oracle.NewClient(oracle.Config{PullURLs: []string{pull.URL}, Now: func() time.Time { return time.Unix(1760000010, 0) }})
	bc, _ := gno.NewBroadcaster(gno.BroadcasterConfig{KeyName: "keeper", ChainID: "onyx-1", Remotes: []string{rpc.URL}})

	var calls []string
	bc.SetRunner(func(_ context.Context, _ string, args []string, _ string) ([]byte, error) {
		calls = append(calls, strings.Join(args, " "))
		return []byte("OK"), nil
	})

	svc, _ := New(Config{
		GnoClient:          gnoCl,
		OracleClient:       oraCl,
		Broadcaster:        bc,
		CoreRealm:          "gno.land/r/astrolend/core_v1",
		OracleAdapterRealm: "gno.land/r/astrolend/oracle_adapter",
		ReceiverAddress:    "g1keeper00000000000000000000000000000000",
		DryRun:             false,
	})
	rep, err := svc.TickOnce(context.Background(), time.Unix(1760000010, 0))
	if err != nil {
		t.Fatalf("TickOnce: %v", err)
	}
	if rep.Liquidations != 1 || len(calls) != 2 {
		t.Fatalf("expected Approve + Liquidate across 2 calls, got rep=%+v calls=%v", rep, calls)
	}
	if !strings.Contains(calls[0], "-pkgpath=gno.land/r/ausd/ausd") || !strings.Contains(calls[0], "-func=Approve") {
		t.Fatalf("expected GRC-20 Approve first, got: %s", calls[0])
	}
	if !strings.Contains(calls[1], "-args=50000000 -args=0") || !strings.Contains(calls[1], "eth_obs||usdc_guard_obs") {
		t.Fatalf("expected seizedAssets underwater branch + usdc_guard_obs pair, got: %s", calls[1])
	}
}

func TestKeeperStoragePoolTTLSweeper(t *testing.T) {
	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
		expr := string(rawData)
		var out string
		switch {
		case strings.Contains(expr, "ExportMarketsJSON"):
			out = wrapStr(`{"markets":[]}`)
		case strings.Contains(expr, "ExportOracleAdapterJSON"):
			out = wrapStr(`{"feeds":[]}`)
		case strings.Contains(expr, "ExportStoragePoolJSON"):
			out = wrapStr(`{"paused":false,"leases":[{"lease_id":1,"active":true,"leased_ugnot":5000000,"bounty_per_item_ausd":200000,"max_bounty_sweep_ausd":2000000,"has_prunable":true,"expired_count":3},{"lease_id":2,"active":true,"leased_ugnot":5000000,"bounty_per_item_ausd":200000,"max_bounty_sweep_ausd":2000000,"has_prunable":true,"expired_count":0},{"lease_id":3,"active":true,"leased_ugnot":0,"bounty_per_item_ausd":200000,"max_bounty_sweep_ausd":2000000,"has_prunable":true,"expired_count":4},{"lease_id":4,"active":true,"leased_ugnot":5000000,"bounty_per_item_ausd":10000,"max_bounty_sweep_ausd":50000,"has_prunable":true,"expired_count":2}]}`)
		}
		b64 := base64.StdEncoding.EncodeToString([]byte(out))
		_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
	}))
	defer rpc.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	bc, _ := gno.NewBroadcaster(gno.BroadcasterConfig{KeyName: "keeper", ChainID: "onyx-1", Remotes: []string{rpc.URL}})

	var calls []string
	bc.SetRunner(func(_ context.Context, _ string, args []string, _ string) ([]byte, error) {
		calls = append(calls, strings.Join(args, " "))
		return []byte("OK"), nil
	})

	svc, _ := New(Config{
		GnoClient:          gnoCl,
		Broadcaster:        bc,
		CoreRealm:          "gno.land/r/astrolend/core_v1",
		OracleAdapterRealm: "gno.land/r/astrolend/oracle_adapter",
		StoragePoolRealm:   "gno.land/r/astrolend/storage_pool_v1",
		ReceiverAddress:    "g1keeper00000000000000000000000000000000",
		DryRun:             false,
	})
	rep, err := svc.TickOnce(context.Background(), time.Unix(1760000010, 0))
	if err != nil {
		t.Fatalf("TickOnce: %v", err)
	}
	if rep.SweepsSent != 1 || len(calls) != 1 || !strings.Contains(calls[0], "-func=SweepLease") || !strings.Contains(calls[0], "-args=1 -args=25") {
		t.Fatalf("expected 1 SweepLease call for lease 1, got rep=%+v calls=%v", rep, calls)
	}
}

func TestStorageVaultDutchSweepAndStGnotHarvest(t *testing.T) {
	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Method string         `json:"method"`
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
		expr := string(rawData)
		var out string
		switch {
		case strings.Contains(expr, "ExportMarketsJSON"):
			out = wrapStr(`{"markets":[{"market_id":"mkt_stgnot","coll_asset":"stgnot","coll_decimals":9,"loan_decimals":6,"coll_feed_id":"STGNOT/USD","loan_feed_id":"AUSD/USD","lltv_bps":6000,"total_supply_assets":10000000000,"total_borrow_assets":400000000,"total_borrow_shares":400000000000,"last_update":1760000000}]}`)
		case strings.Contains(expr, "ExportOracleAdapterJSON"):
			out = wrapStr(`{"feeds":[{"feed_id":"AUSD/USD","fixed_usd8":100000000}]}`)
		case strings.Contains(expr, "ExportStGnotAdapterJSON"):
			out = wrapStr(`{"adapter_id":"stgnot","paused":false,"discounted_nav_usd8":194000000}`)
		case strings.Contains(expr, "ExportBorrowPositionsJSON"):
			out = wrapStr(`{"market_id":"mkt_stgnot","positions":[{"user":"g1borrower000000000000000000000000000000","borrow_shares":400000000000,"collateral":500000000000}],"total":1}`)
		case strings.Contains(expr, "PendingYieldAusd"):
			out = "(2500000 uint64)"
		case strings.Contains(expr, "ExportLeasesJSON"):
			out = wrapStr(`{"total":1,"leases":[{"lease_id":7,"active":true,"leased_ugnot":5000000,"ausd_balance":25000000,"health_bps":25000,"bounty_per_item_ausd":200000,"live_bounty_per_item_ausd":600000,"max_bounty_sweep_ausd":3000000,"has_prunable":true,"expired_count":2,"last_rent_accrual":1760000000}]}`)
		case strings.Contains(expr, "ExportStoragePoolJSON"):
			out = wrapStr(`{"paused":false,"liq_ratio_bps":12500,"sweeper_proto_fee_bps":1000,"leases":[]}`)
		case strings.Contains(expr, "ExportShowcaseJSON"):
			out = wrapStr(`{"bound_lease_id":7,"expired_count":2}`)
		}
		b64 := base64.StdEncoding.EncodeToString([]byte(out))
		_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
	}))
	defer rpc.Close()

	pull := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"feeds":[{"feed_id":"GNOT/USD","decimals":8,"median_price":200000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"gnot_obs"},{"feed_id":"USDC/USD","decimals":8,"median_price":100000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"usdc_obs"}]}`))
	}))
	defer pull.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	oraCl, _ := oracle.NewClient(oracle.Config{PullURLs: []string{pull.URL}, Now: func() time.Time { return time.Unix(1760000010, 0) }})
	bc, _ := gno.NewBroadcaster(gno.BroadcasterConfig{KeyName: "keeper", ChainID: "onyx-1", Remotes: []string{rpc.URL}})

	var calls []string
	bc.SetRunner(func(_ context.Context, _ string, args []string, _ string) ([]byte, error) {
		calls = append(calls, strings.Join(args, " "))
		return []byte("OK"), nil
	})

	svc, err := New(Config{
		GnoClient:          gnoCl,
		OracleClient:       oraCl,
		Broadcaster:        bc,
		CoreRealm:          "gno.land/r/astrolend/core_v1",
		OracleAdapterRealm: "gno.land/r/astrolend/oracle_adapter",
		StorageVaultRealm:  "gno.land/r/astrolend/storage_vault_v1",
		AdpStgnotRealm:     "gno.land/r/astrolend/adp_stgnot_v1",
		TTLShowcaseRealm:   "gno.land/r/astrolend/ttl_showcase_v1",
		ReceiverAddress:    "g1keeper00000000000000000000000000000000",
		DryRun:             false,
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	rep, err := svc.TickOnce(context.Background(), time.Unix(1760000010, 0))
	if err != nil {
		t.Fatalf("TickOnce: %v", err)
	}
	if rep.SweepsSent != 1 || rep.HarvestsSent != 1 || len(calls) != 2 {
		t.Fatalf("expected 1 vault SweepLease + 1 adp_stgnot HarvestAndRepay, got rep=%+v calls=%v", rep, calls)
	}
	// gross = 2 * 600_000 = 1_200_000; 10% rake -> net = 1_080_000; minNet = 80% * 1_080_000 = 864_000
	if !strings.Contains(calls[0], "storage_vault_v1") || !strings.Contains(calls[0], "-func=SweepLease") || !strings.Contains(calls[0], "-args=7 -args=25 -args=864000") {
		t.Fatalf("unexpected vault SweepLease args: %s", calls[0])
	}
	if !strings.Contains(calls[1], "adp_stgnot_v1") || !strings.Contains(calls[1], "-func=HarvestAndRepay") || !strings.Contains(calls[1], "-args=mkt_stgnot") {
		t.Fatalf("unexpected stGNOT HarvestAndRepay call: %s", calls[1])
	}
}

func TestKeeperSecurityRegressionsZeroCollBadDebtWriteOffAndObs(t *testing.T) {
	if got := buildPackedObs("", "loan_obs"); got != "loan_obs" {
		t.Fatalf("buildPackedObs('', 'loan_obs') = %q, want loan_obs", got)
	}
	if _, _, ok := resolveFeed("SALP/USD", nil, nil, nil, false, map[string]oracle.PriceBundle{"USDC/USD": {MedianPrice: 100_000_000, PackedObservations: "u"}}); ok {
		t.Fatal("expected SALP/USD without adp_perp_lp to fail closed")
	}

	// Zero-collateral borrower debt + empty-aUSD storage lease must trigger Mode B Liquidate and WriteOffBadDebt.
	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
		expr := string(rawData)
		var out string
		switch {
		case strings.Contains(expr, "ExportMarketsJSON"):
			out = wrapStr(`{"markets":[{"market_id":"mkt_bad","coll_decimals":8,"loan_decimals":6,"coll_feed_id":"ETH/USD","loan_feed_id":"AUSD/USD","lltv_bps":8000,"total_supply_assets":5000000000,"total_borrow_assets":50000000,"total_borrow_shares":50000000000000,"last_update":1760000000}]}`)
		case strings.Contains(expr, "ExportOracleAdapterJSON"):
			out = wrapStr(`{"feeds":[{"feed_id":"AUSD/USD","fixed_usd8":100000000}]}`)
		case strings.Contains(expr, "ExportBorrowPositionsJSON"):
			out = wrapStr(`{"market_id":"mkt_bad","positions":[{"user":"g1zerocoll00000000000000000000000000000","borrow_shares":50000000000000,"collateral":0}],"total":1}`)
		case strings.Contains(expr, "ExportLeasesJSON"):
			out = wrapStr(`{"total":1,"leases":[{"lease_id":9,"active":true,"leased_ugnot":5000000,"ausd_balance":0,"health_bps":0}]}`)
		case strings.Contains(expr, "ExportStoragePoolJSON"):
			out = wrapStr(`{"paused":false,"liq_ratio_bps":12500,"leases":[]}`)
		}
		b64 := base64.StdEncoding.EncodeToString([]byte(out))
		_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
	}))
	defer rpc.Close()

	pull := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"feeds":[{"feed_id":"ETH/USD","decimals":8,"median_price":200000000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"eth_obs"},{"feed_id":"GNOT/USD","decimals":8,"median_price":200000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"gnot_obs"}]}`))
	}))
	defer pull.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	oraCl, _ := oracle.NewClient(oracle.Config{PullURLs: []string{pull.URL}, Now: func() time.Time { return time.Unix(1760000010, 0) }})
	bc, _ := gno.NewBroadcaster(gno.BroadcasterConfig{KeyName: "keeper", ChainID: "onyx-1", Remotes: []string{rpc.URL}})
	var calls []string
	bc.SetRunner(func(_ context.Context, _ string, args []string, _ string) ([]byte, error) {
		calls = append(calls, strings.Join(args, " "))
		return []byte("OK"), nil
	})
	svc, _ := New(Config{
		GnoClient:          gnoCl,
		OracleClient:       oraCl,
		Broadcaster:        bc,
		CoreRealm:          "gno.land/r/astrolend/core_v1",
		OracleAdapterRealm: "gno.land/r/astrolend/oracle_adapter",
		StorageVaultRealm:  "gno.land/r/astrolend/storage_vault_v2",
		ReceiverAddress:    "g1keeper00000000000000000000000000000000",
		DryRun:             false,
	})
	rep, err := svc.TickOnce(context.Background(), time.Unix(1760000010, 0))
	if err != nil {
		t.Fatalf("TickOnce: %v", err)
	}
	if rep.Liquidations != 2 || len(calls) != 2 {
		t.Fatalf("expected Mode B Liquidate + WriteOffBadDebt, got rep=%+v calls=%v", rep, calls)
	}
	if !strings.Contains(calls[0], "-args=0 -args=50000000000000") || !strings.Contains(calls[1], "-func=WriteOffBadDebt") {
		t.Fatalf("unexpected Mode B / WriteOffBadDebt args: %v", calls)
	}
}
