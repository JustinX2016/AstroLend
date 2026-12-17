package gno

import (
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// DefaultAttemptTimeout bounds every single gnokey invocation so a hung process
// never wedges the serialized broadcaster.
const DefaultAttemptTimeout = 30 * time.Second

// ErrUnsafeArgument is returned when a value fails strict flag-injection validation.
var ErrUnsafeArgument = errors.New("gno: unsafe gnokey argument")

var (
	pkgPathRe = regexp.MustCompile(`^gno\.land/[pr](/[A-Za-z0-9_.\-]+)+$`)
	funcRe    = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)
	coinsRe   = regexp.MustCompile(`^[0-9]+[a-z][a-z0-9/:._\-]*(,[0-9]+[a-z][a-z0-9/:._\-]*)*$`)
	keyNameRe = regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_.@\-]*$`)
	chainIDRe = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_.\-]*$`)
)

func validatePkgPath(p string) error {
	if !pkgPathRe.MatchString(p) {
		return fmt.Errorf("%w: pkgpath %q", ErrUnsafeArgument, p)
	}
	return nil
}

// BroadcasterConfig configures gnokey-based transaction broadcasting.
type BroadcasterConfig struct {
	GnokeyBin      string
	KeyName        string
	Password       string // fed via stdin with -insecure-password-stdin, never argv
	HomeDir        string
	ChainID        string
	Remote         string
	Remotes        []string // failover list; Remote is appended if set
	GasFee         string   // e.g. "1000000ugnot"
	GasWanted      uint64
	MaxDeposit     string // storage deposit cap, e.g. "10000000ugnot"
	DryRun         bool
	Simulate       *bool                                                // defaults to true (-simulate=test) unless explicitly false
	SeqQuerier     func(ctx context.Context, remote string) (uint64, error) // optional pre/post broadcast sequence verifier
	AttemptTimeout time.Duration                                        // per gnokey invocation; default 30s
	RetryDelay     time.Duration                                        // between transient retries; default 2s
}

// CommandRunner executes gnokey; replaceable in tests.
type CommandRunner func(ctx context.Context, bin string, args []string, stdin string) ([]byte, error)

func execRunner(ctx context.Context, bin string, args []string, stdin string) ([]byte, error) {
	cmd := exec.CommandContext(ctx, bin, args...)
	if stdin != "" {
		cmd.Stdin = strings.NewReader(stdin)
	}
	return cmd.CombinedOutput()
}

// Broadcaster serializes gnokey `maketx call` invocations with per-attempt
// timeouts and remote failover on transient errors.
type Broadcaster struct {
	cfg       BroadcasterConfig
	remotes   []string
	sendMu    sync.Mutex
	mu        sync.Mutex
	preferred int
	run       CommandRunner
}

// NewBroadcaster validates cfg and returns a broadcaster.
func NewBroadcaster(cfg BroadcasterConfig) (*Broadcaster, error) {
	cfg.KeyName = strings.TrimSpace(cfg.KeyName)
	if cfg.GnokeyBin == "" {
		cfg.GnokeyBin = "gnokey"
	}
	if cfg.GasFee == "" {
		cfg.GasFee = "1000000ugnot"
	}
	if cfg.GasWanted == 0 {
		cfg.GasWanted = 50_000_000
	}
	if cfg.MaxDeposit == "" {
		cfg.MaxDeposit = "10000000ugnot"
	}
	if cfg.AttemptTimeout <= 0 {
		cfg.AttemptTimeout = DefaultAttemptTimeout
	}
	if cfg.RetryDelay <= 0 {
		cfg.RetryDelay = 2 * time.Second
	}
	b := &Broadcaster{cfg: cfg, remotes: resolveRemotes(cfg.Remotes, cfg.Remote), run: execRunner}
	if err := b.validateConfig(); err != nil {
		return nil, err
	}
	return b, nil
}

// SetRunner overrides the command runner (tests / custom sandboxes).
func (b *Broadcaster) SetRunner(r CommandRunner) {
	if r != nil {
		b.run = r
	}
}

func rejectDash(field, v string) error {
	if strings.HasPrefix(strings.TrimSpace(v), "-") {
		return fmt.Errorf("%w: %s must not start with '-'", ErrUnsafeArgument, field)
	}
	if strings.ContainsAny(v, "\x00\r\n") {
		return fmt.Errorf("%w: %s contains control characters", ErrUnsafeArgument, field)
	}
	return nil
}

func (b *Broadcaster) validateConfig() error {
	c := b.cfg
	if err := rejectDash("key name", c.KeyName); err != nil {
		return err
	}
	if c.KeyName != "" && !keyNameRe.MatchString(c.KeyName) {
		return fmt.Errorf("%w: key name %q", ErrUnsafeArgument, c.KeyName)
	}
	if err := rejectDash("gnokey binary", c.GnokeyBin); err != nil {
		return err
	}
	if err := rejectDash("home dir", c.HomeDir); err != nil {
		return err
	}
	if c.ChainID != "" && !chainIDRe.MatchString(c.ChainID) {
		return fmt.Errorf("%w: chain id %q", ErrUnsafeArgument, c.ChainID)
	}
	if !coinsRe.MatchString(c.GasFee) {
		return fmt.Errorf("%w: gas fee %q", ErrUnsafeArgument, c.GasFee)
	}
	if !coinsRe.MatchString(c.MaxDeposit) {
		return fmt.Errorf("%w: max deposit %q", ErrUnsafeArgument, c.MaxDeposit)
	}
	for _, r := range b.remotes {
		if err := rejectDash("remote", r); err != nil {
			return err
		}
	}
	if !c.DryRun && (c.KeyName == "" || c.ChainID == "" || len(b.remotes) == 0) {
		return fmt.Errorf("%w: key name, chain id, and remote required for live broadcasting", ErrUnsafeArgument)
	}
	return nil
}

// Remotes returns the normalized remote list.
func (b *Broadcaster) Remotes() []string { return append([]string(nil), b.remotes...) }

func resolveRemotes(remotes []string, single string) []string {
	seen := make(map[string]struct{}, len(remotes)+1)
	var out []string
	add := func(raw string) {
		u := strings.TrimRight(strings.TrimSpace(raw), "/")
		if u == "" {
			return
		}
		if _, ok := seen[u]; ok {
			return
		}
		seen[u] = struct{}{}
		out = append(out, u)
	}
	for _, r := range remotes {
		add(r)
	}
	add(single)
	return out
}

func isAmbiguousBroadcastErr(outStr string, err error) bool {
	if err == nil {
		return false
	}
	combined := strings.ToLower(outStr + " " + err.Error())
	for _, tok := range []string{
		"timeout", "deadline exceeded", "eof", "502", "504",
		"bad gateway", "gateway timeout",
	} {
		if strings.Contains(combined, tok) {
			return true
		}
	}
	return false
}

func isTransientBroadcastErr(outStr string, err error) bool {
	if err == nil {
		return false
	}
	combined := strings.ToLower(outStr + " " + err.Error())
	for _, tok := range []string{
		"503", "service unavailable",
		"signal: killed",
		"connection refused", "connection reset", "dial tcp",
		"unable to send request", "post failed",
		"invalid sequence", "account sequence mismatch",
	} {
		if strings.Contains(combined, tok) {
			return true
		}
	}
	return false
}

// BuildCallArgs returns the exact gnokey argv using the default configured gasWanted.
func (b *Broadcaster) BuildCallArgs(pkgPath, fn string, args []string, send, remote string) []string {
	return b.BuildCallArgsWithGas(pkgPath, fn, args, send, remote, b.cfg.GasWanted)
}

func effectiveGasFee(baseGasFee string, gasWanted uint64) string {
	if !strings.HasSuffix(baseGasFee, "ugnot") {
		return baseGasFee
	}
	baseAmt, err := strconv.ParseUint(strings.TrimSuffix(baseGasFee, "ugnot"), 10, 64)
	if err != nil {
		return baseGasFee
	}
	minAmt := (gasWanted*12 + 9999) / 10000 // >= 0.0012 ugnot/gas (Onyx-1 1ugnot/1000gas + 20% headroom)
	if minAmt > baseAmt {
		return strconv.FormatUint(minAmt, 10) + "ugnot"
	}
	return baseGasFee
}

// BuildCallArgsWithGas returns the exact gnokey argv with an explicit gasWanted override.
func (b *Broadcaster) BuildCallArgsWithGas(pkgPath, fn string, args []string, send, remote string, gasWanted uint64) []string {
	if gasWanted == 0 {
		gasWanted = b.cfg.GasWanted
	}
	gasFee := effectiveGasFee(b.cfg.GasFee, gasWanted)
	out := []string{
		"maketx", "call",
		"-pkgpath=" + pkgPath,
		"-func=" + fn,
	}
	if send != "" {
		out = append(out, "-send="+send)
	}
	for _, a := range args {
		out = append(out, "-args="+a)
	}
	out = append(out,
		"-gas-fee="+gasFee,
		"-gas-wanted="+strconv.FormatUint(gasWanted, 10),
		"-max-deposit="+b.cfg.MaxDeposit,
		"-chainid="+b.cfg.ChainID,
	)
	if remote != "" {
		out = append(out, "-remote="+remote)
	}
	simEnabled := b.cfg.Simulate == nil || *b.cfg.Simulate
	if simEnabled {
		out = append(out, "-simulate=test")
	}
	out = append(out, "-broadcast=true")
	if b.cfg.HomeDir != "" {
		out = append(out, "-home="+b.cfg.HomeDir)
	}
	if b.cfg.Password != "" {
		out = append(out, "-insecure-password-stdin=true")
	}
	return append(out, "--", b.cfg.KeyName)
}

func validateCall(pkgPath, fn string, args []string, send string) error {
	if err := validatePkgPath(pkgPath); err != nil {
		return err
	}
	if !funcRe.MatchString(fn) {
		return fmt.Errorf("%w: func %q", ErrUnsafeArgument, fn)
	}
	if send != "" && !coinsRe.MatchString(send) {
		return fmt.Errorf("%w: send %q", ErrUnsafeArgument, send)
	}
	for i, a := range args {
		if strings.ContainsRune(a, 0) {
			return fmt.Errorf("%w: arg %d contains NUL", ErrUnsafeArgument, i)
		}
	}
	return nil
}

// Call broadcasts `gnokey maketx call` using the configured default gasWanted.
func (b *Broadcaster) Call(ctx context.Context, pkgPath, fn string, args []string, send string) (string, error) {
	return b.CallWithGas(ctx, pkgPath, fn, args, send, b.cfg.GasWanted)
}

// CallWithGas broadcasts `gnokey maketx call` with an explicit gasWanted override.
func (b *Broadcaster) CallWithGas(ctx context.Context, pkgPath, fn string, args []string, send string, gasWanted uint64) (string, error) {
	if err := validateCall(pkgPath, fn, args, send); err != nil {
		return "", err
	}
	if gasWanted == 0 {
		gasWanted = b.cfg.GasWanted
	}
	if b.cfg.DryRun || b.cfg.KeyName == "" {
		return fmt.Sprintf("dry-run:%s.%s(%d args, gas=%d)", pkgPath, fn, len(args), gasWanted), nil
	}

	b.sendMu.Lock()
	defer b.sendMu.Unlock()

	b.mu.Lock()
	start := b.preferred
	b.mu.Unlock()

	attempts := len(b.remotes)
	if attempts < 3 {
		attempts = 3
	}
	stdin := ""
	if b.cfg.Password != "" {
		stdin = b.cfg.Password + "\n"
	}
	var lastErr error
	for attempt := 0; attempt < attempts; attempt++ {
		if err := ctx.Err(); err != nil {
			return "", err
		}
		remoteIdx, remote := 0, ""
		if len(b.remotes) > 0 {
			remoteIdx = (start + attempt) % len(b.remotes)
			remote = b.remotes[remoteIdx]
		}
		var preSeq uint64
		var hasPreSeq bool
		if b.cfg.SeqQuerier != nil {
			if seq, sErr := b.cfg.SeqQuerier(ctx, remote); sErr == nil {
				preSeq = seq
				hasPreSeq = true
			}
		}
		argv := b.BuildCallArgsWithGas(pkgPath, fn, args, send, remote, gasWanted)
		out, err := func() ([]byte, error) {
			attemptCtx, cancel := context.WithTimeout(ctx, b.cfg.AttemptTimeout)
			defer cancel()
			o, e := b.run(attemptCtx, b.cfg.GnokeyBin, argv, stdin)
			if e == nil && attemptCtx.Err() != nil {
				e = attemptCtx.Err()
			}
			if e != nil && errors.Is(attemptCtx.Err(), context.DeadlineExceeded) {
				e = fmt.Errorf("%w (attempt timeout %s)", e, b.cfg.AttemptTimeout)
			}
			return o, e
		}()
		outStr := strings.TrimSpace(string(out))
		if err == nil {
			if len(b.remotes) > 0 {
				b.mu.Lock()
				b.preferred = remoteIdx
				b.mu.Unlock()
			}
			return outStr, nil
		}
		lastErr = fmt.Errorf("gnokey call %s.%s (remote=%s) failed: %w: %s", pkgPath, fn, remote, err, truncate(outStr, 512))
		if ctx.Err() != nil {
			return "", ctx.Err()
		}
		if isAmbiguousBroadcastErr(outStr, err) {
			if b.cfg.SeqQuerier != nil && hasPreSeq {
				if postSeq, sErr := b.cfg.SeqQuerier(ctx, remote); sErr == nil && postSeq > preSeq {
					return "", fmt.Errorf("gnokey call %s.%s ambiguous broadcast skipped retry (seq %d -> %d): %w", pkgPath, fn, preSeq, postSeq, lastErr)
				} else if sErr != nil {
					return "", lastErr
				}
			} else {
				return "", lastErr
			}
		} else if !isTransientBroadcastErr(outStr, err) {
			return "", lastErr
		}
		if attempt+1 < attempts {
			select {
			case <-ctx.Done():
				return "", ctx.Err()
			case <-time.After(b.cfg.RetryDelay):
			}
		}
	}
	return "", lastErr
}

// DerivePkgAddress deterministically derives the Gno bech32 ("g1...") realm/package address for pkgPath.
func DerivePkgAddress(pkgPath string) string {
	h := sha256.Sum256([]byte("pkgPath:" + pkgPath))
	raw := h[:20]
	const charset = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
	gen := [5]uint32{0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3}

	words := make([]byte, 0, 32)
	acc, bits := 0, 0
	for _, b := range raw {
		acc = (acc << 8) | int(b)
		bits += 8
		for bits >= 5 {
			bits -= 5
			words = append(words, byte((acc>>bits)&31))
		}
	}
	if bits > 0 {
		words = append(words, byte((acc<<(5-bits))&31))
	}

	chkVals := make([]byte, 0, 3+len(words)+6)
	chkVals = append(chkVals, byte('g'>>5), 0, byte('g'&31))
	chkVals = append(chkVals, words...)
	chkVals = append(chkVals, 0, 0, 0, 0, 0, 0)
	chk := uint32(1)
	for _, v := range chkVals {
		top := chk >> 25
		chk = ((chk & 0x1ffffff) << 5) ^ uint32(v)
		for i := 0; i < 5; i++ {
			if (top>>i)&1 != 0 {
				chk ^= gen[i]
			}
		}
	}
	pm := chk ^ 1
	var out strings.Builder
	out.Grow(2 + len(words) + 6)
	out.WriteString("g1")
	for _, w := range words {
		out.WriteByte(charset[w])
	}
	for i := 0; i < 6; i++ {
		out.WriteByte(charset[(pm>>(5*(5-i)))&31])
	}
	return out.String()
}
