# AstroLend & Gno Storage Market — Development Plan & Economic Model

> **Architecture:** 3-Layer Modular Isolated Lending + 4-Layer Gno Storage Market  
> **Networks:** Gno.land Mainnet Beta (`gnoland-1`) & Onyx Testnet (`onyx-1`)  
> **Document Version:** `v2.0`

---

## 1. Market Risk Matrix & Real-Yield Commercial Model

### 1.1 Isolated Market Risk Parameter Matrix

| Collateral / Loan Pair | LLTV | Dynamic LIF Total Incentive | Reserve Factor (`FeeBps`) | Oracle Feed (`oracle_v2`) | PoR Guard (`por_v2`) | Contagion Firewall |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| **`stGNOT / aUSD`** | `78.00%` | `7.07%` | `10%` (`1000`) | `STGNOT/USD` (`GNOT/USD` × `stGNOT NAV`) | — | Self-repaying storage vault receipt collateral; isolated borrow cap |
| **`GNOT / aUSD`** | `75.00%` | `8.11%` | `10%` (`1000`) | `GNOT/USD` | — | Pull oracle freshness + deviation check |
| **`wETH / aUSD`** | `82.00%` | `5.71%` | `10%` (`1000`) | `ETH/USD` | `WETH_BRIDGE` | Reverts borrows immediately if bridge backing drops `< 100%` |
| **`aUSD / GNOT`** | `75.00%` | `8.11%` | `12%` (`1200`) | `AUSD/USD` (`$1.00` peg + depeg guard) | `IBCUSDC_BRIDGE` | Prohibits self-collateralized `aUSD/aUSD` loops |
| **`sALP / aUSD`** *(Senior Perp LP)* | `70.00%` | `9.89%` | `12%` (`1200`) | `perp_nav_v1` + `10%` Haircut | — | Enforces `lp_vault` 15-minute withdrawal cooldown on deposit |
| **`ALP / aUSD`** *(Junior Perp LP)* | `60.00%` | `13.64%` | `15%` (`1500`) | `perp_nav_v1` + `15%` Haircut | — | Tighter borrow cap protecting lenders against Perp trader PnL spikes |
| **`ALLP / aUSD`** *(AstroLock LP, Onyx-1)* | `40.00%` | `15.00%` *(capped)* | `15%` (`1500`) | Fair-LP `128-bit` geometric mean + `15%` Haircut | — | Non-destructive liquidation transfers Lock NFT ownership without unlocking DEX LP |

### 1.2 Multi-Stream Real-Yield Commercial Model (Zero Inflationary Emissions)

All protocol revenue streams derive directly from real on-chain demand across Gno Storage Market and AstroLend Lending:

| Revenue Stream | Layer / Realm | Mechanism & Fee Structure | Allocation |
| :--- | :--- | :--- | :--- |
| **1. Storage Lease Fees** | Storage Market (`storage_vault_v2`) | Recurring `aUSD` / `GNOT` rent charged to enrolled dApps sponsoring on-chain state | Accrues predominantly to `stGNOT` depositors + transparent protocol treasury cut |
| **2. Storage Grants & Credit Spreads** | Storage Market (`storage_grants_v2`) | Program administration & credit sponsorship spreads on funded ecosystem storage grants | Protocol Treasury & Storage Vault yield boost |
| **3. Dutch-Auction Sweeper Efficiency** | Storage Market (`bounty_dutch_v2`) | Competitive Dutch-auction pricing reclaims expired Storage Deposits at minimum viable bounty cost | Unlocked GNOT returns directly to `storage_vault_v2` NAV |
| **4. Isolated Lending Reserve Cut** | Lending Core (`core_v1`) | `10%–15%` reserve cut minted as supply shares on borrower interest accrual | Split between Protocol Treasury & per-market `InsuranceReserve` |
| **5. Liquidation Insurance Split** | Lending Core (`core_v1`) | `20%` of Dynamic LIF (`1.14%–3.00%` of seized collateral) | `100%` added to the liquidated market's `InsuranceReserve` |
| **6. Flash-Loan & Atomic Router Fees** | Core & Router (`core_v1`, `router_v3`, `swap_desk_v2`) | `0.05%` flash-loan fee + slippage-bounded `20 bps` swap-desk spread | Split between market lenders and Protocol Treasury |
| **7. Prime Vault & B2B White-Label Vaults** | Curated Vaults (`vault_v2`) | `0.5%` annual management fee + `10%` performance fee strictly on net realized yield (`80%` Curator / `20%` Platform on B2B vaults) | Vault Curators & Protocol Treasury |

### 1.3 Governance & Timelock Separation

- **Isolated Core (`core_v1`):** `Admin` governs `FeeBps`, caps, and allowlisted adapters behind multisig/timelock control. `Guardian` can pause new `Supply` or `Borrow` during emergencies, but **cannot** pause `Repay`, disable `Liquidate`, or access user escrow balances.
- **Curated Vault (`vault_v2`):** Separates `Owner`, `Curator` (adds markets or raises caps only after a `24h–72h` Timelock), `Allocator` (rebalances liquidity strictly within approved market caps), and `Guardian` (instant `0s` `EmergencyDeallocate` or cap reduction).
- **Storage Market (`storage_vault_v2`, `storage_grants_v2`, `bounty_dutch_v2`):** Bounded lease/grant caps and capped Dutch-auction reward curves prevent unconstrained parameter changes.

---

## 2. Repository Structure & Shared Off-Chain Infrastructure

### 2.1 Repository Layout

```text
AstroLend/
├── gno/
│   ├── gnowork.toml
│   ├── p/astrolend/
│   │   ├── fp/                   # Deterministic U128/I128, MulDivUp/Down, WExp
│   │   ├── types/                # MarketID SHA256, MarketParams, MarketState, Errors
│   │   ├── interfaces/           # AssetAdapter, IRM, PriceOracle, FlashLoanReceiver
│   │   ├── math/                 # VirtualShares, Adaptive IRM math, Dynamic LIF, HF
│   │   ├── ttl_v2/               # Reusable Expiring State (TTL) pure package
│   │   └── storage_if/           # Storage Vault, Lease & Sweeper interfaces
│   ├── r/astrolend/
│   │   ├── core_v1/              # Immutable Isolated Lending Core
│   │   ├── irm_adaptive/         # Stateful Adaptive Curve IRM (90% target)
│   │   ├── oracle_adapter/       # AstroOracle oracle_v2 + por_v2 Circuit Breaker
│   │   ├── adp_perp_lp/          # AstroPerp v2 LP tranche collateral adapter
│   │   ├── adp_stgnot_v2/        # stGNOT self-repaying collateral adapter
│   │   ├── adp_astrolock_v2/     # AstroLock LP NFT adapter (Onyx-1)
│   │   ├── swap_desk_v2/         # Slippage-bounded swap desk
│   │   ├── registry/             # Active market & adapter allowlist registry
│   │   ├── vault_v2/             # Prime Curated Yield Vault (Asymmetric Timelock)
│   │   ├── router_v3/            # 1-Click Atomic Loop & Reverse-Unwind router
│   │   ├── storage_vault_v2/     # Liquid Storage Vault (stGNOT GRC-20 & leases)
│   │   ├── bounty_dutch_v2/      # Dutch-auction TTL sweeper bounty controller
│   │   ├── storage_grants_v2/    # dApp Storage Deposit grant & credit lines
│   │   └── storage_registry/     # Enrolled dApp & TTL realm registry
│   └── p|r/astrooracle|ausd|astroperp/  # Local mirrors for deterministic `gno test`
├── offchain/                     # Pure Go stdlib services (CGO_ENABLED=0)
│   ├── cmd/
│   │   ├── astrolend-indexer/    # REST snapshot indexer (/api/indexer/v1/overview)
│   │   ├── astrolend-keeper/     # Interest accrual, liquidations & TTL Dutch sweeping
│   │   └── astrolend-solvency/   # Continuous invariant & PoR prover (/api/solvency/solvency)
│   ├── pkg/{gno, oracle, store, mathfuzz, indexer, keeper, solvency}
│   └── deploy/                   # Systemd unit files, nginx configs & watchdog script
├── sdk/ts/                       # Zero-dependency TypeScript SDK (@astrolend/sdk)
├── web/                          # React + Vite + Adena dApp (EN / VI / ZH / TR)
├── video/                        # Remotion 4 procedural motion-graphics promo video
├── scripts/
│   ├── deploy-onyx.ps1           # Stage, test, deploy & bootstrap on onyx-1
│   ├── deploy-mainnet.ps1        # CheckGPAS, stage, deploy & bootstrap on gnoland-1
│   └── build-vps.ps1             # Cross-compile static linux/amd64 service binaries
└── docs/
    ├── TECHNICAL_SPEC.md
    ├── DEVELOPMENT_PLAN.md
    └── gno-storage-market-core-innovation.png
```

### 2.2 Shared Off-Chain Service Architecture

| Service | Local Bind Port | Role & Upstream Source |
| :--- | :---: | :--- |
| `astrooracle-api` (Mainnet / Onyx) | `:18080` / `:8791` | Signed AstroOracle Pull-API (`gnoland-1` on `:18080`, `onyx-1` on `:8791`) |
| `astrolend-keeper` | `:8194` | Autonomous block keeper (`AccrueInterest`, liquidations, and expired TTL sweeps) |
| `astrolend-indexer` | `:8195` | Consolidated JSON snapshot API powering [lend.astroteam.site](https://lend.astroteam.site) |
| `astrolend-solvency` | `:8196` | Real-time core, vault, swap-desk, storage-vault & `por_v2` invariant verifier |

---

## 3. Execution Status & Mainnet Roadmap

```mermaid
flowchart LR
    P1["Phase 1-3 (Done)<br/>Core + Vault + Router + 4-Layer Storage Market<br/>Verified on onyx-1"] --> P4["Phase 4 (Done)<br/>Multi-Wave Security Hardening<br/>19/19 Production Contracts LIVE & Bootstrapped on gnoland-1"]
    P4 --> P5["Phase 5 (Next)<br/>Funded Mainnet Keeper<br/>Builder Storage Grants via storage_grants_v2"]
    P5 --> P6["Phase 6 (Scale)<br/>B2B White-Label Vault Factory<br/>External Audit & Multisig Handover"]
```

### Completed Milestones
- **Core Lending, Vault & 1-Click Routing (`gnoland-1` & `onyx-1` Live):** Deployed isolated markets, `vault_v2`, `swap_desk_v2`, `router_v3` (`LeverageLong` / `Deleverage` with `Close to aUSD` & `Keep Collateral`), and `adp_perp_lp` (plus `adp_astrolock_v2` on `onyx-1`).
- **4-Layer Gno Storage Market Suite:** Implemented and activated `ttl_v2`, `storage_if`, `storage_vault_v2` (`stGNOT`), `bounty_dutch_v2`, `adp_stgnot_v2`, `storage_grants_v2`, and `storage_registry`.
- **Off-Chain Automation & Multilingual UX:** Shipped pure-Go indexer/keeper/solvency services with systemd watchdog auto-recovery, `@astrolend/sdk` (defaulting to `gnoland-1` Mainnet), and EN/VI/ZH/TR Web UI with Mainnet/Onyx network switcher and illustrated step-by-step product guides.
- **Security Hardening & `gnoland-1` Mainnet Beta Launch:** Completed multi-wave contract, economics, and off-chain audits; achieved **19/19 `LIVE`** GPAS approval under `nym-astro000/astrolend_beta` and bootstrapped all 5 isolated markets (`GNOT/aUSDb`, `aUSDb/GNOT`, `sALP/aUSDb`, `ALP/aUSDb`, `stGNOT/aUSDb`) + Storage Suite v2 on `gnoland-1`.

### Upcoming Milestones
1. **Mainnet Autonomous Keeper & Builder Grants:** Provision a dedicated funded `gnoland-1` keeper wallet (`DRY_RUN=false`) for live liquidations and `ttl_v2` sweeps, and fund onboarding grants via `storage_grants_v2` for Gno.land gaming, social, and orderbook teams.
2. **B2B Curated Vault Factory & Governance Decentralization:** Enable permissionless third-party DAO vaults (`80/20` curator/platform split), complete external third-party audits, and hand over admin powers to multisig timelock governance.

---

## 4. Testing, Differential Fuzzing & Security Gates

### 4.1 Smart Contract & Math Parity Verification
- **Gno Unit & Filetests (`gno test -v -p 1`):** Full coverage across `fp`, `math`, `ttl_v2`, `core_v1`, `irm_adaptive`, `oracle_adapter`, `adp_perp_lp`, `adp_stgnot_v2`, `adp_astrolock_v2`, `swap_desk_v2`, `registry`, `vault_v2`, `router_v3`, `storage_vault_v2`, `bounty_dutch_v2`, `storage_grants_v2`, and `storage_registry`.
- **Go Differential Math Fuzzers (`offchain/pkg/mathfuzz`):**
  - `FuzzWExpAccuracy`: Verifies pure-integer `WExp(x)` against IEEE-754 `math.Exp` within `< 1e-13` relative error.
  - `FuzzAdaptiveIRMConservation`: Verifies rate clamping inside `[r_min, r_max]` and monotonic interest accrual.
  - `FuzzVirtualSharesInflation`: Verifies first-depositor inflation resistance with $V_{\text{shares}} = 10^6, V_{\text{assets}} = 1$.
  - `FuzzLiquidationLIFAndBadDebt`: Verifies `InsuranceReserve` priority absorption before isolated debt socialization.

### 4.2 Operational & Solvency Gates
- **PoR Circuit Breaker Isolation:** Verified on `onyx-1` that pausing a bridged reserve halts bridged borrowing in 1 block while keeping `Repay`, `Liquidate`, `GNOT`, and `stGNOT` markets `100%` operational.
- **24/7 Solvency Verification:** `astrolend-solvency` continuously validates all core, vault, swap-desk, storage-vault, and PoR invariants before public release upgrades.
