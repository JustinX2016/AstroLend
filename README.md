# AstroLend — 3-Layer Modular Isolated Lending, Curated Vaults & 1-Click Leverage on Gno.land

**AstroLend** is a 3-layer modular isolated money market, curated yield vault (`alAUSD`), and atomic flash-looping router built natively in **Gno (`v1.9`)** for **Gno.land** (`onyx-1` Testnet → `gnoland-1` Mainnet). It acts as the central liquidity router linking **AstroOracle (`oracle_v2` + `por_v2`)**, **AstroUSD (`aUSD`)**, **AstroPerpetual (`sALP`/`ALP`)**, and **AstroLock (`locker`)**.

- **Live Web dApp (v2 + Portfolio + 1-Click Loop/Unwind):** [https://lend.astroteam.site](https://lend.astroteam.site)
- **Live Indexer Snapshot API:** [https://lend.astroteam.site/api/indexer/v1/overview](https://lend.astroteam.site/api/indexer/v1/overview)
- **Live Solvency Proof API:** [https://lend.astroteam.site/api/solvency/solvency](https://lend.astroteam.site/api/solvency/solvency)
- **Ecosystem Partners:** [AstroUSD (`stable.astroteam.site`)](https://stable.astroteam.site) · [AstroOracle (`www.astroteam.site`)](https://www.astroteam.site)

---

## 1. Problems Solved & 3-Layer Architecture

Legacy lending protocols combine all collateral and debt inside a single monolithic pool—if one volatile collateral asset crashes or an oracle lags, losses ripple across every depositor, and protocol upgrades require painful manual user migrations. AstroLend eliminates contagion via strict pair isolation while preserving seamless passive yield via Curated Vaults.

```mermaid
flowchart LR
    Oracle["AstroOracle + PoR v2<br/>Ed25519 Signed Feeds & Reserves"] --> L2
    AUSD["AstroUSD (aUSD)<br/>Decentralized Stablecoin"] --> L3
    Perp["AstroPerpetual (sALP / ALP)<br/>Senior & Junior Perp LP"] --> L2

    subgraph AstroLend["AstroLend 3-Layer Modular Protocol (astrolend_v2)"]
        L3["Layer 3: vault_v1 (alAUSD, 24h Timelock)<br/>& router_v1 (1-Click Leverage / Deleverage)"] --> L2
        L2["Layer 2: irm_adaptive · oracle_adapter<br/>adp_perp_lp · swap_desk_v1 · registry"] --> L1
        L1["Layer 1: core_v1 Immutable Core Ledger<br/>5 Isolated Markets · Virtual Shares · 0.05% Flash Loans"]
    end
```

### Layer Breakdown
- **Layer 1 Pure Math & Interfaces (`gno/p/astrolend/*`):** 128-bit/192-bit deterministic integer arithmetic (`fp`), SHA-256 market IDs & error taxonomy (`types`), cross-realm adapter traits (`interfaces`), and Virtual Shares (`1e6` / `1e6`), Adaptive IRM, Dynamic LIF (capped at `15%`), and Health Factor math (`math`).
- **Layer 2 Immutable Core (`gno/r/astrolend/core_v1`):** Acyclic isolated-market accounting kernel (`Supply`, `Withdraw`, `SupplyCollateral`, `Borrow`, `Repay`, `Liquidate`, `FlashLoan`), two-step bad debt absorption (market `insurance_reserve` absorbs losses before socialized reduction), physical custody balance checks, and 7 on-chain `CheckInvariants()` assertions.
- **Layer 3 Pluggable Modules (`gno/r/astrolend/{irm_adaptive,oracle_adapter,adp_perp_lp,swap_desk_v1,registry}`):**
  - `irm_adaptive`: Stateful Adaptive Curve IRM automatically steering each market toward `90%` target utilization.
  - `oracle_adapter`: Pull-based multi-signer Ed25519 signature verification (`oracle_v2`), Proof-of-Reserve circuit breaker (`por_v2`), and `$1.00` fixed `AUSD/USD` peg with `$0.985` `USDC/USD` depeg guard.
  - `adp_perp_lp`: Reads live Senior (`sALP`) and Junior (`ALP`) tranche NAV directly from `astroperp_v3/lp_vault` and enforces withdrawal cooldown checks.
  - `swap_desk_v1`: Atomic fixed-spread (`20 bps`) liquidity desk enabling slippage-bounded `LeverageLong` and `Deleverage` without external DEX dependencies.
- **Layer 4 Vaults & 1-Click Router (`gno/r/astrolend/{vault_v1,router_v1}`):**
  - `vault_v1` (`AstroLend Prime aUSD` / `alAUSD`): `MAX_MARKETS_PER_VAULT = 5`, Asymmetric Timelock (`86400s` to raise caps/fees, `0s` to cut exposure or `EmergencyDeallocate`), dual non-double-counting fees (`0.5%` Mgmt + `10%` Perf on net yield only), and zero-migration `Reallocate` across core versions.
  - `router_v1`: Single-popup atomic Flash-Looping (`LeverageLong`) and unwinding (`Deleverage` in both `close_to_ausd` and `keep_collateral` modes).

---

## 2. Live `onyx-1` Deployment Registry (`astrolend_v2`)

Deployed & bootstrapped on `2026-12-15T01:39:45Z` (source: [`web/public/deployment-onyx.json`](web/public/deployment-onyx.json)):

| Level | Package / Realm | `onyx-1` Package Path | Derived Address | Height | Status |
| :---: | :--- | :--- | :--- | :---: | :---: |
| L1 | `fp` | `gno.land/p/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/fp` | — | — | `active` |
| L1 | `types` | `gno.land/p/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/types` | — | — | `active` |
| L1 | `interfaces` | `gno.land/p/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/interfaces` | — | — | `active` |
| L1 | `math` | `gno.land/p/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/math` | — | — | `active` |
| L2 | `core_v1` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/core_v1` | `g1qrtwzp7ee7r7sa7fc255rtjypay9yay8d5p3lq` | `1867052` | `active` |
| L3 | `irm_adaptive` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/irm_adaptive` | `g14xf0hq6u0e4s04mptppea2ttyfu427l7qtrylg` | `1867064` | `active` |
| L3 | `oracle_adapter` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/oracle_adapter` | `g1v0u0qa9vnmlnvxlx9ngf0y740j2rzukc7vtgra` | `1867077` | `active` |
| L3 | `adp_perp_lp` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/adp_perp_lp` | `g1pu6vkhcyycnjmxm3tq98n7fr4tgpu0naa6rn2d` | `1867090` | `active` |
| L3 | `swap_desk_v1` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/swap_desk_v1` | `g1vc9mfpn99m3w3wmcrg3p9rkw4dkxk02su08eqz` | `1867104` | `active` |
| L3 | `registry` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/registry` | `g19gd93klvlmyrxd7sqqhklg3cnv7sqhnrjaddwm` | `1867116` | `active` |
| L4 | `vault_v1` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/vault_v1` | `g15gxwlts7t4mpzfde3mtxq0jjlwppkfxpc0ut89` | `1867129` | `active` |
| L4 | `router_v1` | `gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v2/router_v1` | `g1wmn4uj556rzedx59cmlr2jwqfd6g3hxk6r0ak6` | `1867141` | `active` |

- **Connected Ecosystem Realms:** `ausd_v3` (`ausd`, `mock_weth`, `mock_ibcusdc`), `astrooracle/{oracle_v2,por_v2}`, `astroperp_v3/{lp_vault,engine}`.

---

## 3. Isolated Markets & Live On-Chain Proof

| Market Pair | Market ID | LLTV | Reserve Cut | Oracle / Safety Guard |
| :--- | :--- | :---: | :---: | :--- |
| **`wETH / aUSD`** | `84dcdd7a7c7bf56ab45b9d869a317dec` | `82%` | `10%` | `ETH/USD` (`oracle_v2`) + PoR `WETH_BRIDGE` |
| **`GNOT / aUSD`** | `c5bcd0da74da1efdba91130aaceae067` | `75%` | `10%` | `GNOT/USD` (`oracle_v2`) |
| **`aUSD / GNOT`** | `d8f8c81b4fad0371debeca6c0e9c703f` | `75%` | `10%` | `AUSD/USD` (`$1.00` peg + `$0.985` USDC guard) |
| **`sALP / aUSD`** *(Senior Perp LP)* | `002664c4c093f2295c73436caa82b33d` | `70%` | `12%` | `perp_nav_v1` (`adp_perp_lp` live NAV + cooldown) |
| **`ALP / aUSD`** *(Junior Perp LP)* | `c1a26baa32d62ff0b49f51a7ee12514b` | `60%` | `15%` | `perp_nav_v1` (`adp_perp_lp` live NAV + cooldown) |

- **Proven Atomic `LeverageLong` on `onyx-1`:** Height `1867405` (`V32/XWx8LjrRMMuqgfO6uYv/uYH4C7KjdWm62ZEuwxQ=`, `373,138,821` gas) — opened a `2.0x` position on `sALP / aUSD` (`999.999999 sALP` total collateral, `500.25 aUSD` borrowed including `0.25 aUSD` flash fee) in one transaction, followed by `SetAuthorization(false)` (`1867407`) with `CheckInvariants()` balanced across `core_v1`, `vault_v1`, and `swap_desk_v1`.
- **Prime Vault Parity:** Seeded `5,000 aUSD` at exact `1:1` share issuance (`5,000 alAUSD`), earning real borrower interest continuously from `wETH/aUSD`.

---

## 4. Product Surface, SDK & Off-Chain Services

- **Multilingual Web dApp (`web/`, EN / VI / ZH / TR):**
  - **Overview & Earn (`alAUSD`):** Live TVL/borrow KPIs, Vault allocation caps, 1-click `aUSD` deposit & redemption.
  - **Isolated Markets & `1-Click Loop` / `1-Click Unwind`:** Supports partial/full debt unwinds (`25%–100%`) in both **`Close to aUSD`** and **`Repay & Keep Collateral`** modes, selectable slippage tolerance (`0.5% / 1.0% / 2.0%`), live `Swap Desk Liquidity` & spread guards, and simulated post-action Health Factor & Liquidation Price.
  - **Portfolio Command Center:** Combined Net Worth, Weighted Net APY, collateral/leverage risk cards with deep-link quick actions, Vault + Direct Supply overview, 6 token balances, persistent Recent Activity log, and cross-page **Read-Only Watch Mode** (inspect any `g1...` address or live demo wallet without connecting Adena).
  - **Risk & Docs:** Real-time invariant monitor, PoR backing status, interactive 4-tab documentation center.
- **TypeScript SDK (`sdk/ts/`):** Zero-dependency `@astrolend/sdk` with lossless `uint64` ABCI `vm/qeval` decoders, BigInt `math.ts` (`quoteFlashLoop`, `quoteDeleverage`, `healthFactorWad`, `liquidationPriceUsd8`), AstroOracle pull-price fetcher, and single-popup Adena multi-message builders (`GAS_PRESETS` calibrated from live `onyx-1` benchmarks, `450M` gas for `leverageLong`/`deleverage`).
- **Off-Chain Pure Go Services (`offchain/`, `CGO_ENABLED=0`):**
  - `astrolend-indexer` (`127.0.0.1:8195`): Polls markets, vault, Perp LP NAVs, PoR, and invariants into `/api/indexer/v1/overview`.
  - `astrolend-keeper` (`127.0.0.1:8194`): Periodic `AccrueInterest`, vault fee harvests, and liquidation monitor (`DRY_RUN=true` safe default).
  - `astrolend-solvency` (`127.0.0.1:8196`): Continuous core, vault & swap-desk invariant monitor + PoR guard status at `/api/solvency/solvency`.

---

## 5. Verification, Testing & Deployment

```powershell
# 1. Run Gno contract & math test suites
cd gno
gno test -v -p 1 ./p/astrolend/fp ./p/astrolend/math ./r/astrolend/core_v1 ./r/astrolend/irm_adaptive ./r/astrolend/oracle_adapter ./r/astrolend/adp_perp_lp ./r/astrolend/swap_desk_v1 ./r/astrolend/registry ./r/astrolend/vault_v1 ./r/astrolend/router_v1

# 2. Run Pure Go off-chain tests & differential fuzzers
cd ..\offchain
go test -count=1 -v ./...

# 3. Run TypeScript SDK unit tests & build
cd ..\sdk\ts
npm install; npm test

# 4. Typecheck & build Web dApp
cd ..\web
npm install; npm run typecheck; npm run build

# 5. Stage Onyx-1 packages / Build static Linux VPS artifacts
cd ..
.\scripts\deploy-onyx.ps1 -StageOnly
.\scripts\build-vps.ps1
```

---

## 6. Commercial Revenue Model & Roadmap

- **6 Real-Yield Revenue Streams:** Protocol Reserve Cut (`10%–15%`), Liquidation Insurance Split (`20%` of LIF), Flash-Loan Fee (`0.05%`), Prime Vault Dual Fees (`0.5%` Mgmt + `10%` Perf on net yield), B2B White-Label Vaults (`80%` Curator / `20%` Platform), and Swap Desk Spreads (`0.20%`) + Future LP Credit Fees.
- **Execution Track:**
  1. **Done (`astrolend_v2` + Unwind & Portfolio UX):** 3-layer core, `adp_perp_lp`, `swap_desk_v1`, `router_v1` `LeverageLong`/`Deleverage`, `1-Click Unwind` UI, `Portfolio` Watch Mode, and full `EN/VI/ZH/TR` Docs.
  2. **Phase 1 (Next):** Same-block verified oracle price caching (target `< 200M` loop gas), funded live Keeper (`DRY_RUN=false`), PoR & liquidation chaos drills, VPS watchdogs.
  3. **Phase 2:** `adp_astrolock` Self-Repaying LP loans + `router_v1` GnoSwap AMM / AstroUSD PSM aggregation.
  4. **Phase 3–4:** B2B Vault Factory (`80/20`), Multisig Timelock handover, differential fuzzing (`1M+` runs), external security audit & guarded `gnoland-1` Mainnet launch.

## Further Reading

- [Technical Specification](docs/TECHNICAL_SPEC.md)
- [Development Plan & Commercial Model](docs/DEVELOPMENT_PLAN.md)
