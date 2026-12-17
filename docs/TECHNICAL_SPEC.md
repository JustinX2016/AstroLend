# AstroLend & Gno Storage Market — Technical Specification (`Gno.land`)

> **Architecture:** 3-Layer Modular Isolated Lending + 4-Layer Gno Storage Market  
> **Target Networks:** Gno.land (`gnoland-1` Mainnet Beta / `onyx-1` Testnet)  
> **Integrated Ecosystem:** `AstroOracle (oracle_v2 + por_v2)` · `AstroUSD (aUSDb / aUSD)` · `AstroPerp v2` · `AstroLock`  
> **Document Version:** `v2.0-spec`

---

## 1. Executive Summary & Design Goals

**AstroLend** is a modular isolated money market, curated liquidity vault (`vault_v2`), atomic routing layer (`router_v3`), and Gno-native **Liquid Storage Deposit Market** written purely in **Gno** for **Gno.land**. It acts as the capital router unifying Gno.land storage economics with DeFi liquidity across the Astro ecosystem:

| Astro Component | Mainnet (`gnoland-1`) / Testnet (`onyx-1`) Role | Integration Purpose in AstroLend |
| :--- | :--- | :--- |
| **AstroOracle (`oracle_v2`)** | `.../astrooracle/oracle_v2` | Signed Ed25519 Pull + Push price feeds (`VerifyAndUpdateIfNewer`, `Decimals == 8`), preventing stale quotes and free-option liquidations. |
| **AstroOracle PoR (`por_v2`)** | `.../astrooracle/por_v2` | Bridge reserve verification (`AssertMintAllowed(reserveID, 0)`), automatically halting stressed bridged borrows while keeping repayments and native assets live. |
| **AstroUSD (`aUSDb` / `ausd`)** | `.../astrousd_beta/ausd` | Decentralized stablecoin (6 decimals) serving as the primary loan asset and storage lease settlement currency. |
| **AstroPerp v2 (`lp_vault`)** | `.../astroperp_v2/lp_vault` | Yield-bearing Perp LP collateral (`adp_perp_lp`) with withdrawal cooldown validation and oracle NAV valuation. |
| **Gno Storage Market (`storage_vault_v2` + `ttl_v2`)** | `.../astrolend_beta/{ttl_v2,storage_vault_v2,bounty_dutch_v2,adp_stgnot_v2,storage_grants_v2,storage_registry}` | Pooled Storage Deposit paymaster issuing `stGNOT`, zero-upfront dApp storage grants, permissionless Dutch-auction TTL sweeping, and self-repaying `stGNOT` collateral. |

### Five Core GnoVM Architectural Principles

1. **No EVM Proxies or `delegatecall`:** Eliminates storage-slot collision risks entirely. State and logic are cleanly split across **Immutable Pure Packages (`p/`)**, an **Immutable Core Ledger (`core_v1`)**, **Pluggable Adapters & Storage Modules**, and **Zero-Migration Curated Vaults (`vault_v2`)**.
2. **Non-Disruptive Upgrades via Curated Vaults:** Interest-rate models (`irm_adaptive`), oracle adapters, and collateral modules (`adp_stgnot_v2`, `adp_perp_lp`) plug in per `MarketID` via `registry`. When migrating liquidity from `core_v1` to future core versions, Curated Vaults reallocate idle capital via timelocked `Reallocate()` without forcing end users to migrate tokens manually.
3. **Deterministic 128-Bit / 192-Bit Integer Math:** Zero floating-point arithmetic (`float64` is never used). All fixed-point calculations use 128-bit/192-bit `MulDivDown` / `MulDivUp` rounding strictly in favor of protocol solvency.
4. **GnoVM Gas & Storage Deposit Discipline:** Bounded vault loops (`MAX_MARKETS_PER_VAULT = 5`), single-verify-per-tx Ed25519 oracle authentication, **Active Delete** on zero balances, and **Expiring State (`ttl_v2`)** with permissionless Dutch-auction sweeping to reclaim locked Storage Deposits.
5. **Strict Market Isolation Firewall:** Each market maintains isolated debt accounting, LLTV, IRM state, and an isolated `InsuranceReserve`; bad debt is strictly contained within its originating market and never draws on the `aUSD` Stability Pool.

---

## 2. Modular Architecture & Acyclic DAG

### 2.1 Gno Storage Market Core Innovation

![Gno Storage Market Core Innovation](gno-storage-market-core-innovation.png)

### 2.2 Combined System Architecture

```mermaid
flowchart TD
    User["User / Borrower / GNOT Holder / dApp Builder"]
    Sweeper["Permissionless Sweeper / Keeper Bot"]

    subgraph L4["LEVELS 4-5: VAULTS, ROUTER & STORAGE ORCHESTRATION"]
        Vault["r/astrolend/vault_v2 (Prime Vault · Timelock · Dual Fee)"]
        Router["r/astrolend/router_v3 (1-Click Loop & Reverse Unwind)"]
        Grants["r/astrolend/storage_grants_v2 (Sponsored dApp Credit Lines)"]
        SReg["r/astrolend/storage_registry (Enrolled TTL Realms)"]
        AdpSt["r/astrolend/adp_stgnot_v2 (Self-Repaying stGNOT Collateral)"]
    end

    subgraph L3["LEVEL 3: PLUGGABLE ADAPTERS, STORAGE VAULT & REGISTRY"]
        Reg["r/astrolend/registry (Active Realms & Parameter Allowlist)"]
        IRM["r/astrolend/irm_adaptive (Adaptive Curve IRM)"]
        Ora["r/astrolend/oracle_adapter (oracle_v2 + por_v2 Guard)"]
        Swap["r/astrolend/swap_desk_v2 (Slippage-Bounded Swap Desk)"]
        AdpPerp["r/astrolend/adp_perp_lp (AstroPerp LP Adapter)"]
        SVault["r/astrolend/storage_vault_v2 (stGNOT GRC-20 & Lease Engine)"]
        Bounty["r/astrolend/bounty_dutch_v2 (Dutch-Auction Sweeper Bounty)"]
    end

    subgraph L2["LEVEL 2: IMMUTABLE CORE"]
        Core["r/astrolend/core_v1 (Isolated Markets, Liquidations, FlashLoan, Invariants)"]
    end

    subgraph L1["LEVEL 1: PURE LIBRARIES (p/astrolend/*)"]
        PFp["fp (U128/I128, MulDivUp/Down, WExp)"]
        PMath["math (Virtual Shares, Adaptive IRM, Dynamic LIF, HF)"]
        PIface["interfaces (AssetAdapter, IRM, PriceOracle, FlashLoanReceiver)"]
        PTypes["types (MarketID SHA256, MarketParams, MarketState, Errors)"]
        PTTL["ttl_v2 (Reusable Expiring State TTL Library)"]
        PSIf["storage_if (Storage Pool & Sweeper Interfaces)"]
    end

    User --> Vault
    User --> Router
    User --> Core
    User --> SVault
    Sweeper --> SVault
    Grants --> SVault
    AdpSt --> SVault
    AdpSt --> Core
    Router --> Core
    Router --> Swap
    Vault --> Core
    Core --> IRM
    Core --> Ora
    Core --> L1
    SVault --> Bounty
    SVault --> L1
```

### 2.3 Acyclic Deployment DAG (Levels 1–5 on `gnoland-1`)

The deployment pipeline compiles and deploys strictly from leaf packages upward with zero circular imports:

1. **Level 1 (`p/`):** `fp`, `types`, `interfaces`, `math`, `ttl_v2`, `storage_if`
2. **Level 2 (`r/`):** `core_v1`
3. **Level 3 (`r/`):** `irm_adaptive`, `oracle_adapter`, `adp_perp_lp`, `swap_desk_v2`, `registry`, `bounty_dutch_v2`, `storage_vault_v2`
4. **Level 4 (`r/`):** `vault_v2`, `router_v3`, `adp_stgnot_v2`, `storage_grants_v2`
5. **Level 5 (`r/`):** `storage_registry`

> **Zero Circular Imports:** `core_v1` never hard-imports `vault_v2`, `router_v3`, `adp_perp_lp`, or `adp_stgnot_v2`. Adapter instances are enabled dynamically via governance-gated adapter allowlists implementing `interfaces.AssetAdapter`.

### 2.4 `Borrow` Execution Sequence (Single-Verify Pull Oracle + PoR Guard)

```mermaid
sequenceDiagram
    actor B as Borrower
    participant Core as core_v1
    participant IRM as irm_adaptive
    participant Ora as oracle_adapter
    participant PoR as astrooracle/por_v2
    participant OV2 as astrooracle/oracle_v2

    B->>Core: Borrow(marketID, assets, shares, onBehalf, receiver, packedObs)
    Core->>Core: enterNonReentrant() & accrueInterest(marketID)
    Core->>IRM: BorrowRate(marketID, marketSnapshot)
    IRM-->>Core: newRatePerSecWAD
    Core->>Ora: AssertBridgeHealthy(params.CollPoRReserveID)
    Ora->>PoR: AssertMintAllowed(reserveID, 0)
    alt Bridge reserve below 100% or manually paused
        PoR-->>Core: panic(ErrBridgeUnhealthy) -> Rollback Tx
    end
    Ora-->>Core: healthy = true
    Core->>Ora: GetPriceUSD8(params.CollFeedID, params.LoanFeedID, packedObs)
    Ora->>OV2: VerifyAndUpdateIfNewer(collObs)
    Note over Ora,OV2: Ed25519 quorum signature verified once per transaction
    OV2-->>Ora: priceUSD8 (Decimals == 8, fresh)
    Ora-->>Core: collPriceUSD8, loanPriceUSD8
    Core->>Core: Verify HF >= 1.0 & Borrow <= min(BorrowCap, Supply)
    Core-->>B: Transfer loan assets & emit Borrow event
```

### 2.5 Zero-Migration Core Upgrade via Curated Vault (`vault_v2`)

```mermaid
sequenceDiagram
    actor U as Lender (holds Prime Vault share)
    actor C as Curator / Guardian
    participant V as vault_v2
    participant C1 as core_v1
    participant C2 as core_v2

    U->>V: Deposit(aUSD) -> Receive vault shares
    V->>C1: Supply(GNOT/aUSD_v1, aUSD)
    C->>V: SubmitCap(marketV2_GNOT_aUSD, capAssets)
    Note over V: Asymmetric Timelock wait (24h+); U can withdraw freely at any time
    C->>V: AcceptCap(marketV2_GNOT_aUSD)
    C->>V: Reallocate([Withdraw(core_v1), Supply(core_v2)])
    V->>C1: Withdraw(idle aUSD)
    V->>C2: Supply(marketV2, aUSD)
    Note over U,V: User keeps existing vault share token with zero manual migration
```

---

## 3. Gno Cross-Realm Security & Contract Specifications

### 3.1 Cross-Realm Caller Authentication Rules

- Every mutating cross-realm entrypoint receives `cur realm` as its first parameter and is invoked with `cross(cur)`.
- Adapters and vault hooks authenticate the immediate previous realm (`cur.Previous().Address() == authorizedCoreOrVaultAddr`) rather than `cur.Origin()`, preventing unauthorized external callers from invoking `TransferIn`, `TransferOut`, or escrow mutations directly.

### 3.2 Pure Core Interfaces (`p/astrolend/types` & `p/astrolend/interfaces`)

```go
package types

const (
    WAD             uint64 = 1_000_000_000_000_000_000 // 1e18
    PriceScale      uint64 = 100_000_000               // 1e8 (AstroOracle oracle_v2)
    BpsScale        uint64 = 10_000                    // 100.00%
    SecPerYear      uint64 = 31_536_000                // 365 * 86400
    MaxFeeBps       uint64 = 2_500                     // Max protocol reserve cut: 25%
    MaxLLTVBps      uint64 = 9_500                     // Max LLTV: 95%
    MinMarketDust   uint64 = 1_000                     // Dust position guard
    MaxVaultMarkets        = 5                         // Bounded O(N) loop for GnoVM gas safety
)
```

Core cross-realm interfaces defined in `p/astrolend/interfaces`:
- `AssetAdapter`: Standardized custody (`TransferIn`, `TransferOut`, `BalanceOf`, `ValidateTransferable`) across native coins (`ugnot`), GRC-20 tokens (`aUSD`, `stGNOT`), Perp LP tranches, and locked LP NFTs.
- `IRM`: Per-market stateful interest rate calculation (`BorrowRate`, read-only `BorrowRateView`).
- `PriceOracle`: Pull-verified oracle resolution (`GetPriceUSD8`, read-only `GetPriceReadOnly`, `AssertBridgeHealthy`, `IsSafeMode`).
- `FlashLoanReceiver`: Single-transaction collateral-free flash-loan callback (`OnAstroFlashLoan`).

### 3.3 Core Lending Realms (`r/astrolend/*`)

- **`core_v1`:** Isolated market creation (`CreateMarket`), lending/borrowing (`Supply`, `Withdraw`, `SupplyCollateral`, `WithdrawCollateral`, `Borrow`, `Repay`), `Liquidate`, `FlashLoan`, `AccrueInterest`, read-only `CheckInvariants()`, and `ExportMarketJSON` / `Render`. `Repay` remains always-open regardless of oracle safe mode or bridge pauses.
- **`registry`:** Protocol parameter allowlist (`EnableLLTV`, `EnableIRM`, `EnableOracle`, `EnableAssetAdapter`) and verified market directory.
- **`oracle_adapter`:** Validates `Decimals == 8`, non-zero prices, freshness windows, deviation bounds, and `por_v2.AssertMintAllowed(reserveID, 0)` bridge checks.
- **`adp_perp_lp` & `adp_astrolock_v2`:** Wraps AstroPerp tranche equity NAV checks (with cooldown enforcement & haircuts) and locked-LP self-repayment adapters (optional on `onyx-1`).
- **`swap_desk_v2` & `router_v3`:** Slippage-bounded swap desk and single-transaction atomic `LeverageLong` (1-Click Loop) / `Deleverage` (1-Click Unwind in both `close_to_ausd` and `keep_collateral` modes).
- **`vault_v2`:** Prime Curated Yield Vault with bounded `WithdrawQueue` (max `5` markets), **Asymmetric Governance Timelock** (risk increases wait `24h+`; risk reductions, cap cuts, and `EmergencyDeallocate` take effect immediately in `0s`), and non-double-counting management + performance fee share minting.

### 3.4 Gno Storage Market Specifications (`ttl_v2` & Storage Realms)

1. **`p/astrolend/ttl_v2`:** Pure reusable expiring-state package allowing any Gno realm to store ephemeral entries paired with block-height/timestamp TTL deadlines, query expired batches deterministically, and prune entries cleanly to reclaim on-chain storage bytes.
2. **`p/astrolend/storage_if`:** Defines canonical interfaces connecting sponsored dApp realms, `storage_vault_v2`, and `bounty_dutch_v2`.
3. **`r/astrolend/storage_vault_v2`:**
   - Accepts native `GNOT` deposits from LPs and mints liquid **`stGNOT`** GRC-20 shares (`DepositGNOT`, `WithdrawGNOT`, `ClaimYield`).
   - Tracks Storage Leases opened for Gno.land dApps (`OpenLease`, `TopUpRent`, `RepayGNOT`, `CloseLease`, `SweepLease`), accruing `aUSD` / `GNOT` lease fees and reclaimed storage GNOT into `stGNOT` NAV.
4. **`r/astrolend/bounty_dutch_v2`:**
   - Computes dynamically escalating Dutch-auction sweep rewards over elapsed expiration time, strictly capped by the reclaimed GNOT amount and minimum vault solvency reserve so sweepers compete efficiently without draining the pool.
5. **`r/astrolend/storage_grants_v2`:**
   - Allows ecosystem treasuries, DAOs, or AstroTeam to create funded grant programs (`CreateGrantProgram`, `FundGrantProgram`, `SponsorRealmLease`, `RouteProtocolRevenue`) subsidizing Storage Deposits for qualifying Gno.land builders.
6. **`r/astrolend/adp_stgnot_v2`:**
   - Connects `stGNOT` into `core_v1` as an isolated collateral asset (`stGNOT / aUSD`), allowing Storage Vault depositors to unlock `aUSD` liquidity while storage yield continuously strengthens collateral health (`HarvestAndRepay` / `ClaimYield`).
7. **`r/astrolend/storage_registry`:**
   - Indexes enrolled dApp realms, active TTL leases, and verified storage programs for off-chain sweepers, the TypeScript SDK, and the Web dApp.

---

## 4. Deterministic 128-Bit Integer Mathematics

All math runs purely in unsigned/signed 128-bit integers (`fp` and `math`) using 192-bit intermediate multiplication (`MulDivDown`, `MulDivUp`).

### 4.1 Virtual Shares Offset & Protocol-Favorable Rounding

Constant virtual offsets ($V_{\text{shares}} = 10^6,\ V_{\text{assets}} = 1$) defend `core_v1`, `vault_v2`, and `storage_vault_v2` against first-depositor inflation attacks:

$$\text{ToSharesDown}(a) = \left\lfloor \frac{a \cdot (S_{\text{tot}} + V_{\text{shares}})}{A_{\text{tot}} + V_{\text{assets}}} \right\rfloor, \qquad \text{ToSharesUp}(a) = \left\lceil \frac{a \cdot (S_{\text{tot}} + V_{\text{shares}})}{A_{\text{tot}} + V_{\text{assets}}} \right\rceil$$

$$\text{ToAssetsDown}(s) = \left\lfloor \frac{s \cdot (A_{\text{tot}} + V_{\text{assets}})}{S_{\text{tot}} + V_{\text{shares}}} \right\rfloor, \qquad \text{ToAssetsUp}(s) = \left\lceil \frac{s \cdot (A_{\text{tot}} + V_{\text{assets}})}{S_{\text{tot}} + V_{\text{shares}}} \right\rceil$$

| Action | Input | Conversion Formula | Rounding Direction |
| :--- | :---: | :--- | :--- |
| **Supply / Deposit** | `assets` | $\text{shares} = \text{ToSharesDown}(\text{assets})$ | Down (never over-mint shares) |
| **Withdraw** | `assets` | $\text{shares} = \text{ToSharesUp}(\text{assets})$ | Up (burn sufficient shares) |
| **Redeem** | `shares` | $\text{assets} = \text{ToAssetsDown}(\text{shares})$ | Down (never over-pay assets) |
| **Borrow** | `assets` | $\text{shares} = \text{ToSharesUp}(\text{assets})$ | Up (record full debt liability) |
| **Repay** | `assets` | $\text{shares} = \text{ToSharesDown}(\text{assets})$ | Down (never under-burn debt) |
| **Repay** | `shares` | $\text{assets} = \text{ToAssetsUp}(\text{shares})$ | Up (collect full principal + accrued interest) |

### 4.2 Adaptive Curve IRM (`irm_adaptive`)

- Target utilization $u^* = 90\%\ (0.9 \times 10^{18})$, curve steepness $C = 4.0$, adaptation speed $k_p = 50.0 / \text{year}$, initial target rate $r_{\text{init}} = 4.0\% / \text{year}$, bounded within $[0.10\%, 200.0\%] / \text{year}$.
- Utilization error:
  $$e = \begin{cases} \dfrac{u - u^*}{\text{WAD} - u^*}, & u \ge u^* \\ \dfrac{u - u^*}{u^*}, & u < u^* \end{cases}$$
- Deterministic $\text{WExp}(x)$ using Cody–Waite range reduction + degree-12 Horner Taylor polynomial on `U128` (`< 1e-15 WAD` relative error).
- Trapezoidal rate-at-target adaptation $\bar{r}_{\text{target}} = \frac{1}{2}(r_{\text{start}} + r_{\text{end}})$ multiplied by piecewise kink factor $g(e)$, then compounded continuously across $\Delta t$ with protocol fee shares minted directly to `TreasuryRecipient` and market `InsuranceReserve`.

### 4.3 Collateral Valuation, Health Factor & Dynamic LIF

- Cross-decimal collateral conversion in loan asset units ($d_c = \text{CollDecimals}, d_\ell = \text{LoanDecimals}$):
  $$V_{\text{coll}\to\ell} = \left\lfloor \frac{\text{Collateral} \cdot P_c \cdot 10^{d_\ell}}{P_\ell \cdot 10^{d_c}} \right\rfloor$$
- Maximum borrowable assets and Health Factor:
  $$B_{\max} = \left\lfloor \frac{V_{\text{coll}\to\ell} \cdot \text{LLTV}_{\text{bps}}}{\text{BPS}} \right\rfloor, \qquad \text{HF} = \frac{B_{\max}}{\text{ToAssetsUp}(\text{BorrowShares})} \ge 1.0$$
- Dynamic Liquidation Incentive Factor ($\beta = 0.30$, capped at `1.15`, split `80%` liquidator / `20%` market `InsuranceReserve`):
  $$\text{LIF}(\text{LLTV}) = \min\left(1.15,\ \frac{1}{1 - \beta \cdot (1 - \text{LLTV})}\right)$$
- **Two-Step Bad Debt Absorption:** Remaining debt after zero collateral is absorbed first by the market's `InsuranceReserve`, and any residual shortfall is isolated strictly to lenders in that single market.

---

## 5. System Invariants, Threat Model & Gas Budgets

### 5.1 On-Chain Invariant Suite (`CheckInvariants`)

1. **Supply-Borrow Solvency:** `TotalSupplyAssets >= TotalBorrowAssets` across every market.
2. **Physical Custody Backing:** Adapter escrow balances always cover net unborrowed supply, `InsuranceReserve`, pending fees, and user collateral.
3. **Share-Zero Parity:** `TotalBorrowShares == 0` implies `TotalBorrowAssets == 0`.
4. **Cap Enforcement:** Supply and borrow caps cannot be exceeded on deposits or borrows.
5. **Vault Queue & Allocation Bounds:** No duplicate queue entries, max 5 markets, per-market vault allocation $\le \text{Cap}_m$.
6. **Non-Reentrancy:** Locked across every external adapter or flash-loan callback.
7. **Storage Hygiene (`Active Delete` & TTL):** Zeroed accounts and swept TTL records delete tree keys cleanly to release storage state.

### 5.2 Multi-Wave Hardening Summary

- **Oracle Stale & Manipulation Resistance:** Requires fresh signed pull prices for `Borrow`, `WithdrawCollateral`, and `Liquidate` with monotonic timestamp/round guards.
- **Bridge Isolation Circuit Breakers:** `por_v2` pauses unhealthy bridged collateral borrowing in 1 block while keeping `Repay` and native `GNOT` / `stGNOT` markets operational.
- **Storage Market Anti-Griefing:** Bounded lease parameters, minimum lease rent thresholds, non-negative equity accounting, and bounded Dutch-auction sweeper bounties (`bounty_dutch_v2`).
- **GnoVM Gas Efficiency:** Single Ed25519 signature verification per tx, 1-hop `WithdrawQueue` ordering on `vault_v2`, and event-based indexing via `chain.Emit(...)` to minimize on-chain storage growth.
