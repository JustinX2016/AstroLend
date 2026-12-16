package gno

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

func TestClientFailoverAndQEval(t *testing.T) {
	var downCalls atomic.Int32
	badSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		downCalls.Add(1)
		w.WriteHeader(http.StatusBadGateway)
	}))
	defer badSrv.Close()

	goodSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req rpcReq
		_ = json.NewDecoder(r.Body).Decode(&req)
		switch req.Method {
		case "status":
			_, _ = w.Write([]byte(`{"result":{"node_info":{"network":"onyx-1"},"sync_info":{"latest_block_height":"42","latest_block_time":"2026-12-14T10:00:00Z"}}}`))
		case "abci_query":
			b64 := base64.StdEncoding.EncodeToString([]byte(`("{\"ok\":true}" string)`))
			_, _ = w.Write([]byte(`{"result":{"response":{"ResponseBase":{"Data":"` + b64 + `"}}}}`))
		}
	}))
	defer goodSrv.Close()

	cl, err := NewClient([]string{badSrv.URL, goodSrv.URL}, 2*time.Second)
	if err != nil {
		t.Fatalf("NewClient: %v", err)
	}
	st, err := cl.Status(context.Background())
	if err != nil || st.ChainID != "onyx-1" || st.BlockHeight != 42 {
		t.Fatalf("Status = %+v, err=%v", st, err)
	}
	if downCalls.Load() != 1 {
		t.Fatalf("expected 1 failed attempt on primary")
	}

	var out struct {
		OK bool `json:"ok"`
	}
	if err := cl.QEvalJSON(context.Background(), `gno.land/r/astrolend/core_v1.CheckInvariantsJSON()`, &out); err != nil || !out.OK {
		t.Fatalf("QEvalJSON = %+v, err=%v", out, err)
	}
	// Second call skips badSrv while in cooldown
	if downCalls.Load() != 1 {
		t.Fatalf("expected cooldown to stick to good endpoint")
	}
}

func TestBroadcasterValidationAndGasOverride(t *testing.T) {
	if _, err := NewBroadcaster(BroadcasterConfig{KeyName: "-bad"}); !errors.Is(err, ErrUnsafeArgument) {
		t.Fatalf("expected ErrUnsafeArgument on dash keyName, got %v", err)
	}
	if _, err := NewBroadcaster(BroadcasterConfig{KeyName: "keeper", ChainID: "onyx-1", GasFee: "100"}); !errors.Is(err, ErrUnsafeArgument) {
		t.Fatalf("expected ErrUnsafeArgument on invalid gasFee, got %v", err)
	}

	b, err := NewBroadcaster(BroadcasterConfig{
		KeyName:   "keeper",
		Password:  "secret",
		ChainID:   "onyx-1",
		Remotes:   []string{"https://rpc.onyx.testnets.gno.land:443"},
		DryRun:    false,
		GasWanted: 50_000_000,
	})
	if err != nil {
		t.Fatalf("NewBroadcaster: %v", err)
	}

	var capturedArgs []string
	var capturedStdin string
	b.SetRunner(func(_ context.Context, _ string, args []string, stdin string) ([]byte, error) {
		capturedArgs = args
		capturedStdin = stdin
		return []byte("OK"), nil
	})

	out, err := b.CallWithGas(context.Background(), "gno.land/r/astrolend/core_v1", "Liquidate", []string{"mkt1", "g1abc", "0", "100", "g1rec", ""}, "", 140_000_000)
	if err != nil || out != "OK" {
		t.Fatalf("CallWithGas = %q, err=%v", out, err)
	}
	joined := strings.Join(capturedArgs, " ")
	if !strings.Contains(joined, "-gas-wanted=140000000") || !strings.Contains(joined, "-gas-fee=1000000ugnot") || capturedStdin != "secret\n" {
		t.Fatalf("unexpected args=%q stdin=%q", joined, capturedStdin)
	}
	b2, err2Cfg := NewBroadcaster(BroadcasterConfig{
		KeyName:   "keeper",
		Password:  "secret",
		ChainID:   "onyx-1",
		Remotes:   []string{"https://rpc.onyx.testnets.gno.land:443"},
		GasFee:    "150000ugnot",
		DryRun:    false,
		GasWanted: 50_000_000,
	})
	if err2Cfg != nil {
		t.Fatalf("NewBroadcaster b2: %v", err2Cfg)
	}
	b2.SetRunner(func(_ context.Context, _ string, args []string, stdin string) ([]byte, error) {
		capturedArgs = args
		capturedStdin = stdin
		return []byte("OK"), nil
	})
	out2, err2 := b2.CallWithGas(context.Background(), "gno.land/r/astrolend/core_v1", "Liquidate", []string{"mkt1", "g1abc", "0", "100", "g1rec", ""}, "", 300_000_000)
	if err2 != nil || out2 != "OK" {
		t.Fatalf("CallWithGas 300M = %q, err=%v", out2, err2)
	}
	if !strings.Contains(strings.Join(capturedArgs, " "), "-gas-fee=360000ugnot") {
		t.Fatalf("expected scaled -gas-fee=360000ugnot for 300M gas, got %v", capturedArgs)
	}
}
