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
	if !strings.Contains(strings.Join(capturedArgs, " "), "-gas-fee=360000ugnot") || !strings.Contains(strings.Join(capturedArgs, " "), "-simulate=test") {
		t.Fatalf("expected scaled -gas-fee=360000ugnot and -simulate=test, got %v", capturedArgs)
	}
}

func TestBroadcasterSkipsRebroadcastWhenSequenceIncrementedAndRPCFailover(t *testing.T) {
	// Ambiguous error (504/timeout) when sequence incremented must NOT rebroadcast
	var calls int
	var seq uint64 = 10
	b, err := NewBroadcaster(BroadcasterConfig{
		KeyName:    "keeper",
		Password:   "secret",
		ChainID:    "onyx-1",
		Remotes:    []string{"https://r1.invalid", "https://r2.invalid"},
		RetryDelay: 1 * time.Millisecond,
		SeqQuerier: func(_ context.Context, _ string) (uint64, error) {
			return seq, nil
		},
	})
	if err != nil {
		t.Fatalf("NewBroadcaster: %v", err)
	}
	b.SetRunner(func(_ context.Context, _ string, _ []string, _ string) ([]byte, error) {
		calls++
		seq++ // Simulate tx actually landed despite timeout
		return []byte("504 gateway timeout"), errors.New("exit status 1")
	})
	_, bErr := b.Call(context.Background(), "gno.land/r/astrolend/core_v1", "AccrueInterest", []string{"mkt1"}, "")
	if bErr == nil || calls != 1 || !strings.Contains(bErr.Error(), "skipped retry") {
		t.Fatalf("expected ambiguous broadcast retry skip (calls=%d), got %v", calls, bErr)
	}

	// JSON-RPC -32000 failover + oversize response guard
	srvErr := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"error":{"code":-32603,"message":"internal error"}}`))
	}))
	defer srvErr.Close()
	srvGood := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(`{"result":{"node_info":{"network":"onyx-1"},"sync_info":{"latest_block_height":"7","latest_block_time":"2026-12-14T10:00:00Z"}}}`))
	}))
	defer srvGood.Close()

	cl, _ := NewClient([]string{srvErr.URL, srvGood.URL}, 2*time.Second)
	st, err := cl.Status(context.Background())
	if err != nil || st.BlockHeight != 7 {
		t.Fatalf("expected JSON-RPC -32603 failover to srvGood, got st=%+v err=%v", st, err)
	}

	srvHuge := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = w.Write([]byte(strings.Repeat("x", maxRPCResponseBytes+64)))
	}))
	defer srvHuge.Close()
	clHuge, _ := NewClient([]string{srvHuge.URL}, 2*time.Second)
	if _, err := clHuge.Status(context.Background()); err == nil || !strings.Contains(err.Error(), "exceeded") {
		t.Fatalf("expected oversize RPC response error, got %v", err)
	}
}
