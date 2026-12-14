# AstroLend — 3-Layer Modular Isolated Lending & Curated Vaults on Gno.land

**AstroLend** is a 3-layer modular isolated money market and curated yield vault protocol built natively in **Gno (`0.9`)** for **Gno.land** (`onyx-1` / `gnoland-1`). It serves as the central capital router connecting **AstroOracle (`oracle_v2` + `por_v2`)**, **AstroUSD (`aUSD`)**, **AstroPerpetual (`sALP`/`ALP`)**, and **AstroLock (`locker`)**.

- Live Web dApp: [https://lend.astroteam.site](https://lend.astroteam.site)
- Ecosystem Partner: [https://stable.astroteam.site](https://stable.astroteam.site)

## Architecture

- **Layer 1 Pure Math & Interfaces (`gno/p/astrolend/*`):** 128-bit integer arithmetic (`U128`/`I128`, 192-bit `MulDiv`), deterministic Cody–Waite + Horner `WExp`, Virtual Shares anti-inflation protection (`1e6` shares / `1` asset offset), Adaptive Curve IRM, Dynamic LIF, and Curated Vault dual-fee accounting.
- **Layer 2 Immutable Core (`gno/r/astrolend/core_v1`):** Acyclic isolated-market settlement ledger (Supply, Withdraw, SupplyCollateral, Borrow, Repay, Liquidate, FlashLoan, 2-step Isolated Bad Debt absorption, Active AVL deletion, 7 on-chain `CheckInvariants()`).
- **Layer 3 Pluggable Modules (`gno/r/astrolend/{irm_adaptive,oracle_adapter,registry}`):** Hot-swappable Adaptive Curve IRM, AstroOracle v2 + PoR v2 bridge circuit breaker + `$1.00` fixed peg with `$0.985` USDC depeg guard, and market registry.
- **Layer 4 Curated Vaults (`gno/r/astrolend/vault_v1`):** Curated yield vaults (`alAUSD`) with `MAX_MARKETS_PER_VAULT = 5`, Asymmetric Timelock (`86400s` for risk increases, `0s` for risk reductions & `EmergencyDeallocate`), zero-migration `core_v1 -> core_v2` reallocation, and Management + Performance fees.
- **Off-Chain Pure Go Services (`offchain/`):** Zero-dependency Go stdlib (`CGO_ENABLED=0`) `astrolend-indexer` (`:8195`), `astrolend-keeper` (`:8194`, dry-run default), `astrolend-solvency` (`:8196`), plus differential fuzzers (`pkg/mathfuzz`).
- **TypeScript SDK (`sdk/ts/`):** Zero-dependency `@astrolend/sdk` with ABCI `vm/qeval` decoders, BigInt math parity, AstroOracle pull-price fetcher, and single-popup Adena multi-message builders.
- **Multilingual Web dApp (`web/`):** React 19 + Vite + Tailwind v4 UI (`EN` / `ZH` / `VI` / `TR`) with Adena Wallet integration.

## Verification & Deployment

```powershell
# Gno packages & realms
cd gno
gno test -v -p 1 ./p/astrolend/fp ./p/astrolend/math ./r/astrolend/core_v1 ./r/astrolend/irm_adaptive ./r/astrolend/oracle_adapter ./r/astrolend/registry ./r/astrolend/vault_v1

# Pure Go services & fuzzers
cd ..\offchain
go test -count=1 -v ./...

# Zero-dependency TypeScript SDK
cd ..\sdk\ts
npm install; npm test

# Stage Onyx-1 workspace
.\scripts\deploy-onyx.ps1 -StageOnly

# Build static linux/amd64 binaries + web bundle
.\scripts\build-vps.ps1
```

## Documentation

- [Technical Specification](docs/TECHNICAL_SPEC.md)
- [Development Plan & Commercial Model](docs/DEVELOPMENT_PLAN.md)
