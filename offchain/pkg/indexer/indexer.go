// Package indexer polls AstroLend realms and AstroOracle pull prices into a
// persistent atomic snapshot and serves a read-only HTTP API + Prometheus metrics.
package indexer

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math/big"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/AstroTeam/AstroLend/offchain/pkg/gno"
	"github.com/AstroTeam/AstroLend/offchain/pkg/oracle"
	"github.com/AstroTeam/AstroLend/offchain/pkg/store"
)

const (
	wad        uint64 = 1_000_000_000_000_000_000
	secPerYear uint64 = 31_536_000
	bpsScale   uint64 = 10_000
)

var (
	marketIDRe = regexp.MustCompile(`^[A-Za-z0-9_\-]{4,64}$`)
	gnoAddrRe  = regexp.MustCompile(`^g1[0-9a-z]{38,60}$`)
)

type Config struct {
	GnoClient            *gno.Client
	OracleClient         *oracle.Client
	Store                *store.Store
	CoreRealm            string
	VaultRealm           string
	RegistryRealm        string
	OracleAdapterRealm   string
	SwapDeskRealm        string
	RouterRealm          string
	AdpPerpLpRealm       string
	AdpAstroLockRealm    string
	StoragePoolRealm     string
	StorageVaultRealm    string
	AdpStgnotRealm       string
	StorageGrantsRealm   string
	StorageRegistryRealm string
	TTLShowcaseRealm     string
	TTLDemoRealm         string
	PoRRealm             string
	PollInterval         time.Duration
	CORSOrigin           string
	Logger               *log.Logger
}

type cachedPos struct {
	data store.UserPositionSnapshot
	at   time.Time
}

type Service struct {
	cfg       Config
	lastErr   atomic.Value // string
	pollsOK   atomic.Uint64
	pollsFail atomic.Uint64
	posMu     sync.Mutex
	posCache  map[string]cachedPos
	posSem    chan struct{}
}

func New(cfg Config) (*Service, error) {
	if cfg.GnoClient == nil {
		return nil, fmt.Errorf("indexer: GnoClient is required")
	}
	if cfg.Store == nil {
		return nil, fmt.Errorf("indexer: Store is required")
	}
	if cfg.CoreRealm == "" {
		return nil, fmt.Errorf("indexer: CoreRealm is required")
	}
	if cfg.PollInterval <= 0 {
		cfg.PollInterval = 15 * time.Second
	}
	if cfg.CORSOrigin == "" {
		cfg.CORSOrigin = "https://lend.astroteam.site"
	}
	if cfg.Logger == nil {
		cfg.Logger = log.Default()
	}
	s := &Service{
		cfg:      cfg,
		posCache: make(map[string]cachedPos),
		posSem:   make(chan struct{}, 8),
	}
	s.lastErr.Store("")
	return s, nil
}

func (s *Service) PollOnce(ctx context.Context) (store.ProtocolSnapshot, error) {
	prev := s.cfg.Store.Snapshot()
	st, err := s.cfg.GnoClient.Status(ctx)
	if err != nil {
		s.pollsFail.Add(1)
		s.lastErr.Store(err.Error())
		return store.ProtocolSnapshot{}, err
	}

	var mktsResp store.MarketsResponse
	if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.CoreRealm+".ExportMarketsJSON()", &mktsResp); err != nil {
		s.pollsFail.Add(1)
		s.lastErr.Store(err.Error())
		return store.ProtocolSnapshot{}, err
	}

	var degraded []string
	var coreInv store.InvariantResult
	if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.CoreRealm+".CheckInvariantsJSON()", &coreInv); err != nil {
		coreInv = store.InvariantResult{OK: false, Error: "query_failed"}
		degraded = append(degraded, "core_invariant")
	}

	vaultSnap := prev.Vault
	vaultInv := prev.VaultInvariant
	if s.cfg.VaultRealm != "" {
		var tmpV store.VaultSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.VaultRealm+".ExportVaultJSON()", &tmpV); err != nil {
			s.cfg.Logger.Printf("indexer: warn vault export: %v", err)
			degraded = append(degraded, "vault")
		} else {
			vaultSnap = tmpV
		}
		var tmpVI store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.VaultRealm+".CheckInvariantsJSON()", &tmpVI); err == nil {
			vaultInv = tmpVI
		} else {
			vaultInv = store.InvariantResult{OK: false, Error: "query_failed"}
			degraded = append(degraded, "vault_invariant")
		}
	}

	regSnap := prev.Registry
	if s.cfg.RegistryRealm != "" {
		var tmpReg store.RegistrySnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.RegistryRealm+".ExportRegistryJSON()", &tmpReg); err != nil {
			s.cfg.Logger.Printf("indexer: warn registry export: %v", err)
			degraded = append(degraded, "registry")
		} else {
			regSnap = tmpReg
		}
	}

	oraSnap := prev.OracleAdapter
	if s.cfg.OracleAdapterRealm != "" {
		var tmpOra store.OracleAdapterSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.OracleAdapterRealm+".ExportOracleAdapterJSON()", &tmpOra); err != nil {
			s.cfg.Logger.Printf("indexer: warn oracle_adapter export: %v", err)
			degraded = append(degraded, "oracle_adapter")
		} else {
			oraSnap = tmpOra
		}
	}

	swapDeskSnap := prev.SwapDesk
	if s.cfg.SwapDeskRealm != "" {
		var tmpDesk store.SwapDeskSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.SwapDeskRealm+".ExportSwapDeskJSON()", &tmpDesk); err != nil {
			s.cfg.Logger.Printf("indexer: warn swap_desk export: %v", err)
		} else {
			swapDeskSnap = &tmpDesk
		}
	}

	routerActive := prev.RouterActive
	if s.cfg.RouterRealm != "" {
		var tmpRouter json.RawMessage
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.RouterRealm+".ExportRouterJSON()", &tmpRouter); err == nil {
			routerActive = true
		}
	}

	porSnap := prev.PoR
	if s.cfg.PoRRealm != "" {
		raw, err := s.cfg.GnoClient.QEval(ctx, s.cfg.PoRRealm+".ExportPoRJSON()")
		if err == nil {
			if sJSON, uErr := gno.UnwrapGnoString(raw); uErr == nil {
				if parsed, pErr := oracle.ParsePoRRealmJSON(sJSON); pErr == nil {
					porSnap = parsed
				} else {
					degraded = append(degraded, "por")
				}
			} else {
				degraded = append(degraded, "por")
			}
		} else {
			degraded = append(degraded, "por")
		}
	}

	prices := prev.Prices
	if prices == nil {
		prices = map[string]oracle.PriceBundle{}
	}
	if s.cfg.OracleClient != nil {
		if fetched, fErr := s.cfg.OracleClient.FetchAllPrices(ctx); fErr == nil {
			prices = fetched
		} else {
			s.cfg.Logger.Printf("indexer: warn oracle fetch: %v", fErr)
			degraded = append(degraded, "oracle_prices")
		}
	}

	adapterPrice := make(map[string]uint64, len(oraSnap.Feeds)+2)
	for _, f := range oraSnap.Feeds {
		if f.FixedUSD8 > 0 {
			adapterPrice[strings.ToUpper(f.FeedID)] = f.FixedUSD8
		} else if f.LatestPriceUSD8 > 0 {
			adapterPrice[strings.ToUpper(f.FeedID)] = f.LatestPriceUSD8
		}
	}
	if s.cfg.AdpPerpLpRealm != "" {
		var perpSnap store.PerpAdapterSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpPerpLpRealm+".ExportPerpAdapterJSON()", &perpSnap); err != nil {
			s.cfg.Logger.Printf("indexer: warn adp_perp_lp export: %v", err)
			degraded = append(degraded, "adp_perp_lp")
		} else {
			if perpSnap.SalpNavUSD8 > 0 {
				adapterPrice["SALP/USD"] = perpSnap.SalpNavUSD8
			}
			if perpSnap.AlpNavUSD8 > 0 {
				adapterPrice["ALP/USD"] = perpSnap.AlpNavUSD8
			}
		}
	}
	var lockSnap *store.AstroLockAdapterSnapshot
	if s.cfg.AdpAstroLockRealm != "" {
		var tmp store.AstroLockAdapterSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpAstroLockRealm+".ExportAstroLockAdapterJSON()", &tmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn adp_astrolock export: %v", err)
			degraded = append(degraded, "adp_astrolock")
		} else {
			lockSnap = &tmp
			if tmp.AllpValid && tmp.AllpNavUSD8 > 0 {
				adapterPrice["ALLP/USD"] = tmp.AllpNavUSD8
			}
		}
	}
	stgnotSnap := prev.StGnotAdapter
	stgnotInv := prev.StGnotInvariant
	if s.cfg.AdpStgnotRealm != "" {
		var tmp store.StGnotAdapterSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpStgnotRealm+".ExportStGnotAdapterJSON()", &tmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn adp_stgnot export: %v", err)
			degraded = append(degraded, "adp_stgnot")
		} else {
			stgnotSnap = &tmp
			if tmp.DiscountedNavUSD8 > 0 {
				adapterPrice["STGNOT/USD"] = tmp.DiscountedNavUSD8
			}
		}
		var tmpInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpStgnotRealm+".CheckInvariantsJSON()", &tmpInv); err == nil {
			stgnotInv = &tmpInv
		} else {
			failInv := store.InvariantResult{OK: false, Error: "query_failed"}
			stgnotInv = &failInv
			degraded = append(degraded, "adp_stgnot_invariant")
		}
	}
	resolvePriceUSD8 := func(feedID string) uint64 {
		k := strings.ToUpper(strings.TrimSpace(feedID))
		if f, ok := adapterPrice[k]; ok && f > 0 {
			if strings.Contains(k, "AUSD") {
				return f
			}
		}
		if b, ok := prices[k]; ok && b.MedianPrice > 0 {
			return b.MedianPrice
		}
		return adapterPrice[k]
	}

	var totalTVL, totalBorrow uint64
	supplyApyByMkt := make(map[string]uint64, len(mktsResp.Markets))
	for i := range mktsResp.Markets {
		m := &mktsResp.Markets[i]
		m.UtilizationBps = computeUtilBps(m.TotalSupplyAssets, m.TotalBorrowAssets)
		m.BorrowAprBps = computeAprBps(m.BorrowRatePerSecWad)
		m.SupplyAprBps = computeSupplyAprBps(m.BorrowAprBps, m.UtilizationBps, m.FeeBps)
		supplyApyByMkt[m.MarketID] = m.SupplyAprBps

		m.CollPriceUSD8 = resolvePriceUSD8(m.CollFeedID)
		m.LoanPriceUSD8 = resolvePriceUSD8(m.LoanFeedID)
		m.TVLUSD8 = assetsToUSD8(m.TotalSupplyAssets, m.LoanDecimals, m.LoanPriceUSD8)
		totalTVL += m.TVLUSD8
		totalBorrow += assetsToUSD8(m.TotalBorrowAssets, m.LoanDecimals, m.LoanPriceUSD8)

		if m.TotalBorrowShares > 0 {
			var posResp store.BorrowPositionsResponse
			if err := s.cfg.GnoClient.QEvalJSON(ctx, fmt.Sprintf(`%s.ExportBorrowPositionsJSON(%q, 0, 1)`, s.cfg.CoreRealm, m.MarketID), &posResp); err == nil {
				m.BorrowerCount = posResp.Total
			}
		}
	}

	vaultSnap.ProjectedApyBps = computeVaultApyBps(vaultSnap, supplyApyByMkt)

	storagePoolSnap := prev.StoragePool
	storagePoolInv := prev.StoragePoolInvariant
	if s.cfg.StoragePoolRealm != "" {
		var spTmp store.StoragePoolSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StoragePoolRealm+".ExportStoragePoolJSON()", &spTmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn storage_pool export: %v", err)
			degraded = append(degraded, "storage_pool")
		} else {
			storagePoolSnap = &spTmp
		}
		var spInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StoragePoolRealm+".CheckInvariantsJSON()", &spInv); err == nil {
			storagePoolInv = &spInv
		} else {
			failInv := store.InvariantResult{OK: false, Error: "query_failed"}
			storagePoolInv = &failInv
			degraded = append(degraded, "storage_pool_invariant")
		}
	}

	storageVaultSnap := prev.StorageVault
	storageVaultInv := prev.StorageVaultInvariant
	if s.cfg.StorageVaultRealm != "" {
		var svTmp store.StoragePoolSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageVaultRealm+".ExportStoragePoolJSON()", &svTmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn storage_vault export: %v", err)
			degraded = append(degraded, "storage_vault")
		} else {
			if svTmp.ActiveLeaseCount > 0 || len(svTmp.Leases) > 0 {
				if paginated, errL := s.fetchStorageLeasesFrom(ctx, s.cfg.StorageVaultRealm); errL == nil && len(paginated) > 0 {
					svTmp.Leases = paginated
				}
			}
			storageVaultSnap = &svTmp
		}
		var svInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageVaultRealm+".CheckInvariantsJSON()", &svInv); err == nil {
			storageVaultInv = &svInv
		} else {
			failInv := store.InvariantResult{OK: false, Error: "query_failed"}
			storageVaultInv = &failInv
			degraded = append(degraded, "storage_vault_invariant")
		}
	}

	storageGrantsSnap := prev.StorageGrants
	storageGrantsInv := prev.StorageGrantsInvariant
	if s.cfg.StorageGrantsRealm != "" {
		var grTmp store.StorageGrantsSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageGrantsRealm+".ExportGrantsJSON(0, 100)", &grTmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn storage_grants export: %v", err)
			degraded = append(degraded, "storage_grants")
		} else {
			storageGrantsSnap = &grTmp
		}
		var grInv store.InvariantResult
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageGrantsRealm+".CheckInvariantsJSON()", &grInv); err == nil {
			storageGrantsInv = &grInv
		} else {
			failInv := store.InvariantResult{OK: false, Error: "query_failed"}
			storageGrantsInv = &failInv
			degraded = append(degraded, "storage_grants_invariant")
		}
	}

	storageRegSnap := prev.StorageRegistry
	if s.cfg.StorageRegistryRealm != "" {
		var srTmp store.StorageRegistrySnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageRegistryRealm+".ExportStorageRegistryJSON()", &srTmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn storage_registry export: %v", err)
			degraded = append(degraded, "storage_registry")
		} else {
			storageRegSnap = &srTmp
		}
	}

	ttlShowcaseSnap := prev.TTLShowcase
	if s.cfg.TTLShowcaseRealm != "" {
		var scTmp store.TTLShowcaseSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.TTLShowcaseRealm+".ExportShowcaseJSON()", &scTmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn ttl_showcase export: %v", err)
			degraded = append(degraded, "ttl_showcase")
		} else {
			ttlShowcaseSnap = &scTmp
		}
	}

	ttlBoardSnap := prev.TTLBoard
	if s.cfg.TTLDemoRealm != "" {
		var bdTmp store.TTLBoardSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.TTLDemoRealm+".ExportBoardJSON()", &bdTmp); err != nil {
			s.cfg.Logger.Printf("indexer: warn ttl_demo export: %v", err)
			degraded = append(degraded, "ttl_demo")
		} else {
			ttlBoardSnap = &bdTmp
		}
	}

	snap := store.ProtocolSnapshot{
		ChainID:                st.ChainID,
		BlockHeight:            st.BlockHeight,
		BlockTime:              st.BlockTime,
		IndexedAt:              time.Now().UTC(),
		TotalTVLUSD8:           totalTVL,
		TotalBorrowUSD8:        totalBorrow,
		Markets:                mktsResp.Markets,
		Vault:                  vaultSnap,
		Registry:               regSnap,
		OracleAdapter:          oraSnap,
		SwapDesk:               swapDeskSnap,
		RouterActive:           routerActive,
		AstroLock:              lockSnap,
		StoragePool:            storagePoolSnap,
		StorageVault:           storageVaultSnap,
		StGnotAdapter:          stgnotSnap,
		StorageGrants:          storageGrantsSnap,
		StorageRegistry:        storageRegSnap,
		TTLShowcase:            ttlShowcaseSnap,
		TTLBoard:               ttlBoardSnap,
		PoR:                    porSnap,
		Prices:                 prices,
		CoreInvariant:          coreInv,
		VaultInvariant:         vaultInv,
		StoragePoolInvariant:   storagePoolInv,
		StorageVaultInvariant:  storageVaultInv,
		StGnotInvariant:        stgnotInv,
		StorageGrantsInvariant: storageGrantsInv,
		DegradedSubsystems:     degraded,
	}

	if err := s.cfg.Store.Save(snap); err != nil {
		s.pollsFail.Add(1)
		s.lastErr.Store(err.Error())
		return store.ProtocolSnapshot{}, err
	}
	s.pollsOK.Add(1)
	s.lastErr.Store("")
	return snap, nil
}

func (s *Service) Run(ctx context.Context) {
	if _, err := s.PollOnce(ctx); err != nil {
		s.cfg.Logger.Printf("indexer: initial poll error: %v", err)
	}
	t := time.NewTicker(s.cfg.PollInterval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			if _, err := s.PollOnce(ctx); err != nil {
				s.cfg.Logger.Printf("indexer: poll error: %v", err)
			}
		}
	}
}

func (s *Service) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		snap := s.cfg.Store.Snapshot()
		stale := !snap.IndexedAt.IsZero() && time.Since(snap.IndexedAt) > max(6*s.cfg.PollInterval, 3*time.Minute)
		critDegraded := hasCriticalDegraded(snap.DegradedSubsystems)
		healthy := !snap.IndexedAt.IsZero() && !(s.pollsOK.Load() == 0 && s.pollsFail.Load() > 0) && !stale && !critDegraded
		statusStr := "ok"
		code := http.StatusOK
		if !healthy {
			statusStr = "degraded"
			code = http.StatusServiceUnavailable
		}
		s.writeJSON(w, code, map[string]any{
			"status":              statusStr,
			"chain_id":            snap.ChainID,
			"block_height":        snap.BlockHeight,
			"indexed_at":          snap.IndexedAt,
			"polls_ok":            s.pollsOK.Load(),
			"polls_fail":          s.pollsFail.Load(),
			"degraded_subsystems": snap.DegradedSubsystems,
			"last_error":          s.lastErr.Load(),
		})
	})
	mux.HandleFunc("/v1/overview", func(w http.ResponseWriter, r *http.Request) {
		s.writeJSON(w, http.StatusOK, s.cfg.Store.Snapshot())
	})
	mux.HandleFunc("/v1/markets", func(w http.ResponseWriter, r *http.Request) {
		snap := s.cfg.Store.Snapshot()
		s.writeJSON(w, http.StatusOK, map[string]any{
			"chain_id":     snap.ChainID,
			"block_height": snap.BlockHeight,
			"markets":      snap.Markets,
		})
	})
	mux.HandleFunc("/v1/markets/", func(w http.ResponseWriter, r *http.Request) {
		id := strings.TrimPrefix(r.URL.Path, "/v1/markets/")
		if !marketIDRe.MatchString(id) {
			s.writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid market id"})
			return
		}
		snap := s.cfg.Store.Snapshot()
		for _, m := range snap.Markets {
			if m.MarketID == id {
				s.writeJSON(w, http.StatusOK, m)
				return
			}
		}
		s.writeJSON(w, http.StatusNotFound, map[string]string{"error": "market not found"})
	})
	mux.HandleFunc("/v1/vault", func(w http.ResponseWriter, r *http.Request) {
		s.writeJSON(w, http.StatusOK, s.cfg.Store.Snapshot().Vault)
	})
	mux.HandleFunc("/v1/registry", func(w http.ResponseWriter, r *http.Request) {
		s.writeJSON(w, http.StatusOK, s.cfg.Store.Snapshot().Registry)
	})
	mux.HandleFunc("/v1/oracle", func(w http.ResponseWriter, r *http.Request) {
		snap := s.cfg.Store.Snapshot()
		s.writeJSON(w, http.StatusOK, map[string]any{
			"adapter": snap.OracleAdapter,
			"prices":  snap.Prices,
		})
	})
	mux.HandleFunc("/v1/por", func(w http.ResponseWriter, r *http.Request) {
		s.writeJSON(w, http.StatusOK, s.cfg.Store.Snapshot().PoR)
	})
	mux.HandleFunc("/v1/storage-pool", func(w http.ResponseWriter, r *http.Request) {
		snap := s.cfg.Store.Snapshot()
		s.writeJSON(w, http.StatusOK, map[string]any{
			"chain_id":               snap.ChainID,
			"block_height":           snap.BlockHeight,
			"storage_pool":           snap.StoragePool,
			"ttl_board":              snap.TTLBoard,
			"storage_pool_invariant": snap.StoragePoolInvariant,
		})
	})
	mux.HandleFunc("/v1/storage", func(w http.ResponseWriter, r *http.Request) {
		snap := s.cfg.Store.Snapshot()
		s.writeJSON(w, http.StatusOK, map[string]any{
			"chain_id":                 snap.ChainID,
			"block_height":             snap.BlockHeight,
			"storage_pool":             snap.StoragePool,
			"storage_vault":            snap.StorageVault,
			"stgnot_adapter":           snap.StGnotAdapter,
			"storage_grants":           snap.StorageGrants,
			"storage_registry":         snap.StorageRegistry,
			"ttl_showcase":             snap.TTLShowcase,
			"ttl_board":                snap.TTLBoard,
			"storage_pool_invariant":   snap.StoragePoolInvariant,
			"storage_vault_invariant":  snap.StorageVaultInvariant,
			"stgnot_invariant":         snap.StGnotInvariant,
			"storage_grants_invariant": snap.StorageGrantsInvariant,
		})
	})
	mux.HandleFunc("/v1/position", func(w http.ResponseWriter, r *http.Request) {
		mkt := strings.TrimSpace(r.URL.Query().Get("market"))
		usr := strings.TrimSpace(r.URL.Query().Get("user"))
		if !marketIDRe.MatchString(mkt) || !gnoAddrRe.MatchString(usr) {
			s.writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid market or user parameter"})
			return
		}
		snap := s.cfg.Store.Snapshot()
		knownMkt := false
		for _, m := range snap.Markets {
			if m.MarketID == mkt {
				knownMkt = true
				break
			}
		}
		if !knownMkt {
			s.writeJSON(w, http.StatusNotFound, map[string]string{"error": "market not found"})
			return
		}
		cacheKey := mkt + "|" + usr
		s.posMu.Lock()
		if entry, ok := s.posCache[cacheKey]; ok && time.Since(entry.at) < 5*time.Second {
			s.posMu.Unlock()
			s.writeJSON(w, http.StatusOK, entry.data)
			return
		}
		s.posMu.Unlock()

		select {
		case s.posSem <- struct{}{}:
			defer func() { <-s.posSem }()
		default:
			s.writeJSON(w, http.StatusTooManyRequests, map[string]string{"error": "position query busy, retry"})
			return
		}

		var pos store.UserPositionSnapshot
		expr := fmt.Sprintf(`%s.ExportPositionJSON(%q, %q)`, s.cfg.CoreRealm, mkt, usr)
		if err := s.cfg.GnoClient.QEvalJSON(r.Context(), expr, &pos); err != nil {
			s.cfg.Logger.Printf("indexer: position query (%s, %s) error: %v", mkt, usr, err)
			s.writeJSON(w, http.StatusBadGateway, map[string]string{"error": "upstream query unavailable"})
			return
		}
		s.posMu.Lock()
		if len(s.posCache) >= 512 {
			oldestKey := ""
			var oldestTime time.Time
			for k, v := range s.posCache {
				if oldestKey == "" || v.at.Before(oldestTime) {
					oldestKey = k
					oldestTime = v.at
				}
			}
			if oldestKey != "" {
				delete(s.posCache, oldestKey)
			}
		}
		s.posCache[cacheKey] = cachedPos{data: pos, at: time.Now()}
		s.posMu.Unlock()
		s.writeJSON(w, http.StatusOK, pos)
	})
	mux.HandleFunc("/metrics", func(w http.ResponseWriter, r *http.Request) {
		snap := s.cfg.Store.Snapshot()
		w.Header().Set("Content-Type", "text/plain; version=0.0.4")
		fmt.Fprintf(w, "astrolend_indexer_block_height %d\n", snap.BlockHeight)
		fmt.Fprintf(w, "astrolend_indexer_polls_ok %d\n", s.pollsOK.Load())
		fmt.Fprintf(w, "astrolend_indexer_polls_fail %d\n", s.pollsFail.Load())
		fmt.Fprintf(w, "astrolend_indexer_markets %d\n", len(snap.Markets))
		fmt.Fprintf(w, "astrolend_indexer_tvl_usd8 %d\n", snap.TotalTVLUSD8)
		fmt.Fprintf(w, "astrolend_indexer_borrow_usd8 %d\n", snap.TotalBorrowUSD8)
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

func (s *Service) writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func computeUtilBps(supply, borrow uint64) uint64 {
	if supply == 0 || borrow == 0 {
		return 0
	}
	if borrow >= supply {
		return bpsScale
	}
	n := new(big.Int).Mul(new(big.Int).SetUint64(borrow), new(big.Int).SetUint64(bpsScale))
	return n.Div(n, new(big.Int).SetUint64(supply)).Uint64()
}

func computeAprBps(ratePerSecWad uint64) uint64 {
	if ratePerSecWad == 0 {
		return 0
	}
	n := new(big.Int).Mul(new(big.Int).SetUint64(ratePerSecWad), new(big.Int).SetUint64(secPerYear*bpsScale))
	return n.Div(n, new(big.Int).SetUint64(wad)).Uint64()
}

func computeSupplyAprBps(borrowAprBps, utilBps, feeBps uint64) uint64 {
	if feeBps >= bpsScale {
		return 0
	}
	num := new(big.Int).SetUint64(borrowAprBps)
	num.Mul(num, new(big.Int).SetUint64(utilBps))
	num.Mul(num, new(big.Int).SetUint64(bpsScale-feeBps))
	den := new(big.Int).SetUint64(bpsScale * bpsScale)
	return num.Div(num, den).Uint64()
}

func assetsToUSD8(assets uint64, dec uint8, priceUSD8 uint64) uint64 {
	if assets == 0 || priceUSD8 == 0 {
		return 0
	}
	pow := new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(dec)), nil)
	n := new(big.Int).Mul(new(big.Int).SetUint64(assets), new(big.Int).SetUint64(priceUSD8))
	q := n.Div(n, pow)
	if !q.IsUint64() {
		return ^uint64(0)
	}
	return q.Uint64()
}

func computeVaultApyBps(v store.VaultSnapshot, supplyApyByMkt map[string]uint64) uint64 {
	if v.TotalAssets == 0 {
		return 0
	}
	weightedSum := new(big.Int)
	for _, a := range v.Allocations {
		if a.AllocatedAssets == 0 {
			continue
		}
		apy := supplyApyByMkt[a.MarketID]
		term := new(big.Int).Mul(new(big.Int).SetUint64(a.AllocatedAssets), new(big.Int).SetUint64(apy))
		weightedSum.Add(weightedSum, term)
	}
	gross := weightedSum.Div(weightedSum, new(big.Int).SetUint64(v.TotalAssets)).Uint64()
	afterPerf := (gross * (bpsScale - v.PerfFeeBps)) / bpsScale
	if afterPerf > v.MgmtFeeBps {
		return afterPerf - v.MgmtFeeBps
	}
	return 0
}

func (s *Service) fetchStorageLeasesFrom(ctx context.Context, realmPath string) ([]store.StorageLeaseSummary, error) {
	if realmPath == "" {
		return nil, nil
	}
	var all []store.StorageLeaseSummary
	for offset := 0; ; {
		var page store.PaginatedLeasesResponse
		if err := s.cfg.GnoClient.QEvalJSON(ctx, fmt.Sprintf("%s.ExportLeasesJSON(%d, 50)", realmPath, offset), &page); err != nil {
			return all, err
		}
		all = append(all, page.Leases...)
		if len(page.Leases) == 0 || len(all) >= page.Total {
			break
		}
		offset += len(page.Leases)
	}
	return all, nil
}

func hasCriticalDegraded(degraded []string) bool {
	for _, d := range degraded {
		switch d {
		case "core_invariant", "vault", "vault_invariant", "oracle_adapter", "por":
			return true
		}
	}
	return false
}
