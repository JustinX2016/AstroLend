package indexer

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
	"github.com/AstroTeam/AstroLend/offchain/pkg/store"
)

func wrapQeval(s string) string {
	b, _ := json.Marshal(s)
	return "(" + string(b) + " string)"
}

func TestIndexerPollAndHTTP(t *testing.T) {
	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Method string         `json:"method"`
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		switch req.Method {
		case "status":
			_, _ = w.Write([]byte(`{"result":{"node_info":{"network":"onyx-1"},"sync_info":{"latest_block_height":"777","latest_block_time":"2026-12-14T12:00:00Z"}}}`))
		case "abci_query":
			rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
			expr := string(rawData)
			var val string
			switch {
			case strings.Contains(expr, "ExportMarketsJSON"):
				val = wrapQeval(`{"markets":[{"market_id":"mkt_gnot_ausd","loan_asset":"ausd","loan_decimals":6,"coll_asset":"ugnot","coll_decimals":6,"coll_feed_id":"GNOT/USD","loan_feed_id":"AUSD/USD","lltv_bps":7500,"total_supply_assets":1000000000,"total_supply_shares":1000000000,"total_borrow_assets":500000000,"total_borrow_shares":500000000,"fee_bps":1000,"borrow_rate_per_sec_wad":1268391679}]}`)
			case strings.Contains(expr, "ExportBorrowPositionsJSON"):
				val = wrapQeval(`{"market_id":"mkt_gnot_ausd","positions":[],"total":0}`)
			case strings.Contains(expr, "ExportVaultJSON"):
				val = wrapQeval(`{"name":"AstroLend Prime aUSD","symbol":"alAUSD","total_supply":1000000000,"total_assets":1000000000,"idle_assets":0,"mgmt_fee_bps":50,"perf_fee_bps":1000,"timelock_sec":86400,"allocations":[{"key":"core_v1:mkt_gnot_ausd","core_id":"core_v1","market_id":"mkt_gnot_ausd","cap_assets":5000000000,"allocated_assets":1000000000,"enabled":true}]}`)
			case strings.Contains(expr, "CheckInvariantsJSON"):
				val = wrapQeval(`{"ok":true,"error":""}`)
			case strings.Contains(expr, "ExportOracleAdapterJSON"):
				val = wrapQeval(`{"paused":false,"oracle_v2_paused":false,"feeds":[{"feed_id":"AUSD/USD","fixed_usd8":100000000,"latest_price_usd8":100000000}]}`)
			case strings.Contains(expr, "ExportRegistryJSON"):
				val = wrapQeval(`{"active_core":"gno.land/r/astrolend/core_v1","active_vault":"gno.land/r/astrolend/vault_v1","markets":[]}`)
			case strings.Contains(expr, "ExportPoRJSON"):
				val = wrapQeval(`{"chain_id":"onyx-1","block_height":777,"block_time":1760000000,"reserves":[]}`)
			case strings.Contains(expr, "ExportPositionJSON"):
				val = wrapQeval(`{"market_id":"mkt_gnot_ausd","user":"g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x","supply_shares":100,"borrow_shares":0,"collateral":0}`)
			}
			b64 := base64.StdEncoding.EncodeToString([]byte(val))
			_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
		}
	}))
	defer rpc.Close()

	pull := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"chain_id":"onyx-1","feeds":[{"feed_id":"GNOT/USD","decimals":8,"median_price":200000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"obs"}]}`))
	}))
	defer pull.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	oraCl, _ := oracle.NewClient(oracle.Config{PullURLs: []string{pull.URL}, Now: func() time.Time { return time.Unix(1760000005, 0) }})
	st, _ := store.New("")

	svc, err := New(Config{
		GnoClient:          gnoCl,
		OracleClient:       oraCl,
		Store:              st,
		CoreRealm:          "gno.land/r/astrolend/core_v1",
		VaultRealm:         "gno.land/r/astrolend/vault_v1",
		RegistryRealm:      "gno.land/r/astrolend/registry",
		OracleAdapterRealm: "gno.land/r/astrolend/oracle_adapter",
		PoRRealm:           "gno.land/r/astrooracle/por_v2",
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	snap, err := svc.PollOnce(context.Background())
	if err != nil {
		t.Fatalf("PollOnce: %v", err)
	}
	if len(snap.Markets) != 1 || snap.Markets[0].UtilizationBps != 5000 || snap.TotalTVLUSD8 != 1000_00000000 {
		t.Fatalf("unexpected snap: %+v", snap)
	}

	h := svc.Handler()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/v1/position?market=mkt_gnot_ausd&user=g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"supply_shares":100`) {
		t.Fatalf("GET /v1/position = %d %s", rec.Code, rec.Body.String())
	}
}
