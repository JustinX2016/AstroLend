package oracle

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestOracleClientFailoverAndPoRHealth(t *testing.T) {
	bad := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusServiceUnavailable)
	}))
	defer bad.Close()

	good := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"chain_id":"onyx-1","feeds":[{"feed_id":"GNOT/USD","decimals":8,"median_price":200000000,"median_timestamp":1760000000,"signer_count":2,"threshold":2,"quorum_met":true,"packed_observations":"200000000,1760000000,aa,bb"}]}`))
	}))
	defer good.Close()

	cl, err := NewClient(Config{
		PullURLs:    []string{bad.URL, good.URL},
		MaxPriceAge: 60 * time.Second,
		Fresh:       true,
		Now:         func() time.Time { return time.Unix(1760000020, 0) },
	})
	if err != nil {
		t.Fatalf("NewClient: %v", err)
	}
	all, err := cl.FetchAllPrices(context.Background())
	if err != nil || all["GNOT/USD"].MedianPrice != 200_000_000 {
		t.Fatalf("FetchAllPrices = %+v, err=%v", all, err)
	}

	st := PoRRealmState{
		BlockTime: 1760000020,
		Reserves: []PoRReserveState{
			{
				ReserveID:         "WETH_BRIDGE",
				MinBackingBps:     10_000,
				MaxAgeSec:         3600,
				HasAttestation:    true,
				ReservesScaled:    100_000_000,
				LiabilitiesScaled: 100_000_000,
				BackingRatioBps:   10_000,
				Timestamp:         1760000000,
			},
			{
				ReserveID:         "BAD_BRIDGE",
				MinBackingBps:     10_000,
				MaxAgeSec:         3600,
				AutoPaused:        true,
				HasAttestation:    true,
				ReservesScaled:    90_000_000,
				LiabilitiesScaled: 100_000_000,
				BackingRatioBps:   9_000,
				Timestamp:         1760000000,
			},
		},
	}
	if ok, reason := st.AssertBridgeHealthy("WETH_BRIDGE"); !ok {
		t.Fatalf("expected WETH_BRIDGE healthy, got %s", reason)
	}
	if ok, _ := st.AssertBridgeHealthy("BAD_BRIDGE"); ok {
		t.Fatal("expected BAD_BRIDGE unhealthy")
	}
	if ok, _ := st.AssertBridgeHealthyAt("WETH_BRIDGE", 1760010000); ok {
		t.Fatal("expected wall-clock expired WETH_BRIDGE unhealthy")
	}

	badQuorum := PriceBundle{FeedID: "GNOT/USD", Decimals: 8, MedianPrice: 1, MedianTimestamp: 1760000000, QuorumMet: true, PackedObservations: "x", Threshold: 0, SignerCount: 0}
	if err := badQuorum.Validate(); err == nil {
		t.Fatal("expected threshold=0 bundle Validate to fail")
	}
	chainMismatchSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"chain_id":"other-chain","feeds":[{"feed_id":"GNOT/USD","decimals":8,"median_price":200000000,"median_timestamp":1760000000,"signer_count":1,"threshold":1,"quorum_met":true,"packed_observations":"obs"}]}`))
	}))
	defer chainMismatchSrv.Close()
	strictCl, _ := NewClient(Config{PullURLs: []string{chainMismatchSrv.URL}, ExpectedChainID: "gnoland-1", Now: func() time.Time { return time.Unix(1760000010, 0) }})
	if _, err := strictCl.FetchAllPrices(context.Background()); err == nil {
		t.Fatal("expected ExpectedChainID mismatch to reject pull snapshot")
	}
}

func TestOracleClientV3BatchAndPull(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/v3/batch":
			_, _ = w.Write([]byte(`{"chain_id":"gnoland-1","realm_path":"gno.land/r/nym-astro000/astrooracle/oracle_v3","committee_epoch":5,"timestamp":1760000000,"merkle_root_hex":"aa","signer_count":3,"threshold":2,"feeds":[{"feed_id":4,"feed_name":"GNOT/USD","price":3613500,"decimals":8,"flags":0}],"batch_base64":"AQEbatch"}`))
		case "/v3/pull/GNOT/USD":
			_, _ = w.Write([]byte(`{"chain_id":"gnoland-1","realm_path":"gno.land/r/nym-astro000/astrooracle/oracle_v3","committee_epoch":5,"timestamp":1760000000,"merkle_root_hex":"aa","signer_count":3,"threshold":2,"feed":{"feed_id":4,"feed_name":"GNOT/USD","price":3613500,"decimals":8,"flags":0},"pull_base64":"AQEpullGnot"}`))
		case "/v3/pull/ETH/USD":
			// Mismatched feed returned for cross-feed spoof check
			_, _ = w.Write([]byte(`{"chain_id":"gnoland-1","realm_path":"gno.land/r/nym-astro000/astrooracle/oracle_v3","committee_epoch":5,"timestamp":1760000000,"merkle_root_hex":"aa","signer_count":3,"threshold":2,"feed":{"feed_id":4,"feed_name":"GNOT/USD","price":3613500,"decimals":8,"flags":0},"pull_base64":"AQEspoof"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	cl, err := NewClient(Config{
		PullURLs:          []string{srv.URL},
		OracleVersion:     "v3",
		IncludeV3Pulls:    true,
		ExpectedChainID:   "gnoland-1",
		ExpectedRealmPath: "gno.land/r/nym-astro000/astrooracle/oracle_v3",
		MaxPriceAge:       60 * time.Second,
		Now:               func() time.Time { return time.Unix(1760000015, 0) },
	})
	if err != nil {
		t.Fatalf("NewClient v3: %v", err)
	}
	batch, err := cl.FetchV3Batch(context.Background())
	if err != nil || batch.BatchBase64 != "AQEbatch" || len(batch.Feeds) != 1 {
		t.Fatalf("FetchV3Batch = (%+v, %v)", batch, err)
	}
	all, err := cl.FetchAllPrices(context.Background())
	if err != nil || all["GNOT/USD"].PackedObservations != "AQEpullGnot" || all["GNOT/USD"].MedianPrice != 3_613_500 {
		t.Fatalf("FetchAllPrices v3 = (%+v, %v)", all, err)
	}
	if _, err := cl.FetchPrice(context.Background(), "ETH/USD"); err == nil {
		t.Fatal("expected cross-feed spoof mismatch to fail FetchV3Pull")
	}
}
