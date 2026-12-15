// PKGPATH: gno.land/r/astrolend/flash_ft
package flash_ft

import (
	"chain"
	"testing"
	"time"

	"gno.land/r/astrolend/core_v1"
	"gno.land/r/ausd/ausd"
)

type testFlashRecv struct {
	addr address
	mode string // "ok", "underpay", "reenter"
}

func (r *testFlashRecv) ReceiverAddress() address { return r.addr }

func (r *testFlashRecv) OnAstroFlashLoan(cur realm, _ address, _ string, amount, fee uint64, _ string) error {
	if r.mode == "reenter" {
		core_v1.FlashLoan(cross(cur), ausd.RegistryKey, r, 1_000_000, "")
	}
	repay := amount + fee
	if r.mode == "underpay" {
		repay = amount + fee - 1
	}
	ausd.Transfer(cross(cur), core_v1.Address(), int64(repay))
	return nil
}

func setCtx(caller address) {
	ctx := testing.GetContext()
	ctx.ChainID = "dev"
	ctx.Height = 100
	ctx.Time = time.Unix(1700000105, 0)
	ctx.OriginCaller = caller
	ctx.CurrentRealm = testing.NewUserRealm(caller)
	testing.SetContext(ctx)
}

func main(cur realm) {
	ftAddr := chain.PackageAddress("gno.land/r/astrolend/flash_ft")
	adm := ausd.Admin()
	setCtx(adm)
	ausd.SetMinter(cross(cur), adm, true)
	ausd.SetGlobalDebtCap(cross(cur), 10_000_000_000)
	ausd.Mint(cross(cur), ftAddr, 10_000_000)
	ausd.Mint(cross(cur), core_v1.Address(), 1_000_000_000)

	setCtx(ftAddr)
	recv := &testFlashRecv{addr: ftAddr, mode: "ok"}
	fee := core_v1.FlashLoan(cross(cur), ausd.RegistryKey, recv, 100_000_000, "")
	println("fee:", fee)

	// Reentrancy check
	recv.mode = "reenter"
	r1 := revive(func() {
		core_v1.FlashLoan(cross(cur), ausd.RegistryKey, recv, 10_000_000, "")
	})
	println("reenter:", r1 != nil)

	// Underpay check
	recv.mode = "underpay"
	r2 := revive(func() {
		core_v1.FlashLoan(cross(cur), ausd.RegistryKey, recv, 10_000_000, "")
	})
	println("underpay:", r2 != nil)
}

// Output:
// fee: 50000
// reenter: true
// underpay: true
