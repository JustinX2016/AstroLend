package solvency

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
)

func wrapStr(s string) string {
	b, _ := json.Marshal(s)
	return "(" + string(b) + " string)"
}

func TestSolvencyReport(t *testing.T) {
	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Method string         `json:"method"`
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		switch req.Method {
		case "status":
			_, _ = w.Write([]byte(`{"result":{"node_info":{"network":"onyx-1"},"sync_info":{"latest_block_height":"999","latest_block_time":"2026-12-14T12:00:00Z"}}}`))
		case "abci_query":
			rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
			expr := string(rawData)
			var val string
			switch {
			case strings.Contains(expr, "CheckInvariantsJSON"):
				val = wrapStr(`{"ok":true,"error":""}`)
			case strings.Contains(expr, "ExportVaultJSON"):
				val = wrapStr(`{"total_assets":1000,"total_supply":1000,"idle_assets":100}`)
			case strings.Contains(expr, "ExportMarketsJSON"):
				val = wrapStr(`{"markets":[{"market_id":"m1","loan_asset":"ausd","coll_asset":"weth","coll_por_reserve_id":"WETH_BRIDGE","total_supply_assets":1000,"total_borrow_assets":400,"insurance_reserve":20}]}`)
			case strings.Contains(expr, "ExportOracleAdapterJSON"):
				val = wrapStr(`{"feeds":[{"feed_id":"ETH/USD","is_safe_mode":false}]}`)
			case strings.Contains(expr, "ExportPoRJSON"):
				val = wrapStr(`{"chain_id":"onyx-1","block_height":999,"block_time":1760000010,"reserves":[{"reserve_id":"WETH_BRIDGE","min_backing_bps":10000,"max_age_sec":3600,"has_attestation":true,"reserves_scaled":100,"liabilities_scaled":100,"backing_ratio_bps":10000,"timestamp":1760000000},{"reserve_id":"IBCUSDC_BRIDGE","min_backing_bps":10000,"max_age_sec":3600,"has_attestation":true,"reserves_scaled":100,"liabilities_scaled":100,"backing_ratio_bps":10000,"timestamp":1760000000}]}`)
			}
			b64 := base64.StdEncoding.EncodeToString([]byte(val))
			_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
		}
	}))
	defer rpc.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	fixedNow := time.Unix(1760000010, 0)
	svc, err := New(Config{
		GnoClient:          gnoCl,
		CoreRealm:          "gno.land/r/astrolend/core_v1",
		VaultRealm:         "gno.land/r/astrolend/vault_v1",
		OracleAdapterRealm: "gno.land/r/astrolend/oracle_adapter",
		StoragePoolRealm:   "gno.land/r/astrolend/storage_pool_v1",
		StorageVaultRealm:  "gno.land/r/astrolend/storage_vault_v1",
		AdpStgnotRealm:     "gno.land/r/astrolend/adp_stgnot_v1",
		StorageGrantsRealm: "gno.land/r/astrolend/storage_grants_v1",
		PoRRealm:           "gno.land/r/astrooracle/por_v2",
		Now:                func() time.Time { return fixedNow },
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	rep, err := svc.CheckOnce(context.Background())
	if err != nil {
		t.Fatalf("CheckOnce: %v", err)
	}
	if !rep.Healthy || rep.StoragePoolInvariant == nil || !rep.StoragePoolInvariant.OK ||
		rep.StorageVaultInvariant == nil || !rep.StorageVaultInvariant.OK ||
		rep.StGnotInvariant == nil || !rep.StGnotInvariant.OK ||
		rep.StorageGrantsInvariant == nil || !rep.StorageGrantsInvariant.OK ||
		len(rep.Alerts) != 0 || len(rep.AttestationHex) != 64 {
		t.Fatalf("unexpected solvency report: %+v", rep)
	}

	// Verify /healthz stays 200 even if protocol becomes unhealthy, while /solvency returns 503
	fixedNow = fixedNow.Add(10 * time.Hour)
	badRep, _ := svc.CheckOnce(context.Background())
	if badRep.Healthy {
		t.Fatal("expected unhealthy solvency report when block time & PoR exceed wall-clock freshness")
	}
	h := svc.Handler()
	recHealthz := httptest.NewRecorder()
	h.ServeHTTP(recHealthz, httptest.NewRequest(http.MethodGet, "/healthz", nil))
	if recHealthz.Code != http.StatusOK {
		t.Fatalf("expected /healthz 200, got %d", recHealthz.Code)
	}
	recSolv := httptest.NewRecorder()
	h.ServeHTTP(recSolv, httptest.NewRequest(http.MethodGet, "/solvency", nil))
	if recSolv.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected /solvency 503 when unhealthy, got %d", recSolv.Code)
	}
}

func TestSolvencyEmptyRequiredReservesMainnetBeta(t *testing.T) {
	now := time.Unix(1797516850, 0).UTC()
	rpc := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req struct {
			Method string         `json:"method"`
			Params map[string]any `json:"params"`
		}
		_ = json.NewDecoder(r.Body).Decode(&req)
		switch req.Method {
		case "status":
			_, _ = w.Write([]byte(`{"result":{"node_info":{"network":"gnoland-1"},"sync_info":{"latest_block_height":"2349388","latest_block_time":"` + now.Format(time.RFC3339) + `"}}}`))
		case "abci_query":
			rawData, _ := base64.StdEncoding.DecodeString(req.Params["data"].(string))
			expr := string(rawData)
			var val string
			switch {
			case strings.Contains(expr, "CheckInvariantsJSON"):
				val = wrapStr(`{"ok":true,"error":""}`)
			case strings.Contains(expr, "ExportVaultJSON"):
				val = wrapStr(`{"total_assets":0,"total_supply":0,"idle_assets":0}`)
			case strings.Contains(expr, "ExportMarketsJSON"):
				val = wrapStr(`{"markets":[{"market_id":"8c5d","loan_asset":"ausd","coll_asset":"ugnot","coll_por_reserve_id":"","loan_por_reserve_id":"","coll_feed_id":"GNOT/USD","loan_feed_id":"AUSD/USD","total_supply_assets":0,"total_borrow_assets":0,"insurance_reserve":0}]}`)
			case strings.Contains(expr, "ExportOracleAdapterJSON"):
				val = wrapStr(`{"paused":false,"oracle_v2_paused":false,"feeds":[{"feed_id":"GNOT/USD","is_safe_mode":true}]}`)
			case strings.Contains(expr, "ExportPoRJSON"):
				val = wrapStr(`{"chain_id":"gnoland-1","block_height":2349388,"block_time":1797516850,"reserves":[]}`)
			}
			b64 := base64.StdEncoding.EncodeToString([]byte(val))
			_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
		}
	}))
	defer rpc.Close()

	gnoCl, _ := gno.NewClient([]string{rpc.URL}, 2*time.Second)
	svc, err := New(Config{
		GnoClient:          gnoCl,
		CoreRealm:          "gno.land/r/nym-astro000/astrolend_beta/core_v1",
		VaultRealm:         "gno.land/r/nym-astro000/astrolend_beta/vault_v2",
		OracleAdapterRealm: "gno.land/r/nym-astro000/astrolend_beta/oracle_adapter",
		PoRRealm:           "gno.land/r/nym-astro000/astrooracle/por_v2",
		RequiredReserves:   []string{},
		Now:                func() time.Time { return now },
	})
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	rep, err := svc.CheckOnce(context.Background())
	if err != nil {
		t.Fatalf("CheckOnce: %v", err)
	}
	if !rep.Healthy || rep.ChainID != "gnoland-1" || len(rep.Bridges) != 0 {
		t.Fatalf("expected healthy gnoland-1 report with 0 required bridges, got %+v", rep)
	}
	h := svc.Handler()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/solvency", nil))
	if rec.Code != http.StatusOK {
		t.Fatalf("expected /solvency 200 on healthy gnoland-1 beta, got %d %s", rec.Code, rec.Body.String())
	}
}
