// Package astrolock mirrors the live Onyx AstroLock locker realm interface & behavior
// for local unit tests and staged Onyx deployment compilation.
package astrolock

import (
	"strconv"
	"time"

	types "gno.land/p/astrolock/astrolock_types"
	"gno.land/p/nt/avl/v0"
	"gno.land/p/nt/ufmt/v0"
)

type Lock struct {
	ID              uint64
	Kind            types.AssetKind
	Owner           address
	Creator         address
	FeeRecipient    address
	pendingOwner    address
	AdapterID       string
	AssetPath       string
	TokenID         string
	TokenName       string
	TokenSymbol     string
	TokenDecimals   int
	Amount          int64
	WithdrawnAmount int64
	CreatedAt       int64
	StartTime       int64
	UnlockAt        int64
	InfiniteLock    bool
	CooldownSeconds int64
	Withdrawn       bool
	FeeClaimCount   uint64
	LastFeeSummary  string
	Title           string
	Description     string
	adapter         types.PositionAdapter
}

var (
	admin      address
	realmAddr  address
	nextLockID uint64
	locks      avl.Tree
	adapters   avl.Tree
)

func init(cur realm) {
	realmAddr = cur.Address()
	deployer := cur.Previous().Address()
	if !deployer.IsValid() {
		deployer = address("g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x")
	}
	admin = deployer
}

func Admin() address        { return admin }
func RealmAddress() address { return realmAddr }

func padID(id uint64) string {
	s := strconv.FormatUint(id, 10)
	if len(s) >= 20 {
		return s
	}
	const zeros = "00000000000000000000"
	return zeros[:20-len(s)] + s
}

func mustGetLock(id uint64) *Lock {
	v := locks.Get(padID(id))
	if v == nil {
		panic("lock not found")
	}
	return v.(*Lock)
}

func RegisterAdapter(cur realm, adapterID string, adapter types.PositionAdapter) {
	if cur.Previous().Address() != admin {
		panic("unauthorized")
	}
	adapters.Set(adapterID, adapter)
}

func LockLPPosition(
	cur realm,
	adapterID string,
	tokenID string,
	unlockTimestamp int64,
	infiniteLock bool,
	cooldownSeconds int64,
	feeRecipient address,
	title string,
	description string,
) uint64 {
	caller := cur.Previous().Address()
	v := adapters.Get(adapterID)
	if v == nil {
		panic("DEX adapter not registered")
	}
	adp := v.(types.PositionAdapter)
	if err := adp.TransferIn(cross(cur), caller, tokenID); err != nil {
		panic(err.Error())
	}
	if feeRecipient == "" {
		feeRecipient = caller
	}
	meta := adp.PositionInfo(tokenID)
	now := time.Now().Unix()
	nextLockID++
	l := &Lock{
		ID:              nextLockID,
		Kind:            types.AssetLPPosition,
		Owner:           caller,
		Creator:         caller,
		FeeRecipient:    feeRecipient,
		AdapterID:       adapterID,
		AssetPath:       adp.CollectionPath(),
		TokenID:         tokenID,
		TokenName:       meta.PoolName,
		TokenSymbol:     "LP-NFT",
		Amount:          1,
		CreatedAt:       now,
		StartTime:       now,
		UnlockAt:        unlockTimestamp,
		InfiniteLock:    infiniteLock,
		CooldownSeconds: cooldownSeconds,
		Title:           title,
		Description:     description,
		adapter:         adp,
	}
	locks.Set(padID(l.ID), l)
	return l.ID
}

func ProposeLockOwnershipTransfer(cur realm, lockID uint64, newOwner address) {
	caller := cur.Previous().Address()
	l := mustGetLock(lockID)
	if l.Withdrawn || l.Owner != caller || !newOwner.IsValid() || newOwner == realmAddr {
		panic("cannot propose lock transfer")
	}
	l.pendingOwner = newOwner
}

func AcceptLockOwnership(cur realm, lockID uint64) {
	caller := cur.Previous().Address()
	l := mustGetLock(lockID)
	if l.Withdrawn || !l.pendingOwner.IsValid() || caller != l.pendingOwner {
		panic("unauthorized: caller is not pending owner")
	}
	l.Owner = caller
	l.FeeRecipient = caller
	l.pendingOwner = ""
}

func TransferLockOwnership(cur realm, lockID uint64, newOwner address) {
	caller := cur.Previous().Address()
	l := mustGetLock(lockID)
	if l.Withdrawn || l.Owner != caller || !newOwner.IsValid() || newOwner == realmAddr {
		panic("cannot transfer lock ownership")
	}
	l.Owner = newOwner
	l.FeeRecipient = newOwner
	l.pendingOwner = ""
}

func CollectLPFees(cur realm, lockID uint64) string {
	caller := cur.Previous().Address()
	l := mustGetLock(lockID)
	if l.Withdrawn || l.Kind != types.AssetLPPosition {
		panic("invalid lock for fee collection")
	}
	if caller != l.Owner && caller != l.FeeRecipient {
		panic("unauthorized: only lock owner or fee recipient can collect LP fees")
	}
	adp := l.adapter
	summary, err := adp.CollectFees(cross(cur), l.TokenID, l.FeeRecipient)
	if err != nil {
		panic(err.Error())
	}
	l.FeeClaimCount++
	l.LastFeeSummary = summary
	return summary
}

func GetLockJSON(lockID uint64) string {
	l := mustGetLock(lockID)
	status := types.StatusLocked
	if l.Withdrawn {
		status = types.StatusWithdrawn
	} else if l.InfiniteLock {
		status = types.StatusInfinite
	}
	meta := types.PositionMeta{}
	if l.adapter != nil {
		meta = l.adapter.PositionInfo(l.TokenID)
	}
	posJSON := ufmt.Sprintf(
		`{"dexName":"%s","poolName":"%s","poolKey":"%s","token0":"%s","token1":"%s","feeTier":"%s","tickLower":%d,"tickUpper":%d,"liquidity":"%s","unclaimed0":"%s","unclaimed1":"%s"}`,
		types.EscapeJSON(meta.DEXName),
		types.EscapeJSON(meta.PoolName),
		types.EscapeJSON(meta.PoolKey),
		types.EscapeJSON(meta.Token0),
		types.EscapeJSON(meta.Token1),
		types.EscapeJSON(meta.FeeTier),
		meta.TickLower,
		meta.TickUpper,
		types.EscapeJSON(meta.Liquidity),
		types.EscapeJSON(meta.Unclaimed0),
		types.EscapeJSON(meta.Unclaimed1),
	)
	return ufmt.Sprintf(
		`{"id":%d,"kind":"%s","status":"%s","owner":"%s","creator":"%s","feeRecipient":"%s","pendingOwner":"%s","adapterId":"%s","assetPath":"%s","tokenId":"%s","tokenName":"%s","tokenSymbol":"%s","tokenDecimals":%d,"amount":"%d","withdrawn":%t,"feeClaimCount":%d,"lastFeeSummary":"%s","title":"%s","position":%s}`,
		l.ID,
		string(l.Kind),
		string(status),
		types.EscapeJSON(l.Owner.String()),
		types.EscapeJSON(l.Creator.String()),
		types.EscapeJSON(l.FeeRecipient.String()),
		types.EscapeJSON(l.pendingOwner.String()),
		types.EscapeJSON(l.AdapterID),
		types.EscapeJSON(l.AssetPath),
		types.EscapeJSON(l.TokenID),
		types.EscapeJSON(l.TokenName),
		types.EscapeJSON(l.TokenSymbol),
		l.TokenDecimals,
		l.Amount,
		l.Withdrawn,
		l.FeeClaimCount,
		types.EscapeJSON(l.LastFeeSummary),
		types.EscapeJSON(l.Title),
		posJSON,
	)
}
