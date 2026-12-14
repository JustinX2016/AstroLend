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
	if !strings.Contains(calls[1], "-func=Liquidate") || !strings.Contains(calls[1], "-gas-wanted=140000000") || !strings.Contains(calls[1], "eth_obs") {
		t.Fatalf("unexpected liquidate args: %s", calls[1])
	}
}
