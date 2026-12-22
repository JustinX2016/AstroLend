// Package oracle is a zero-CGO, stdlib-only client for the hosted AstroOracle
// Pull (/api/pull) and PoR (/api/por) APIs used by AstroLend off-chain services.
package oracle

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/bits"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const (
	DefaultPullURL        = "https://www.astroteam.site/api/pull"
	DefaultPoRURL         = "https://www.astroteam.site/api/por"
	RequiredDecimals uint8 = 8
	maxBodyBytes          = 2 << 20
)

var (
	ErrNoEndpoints   = errors.New("oracle: no endpoints configured")
	ErrInvalidBundle = errors.New("oracle: invalid price bundle")
	ErrStaleBundle   = errors.New("oracle: stale price bundle")
	ErrInvalidPoR    = errors.New("oracle: invalid PoR bundle")
)

type SignedObservation struct {
	Price        uint64 `json:"price"`
	Timestamp    int64  `json:"timestamp"`
	PubKeyHex    string `json:"pub_key_hex"`
	SignatureHex string `json:"signature_hex"`
}

type PriceBundle struct {
	FeedID             string              `json:"feed_id"`
	Decimals           uint8               `json:"decimals"`
	MedianPrice        uint64              `json:"median_price"`
	MedianTimestamp    int64               `json:"median_timestamp"`
	SignerCount        int                 `json:"signer_count"`
	Threshold          int                 `json:"threshold"`
	QuorumMet          bool                `json:"quorum_met"`
	Observations       []SignedObservation `json:"observations,omitempty"`
	PackedObservations string              `json:"packed_observations"`
}

func (b PriceBundle) Validate() error {
	switch {
	case strings.TrimSpace(b.FeedID) == "":
		return fmt.Errorf("%w: empty feed_id", ErrInvalidBundle)
	case !b.QuorumMet:
		return fmt.Errorf("%w: %s quorum not met", ErrInvalidBundle, b.FeedID)
	case strings.TrimSpace(b.PackedObservations) == "":
		return fmt.Errorf("%w: %s empty packed_observations", ErrInvalidBundle, b.FeedID)
	case b.Decimals != RequiredDecimals:
		return fmt.Errorf("%w: %s decimals %d != %d", ErrInvalidBundle, b.FeedID, b.Decimals, RequiredDecimals)
	case b.MedianPrice == 0:
		return fmt.Errorf("%w: %s zero price", ErrInvalidBundle, b.FeedID)
	case b.MedianTimestamp <= 0:
		return fmt.Errorf("%w: %s non-positive timestamp", ErrInvalidBundle, b.FeedID)
	case b.Threshold < 1 || b.SignerCount < b.Threshold:
		return fmt.Errorf("%w: %s invalid quorum signer_count=%d threshold=%d", ErrInvalidBundle, b.FeedID, b.SignerCount, b.Threshold)
	}
	return nil
}

type PoRReserveState struct {
	ReserveID         string `json:"reserve_id"`
	AssetSymbol       string `json:"asset_symbol"`
	Custodian         string `json:"custodian"`
	AssetType         string `json:"asset_type"`
	Decimals          uint8  `json:"decimals"`
	MinBackingBps     uint64 `json:"min_backing_bps"`
	MaxAgeSec         int64  `json:"max_age_sec"`
	MintCapScaled     uint64 `json:"mint_cap_scaled"`
	ManualPaused      bool   `json:"manual_paused"`
	AutoPaused        bool   `json:"auto_paused"`
	MintAllowed       bool   `json:"mint_allowed"`
	HasAttestation    bool   `json:"has_attestation"`
	ReservesScaled    uint64 `json:"reserves_scaled"`
	LiabilitiesScaled uint64 `json:"liabilities_scaled"`
	NavScaled         uint64 `json:"nav_scaled"`
	BackingRatioBps   uint64 `json:"backing_ratio_bps"`
	Timestamp         int64  `json:"timestamp"`
	BlockHeight       int64  `json:"block_height"`
	RoundID           uint64 `json:"round_id"`
	SignerCount       int    `json:"signer_count"`
}

type PoRRealmState struct {
	ChainID     string            `json:"chain_id"`
	BlockHeight int64             `json:"block_height"`
	BlockTime   int64             `json:"block_time"`
	Threshold   int               `json:"threshold"`
	SignerCount int               `json:"signer_count"`
	Reserves    []PoRReserveState `json:"reserves"`
}

func ParsePoRRealmJSON(s string) (PoRRealmState, error) {
	var st PoRRealmState
	if err := json.Unmarshal([]byte(s), &st); err != nil {
		return PoRRealmState{}, fmt.Errorf("oracle: decode por_v2 export: %w", err)
	}
	return st, nil
}

func (s PoRRealmState) Reserve(id string) (PoRReserveState, bool) {
	for _, r := range s.Reserves {
		if r.ReserveID == id {
			return r, true
		}
	}
	return PoRReserveState{}, false
}

// AssertBridgeHealthy mirrors por_v2.AssertMintAllowed(id, 0).
func (s PoRRealmState) AssertBridgeHealthy(id string) (bool, string) {
	return s.AssertBridgeHealthyAt(id, 0)
}

// AssertBridgeHealthyAt checks PoR reserve health against both chain BlockTime and optional wallClockUnix.
func (s PoRRealmState) AssertBridgeHealthyAt(id string, wallClockUnix int64) (bool, string) {
	r, ok := s.Reserve(id)
	switch {
	case !ok:
		return false, "reserve_not_configured"
	case r.ManualPaused:
		return false, "manual_pause_active"
	case r.AutoPaused:
		return false, "undercollateralized_circuit_breaker"
	case !r.HasAttestation:
		return false, "no_reserve_attestation"
	case s.BlockTime-r.Timestamp > r.MaxAgeSec:
		return false, "attestation_expired"
	case wallClockUnix > 0 && r.MaxAgeSec > 0 && wallClockUnix-r.Timestamp > r.MaxAgeSec:
		return false, "attestation_wallclock_expired"
	case r.BackingRatioBps < r.MinBackingBps:
		return false, "backing_below_minimum_bps"
	}
	if r.LiabilitiesScaled > 0 {
		hi, lo := bits.Mul64(r.ReservesScaled, 10_000)
		if hi < r.LiabilitiesScaled {
			projectedBps, _ := bits.Div64(hi, lo, r.LiabilitiesScaled)
			if projectedBps < r.MinBackingBps {
				return false, "mint_breaches_backing_ratio"
			}
		}
	}
	if r.MintCapScaled > 0 && r.LiabilitiesScaled > r.MintCapScaled {
		return false, "exceeds_mint_cap"
	}
	return true, "ok"
}

type V3FeedLeaf struct {
	FeedID   uint16 `json:"feed_id"`
	FeedName string `json:"feed_name"`
	Price    uint64 `json:"price"`
	Decimals uint8  `json:"decimals"`
	Flags    uint8  `json:"flags"`
}

type V3BatchBundle struct {
	ChainID        string       `json:"chain_id"`
	RealmPath      string       `json:"realm_path"`
	CommitteeEpoch uint64       `json:"committee_epoch"`
	Timestamp      int64        `json:"timestamp"`
	MerkleRootHex  string       `json:"merkle_root_hex"`
	SignerCount    int          `json:"signer_count"`
	Threshold      int          `json:"threshold"`
	Feeds          []V3FeedLeaf `json:"feeds"`
	BatchBase64    string       `json:"batch_base64"`
}

type V3PullResponse struct {
	ChainID        string     `json:"chain_id"`
	RealmPath      string     `json:"realm_path"`
	CommitteeEpoch uint64     `json:"committee_epoch"`
	Timestamp      int64      `json:"timestamp"`
	MerkleRootHex  string     `json:"merkle_root_hex"`
	SignerCount    int        `json:"signer_count"`
	Threshold      int        `json:"threshold"`
	Feed           V3FeedLeaf `json:"feed"`
	PullBase64     string     `json:"pull_base64"`
}

type Config struct {
	PullURLs          []string
	PoRURLs           []string
	OracleVersion     string // "v2" (default) or "v3"
	IncludeV3Pulls    bool   // when OracleVersion=="v3", FetchAllPrices also fetches /v3/pull/<feed> proofs
	ExpectedChainID   string
	ExpectedRealmPath string
	Timeout           time.Duration
	MaxPriceAge       time.Duration
	Fresh             bool
	Now               func() time.Time
}

type Client struct {
	pullURLs          []string
	porURLs           []string
	oracleVersion     string
	includeV3Pulls    bool
	expectedChainID   string
	expectedRealmPath string
	http              *http.Client
	maxPriceAge       time.Duration
	fresh             bool
	now               func() time.Time
}

func SplitURLs(csv string) []string {
	return normalizeURLs(strings.Split(csv, ","))
}

func normalizeURLs(in []string) []string {
	seen := make(map[string]struct{}, len(in))
	out := make([]string, 0, len(in))
	for _, raw := range in {
		u := strings.TrimRight(strings.TrimSpace(raw), "/")
		if u == "" {
			continue
		}
		if _, ok := seen[u]; ok {
			continue
		}
		seen[u] = struct{}{}
		out = append(out, u)
	}
	return out
}

func NewClient(cfg Config) (*Client, error) {
	ver := strings.ToLower(strings.TrimSpace(cfg.OracleVersion))
	if ver == "" {
		ver = "v2"
	}
	c := &Client{
		pullURLs:          normalizeURLs(cfg.PullURLs),
		porURLs:           normalizeURLs(cfg.PoRURLs),
		oracleVersion:     ver,
		includeV3Pulls:    cfg.IncludeV3Pulls,
		expectedChainID:   strings.TrimSpace(cfg.ExpectedChainID),
		expectedRealmPath: strings.TrimSpace(cfg.ExpectedRealmPath),
		maxPriceAge:       cfg.MaxPriceAge,
		fresh:             cfg.Fresh,
		now:               cfg.Now,
	}
	if len(c.pullURLs) == 0 && len(c.porURLs) == 0 {
		return nil, ErrNoEndpoints
	}
	for _, u := range append(append([]string(nil), c.pullURLs...), c.porURLs...) {
		pu, err := url.Parse(u)
		if err != nil || (pu.Scheme != "http" && pu.Scheme != "https") || pu.Host == "" {
			return nil, fmt.Errorf("oracle: invalid endpoint %q (want absolute http/https URL)", u)
		}
	}
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = 5 * time.Second
	}
	c.http = &http.Client{Timeout: timeout}
	if c.now == nil {
		c.now = time.Now
	}
	return c, nil
}

func (c *Client) getJSON(ctx context.Context, rawURL string, dst any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("Accept", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxBodyBytes+1))
	if err != nil {
		return err
	}
	if len(body) > maxBodyBytes {
		return fmt.Errorf("oracle: response from %s exceeds %d bytes", rawURL, maxBodyBytes)
	}
	if resp.StatusCode >= 400 {
		msg := strings.TrimSpace(string(body))
		if len(msg) > 256 {
			msg = msg[:256]
		}
		return fmt.Errorf("oracle: %s HTTP %d: %s", rawURL, resp.StatusCode, msg)
	}
	return json.Unmarshal(body, dst)
}

func (c *Client) checkPrice(b PriceBundle) error {
	if err := b.Validate(); err != nil {
		return err
	}
	if c.maxPriceAge > 0 {
		age := c.now().Unix() - b.MedianTimestamp
		if age < -30 {
			return fmt.Errorf("%w: %s timestamp too far in future (skew=%ds)", ErrInvalidBundle, b.FeedID, -age)
		}
		if age > int64(c.maxPriceAge/time.Second) {
			return fmt.Errorf("%w: %s age %ds > %s", ErrStaleBundle, b.FeedID, age, c.maxPriceAge)
		}
	}
	return nil
}

func (c *Client) priceQuery() string {
	if c.fresh {
		return "?fresh=1"
	}
	return ""
}

func (c *Client) checkV3Meta(chainID, realmPath string, ts int64, signerCount, threshold int, label string) error {
	if c.expectedChainID != "" && chainID != c.expectedChainID {
		return fmt.Errorf("%w: %s unexpected chain_id %q (want %q)", ErrInvalidBundle, label, chainID, c.expectedChainID)
	}
	if c.expectedRealmPath != "" && realmPath != c.expectedRealmPath {
		return fmt.Errorf("%w: %s unexpected realm_path %q (want %q)", ErrInvalidBundle, label, realmPath, c.expectedRealmPath)
	}
	if threshold <= 0 {
		threshold = 2
	}
	if signerCount < threshold {
		return fmt.Errorf("%w: %s invalid quorum signer_count=%d threshold=%d", ErrInvalidBundle, label, signerCount, threshold)
	}
	if ts <= 0 {
		return fmt.Errorf("%w: %s non-positive timestamp", ErrInvalidBundle, label)
	}
	if c.maxPriceAge > 0 {
		age := c.now().Unix() - ts
		if age < -30 {
			return fmt.Errorf("%w: %s timestamp too far in future (skew=%ds)", ErrInvalidBundle, label, -age)
		}
		if age > int64(c.maxPriceAge/time.Second) {
			return fmt.Errorf("%w: %s age %ds > %s", ErrStaleBundle, label, age, c.maxPriceAge)
		}
	}
	return nil
}

func (c *Client) FetchV3Batch(ctx context.Context) (V3BatchBundle, error) {
	if len(c.pullURLs) == 0 {
		return V3BatchBundle{}, ErrNoEndpoints
	}
	var lastErr error
	for _, base := range c.pullURLs {
		if ctx.Err() != nil {
			return V3BatchBundle{}, ctx.Err()
		}
		var b V3BatchBundle
		if err := c.getJSON(ctx, base+"/v3/batch", &b); err != nil {
			lastErr = err
			continue
		}
		if strings.TrimSpace(b.BatchBase64) == "" || len(b.Feeds) == 0 {
			lastErr = fmt.Errorf("%w: empty v3 batch from %s", ErrInvalidBundle, base)
			continue
		}
		if err := c.checkV3Meta(b.ChainID, b.RealmPath, b.Timestamp, b.SignerCount, b.Threshold, "v3/batch"); err != nil {
			lastErr = err
			continue
		}
		return b, nil
	}
	return V3BatchBundle{}, fmt.Errorf("oracle: all pull endpoints failed for v3/batch: %w", lastErr)
}

func (c *Client) FetchV3Pull(ctx context.Context, feedID string) (PriceBundle, error) {
	if len(c.pullURLs) == 0 {
		return PriceBundle{}, ErrNoEndpoints
	}
	feedID = strings.TrimSpace(feedID)
	if feedID == "" {
		return PriceBundle{}, fmt.Errorf("%w: empty feed id", ErrInvalidBundle)
	}
	var lastErr error
	for _, base := range c.pullURLs {
		if ctx.Err() != nil {
			return PriceBundle{}, ctx.Err()
		}
		var r V3PullResponse
		if err := c.getJSON(ctx, base+"/v3/pull/"+url.PathEscape(feedID), &r); err != nil {
			lastErr = err
			continue
		}
		if !strings.EqualFold(r.Feed.FeedName, feedID) {
			lastErr = fmt.Errorf("%w: %s returned feed %q for %q", ErrInvalidBundle, base, r.Feed.FeedName, feedID)
			continue
		}
		if r.Feed.Decimals != RequiredDecimals || r.Feed.Price == 0 || strings.TrimSpace(r.PullBase64) == "" {
			lastErr = fmt.Errorf("%w: %s invalid v3 pull leaf for %s", ErrInvalidBundle, base, feedID)
			continue
		}
		thr := r.Threshold
		if thr <= 0 {
			thr = 2
		}
		if err := c.checkV3Meta(r.ChainID, r.RealmPath, r.Timestamp, r.SignerCount, thr, feedID); err != nil {
			lastErr = err
			continue
		}
		return PriceBundle{
			FeedID:             r.Feed.FeedName,
			Decimals:           r.Feed.Decimals,
			MedianPrice:        r.Feed.Price,
			MedianTimestamp:    r.Timestamp,
			SignerCount:        r.SignerCount,
			Threshold:          thr,
			QuorumMet:          true,
			PackedObservations: r.PullBase64,
		}, nil
	}
	return PriceBundle{}, fmt.Errorf("oracle: all pull endpoints failed for v3 %s: %w", feedID, lastErr)
}

func (c *Client) FetchPrice(ctx context.Context, feedID string) (PriceBundle, error) {
	if c.oracleVersion == "v3" {
		return c.FetchV3Pull(ctx, feedID)
	}
	if len(c.pullURLs) == 0 {
		return PriceBundle{}, ErrNoEndpoints
	}
	feedID = strings.TrimSpace(feedID)
	if feedID == "" {
		return PriceBundle{}, fmt.Errorf("%w: empty feed id", ErrInvalidBundle)
	}
	var lastErr error
	for _, base := range c.pullURLs {
		if ctx.Err() != nil {
			return PriceBundle{}, ctx.Err()
		}
		var b PriceBundle
		if err := c.getJSON(ctx, base+"/v1/prices/"+url.PathEscape(feedID)+c.priceQuery(), &b); err != nil {
			lastErr = err
			continue
		}
		if !strings.EqualFold(b.FeedID, feedID) {
			lastErr = fmt.Errorf("%w: %s returned feed %q for %q", ErrInvalidBundle, base, b.FeedID, feedID)
			continue
		}
		if err := c.checkPrice(b); err != nil {
			lastErr = err
			continue
		}
		return b, nil
	}
	return PriceBundle{}, fmt.Errorf("oracle: all pull endpoints failed for %s: %w", feedID, lastErr)
}

func (c *Client) FetchAllPrices(ctx context.Context) (map[string]PriceBundle, error) {
	if c.oracleVersion == "v3" {
		batch, err := c.FetchV3Batch(ctx)
		if err != nil {
			return nil, err
		}
		thr := batch.Threshold
		if thr <= 0 {
			thr = 2
		}
		out := make(map[string]PriceBundle, len(batch.Feeds))
		for _, f := range batch.Feeds {
			if f.FeedName == "" || f.Decimals != RequiredDecimals || f.Price == 0 {
				continue
			}
			key := strings.ToUpper(f.FeedName)
			if c.includeV3Pulls {
				if pb, pErr := c.FetchV3Pull(ctx, f.FeedName); pErr == nil {
					out[key] = pb
					continue
				}
			}
			out[key] = PriceBundle{
				FeedID:          f.FeedName,
				Decimals:        f.Decimals,
				MedianPrice:     f.Price,
				MedianTimestamp: batch.Timestamp,
				SignerCount:     batch.SignerCount,
				Threshold:       thr,
				QuorumMet:       true,
			}
		}
		if len(out) == 0 {
			return nil, fmt.Errorf("%w: no valid feeds in v3 batch", ErrInvalidBundle)
		}
		return out, nil
	}
	if len(c.pullURLs) == 0 {
		return nil, ErrNoEndpoints
	}
	var lastErr error
	for _, base := range c.pullURLs {
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		var snap struct {
			ChainID   string        `json:"chain_id"`
			RealmPath string        `json:"realm_path"`
			Feeds     []PriceBundle `json:"feeds"`
		}
		if err := c.getJSON(ctx, base+"/v1/prices"+c.priceQuery(), &snap); err != nil {
			lastErr = err
			continue
		}
		if c.expectedChainID != "" && snap.ChainID != c.expectedChainID {
			lastErr = fmt.Errorf("%w: unexpected chain_id %q from %s (want %q)", ErrInvalidBundle, snap.ChainID, base, c.expectedChainID)
			continue
		}
		if c.expectedRealmPath != "" && snap.RealmPath != c.expectedRealmPath {
			lastErr = fmt.Errorf("%w: unexpected realm_path %q from %s (want %q)", ErrInvalidBundle, snap.RealmPath, base, c.expectedRealmPath)
			continue
		}
		out := make(map[string]PriceBundle, len(snap.Feeds))
		for _, b := range snap.Feeds {
			if c.checkPrice(b) == nil {
				out[strings.ToUpper(b.FeedID)] = b
			}
		}
		if len(out) > 0 {
			return out, nil
		}
		lastErr = fmt.Errorf("%w: no valid feeds from %s", ErrInvalidBundle, base)
	}
	return nil, fmt.Errorf("oracle: all pull endpoints failed: %w", lastErr)
}
