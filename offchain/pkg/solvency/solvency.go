// Package solvency continuously verifies on-chain core_v1 & vault_v1 invariants,
// por_v2 bridge backing health, market utilization/reserve buffers, and produces a
// deterministic SHA-256 ASTRO_LEND_SOLVENCY_V1 attestation digest.
package solvency

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"math/big"
	"net/http"
	"sync"
	"sync/atomic"
	"time"

	"github.com/AstroTeam/AstroLend/offchain/pkg/gno"
	"github.com/AstroTeam/AstroLend/offchain/pkg/oracle"
	"github.com/AstroTeam/AstroLend/offchain/pkg/store"
)

type Config struct {
	GnoClient          *gno.Client
	CoreRealm          string
	VaultRealm         string
	OracleAdapterRealm string
	SwapDeskRealm      string
	AdpAstroLockRealm  string
	StoragePoolRealm   string
	StorageVaultRealm  string
	AdpStgnotRealm     string
	StorageGrantsRealm string
	PoRRealm           string
	RequiredReserves   []string
	PollInterval       time.Duration
	HighUtilAlertBps   uint64
	CORSOrigin         string
	Logger             *log.Logger
}

type Service struct {
	cfg        Config
	mu         sync.RWMutex
	report     store.SolvencyReport
	checksOK   atomic.Uint64
	checksFail atomic.Uint64
}

func New(cfg Config) (*Service, error) {
	if cfg.GnoClient == nil {
		return nil, fmt.Errorf("solvency: GnoClient is required")
	}
	if cfg.CoreRealm == "" {
		return nil, fmt.Errorf("solvency: CoreRealm is required")
	}
	if cfg.PollInterval <= 0 {
		cfg.PollInterval = 30 * time.Second
	}
	if cfg.HighUtilAlertBps == 0 {
		cfg.HighUtilAlertBps = 9_500
	}
	if len(cfg.RequiredReserves) == 0 {
		cfg.RequiredReserves = []string{"WETH_BRIDGE", "IBCUSDC_BRIDGE"}
	}
	if cfg.CORSOrigin == "" {
		cfg.CORSOrigin = "https://lend.astroteam.site"
	}
	if cfg.Logger == nil {
		cfg.Logger = log.Default()
	}
	return &Service{cfg: cfg}, nil
}

func (s *Service) CheckOnce(ctx context.Context) (store.SolvencyReport, error) {
	st, err := s.cfg.GnoClient.Status(ctx)
	if err != nil {
		s.checksFail.Add(1)
		return store.SolvencyReport{}, err
	}

	var coreInv store.InvariantResult
	if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.CoreRealm+".CheckInvariantsJSON()", &coreInv); err != nil {
		s.checksFail.Add(1)
		return store.SolvencyReport{}, err
	}

	vaultInv := store.InvariantResult{OK: true}
	var vaultSnap store.VaultSnapshot
	var vaultSnapErr error
	if s.cfg.VaultRealm != "" {
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.VaultRealm+".CheckInvariantsJSON()", &vaultInv); err != nil {
			vaultInv = store.InvariantResult{OK: false, Error: err.Error()}
		}
		vaultSnapErr = s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.VaultRealm+".ExportVaultJSON()", &vaultSnap)
	}

	var mktsResp store.MarketsResponse
	if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.CoreRealm+".ExportMarketsJSON()", &mktsResp); err != nil {
		s.checksFail.Add(1)
		return store.SolvencyReport{}, err
	}

	var oraSnap store.OracleAdapterSnapshot
	var oraErr error
	if s.cfg.OracleAdapterRealm != "" {
		oraErr = s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.OracleAdapterRealm+".ExportOracleAdapterJSON()", &oraSnap)
	}
	safeFeed := make(map[string]bool, len(oraSnap.Feeds))
	for _, f := range oraSnap.Feeds {
		safeFeed[f.FeedID] = f.IsSafeMode
	}

	var porSnap oracle.PoRRealmState
	var porErr error
	if s.cfg.PoRRealm != "" {
		raw, err := s.cfg.GnoClient.QEval(ctx, s.cfg.PoRRealm+".ExportPoRJSON()")
		if err != nil {
			porErr = err
		} else if sJSON, uErr := gno.UnwrapGnoString(raw); uErr != nil {
			porErr = uErr
		} else if parsed, pErr := oracle.ParsePoRRealmJSON(sJSON); pErr != nil {
			porErr = pErr
		} else {
			porSnap = parsed
		}
	}

	var alerts []string
	healthy := coreInv.OK && vaultInv.OK && vaultSnapErr == nil && oraErr == nil && porErr == nil
	if vaultSnapErr != nil {
		alerts = append(alerts, "vault_export_error: "+vaultSnapErr.Error())
	}
	if oraErr != nil {
		alerts = append(alerts, "oracle_adapter_export_error: "+oraErr.Error())
	}
	if porErr != nil {
		alerts = append(alerts, "por_export_error: "+porErr.Error())
	}
	if !coreInv.OK {
		alerts = append(alerts, "core_invariant_failed: "+coreInv.Error)
	}
	if !vaultInv.OK {
		alerts = append(alerts, "vault_invariant_failed: "+vaultInv.Error)
	}

	var swapDeskInv *store.InvariantResult
	if s.cfg.SwapDeskRealm != "" {
		var dInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.SwapDeskRealm+".CheckInvariantsJSON()", &dInv); err != nil {
			dInv = store.InvariantResult{OK: false, Error: err.Error()}
		}
		swapDeskInv = &dInv
		if !dInv.OK {
			healthy = false
			alerts = append(alerts, "swap_desk_invariant_failed: "+dInv.Error)
		}
	}

	var lockInv *store.InvariantResult
	if s.cfg.AdpAstroLockRealm != "" {
		var aInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpAstroLockRealm+".CheckInvariantsJSON()", &aInv); err != nil {
			aInv = store.InvariantResult{OK: false, Error: err.Error()}
		}
		lockInv = &aInv
		if !aInv.OK {
			healthy = false
			alerts = append(alerts, "adp_astrolock_invariant_failed: "+aInv.Error)
		}
	}

	var spInv *store.InvariantResult
	if s.cfg.StoragePoolRealm != "" {
		var sInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StoragePoolRealm+".CheckInvariantsJSON()", &sInv); err != nil {
			sInv = store.InvariantResult{OK: false, Error: err.Error()}
		}
		spInv = &sInv
		if !sInv.OK {
			healthy = false
			alerts = append(alerts, "storage_pool_invariant_failed: "+sInv.Error)
		}
	}

	var svInv *store.InvariantResult
	if s.cfg.StorageVaultRealm != "" {
		var tmpInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageVaultRealm+".CheckInvariantsJSON()", &tmpInv); err != nil {
			tmpInv = store.InvariantResult{OK: false, Error: err.Error()}
		}
		svInv = &tmpInv
		if !tmpInv.OK {
			healthy = false
			alerts = append(alerts, "storage_vault_invariant_failed: "+tmpInv.Error)
		}
	}

	var stgnotInv *store.InvariantResult
	if s.cfg.AdpStgnotRealm != "" {
		var tmpInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpStgnotRealm+".CheckInvariantsJSON()", &tmpInv); err != nil {
			tmpInv = store.InvariantResult{OK: false, Error: err.Error()}
		}
		stgnotInv = &tmpInv
		if !tmpInv.OK {
			healthy = false
			alerts = append(alerts, "adp_stgnot_invariant_failed: "+tmpInv.Error)
		}
	}

	var grantsInv *store.InvariantResult
	if s.cfg.StorageGrantsRealm != "" {
		var tmpInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageGrantsRealm+".CheckInvariantsJSON()", &tmpInv); err != nil {
			tmpInv = store.InvariantResult{OK: false, Error: err.Error()}
		}
		grantsInv = &tmpInv
		if !tmpInv.OK {
			healthy = false
			alerts = append(alerts, "storage_grants_invariant_failed: "+tmpInv.Error)
		}
	}

	// Track all required bridge reserves + any reserve referenced by markets
	reserveSet := make(map[string]bool)
	var reserveList []string
	addReserve := func(id string) {
		if id != "" && !reserveSet[id] {
			reserveSet[id] = true
			reserveList = append(reserveList, id)
		}
	}
	for _, id := range s.cfg.RequiredReserves {
		addReserve(id)
	}
	for _, m := range mktsResp.Markets {
		addReserve(m.CollPoRReserveID)
		addReserve(m.LoanPoRReserveID)
	}

	bridges := make([]store.BridgeHealthReport, 0, len(reserveList))
	for _, rid := range reserveList {
		bOK, reason := porSnap.AssertBridgeHealthy(rid)
		bridges = append(bridges, store.BridgeHealthReport{ReserveID: rid, Healthy: bOK, Reason: reason})
		if !bOK {
			healthy = false
			alerts = append(alerts, fmt.Sprintf("bridge_unhealthy(%s): %s", rid, reason))
		}
	}

	mkSummaries := make([]store.MarketRiskSummary, 0, len(mktsResp.Markets))
	for _, m := range mktsResp.Markets {
		var util uint64
		if m.TotalSupplyAssets > 0 {
			if m.TotalBorrowAssets >= m.TotalSupplyAssets {
				util = 10_000
			} else {
				u := new(big.Int).Mul(new(big.Int).SetUint64(m.TotalBorrowAssets), big.NewInt(10_000))
				util = u.Div(u, new(big.Int).SetUint64(m.TotalSupplyAssets)).Uint64()
			}
		}
		totBacking := new(big.Int).Add(new(big.Int).SetUint64(m.TotalSupplyAssets), new(big.Int).SetUint64(m.InsuranceReserve))
		solvOK := totBacking.Cmp(new(big.Int).SetUint64(m.TotalBorrowAssets)) >= 0
		if !solvOK {
			healthy = false
			alerts = append(alerts, "market_insolvent: "+m.MarketID)
		}
		if util >= s.cfg.HighUtilAlertBps {
			alerts = append(alerts, fmt.Sprintf("high_utilization(%s): %dbps", m.MarketID, util))
		}

		cOK, cReason := true, "none"
		if m.CollPoRReserveID != "" {
			cOK, cReason = porSnap.AssertBridgeHealthy(m.CollPoRReserveID)
		}
		lOK, lReason := true, "none"
		if m.LoanPoRReserveID != "" {
			lOK, lReason = porSnap.AssertBridgeHealthy(m.LoanPoRReserveID)
		}
		sm := safeFeed[m.CollFeedID] || safeFeed[m.LoanFeedID]
		if sm {
			alerts = append(alerts, "oracle_safe_mode: "+m.MarketID)
		}

		mkSummaries = append(mkSummaries, store.MarketRiskSummary{
			MarketID:          m.MarketID,
			Pair:              m.CollAsset + "/" + m.LoanAsset,
			UtilizationBps:    util,
			TotalSupplyAssets: m.TotalSupplyAssets,
			TotalBorrowAssets: m.TotalBorrowAssets,
			InsuranceReserve:  m.InsuranceReserve,
			SolvencyOK:        solvOK,
			CollPoRHealthy:    cOK,
			CollPoRReason:     cReason,
			LoanPoRHealthy:    lOK,
			LoanPoRReason:     lReason,
			SafeMode:          sm,
		})
	}

	if vaultSnap.TotalAssets < vaultSnap.IdleAssets {
		healthy = false
		alerts = append(alerts, "vault_assets_lt_idle")
	}

	swapDeskOK := swapDeskInv == nil || swapDeskInv.OK
	lockOK := lockInv == nil || lockInv.OK
	spOK := spInv == nil || spInv.OK
	svOK := svInv == nil || svInv.OK
	stgnotOK := stgnotInv == nil || stgnotInv.OK
	grantsOK := grantsInv == nil || grantsInv.OK
	unhealthyBridges := 0
	for _, b := range bridges {
		if !b.Healthy {
			unhealthyBridges++
		}
	}
	digestInput := fmt.Sprintf("ASTRO_LEND_SOLVENCY_V1|%s|%d|%t|%t|%t|%t|%t|%t|%t|%t|%t|%d|%d|%d",
		st.ChainID, st.BlockHeight, healthy, coreInv.OK, vaultInv.OK, swapDeskOK, lockOK, spOK, svOK, stgnotOK, grantsOK, unhealthyBridges, vaultSnap.TotalAssets, len(mkSummaries))
	sum := sha256.Sum256([]byte(digestInput))

	rep := store.SolvencyReport{
		Schema:                 "ASTRO_LEND_SOLVENCY_V1",
		ChainID:                st.ChainID,
		BlockHeight:            st.BlockHeight,
		CheckedAt:              time.Now().UTC(),
		Healthy:                healthy,
		CoreInvariant:          coreInv,
		VaultInvariant:         vaultInv,
		SwapDeskInvariant:      swapDeskInv,
		AstroLockInvariant:     lockInv,
		StoragePoolInvariant:   spInv,
		StorageVaultInvariant:  svInv,
		StGnotInvariant:        stgnotInv,
		StorageGrantsInvariant: grantsInv,
		Bridges:           bridges,
		Markets:          mkSummaries,
		VaultTotalAssets: vaultSnap.TotalAssets,
		VaultTotalSupply: vaultSnap.TotalSupply,
		Alerts:           alerts,
		AttestationHex:   hex.EncodeToString(sum[:]),
	}

	s.mu.Lock()
	s.report = rep
	s.mu.Unlock()
	s.checksOK.Add(1)
	return rep, nil
}

func (s *Service) Report() store.SolvencyReport {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.report
}

func (s *Service) Run(ctx context.Context) {
	if _, err := s.CheckOnce(ctx); err != nil {
		s.cfg.Logger.Printf("solvency: initial check error: %v", err)
	}
	t := time.NewTicker(s.cfg.PollInterval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			if _, err := s.CheckOnce(ctx); err != nil {
				s.cfg.Logger.Printf("solvency: check error: %v", err)
			}
		}
	}
}

func (s *Service) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		rep := s.Report()
		stale := !rep.CheckedAt.IsZero() && time.Since(rep.CheckedAt) > max(6*s.cfg.PollInterval, 3*time.Minute)
		statusOK := !(s.checksOK.Load() == 0 && s.checksFail.Load() > 0) && !stale && rep.Healthy
		statusStr := "ok"
		code := http.StatusOK
		if !statusOK {
			statusStr = "degraded"
			code = http.StatusServiceUnavailable
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":       statusStr,
			"healthy":      rep.Healthy,
			"block_height": rep.BlockHeight,
			"checks_ok":    s.checksOK.Load(),
			"checks_fail":  s.checksFail.Load(),
		})
	})
	solvFn := func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(s.Report())
	}
	mux.HandleFunc("/solvency", solvFn)
	mux.HandleFunc("/v1/status", solvFn)
	mux.HandleFunc("/metrics", func(w http.ResponseWriter, r *http.Request) {
		rep := s.Report()
		w.Header().Set("Content-Type", "text/plain; version=0.0.4")
		hVal := 0
		if rep.Healthy {
			hVal = 1
		}
		fmt.Fprintf(w, "astrolend_solvency_healthy %d\n", hVal)
		fmt.Fprintf(w, "astrolend_solvency_block_height %d\n", rep.BlockHeight)
		fmt.Fprintf(w, "astrolend_solvency_alerts %d\n", len(rep.Alerts))
		fmt.Fprintf(w, "astrolend_solvency_checks_ok %d\n", s.checksOK.Load())
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", s.cfg.CORSOrigin)
		w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		mux.ServeHTTP(w, r)
	})
}
