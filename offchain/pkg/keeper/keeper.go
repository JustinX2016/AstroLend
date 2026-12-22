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
	"sort"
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
	virtualShares uint64 = 1_000
	bpsScale      uint64 = 10_000

	GasOraclePush     uint64 = 55_000_000
	GasAccrueInterest uint64 = 45_000_000
	GasLiquidateLease uint64 = 150_000_000
	GasHarvestRepay   uint64 = 180_000_000
	GasSweepTTL       uint64 = 220_000_000
	GasLiquidate      uint64 = 300_000_000
)

type Config struct {
	GnoClient            *gno.Client
	OracleClient         *oracle.Client
	Broadcaster          *gno.Broadcaster
	CoreRealm            string
	VaultRealm           string
	OracleAdapterRealm   string
	OracleVersion        string // "v2" (default) or "v3"
	OracleV2Realm        string
	OracleV3Realm        string
	AdpPerpLpRealm       string
	AdpAstroLockRealm    string
	StoragePoolRealm     string
	StorageVaultRealm    string
	AdpStgnotRealm       string
	TTLShowcaseRealm     string
	TTLDemoRealm         string
	ReceiverAddress      string
	SignerAddress        string
	TickInterval         time.Duration
	AccrueInterval       time.Duration
	VaultFeeInterval     time.Duration
	HarvestInterval      time.Duration
	SweepCooldown        time.Duration
	MinSweepBountyAusd   uint64
	MinStGnotHarvestAusd uint64
	MaxTxPerTick         int
	BaseBackoff          time.Duration
	MaxBackoff           time.Duration
	DryRun               bool
	Logger               *log.Logger
}

type failState struct {
	failures  int
	nextRetry time.Time
}

type TickReport struct {
	Timestamp      time.Time `json:"timestamp"`
	MarketsScanned int       `json:"markets_scanned"`
	AccrualsSent   int       `json:"accruals_sent"`
	HarvestsSent   int       `json:"harvests_sent"`
	SweepsSent     int       `json:"sweeps_sent"`
	Liquidations   int       `json:"liquidations"`
	DryRun         bool      `json:"dry_run"`
	LastError      string    `json:"last_error,omitempty"`
}

type Service struct {
	cfg Config

	mu                  sync.Mutex
	lastVaultFee        time.Time
	lastHarvest         time.Time
	harvestCursor       int
	lastAccrual         map[string]time.Time
	lastSweep           map[uint64]time.Time
	lastOraclePush      map[string]time.Time
	backoff             map[string]failState
	lastReport          TickReport
	lastSuccessAt       time.Time
	consecutiveFailures int
	cachedOraSnap       store.OracleAdapterSnapshot
	cachedPrices        map[string]oracle.PriceBundle

	ticksOK    atomic.Uint64
	ticksFail  atomic.Uint64
	accrualsOK atomic.Uint64
	harvestsOK atomic.Uint64
	sweepsOK   atomic.Uint64
	liqsOK     atomic.Uint64
	liqsFail   atomic.Uint64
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
	if cfg.HarvestInterval <= 0 {
		cfg.HarvestInterval = 30 * time.Minute
	}
	if cfg.SweepCooldown <= 0 {
		cfg.SweepCooldown = 90 * time.Second
	}
	if cfg.MinSweepBountyAusd == 0 {
		cfg.MinSweepBountyAusd = 100_000 // $0.10 min sweep profitability floor
	}
	if cfg.MinStGnotHarvestAusd == 0 {
		cfg.MinStGnotHarvestAusd = 500_000 // $0.50 min stGNOT collateral harvest floor
	}
	if cfg.MaxTxPerTick <= 0 {
		cfg.MaxTxPerTick = 6
	}
	if cfg.BaseBackoff <= 0 {
		cfg.BaseBackoff = 30 * time.Second
	}
	if cfg.MaxBackoff <= 0 {
		cfg.MaxBackoff = 15 * time.Minute
	}
	if cfg.Logger == nil {
		cfg.Logger = log.Default()
	}
	return &Service{
		cfg:            cfg,
		lastAccrual:    make(map[string]time.Time),
		lastSweep:      make(map[uint64]time.Time),
		lastOraclePush: make(map[string]time.Time),
		backoff:        make(map[string]failState),
	}, nil
}

func (s *Service) TickOnce(ctx context.Context, now time.Time) (TickReport, error) {
	rep := TickReport{Timestamp: now.UTC(), DryRun: s.cfg.DryRun}

	var mktsResp store.MarketsResponse
	if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.CoreRealm+".ExportMarketsJSON()", &mktsResp); err != nil {
		s.ticksFail.Add(1)
		rep.LastError = err.Error()
		s.setFailureReport(rep)
		return rep, err
	}
	rep.MarketsScanned = len(mktsResp.Markets)

	var oraSnap store.OracleAdapterSnapshot
	if s.cfg.OracleAdapterRealm != "" {
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.OracleAdapterRealm+".ExportOracleAdapterJSON()", &oraSnap); err != nil {
			s.cfg.Logger.Printf("keeper: warn oracle_adapter export: %v", err)
			s.mu.Lock()
			oraSnap = s.cachedOraSnap
			s.mu.Unlock()
		} else {
			s.mu.Lock()
			s.cachedOraSnap = oraSnap
			s.mu.Unlock()
		}
	}
	fixedFeeds := make(map[string]uint64, len(oraSnap.Feeds))
	fixedGuards := make(map[string]string, len(oraSnap.Feeds))
	for _, f := range oraSnap.Feeds {
		fid := strings.ToUpper(f.FeedID)
		if f.FixedUSD8 > 0 {
			eff := f.FixedUSD8
			if f.MinDepegGuard8 > 0 && f.MinDepegGuard8 < eff {
				eff = f.MinDepegGuard8
			}
			fixedFeeds[fid] = eff
			if f.DepegGuardFeedID != "" {
				fixedGuards[fid] = strings.ToUpper(f.DepegGuardFeedID)
			}
		}
	}

	var prices map[string]oracle.PriceBundle
	if s.cfg.OracleClient != nil {
		if p, err := s.cfg.OracleClient.FetchAllPrices(ctx); err == nil {
			prices = p
			s.mu.Lock()
			s.cachedPrices = p
			s.mu.Unlock()
		} else {
			s.cfg.Logger.Printf("keeper: warn oracle fetch: %v", err)
			s.mu.Lock()
			prices = s.cachedPrices
			s.mu.Unlock()
		}
	}

	usePerpAdapter := s.cfg.AdpPerpLpRealm != ""
	perpNav := make(map[string]uint64, 2)
	if usePerpAdapter {
		var perpSnap store.PerpAdapterSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpPerpLpRealm+".ExportPerpAdapterJSON()", &perpSnap); err == nil {
			if perpSnap.SalpValid && perpSnap.SalpNavUSD8 > 0 {
				perpNav["SALP/USD"] = perpSnap.SalpNavUSD8
			}
			if perpSnap.AlpValid && perpSnap.AlpNavUSD8 > 0 {
				perpNav["ALP/USD"] = perpSnap.AlpNavUSD8
			}
		} else {
			s.cfg.Logger.Printf("keeper: warn adp_perp_lp export: %v", err)
		}
	}
	var lockSnap store.AstroLockAdapterSnapshot
	if s.cfg.AdpAstroLockRealm != "" {
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpAstroLockRealm+".ExportAstroLockAdapterJSON()", &lockSnap); err == nil {
			if lockSnap.AllpValid && lockSnap.AllpNavUSD8 > 0 {
				perpNav["ALLP/USD"] = lockSnap.AllpNavUSD8
			}
		} else {
			s.cfg.Logger.Printf("keeper: warn adp_astrolock export: %v", err)
		}
	}
	var stgnotSnap store.StGnotAdapterSnapshot
	if s.cfg.AdpStgnotRealm != "" {
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.AdpStgnotRealm+".ExportStGnotAdapterJSON()", &stgnotSnap); err == nil {
			if stgnotSnap.DiscountedNavUSD8 > 0 {
				perpNav["STGNOT/USD"] = stgnotSnap.DiscountedNavUSD8
			}
		} else {
			s.cfg.Logger.Printf("keeper: warn adp_stgnot export: %v", err)
		}
	}

	coreAddr := gno.DerivePkgAddress(s.cfg.CoreRealm)
	boundDebtors := make(map[string]bool)
	type stGnotDebtor struct {
		marketID string
		user     string
	}
	var stGnotDebtors []stGnotDebtor
	txSent := 0

	// 0. Auto-push stale on-chain oracle feeds when Pull API has fresh quorum bundles
	if s.cfg.OracleVersion == "v3" && s.cfg.OracleV3Realm != "" && s.cfg.OracleClient != nil {
		anyStale := false
		for _, f := range oraSnap.Feeds {
			if f.FixedUSD8 == 0 && f.IsSafeMode {
				anyStale = true
				break
			}
		}
		if anyStale && txSent < s.cfg.MaxTxPerTick && s.shouldPushOracle("v3_batch", now) && s.shouldAttempt("orapush:v3_batch", now) {
			if batch, err := s.cfg.OracleClient.FetchV3Batch(ctx); err == nil && batch.BatchBase64 != "" {
				txSent++
				s.markOraclePushed("v3_batch", now)
				if err := s.execCall(ctx, s.cfg.OracleV3Realm, "UpdateBatchBase64", []string{batch.BatchBase64}, "", GasOraclePush); err != nil {
					s.recordFailure("orapush:v3_batch", now)
					s.cfg.Logger.Printf("keeper: oracle_v3 UpdateBatchBase64 error: %v", err)
				} else {
					s.clearFailure("orapush:v3_batch")
				}
			}
		}
	} else if s.cfg.OracleV2Realm != "" && len(prices) > 0 {
		for _, f := range oraSnap.Feeds {
			if txSent >= s.cfg.MaxTxPerTick {
				break
			}
			if f.FixedUSD8 > 0 || !f.IsSafeMode {
				continue
			}
			fid := strings.ToUpper(strings.TrimSpace(f.FeedID))
			b, okB := prices[fid]
			if !okB || !b.QuorumMet || strings.TrimSpace(b.PackedObservations) == "" {
				continue
			}
			oKey := "orapush:" + fid
			if !s.shouldPushOracle(fid, now) || !s.shouldAttempt(oKey, now) {
				continue
			}
			txSent++
			s.markOraclePushed(fid, now)
			if err := s.execCall(ctx, s.cfg.OracleV2Realm, "UpdatePricePacked", []string{f.FeedID, b.PackedObservations}, "", GasOraclePush); err != nil {
				s.recordFailure(oKey, now)
				s.cfg.Logger.Printf("keeper: UpdatePricePacked(%s) error: %v", f.FeedID, err)
			} else {
				s.clearFailure(oKey)
			}
		}
	}

	type liqCandidate struct {
		market      store.MarketSnapshot
		pos         store.BorrowPositionSnapshot
		collPrice   uint64
		loanPrice   uint64
		collObs     string
		loanObs     string
		projBorrow  uint64
		debtUSD8    uint64
		key         string
	}
	var liqQueue []liqCandidate

	// 1. Periodic interest accrual & full borrower scan
	for _, m := range mktsResp.Markets {
		accKey := "accrue:" + m.MarketID
		if m.TotalBorrowAssets > 0 && now.Unix()-m.LastUpdate >= int64(s.cfg.AccrueInterval/time.Second) &&
			s.shouldAccrueMarket(m.MarketID, now) && s.shouldAttempt(accKey, now) && txSent < s.cfg.MaxTxPerTick {
			txSent++
			if err := s.execCall(ctx, s.cfg.CoreRealm, "AccrueInterest", []string{m.MarketID}, "", GasAccrueInterest); err != nil {
				s.recordFailure(accKey, now)
				s.markMarketAccrued(m.MarketID, now)
				s.cfg.Logger.Printf("keeper: AccrueInterest(%s) error: %v", m.MarketID, err)
			} else {
				s.clearFailure(accKey)
				s.markMarketAccrued(m.MarketID, now)
				rep.AccrualsSent++
				s.accrualsOK.Add(1)
			}
		}

		// Collect borrower tracking & liquidatable positions across ALL pages (offset += 100)
		// Track debtors even if LiquidationPaused so Self-Repaying harvests keep running.
		if m.TotalBorrowShares == 0 {
			continue
		}
		collPrice, collObs, okC := resolveFeed(m.CollFeedID, fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
		loanPrice, loanObs, okL := resolveFeed(m.LoanFeedID, fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
		projBorrowAssets := projectBorrowAssets(m.TotalBorrowAssets, m.BorrowRatePerSecWad, m.LastUpdate, now.Unix())

		for offset := 0; ; {
			var posResp store.BorrowPositionsResponse
			if err := s.cfg.GnoClient.QEvalJSON(ctx, fmt.Sprintf(`%s.ExportBorrowPositionsJSON(%q, %d, 100)`, s.cfg.CoreRealm, m.MarketID, offset), &posResp); err != nil {
				s.cfg.Logger.Printf("keeper: warn ExportBorrowPositionsJSON(%s, %d): %v", m.MarketID, offset, err)
				break
			}
			for _, pos := range posResp.Positions {
				if pos.BorrowShares == 0 {
					continue
				}
				if lockSnap.BoundMarketID != "" && m.MarketID == lockSnap.BoundMarketID {
					boundDebtors[pos.User] = true
				}
				if m.CollAsset == "stgnot" && pos.Collateral > 0 {
					stGnotDebtors = append(stGnotDebtors, stGnotDebtor{marketID: m.MarketID, user: pos.User})
				}
				if m.LiquidationPaused || !okC || !okL || collPrice == 0 || loanPrice == 0 {
					continue
				}
				hfWad, ok := HealthFactorWad(
					pos.Collateral, collPrice, loanPrice,
					m.CollDecimals, m.LoanDecimals, m.LLTVBps,
					projBorrowAssets, m.TotalBorrowShares, pos.BorrowShares,
				)
				if !ok || hfWad >= wad {
					continue
				}
				key := m.MarketID + ":" + pos.User
				if !s.shouldAttempt(key, now) {
					continue
				}
				userDebt := toAssetsUpUint64(pos.BorrowShares, projBorrowAssets, m.TotalBorrowShares)
				debtValUSD8 := estimateDebtUSD8(userDebt, m.LoanDecimals, loanPrice)
				liqQueue = append(liqQueue, liqCandidate{
					market:     m,
					pos:        pos,
					collPrice:  collPrice,
					loanPrice:  loanPrice,
					collObs:    collObs,
					loanObs:    loanObs,
					projBorrow: projBorrowAssets,
					debtUSD8:   debtValUSD8,
					key:        key,
				})
			}
			if len(posResp.Positions) == 0 || offset+len(posResp.Positions) >= posResp.Total {
				break
			}
			offset += len(posResp.Positions)
		}
	}

	// 2. Sort liquidatable positions by descending USD debt size & execute within MaxTxPerTick budget
	sort.Slice(liqQueue, func(i, j int) bool {
		return liqQueue[i].debtUSD8 > liqQueue[j].debtUSD8
	})
	gnotGasUSD8, _, _ := resolveFeed("GNOT/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
	for _, cand := range liqQueue {
		if txSent >= s.cfg.MaxTxPerTick {
			break
		}
		m := cand.market
		pos := cand.pos
		userDebt := toAssetsUpUint64(pos.BorrowShares, cand.projBorrow, m.TotalBorrowShares)
		seizeQuote, okQ := quoteSeizeFromRepay(userDebt, cand.collPrice, cand.loanPrice, m.CollDecimals, m.LoanDecimals, m.LLTVBps)

		seizedArg := "0"
		repaySharesArg := strconv.FormatUint(pos.BorrowShares, 10)
		repayBudget := (userDebt*101)/100 + 10
		if pos.Collateral == 0 {
			// Mode B bad-debt write-off (0 collateral): skip ERC20/GNOT repay transfer budget and profitability gate
			repayBudget = 0
		} else if okQ && seizeQuote >= pos.Collateral {
			seizedArg = strconv.FormatUint(pos.Collateral, 10)
			repaySharesArg = "0"
			estRepay := quoteRepayFromSeize(pos.Collateral, cand.collPrice, cand.loanPrice, m.CollDecimals, m.LoanDecimals, m.LLTVBps)
			if estRepay > 0 {
				repayBudget = (estRepay*101)/100 + 10
			}
		}
		if pos.Collateral > 0 && gnotGasUSD8 > 0 {
			collValUSD8 := estimateDebtUSD8(pos.Collateral, m.CollDecimals, cand.collPrice)
			seizedUSD8 := collValUSD8
			if okQ && seizeQuote < pos.Collateral {
				seizedUSD8 = estimateDebtUSD8(seizeQuote, m.CollDecimals, cand.collPrice)
			}
			expectedProfitUSD8 := uint64(0)
			if seizedUSD8 > cand.debtUSD8 {
				expectedProfitUSD8 = seizedUSD8 - cand.debtUSD8
			} else if okQ && seizeQuote >= pos.Collateral {
				estRepay := quoteRepayFromSeize(pos.Collateral, cand.collPrice, cand.loanPrice, m.CollDecimals, m.LoanDecimals, m.LLTVBps)
				estRepayUSD8 := estimateDebtUSD8(estRepay, m.LoanDecimals, cand.loanPrice)
				if collValUSD8 > estRepayUSD8 {
					expectedProfitUSD8 = collValUSD8 - estRepayUSD8
				}
			}
			if !isProfitable(expectedProfitUSD8, GasLiquidate, gnotGasUSD8) {
				continue
			}
		}

		var approveErr error
		sendCoins := ""
		if repayBudget > 0 {
			if m.LoanKind == 1 && m.LoanTokenKey != "" {
				if tokRealm := realmPathFromTokenKey(m.LoanTokenKey); tokRealm != "" {
					approveErr = s.execCall(ctx, tokRealm, "Approve", []string{coreAddr, strconv.FormatUint(repayBudget, 10)}, "", GasAccrueInterest)
				}
			} else if m.LoanKind == 0 {
				sendCoins = fmt.Sprintf("%dugnot", repayBudget)
			}
		}
		if approveErr != nil {
			s.recordFailure(cand.key, now)
			s.liqsFail.Add(1)
			s.cfg.Logger.Printf("keeper: Approve(%s) for Liquidate(%s, %s) failed: %v", m.LoanTokenKey, m.MarketID, pos.User, approveErr)
			continue
		}

		txSent++
		packedObs := buildPackedObs(cand.collObs, cand.loanObs)
		if err := s.execCall(ctx, s.cfg.CoreRealm, "Liquidate", []string{
			m.MarketID, pos.User, seizedArg, repaySharesArg, s.cfg.ReceiverAddress, packedObs,
		}, sendCoins, GasLiquidate); err != nil {
			s.recordFailure(cand.key, now)
			s.liqsFail.Add(1)
			s.cfg.Logger.Printf("keeper: Liquidate(%s, %s) failed: %v", m.MarketID, pos.User, err)
		} else {
			s.clearFailure(cand.key)
			rep.Liquidations++
			s.liqsOK.Add(1)
		}
	}

	// 3. Periodic Vault fee accrual
	if s.cfg.VaultRealm != "" && s.shouldAccrueVaultFee(now) && s.shouldAttempt("vault:fees", now) && txSent < s.cfg.MaxTxPerTick {
		txSent++
		if err := s.execCall(ctx, s.cfg.VaultRealm, "AccrueFees", nil, "", GasAccrueInterest); err != nil {
			s.recordFailure("vault:fees", now)
			s.markVaultFee(now)
			s.cfg.Logger.Printf("keeper: AccrueFees error: %v", err)
		} else {
			s.clearFailure("vault:fees")
			s.markVaultFee(now)
			rep.AccrualsSent++
			s.accrualsOK.Add(1)
		}
	}

	// 4. Round-robin Self-Repaying LP fee sweep on pledged AstroLock NFTs
	if s.cfg.AdpAstroLockRealm != "" && lockSnap.BoundMarketID != "" && !lockSnap.Paused && len(lockSnap.Locks) > 0 && s.shouldHarvestLocks(now) {
		_, ethObs, _ := resolveFeed("ETH/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
		_, usdcObs, _ := resolveFeed("USDC/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
		harvestObs := buildPackedObs(ethObs, usdcObs)
		nLocks := len(lockSnap.Locks)
		startIdx := s.nextHarvestStart(nLocks)
		for step := 0; step < nLocks; step++ {
			if txSent >= s.cfg.MaxTxPerTick {
				break
			}
			lk := lockSnap.Locks[(startIdx+step)%nLocks]
			if !boundDebtors[lk.Depositor] {
				continue
			}
			hKey := fmt.Sprintf("harvest:%d", lk.LockID)
			if !s.shouldAttempt(hKey, now) {
				continue
			}
			txSent++
			if err := s.execCall(ctx, s.cfg.AdpAstroLockRealm, "HarvestAndRepay", []string{
				strconv.FormatUint(lk.LockID, 10), lockSnap.BoundMarketID, harvestObs,
			}, "", GasHarvestRepay); err != nil {
				s.recordFailure(hKey, now)
				s.cfg.Logger.Printf("keeper: HarvestAndRepay(lock=%d) error: %v", lk.LockID, err)
			} else {
				s.clearFailure(hKey)
				rep.HarvestsSent++
				s.harvestsOK.Add(1)
			}
		}
		s.markHarvest(now)
	}

	// 5. Permissionless TTL Expiring-State Sweeper & Lease Health monitor on Legacy Storage Pool (v2)
	if s.cfg.StoragePoolRealm != "" {
		var spSnap store.StoragePoolSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StoragePoolRealm+".ExportStoragePoolJSON()", &spSnap); err == nil && !spSnap.Paused {
			var boardSnap store.TTLBoardSnapshot
			if s.cfg.TTLDemoRealm != "" {
				_ = s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.TTLDemoRealm+".ExportBoardJSON()", &boardSnap)
			}
			leases := spSnap.Leases
			if paginated, errL := s.fetchStorageLeasesFrom(ctx, s.cfg.StoragePoolRealm); errL == nil && len(paginated) > 0 {
				leases = paginated
			}
			gnotPrice, gnotObs, hasGnot := resolveFeed("GNOT/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
			ausdPrice, ausdObs, hasAusd := resolveFeed("AUSD/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
			isV2Pool := strings.Contains(s.cfg.StoragePoolRealm, "storage_pool_v2")
			obsPair := buildPackedObs(gnotObs, ausdObs)
			for _, lease := range leases {
				if txSent >= s.cfg.MaxTxPerTick {
					break
				}
				if isV2Pool && s.handleLeaseHealth(ctx, s.cfg.StoragePoolRealm, lease, spSnap.LiqRatioBps, hasGnot, hasAusd, gnotPrice, ausdPrice, obsPair, now, &txSent, &rep) {
					continue
				}

				expCount := lease.ExpiredCount
				if expCount == 0 && boardSnap.BoundLeaseID == lease.LeaseID {
					expCount = boardSnap.ExpiredEntries
				}
				if !lease.Active || !lease.HasPrunable || expCount == 0 || lease.LeasedUgnot == 0 {
					continue
				}
				batch := min(expCount, 25)
				estBounty := batch * lease.BountyPerItemAusd
				if lease.MaxBountySweepAusd > 0 && estBounty > lease.MaxBountySweepAusd {
					estBounty = lease.MaxBountySweepAusd
				}
				if lease.BountyPerItemAusd == 0 || lease.MaxBountySweepAusd == 0 || estBounty < s.cfg.MinSweepBountyAusd {
					continue
				}
				if lease.AusdBalance > 0 && lease.AusdBalance < (estBounty*160)/100 {
					continue
				}
				if hasGnot && ausdPrice > 0 {
					estUSD8 := estimateDebtUSD8(estBounty, 6, ausdPrice)
					if !isProfitable(estUSD8, GasSweepTTL, gnotPrice) {
						continue
					}
				}
				key := fmt.Sprintf("sweep:%d", lease.LeaseID)
				if !s.shouldSweepLease(lease.LeaseID, now) || !s.shouldAttempt(key, now) {
					continue
				}
				minBounty := max(s.cfg.MinSweepBountyAusd, (estBounty*80)/100)
				sweepArgs := []string{strconv.FormatUint(lease.LeaseID, 10), "25"}
				if isV2Pool {
					if !hasGnot {
						continue
					}
					sweepArgs = append(sweepArgs, strconv.FormatUint(minBounty, 10), obsPair)
				}
				txSent++
				s.markLeaseSwept(lease.LeaseID, now)
				if err := s.execCall(ctx, s.cfg.StoragePoolRealm, "SweepLease", sweepArgs, "", GasSweepTTL); err != nil {
					s.recordFailure(key, now)
					s.cfg.Logger.Printf("keeper: SweepLease(%d) failed: %v", lease.LeaseID, err)
				} else {
					s.clearFailure(key)
					rep.SweepsSent++
					s.sweepsOK.Add(1)
				}
			}
		}
	}

	// 6. Modular Storage Vault (storage_vault_v1): Rent Accrual, Health Monitoring & Dutch-Auction Sweeper
	if s.cfg.StorageVaultRealm != "" {
		var svSnap store.StoragePoolSnapshot
		if err := s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.StorageVaultRealm+".ExportStoragePoolJSON()", &svSnap); err == nil && !svSnap.Paused {
			var showSnap store.TTLShowcaseSnapshot
			if s.cfg.TTLShowcaseRealm != "" {
				_ = s.cfg.GnoClient.QEvalJSON(ctx, s.cfg.TTLShowcaseRealm+".ExportShowcaseJSON()", &showSnap)
			}
			leases := svSnap.Leases
			if paginated, errL := s.fetchStorageLeasesFrom(ctx, s.cfg.StorageVaultRealm); errL == nil && len(paginated) > 0 {
				leases = paginated
			}
			gnotPrice, gnotObs, hasGnot := resolveFeed("GNOT/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
			ausdPrice, ausdObs, hasAusd := resolveFeed("AUSD/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
			obsPair := buildPackedObs(gnotObs, ausdObs)
			for _, lease := range leases {
				if txSent >= s.cfg.MaxTxPerTick {
					break
				}
				if s.handleLeaseHealth(ctx, s.cfg.StorageVaultRealm, lease, svSnap.LiqRatioBps, hasGnot, hasAusd, gnotPrice, ausdPrice, obsPair, now, &txSent, &rep) {
					continue
				}
				if !lease.Active || lease.LeasedUgnot == 0 {
					continue
				}
				// Periodic lease rent accrual
				accKey := fmt.Sprintf("sv_accrue:%d", lease.LeaseID)
				if hasGnot && now.Unix()-lease.LastRentAccrual >= int64(s.cfg.AccrueInterval/time.Second) && s.shouldAttempt(accKey, now) && txSent < s.cfg.MaxTxPerTick {
					txSent++
					if err := s.execCall(ctx, s.cfg.StorageVaultRealm, "AccrueLeaseRent", []string{
						strconv.FormatUint(lease.LeaseID, 10), obsPair,
					}, "", GasAccrueInterest); err != nil {
						s.recordFailure(accKey, now)
						s.cfg.Logger.Printf("keeper: AccrueLeaseRent(%d) failed: %v", lease.LeaseID, err)
					} else {
						s.clearFailure(accKey)
						rep.AccrualsSent++
						s.accrualsOK.Add(1)
					}
					continue
				}

				expCount := lease.ExpiredCount
				if expCount == 0 && showSnap.BoundLeaseID == lease.LeaseID {
					expCount = showSnap.ExpiredCount
				}
				if !lease.HasPrunable || expCount == 0 || !hasGnot {
					continue
				}
				batch := min(expCount, 25)
				unitBounty := max(lease.LiveBountyPerItemAusd, lease.BountyPerItemAusd)
				if unitBounty == 0 || lease.MaxBountySweepAusd == 0 {
					continue
				}
				grossBounty := batch * unitBounty
				if grossBounty > lease.MaxBountySweepAusd {
					grossBounty = lease.MaxBountySweepAusd
				}
				netBounty := (grossBounty * (bpsScale - svSnap.SweeperProtoFeeBps)) / bpsScale
				if netBounty < s.cfg.MinSweepBountyAusd {
					continue
				}
				if lease.AusdBalance > 0 && lease.AusdBalance < (grossBounty*160)/100 {
					continue
				}
				if hasGnot && ausdPrice > 0 {
					netUSD8 := estimateDebtUSD8(netBounty, 6, ausdPrice)
					if !isProfitable(netUSD8, GasSweepTTL, gnotPrice) {
						continue
					}
				}
				swKey := fmt.Sprintf("sv_sweep:%d", lease.LeaseID)
				if !s.shouldSweepLease(1_000_000+lease.LeaseID, now) || !s.shouldAttempt(swKey, now) {
					continue
				}
				minNet := max(s.cfg.MinSweepBountyAusd, (netBounty*80)/100)
				txSent++
				s.markLeaseSwept(1_000_000+lease.LeaseID, now)
				if err := s.execCall(ctx, s.cfg.StorageVaultRealm, "SweepLease", []string{
					strconv.FormatUint(lease.LeaseID, 10), "25", strconv.FormatUint(minNet, 10), obsPair,
				}, "", GasSweepTTL); err != nil {
					s.recordFailure(swKey, now)
					s.cfg.Logger.Printf("keeper: storage_vault SweepLease(%d) failed: %v", lease.LeaseID, err)
				} else {
					s.clearFailure(swKey)
					rep.SweepsSent++
					s.sweepsOK.Add(1)
				}
			}
		}
	}

	// 7. Self-Repaying stGNOT Collateral Yield Harvester (adp_stgnot_v2)
	if s.cfg.AdpStgnotRealm != "" && !stgnotSnap.Paused && len(stGnotDebtors) > 0 {
		gnotP, _, hasG := resolveFeed("GNOT/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
		ausdP, _, hasA := resolveFeed("AUSD/USD", fixedFeeds, fixedGuards, perpNav, usePerpAdapter, prices)
		for _, db := range stGnotDebtors {
			if txSent >= s.cfg.MaxTxPerTick {
				break
			}
			hKey := "stgnot_harvest:" + db.marketID + ":" + db.user
			if !s.shouldAttempt(hKey, now) {
				continue
			}
			raw, err := s.cfg.GnoClient.QEval(ctx, fmt.Sprintf("%s.PendingYieldAusd(%q)", s.cfg.AdpStgnotRealm, db.user))
			if err != nil {
				continue
			}
			pendingAusd, okP := parseUint64QEval(raw)
			if !okP || pendingAusd < s.cfg.MinStGnotHarvestAusd {
				continue
			}
			expectedCut := pendingAusd
			if stgnotSnap.KeeperBountyBps > 0 {
				expectedCut = (pendingAusd * stgnotSnap.KeeperBountyBps) / bpsScale
			}
			if hasG && hasA && !isProfitable(estimateDebtUSD8(expectedCut, 6, ausdP), GasHarvestRepay, gnotP) {
				continue
			}
			txSent++
			if err := s.execCall(ctx, s.cfg.AdpStgnotRealm, "HarvestAndRepay", []string{db.marketID, db.user}, "", GasHarvestRepay); err != nil {
				s.recordFailure(hKey, now)
				s.cfg.Logger.Printf("keeper: adp_stgnot HarvestAndRepay(%s, %s) failed: %v", db.marketID, db.user, err)
			} else {
				s.clearFailure(hKey)
				rep.HarvestsSent++
				s.harvestsOK.Add(1)
			}
		}
	}

	s.ticksOK.Add(1)
	s.setSuccessReport(rep, now)
	return rep, nil
}

func (s *Service) execCall(ctx context.Context, pkg, fn string, args []string, send string, gas uint64) error {
	if s.cfg.DryRun || s.cfg.Broadcaster == nil {
		s.cfg.Logger.Printf("keeper [dry-run]: %s.%s(%v) send=%q gas=%d", pkg, fn, args, send, gas)
		return nil
	}
	_, err := s.cfg.Broadcaster.CallWithGas(ctx, pkg, fn, args, send, gas)
	return err
}

func (s *Service) shouldAccrueMarket(marketID string, now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	last, ok := s.lastAccrual[marketID]
	return !ok || now.Sub(last) >= s.cfg.AccrueInterval
}

func (s *Service) markMarketAccrued(marketID string, now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastAccrual[marketID] = now
}

func (s *Service) shouldSweepLease(leaseID uint64, now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	last, ok := s.lastSweep[leaseID]
	return !ok || now.Sub(last) >= s.cfg.SweepCooldown
}

func (s *Service) markLeaseSwept(leaseID uint64, now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastSweep[leaseID] = now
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

func (s *Service) shouldHarvestLocks(now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.lastHarvest.IsZero() || now.Sub(s.lastHarvest) >= s.cfg.HarvestInterval
}

func (s *Service) nextHarvestStart(n int) int {
	if n <= 0 {
		return 0
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	idx := s.harvestCursor % n
	s.harvestCursor = (idx + 1) % n
	return idx
}

func (s *Service) shouldPushOracle(feedID string, now time.Time) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	last, ok := s.lastOraclePush[feedID]
	return !ok || now.Sub(last) >= 60*time.Second
}

func (s *Service) markOraclePushed(feedID string, now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastOraclePush[feedID] = now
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

func isActorConflict(addr string, lease store.StorageLeaseSummary) bool {
	if addr == "" {
		return false
	}
	return addr == lease.Tenant || addr == lease.Sponsor || (lease.RefundRecipient != "" && addr == lease.RefundRecipient)
}

func isProfitable(expectedProfitUSD8, gasWanted, gnotPriceUSD8 uint64) bool {
	if gnotPriceUSD8 == 0 {
		return true
	}
	gasUgnot := (gasWanted*12 + 9999) / 10000
	gasCostUSD8 := estimateDebtUSD8(gasUgnot, 6, gnotPriceUSD8)
	return expectedProfitUSD8 > (gasCostUSD8*150)/100
}

func (s *Service) handleLeaseHealth(
	ctx context.Context,
	realmPath string,
	lease store.StorageLeaseSummary,
	liqRatioBps uint64,
	hasGnot, hasAusd bool,
	gnotPrice, ausdPrice uint64,
	obsPair string,
	now time.Time,
	txSent *int,
	rep *TickReport,
) bool {
	if !lease.Active || lease.LeasedUgnot == 0 || liqRatioBps == 0 {
		return false
	}
	if !hasGnot {
		return false
	}
	liqKey := fmt.Sprintf("liq:%s:%d", realmPath, lease.LeaseID)
	if lease.AusdBalance == 0 {
		if !s.shouldAttempt(liqKey, now) {
			return false
		}
		*txSent++
		if err := s.execCall(ctx, realmPath, "WriteOffBadDebt", []string{
			strconv.FormatUint(lease.LeaseID, 10), obsPair,
		}, "", GasLiquidateLease); err != nil {
			s.recordFailure(liqKey, now)
		} else {
			s.clearFailure(liqKey)
			rep.Liquidations++
			s.liqsOK.Add(1)
		}
		return true
	}
	if lease.HealthBps == 0 || lease.HealthBps >= liqRatioBps {
		return false
	}
	if !s.shouldAttempt(liqKey, now) {
		return false
	}
	if isActorConflict(s.cfg.ReceiverAddress, lease) || isActorConflict(s.cfg.SignerAddress, lease) {
		return false
	}
	if hasAusd && gnotPrice > 0 && ausdPrice > 0 {
		ausdValUSD8 := estimateDebtUSD8(lease.AusdBalance, 6, ausdPrice)
		gnotValUSD8 := estimateDebtUSD8(lease.LeasedUgnot, 6, gnotPrice)
		if ausdValUSD8 <= gnotValUSD8 {
			return false
		}
		profitUSD8 := ausdValUSD8 - gnotValUSD8
		if !isProfitable(profitUSD8, GasLiquidateLease, gnotPrice) {
			return false
		}
		minSeizedAusd := (lease.AusdBalance * 95) / 100
		if minSeizedAusd == 0 {
			minSeizedAusd = lease.AusdBalance
		}
		*txSent++
		if err := s.execCall(ctx, realmPath, "LiquidateLease", []string{
			strconv.FormatUint(lease.LeaseID, 10), strconv.FormatUint(minSeizedAusd, 10), obsPair,
		}, fmt.Sprintf("%dugnot", lease.LeasedUgnot), GasLiquidateLease); err != nil {
			s.recordFailure(liqKey, now)
		} else {
			s.clearFailure(liqKey)
			rep.Liquidations++
			s.liqsOK.Add(1)
		}
		return true
	}
	return false
}

func parseUint64QEval(raw string) (uint64, bool) {
	trimmed := strings.TrimSpace(raw)
	if strings.HasPrefix(trimmed, "(") && strings.HasSuffix(trimmed, ")") {
		inner := strings.TrimSpace(trimmed[1 : len(trimmed)-1])
		fields := strings.Fields(inner)
		if len(fields) >= 1 {
			v, err := strconv.ParseUint(fields[0], 10, 64)
			return v, err == nil
		}
	}
	v, err := strconv.ParseUint(trimmed, 10, 64)
	return v, err == nil
}

func estimateDebtUSD8(debt uint64, loanDec uint8, loanPriceUSD8 uint64) uint64 {
	if debt == 0 || loanPriceUSD8 == 0 {
		return 0
	}
	pow := new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(loanDec)), nil)
	n := new(big.Int).Mul(new(big.Int).SetUint64(debt), new(big.Int).SetUint64(loanPriceUSD8))
	q := n.Div(n, pow)
	if !q.IsUint64() {
		return ^uint64(0)
	}
	return q.Uint64()
}

func (s *Service) markHarvest(now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastHarvest = now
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

func (s *Service) setSuccessReport(rep TickReport, now time.Time) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastReport = rep
	s.lastSuccessAt = now
	s.consecutiveFailures = 0
}

func (s *Service) setFailureReport(rep TickReport) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.lastReport = rep
	s.consecutiveFailures++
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
		lastSucc := s.lastSuccessAt
		consecFail := s.consecutiveFailures
		s.mu.Unlock()
		okTicks := s.ticksOK.Load()
		failTicks := s.ticksFail.Load()
		stale := !lastSucc.IsZero() && time.Since(lastSucc) > max(5*s.cfg.TickInterval, 2*time.Minute)
		healthy := !(okTicks == 0 && failTicks > 0) && consecFail < 3 && !stale
		statusStr := "ok"
		code := http.StatusOK
		if !healthy {
			statusStr = "degraded"
			code = http.StatusServiceUnavailable
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":               statusStr,
			"dry_run":              s.cfg.DryRun,
			"last_tick":            rep,
			"last_success_at":      lastSucc,
			"consecutive_failures": consecFail,
			"ticks_ok":             okTicks,
			"ticks_fail":           failTicks,
			"accruals_ok":          s.accrualsOK.Load(),
			"harvests_ok":          s.harvestsOK.Load(),
			"sweeps_ok":            s.sweepsOK.Load(),
			"liqs_ok":              s.liqsOK.Load(),
			"liqs_fail":            s.liqsFail.Load(),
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
		fmt.Fprintf(w, "astrolend_keeper_harvests_ok %d\n", s.harvestsOK.Load())
		fmt.Fprintf(w, "astrolend_keeper_sweeps_ok %d\n", s.sweepsOK.Load())
		fmt.Fprintf(w, "astrolend_keeper_liquidations_ok %d\n", s.liqsOK.Load())
		fmt.Fprintf(w, "astrolend_keeper_liquidations_fail %d\n", s.liqsFail.Load())
	})
	return mux
}

func resolveFeed(feedID string, fixed map[string]uint64, guards map[string]string, perpNav map[string]uint64, usePerpAdapter bool, prices map[string]oracle.PriceBundle) (uint64, string, bool) {
	k := strings.ToUpper(strings.TrimSpace(feedID))
	if f, ok := fixed[k]; ok && f > 0 {
		obs := ""
		eff := f
		if gf := guards[k]; gf != "" {
			if gb, gOk := prices[gf]; gOk && gb.MedianPrice > 0 {
				obs = gb.PackedObservations
				if gb.MedianPrice < eff {
					eff = gb.MedianPrice
				}
			}
		}
		return eff, obs, true
	}
	if k == "STGNOT/USD" {
		if nav := perpNav[k]; nav > 0 {
			obs := ""
			if gb, gOk := prices["GNOT/USD"]; gOk {
				obs = gb.PackedObservations
			}
			return nav, obs, true
		}
		return 0, "", false
	}
	if k == "ALLP/USD" {
		if nav := perpNav[k]; nav > 0 {
			obs := ""
			if gb, gOk := prices["ETH/USD"]; gOk {
				obs = gb.PackedObservations
			}
			return nav, obs, true
		}
		return 0, "", false
	}
	if k == "SALP/USD" || k == "ALP/USD" {
		if !usePerpAdapter {
			return 0, "", false
		}
		gb, gOk := prices["USDC/USD"]
		if !gOk || gb.MedianPrice == 0 {
			return 0, "", false
		}
		nav := perpNav[k]
		if nav == 0 {
			return 0, "", false
		}
		return nav, gb.PackedObservations, true
	}
	if b, ok := prices[k]; ok && b.MedianPrice > 0 {
		return b.MedianPrice, b.PackedObservations, true
	}
	return 0, "", false
}

func realmPathFromTokenKey(tokenKey string) string {
	idx := strings.LastIndex(tokenKey, ".")
	if idx <= 0 {
		return ""
	}
	return tokenKey[:idx]
}

func projectBorrowAssets(totalBorrowAssets, ratePerSecWad uint64, lastUpdate, nowUnix int64) uint64 {
	if totalBorrowAssets == 0 || ratePerSecWad == 0 || nowUnix <= lastUpdate {
		return totalBorrowAssets
	}
	dt := uint64(nowUnix - lastUpdate)
	num := new(big.Int).SetUint64(totalBorrowAssets)
	num.Mul(num, new(big.Int).SetUint64(ratePerSecWad))
	num.Mul(num, new(big.Int).SetUint64(dt))
	interest := num.Div(num, new(big.Int).SetUint64(wad))
	projected := new(big.Int).Add(new(big.Int).SetUint64(totalBorrowAssets), interest)
	if !projected.IsUint64() {
		return ^uint64(0)
	}
	return projected.Uint64()
}

func toAssetsUpUint64(shares, totAssets, totShares uint64) uint64 {
	if shares == 0 {
		return 0
	}
	q := mulDivUp(
		new(big.Int).SetUint64(shares),
		new(big.Int).SetUint64(totAssets+virtualAssets),
		new(big.Int).SetUint64(totShares+virtualShares),
	)
	if !q.IsUint64() {
		return ^uint64(0)
	}
	return q.Uint64()
}

func lifWadBig(lltvBps uint64) *big.Int {
	if lltvBps > 9_500 {
		lltvBps = 9_500
	}
	denom := int64(1_000_000) - 30*int64(bpsScale-lltvBps)
	lif := mulDivDown(new(big.Int).SetUint64(wad), big.NewInt(1_000_000), big.NewInt(denom))
	maxLif := new(big.Int).SetUint64(1_150_000_000_000_000_000)
	if lif.Cmp(maxLif) > 0 {
		return maxLif
	}
	return lif
}

func convertScaledDown(amt, fromUSD8, toUSD8 *big.Int, fromDec, toDec uint8) *big.Int {
	if toDec == fromDec {
		return mulDivDown(amt, fromUSD8, toUSD8)
	}
	if toDec > fromDec {
		scale := pow10Big(toDec - fromDec)
		num := new(big.Int).Mul(amt, fromUSD8)
		num.Mul(num, scale)
		return num.Div(num, toUSD8)
	}
	scale := pow10Big(fromDec - toDec)
	q1 := mulDivDown(amt, fromUSD8, toUSD8)
	return q1.Div(q1, scale)
}

func quoteSeizeFromRepay(repaidAssets, collUSD8, loanUSD8 uint64, collDec, loanDec uint8, lltvBps uint64) (uint64, bool) {
	if repaidAssets == 0 || collUSD8 == 0 || loanUSD8 == 0 {
		return 0, false
	}
	incentiveLoan := mulDivUp(new(big.Int).SetUint64(repaidAssets), lifWadBig(lltvBps), new(big.Int).SetUint64(wad))
	seized := convertScaledDown(incentiveLoan, new(big.Int).SetUint64(loanUSD8), new(big.Int).SetUint64(collUSD8), loanDec, collDec)
	if !seized.IsUint64() {
		return 0, false
	}
	return seized.Uint64(), true
}

func quoteRepayFromSeize(seizedColl, collUSD8, loanUSD8 uint64, collDec, loanDec uint8, lltvBps uint64) uint64 {
	if seizedColl == 0 || collUSD8 == 0 || loanUSD8 == 0 {
		return 0
	}
	collLoan := convertScaledDown(new(big.Int).SetUint64(seizedColl), new(big.Int).SetUint64(collUSD8), new(big.Int).SetUint64(loanUSD8), collDec, loanDec)
	repay := mulDivUp(collLoan, new(big.Int).SetUint64(wad), lifWadBig(lltvBps))
	if !repay.IsUint64() {
		return 0
	}
	return repay.Uint64()
}

func buildPackedObs(collObs, loanObs string) string {
	if collObs == "" {
		return loanObs
	}
	if loanObs == "" || loanObs == collObs {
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
