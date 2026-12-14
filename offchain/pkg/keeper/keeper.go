// Package keeper runs periodic interest/vault-fee accrual and monitors isolated
// borrow positions for liquidatable accounts (HF < 1.0) using exact integer math.
// DryRun defaults to true to prevent unintended live broadcasts until armed.
package keeper

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math/big"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/AstroTeam/AstroLend/offchain/pkg/gno"
	"github.com/AstroTeam/AstroLend/offchain/pkg/oracle"
	"github.com/AstroTeam/AstroLend/offchain/pkg/store"
)

const (
	wad           uint64 = 1_000_000_000_000_000_000
	virtualAssets uint64 = 1
	virtualShares uint64 = 1_000_000
	bpsScale      uint64 = 10_000

	GasAccrueInterest uint64 = 45_000_000
	GasLiquidate      uint64 = 140_000_000
)

type Config struct {
	GnoClient          *gno.Client
	OracleClient       *oracle.Client
	Broadcaster        *gno.Broadcaster
	CoreRealm          string
	VaultRealm         string
	OracleAdapterRealm string
	ReceiverAddress    string
	TickInterval       time.Duration
	AccrueInterval     time.Duration
	VaultFeeInterval   time.Duration
	BaseBackoff        time.Duration
	MaxBackoff         time.Duration
	DryRun             bool
	Logger             *log.Logger
}

type failState struct {
	failures  int
	nextRetry time.Time
}

type TickReport struct {
	Timestamp     time.Time `json:"timestamp"`
	MarketsScanned int      `json:"markets_scanned"`
	AccrualsSent  int       `json:"accruals_sent"`
	Liquidations  int       `json:"liquidations"`
	DryRun        bool      `json:"dry_run"`
	LastError     string    `json:"last_error,omitempty"`
}

type Service struct {
	cfg Config

	mu           sync.Mutex
	lastVaultFee time.Time
	backoff      map[string]failState
	lastReport   TickReport

	ticksOK      atomic.Uint64
	ticksFail    atomic.Uint64
	accrualsOK   atomic.Uint64
	liqsOK       atomic.Uint64
	liqsFail     atomic.Uint64
}

func New(cfg Config) (*Service, error) {
	if cfg.GnoClient == nil {
		return nil, fmt.Errorf("keeper: GnoClient is required")
	}
	if cfg.CoreRealm == "" {
		return nil, fmt.Errorf("keeper: CoreRealm is required")
	}
	if cfg.TickInterval <= 0 {
		cfg.TickInterval = 12 * time.Second
	}
	if cfg.AccrueInterval <= 0 {
		cfg.AccrueInterval = 1 * time.Hour
	}
	if cfg.VaultFeeInterval <= 0 {
		cfg.VaultFeeInterval = 6 * time.Hour
	}
	if cfg.BaseBackoff <= 0 {
		cfg.BaseBackoff = 30 * time.Second
	}
	if cfg.MaxBackoff <= 0 {
		cfg.MaxBackoff = 10 * time.Minute
	}
	if cfg.Logger == nil {
		cfg.Logger = log.Default()
	}
	return &Service{
		cfg:     cfg,
		backoff: make(map[string]failState),
	}, nil
}

func (s *Service) TickOnce(ctx context.Context, now time.Time) (TickReport, error) {
	rep := TickReport{Timestamp: now.UTC(), DryRun: s.cfg.DryRun}

	var mktsResp store.MarketsResponse
	if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.CoreRealm+".ExportMarketsJSON()", &mktsResp); err != nil {
		s.ticksFail.Add(1)
		rep.LastError = err.Error()
		s.setReport(rep)
		return rep, err
	}
	rep.MarketsScanned = len(mktsResp.Markets)

	var oraSnap store.OracleAdapterSnapshot
	if s.cfg.OracleAdapterRealm != "" {
		_ = s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.OracleAdapterRealm+".ExportOracleAdapterJSON()", &oraSnap)
	}
	fixedFeeds := make(map[string]uint64, len(oraSnap.Feeds))
	for _, f := range oraSnap.Feeds {
		if f.FixedUSD8 > 0 {
			fixedFeeds[strings.ToUpper(f.FeedID)] = f.FixedUSD8
		}
	}

	var prices map[string]oracle.PriceBundle
	if s.cfg.OracleClient != nil {
		if p, err := s.cfg.OracleClient.FetchAllPrices(ctx); err == nil {
			prices = p
		}
	}

	// 1. Periodic interest accrual on borrowed markets
	for _, m := range mktsResp.Markets {
		if m.TotalBorrowAssets > 0 && now.Unix()-m.LastUpdate >= int64(s.cfg.AccrueInterval/time.Second) {
			if err := s.execCall(ctx, s.cfg.CoreRealm, "AccrueInterest", []string{m.MarketID}, GasAccrueInterest); err != nil {
				s.cfg.Logger.Printf("keeper: AccrueInterest(%s) error: %v", m.MarketID, err)
			} else {
				rep.AccrualsSent++
				s.accrualsOK.Add(1)
			}
		}

		// 2. Borrower HF scan & liquidation
		if m.TotalBorrowShares == 0 || m.LiquidationPaused {
			continue
		}
		collPrice, collObs, okC := resolveFeed(m.CollFeedID, fixedFeeds, prices)
		loanPrice, loanObs, okL := resolveFeed(m.LoanFeedID, fixedFeeds, prices)
		if !okC || !okL || collPrice == 0 || loanPrice == 0 {
			continue
		}

		var posResp store.BorrowPositionsResponse
		if err := s.cfg.GnoClient.QEvalJSON(ctx, fmt.Sprintf(`%s.ExportBorrowPositionsJSON(%q, 0, 100)`, s.cfg.CoreRealm, m.MarketID), &posResp); err != nil {
			continue
		}
		for _, pos := range posResp.Positions {
			if pos.BorrowShares == 0 {
				continue
			}
			hfWad, ok := HealthFactorWad(
				pos.Collateral, collPrice, loanPrice,
				m.CollDecimals, m.LoanDecimals, m.LLTVBps,
				m.TotalBorrowAssets, m.TotalBorrowShares, pos.BorrowShares,
			)
			if !ok || hfWad >= wad {
				continue
			}
			key := m.MarketID + ":" + pos.User
			if !s.shouldAttempt(key, now) {
				continue
			}

			packedObs := buildPackedObs(collObs, loanObs)
			repayShares := strconv.FormatUint(pos.BorrowShares, 10)
			if err := s.execCall(ctx, s.cfg.CoreRealm, "Liquidate", []string{
				m.MarketID, pos.User, "0", repayShares, s.cfg.ReceiverAddress, packedObs,
			}, GasLiquidate); err != nil {
				s.recordFailure(key, now)
				s.liqsFail.Add(1)
				s.cfg.Logger.Printf("keeper: Liquidate(%s, %s) failed: %v", m.MarketID, pos.User, err)
			} else {
				s.clearFailure(key)
				rep.Liquidations++
				s.liqsOK.Add(1)
			}
		}
	}

	// 3. Periodic Vault fee accrual
	if s.cfg.VaultRealm != "" && s.shouldAccrueVaultFee(now) {
		if err := s.execCall(ctx, s.cfg.VaultRealm, "AccrueFees", nil, GasAccrueInterest); err == nil {
			s.markVaultFee(now)
			rep.AccrualsSent++
			s.accrualsOK.Add(1)
		}
	}

	s.ticksOK.Add(1)
	s.setReport(rep)
	return rep, nil
}

func (s *Service) execCall(ctx context.Context, pkg, fn string, args []string, gas uint64) error {
	if s.cfg.DryRun || s.cfg.Broadcaster == nil {
		s.cfg.Logger.Printf("keeper [dry-run]: %s.%s(%v) gas=%d", pkg, fn, args, gas)
		return nil
	}
	_, err := s.cfg.Broadcaster.CallWithGas(ctx, pkg, fn, args, "", gas)
	return err
}

func (s *Service) shouldAccrueVaultFee(now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.lastVaultFee.IsZero() || now.Sub(s.lastVaultFee) >= s.cfg.VaultFeeInterval
}

func (s *Service) markVaultFee(now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastVaultFee = now
}

func (s *Service) shouldAttempt(key string, now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	st, ok := s.backoff[key]
	if !ok {
		return true
	}
	return !now.Before(st.nextRetry)
}

func (s *Service) recordFailure(key string, now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	st := s.backoff[key]
	st.failures++
	delay := s.cfg.BaseBackoff << min(st.failures-1, 6)
	if delay > s.cfg.MaxBackoff {
		delay = s.cfg.MaxBackoff
	}
	st.nextRetry = now.Add(delay)
	s.backoff[key] = st
}

func (s *Service) clearFailure(key string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	delete(s.backoff, key)
}

func (s *Service) setReport(rep TickReport) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastReport = rep
}

func (s *Service) Run(ctx context.Context) {
	if _, err := s.TickOnce(ctx, time.Now()); err != nil {
		s.cfg.Logger.Printf("keeper: initial tick error: %v", err)
	}
	t := time.NewTicker(s.cfg.TickInterval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-t.C:
			if _, err := s.TickOnce(ctx, now); err != nil {
				s.cfg.Logger.Printf("keeper: tick error: %v", err)
			}
		}
	}
}

func (s *Service) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		rep := s.lastReport
		s.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":      "ok",
			"dry_run":     s.cfg.DryRun,
			"last_tick":   rep,
			"ticks_ok":    s.ticksOK.Load(),
			"ticks_fail":  s.ticksFail.Load(),
			"accruals_ok": s.accrualsOK.Load(),
			"liqs_ok":     s.liqsOK.Load(),
			"liqs_fail":   s.liqsFail.Load(),
		})
	})
	mux.HandleFunc("/status", func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		rep := s.lastReport
		s.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(rep)
	})
	mux.HandleFunc("/metrics", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; version=0.0.4")
		fmt.Fprintf(w, "astrolend_keeper_ticks_ok %d\n", s.ticksOK.Load())
		fmt.Fprintf(w, "astrolend_keeper_ticks_fail %d\n", s.ticksFail.Load())
		fmt.Fprintf(w, "astrolend_keeper_accruals_ok %d\n", s.accrualsOK.Load())
		fmt.Fprintf(w, "astrolend_keeper_liquidations_ok %d\n", s.liqsOK.Load())
		fmt.Fprintf(w, "astrolend_keeper_liquidations_fail %d\n", s.liqsFail.Load())
	})
	return mux
}

func resolveFeed(feedID string, fixed map[string]uint64, prices map[string]oracle.PriceBundle) (uint64, string, bool) {
	k := strings.ToUpper(strings.TrimSpace(feedID))
	if f, ok := fixed[k]; ok && f > 0 {
		return f, "", true
	}
	if b, ok := prices[k]; ok && b.MedianPrice > 0 {
		return b.MedianPrice, b.PackedObservations, true
	}
	return 0, "", false
}

func buildPackedObs(collObs, loanObs string) string {
	if loanObs == "" {
		return collObs
	}
	return collObs + "||" + loanObs
}

// ---------------- Exact 128-bit parity Health Factor Math ----------------

func mulDivDown(a, b, den *big.Int) *big.Int {
	num := new(big.Int).Mul(a, b)
	return num.Div(num, den)
}

func mulDivUp(a, b, den *big.Int) *big.Int {
	num := new(big.Int).Mul(a, b)
	num.Add(num, new(big.Int).Sub(den, big.NewInt(1)))
	return num.Div(num, den)
}

func pow10Big(exp uint8) *big.Int {
	r := big.NewInt(1)
	ten := big.NewInt(10)
	for i := uint8(0); i < exp; i++ {
		r.Mul(r, ten)
	}
	return r
}

// HealthFactorWad mirrors gno/p/astrolend/math.HealthFactorWad with exact rounding.
func HealthFactorWad(
	collAmount, collUSD8, loanUSD8 uint64,
	collDec, loanDec uint8,
	lltvBps, totalBorrowAssets, totalBorrowShares, userBorrowShares uint64,
) (uint64, bool) {
	if userBorrowShares == 0 {
		return ^uint64(0), true
	}
	if collUSD8 == 0 || loanUSD8 == 0 {
		return 0, false
	}

	cAmt := new(big.Int).SetUint64(collAmount)
	cUsd := new(big.Int).SetUint64(collUSD8)
	lUsd := new(big.Int).SetUint64(loanUSD8)

	var collVal *big.Int
	switch {
	case loanDec == collDec:
		collVal = mulDivDown(cAmt, cUsd, lUsd)
	case loanDec > collDec:
		scale := pow10Big(loanDec - collDec)
		num := new(big.Int).Mul(cAmt, cUsd)
		num.Mul(num, scale)
		collVal = num.Div(num, lUsd)
	default:
		scale := pow10Big(collDec - loanDec)
		q1 := mulDivDown(cAmt, cUsd, lUsd)
		collVal = q1.Div(q1, scale)
	}

	maxBorrow := mulDivDown(collVal, new(big.Int).SetUint64(lltvBps), big.NewInt(int64(bpsScale)))

	curBorrow := mulDivUp(
		new(big.Int).SetUint64(userBorrowShares),
		new(big.Int).SetUint64(totalBorrowAssets+virtualAssets),
		new(big.Int).SetUint64(totalBorrowShares+virtualShares),
	)
	if curBorrow.Sign() == 0 {
		return ^uint64(0), true
	}
	hf := mulDivDown(maxBorrow, new(big.Int).SetUint64(wad), curBorrow)
	if !hf.IsUint64() {
		return ^uint64(0), true
	}
	return hf.Uint64(), true
}
