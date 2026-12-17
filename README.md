# AstroLend — Gno Storage Market & Modular Isolated Lending on Gno.land

**AstroLend** combines **Gno.land's first Liquid Storage Deposit Market (`stGNOT`)**, a permissionless **Expiring-State (`ttl_v2`) Dutch-Auction Sweeper Network**, and a **3-Layer Modular Isolated Lending & Prime Vault Protocol** built natively in **Gno** for **Gno.land** (`gnoland-1` Mainnet Beta & `onyx-1` Testnet).

- **Live Web dApp (Storage Market, Markets, Prime Vault, Portfolio & Guides):** [https://lend.astroteam.site](https://lend.astroteam.site)
- **Live Indexer Snapshot API:** [https://lend.astroteam.site/api/indexer/v1/overview](https://lend.astroteam.site/api/indexer/v1/overview)
- **Live Solvency & PoR Proof API:** [https://lend.astroteam.site/api/solvency/solvency](https://lend.astroteam.site/api/solvency/solvency)
- **Connected Ecosystem Partners:** [AstroUSD (`stable.astroteam.site`)](https://stable.astroteam.site) · [AstroOracle (`www.astroteam.site`)](https://www.astroteam.site)

---

## 1. Core Innovation: Gno Storage Market

On Gno.land, every byte written to on-chain state requires locking **GNOT** as a **Storage Deposit**. While this prevents unbounded state bloat, it creates two structural bottlenecks: data-intensive dApps (on-chain games, social platforms, orderbooks) must lock scarce treasury capital to scale users, while expired temporary records trap GNOT in bloated state indefinitely.

**Gno Storage Market** turns that protocol-level constraint into a two-sided, composable capital market directly integrated into AstroLend:

![Gno Storage Market Architecture](docs/gno-storage-market-core-innovation.png)

1. **Liquid Storage Paymaster (`storage_vault_v2` · `stGNOT`):** GNOT holders pool liquidity to sponsor Storage Deposits across Gno.land dApps and receive **`stGNOT`**, a liquid GRC-20 receipt token whose exchange rate accrues recurring storage lease fees and reclaimed deposits.
2. **Zero-Upfront Storage Grants & Credit Lines (`storage_grants_v2`, `storage_registry`):** Builders receive sponsored Storage Deposit capacity without locking up their own GNOT treasury, paying predictable lease fees in `aUSD` or `GNOT` scaled to active state consumption.
3. **Expiring State (`ttl_v2`) & Dutch-Auction State Sweeping (`bounty_dutch_v2`):** Any Gno realm can import the reusable pure package `p/.../ttl_v2` to attach deadlines to ephemeral state (filled orders, ended game sessions, expired posts). Once expired, permissionless sweepers prune stale state, unlock trapped GNOT back to the Storage Vault, and earn a dynamically escalating Dutch-auction bounty.
4. **Self-Repaying `stGNOT` Credit (`adp_stgnot_v2`):** `stGNOT` plugs directly into AstroLend's isolated lending core as collateral, enabling holders to borrow `aUSD` liquidity while ongoing storage-market yield continuously strengthens their position.

---

## 2. 3-Layer Modular Lending & Architecture

Legacy lending protocols combine every collateral and debt asset inside a single shared pool—so one compromised bridge or volatile asset creates bad debt for all depositors. AstroLend isolates every collateral/borrow pair while unifying passive liquidity through Curated Vaults and Atomic Routing.

```mermaid
flowchart LR
    Oracle["AstroOracle + PoR v2<br/>Ed25519 Signed Feeds & Reserves"] --> L2
    AUSD["AstroUSD (aUSDb / aUSD)<br/>Decentralized Stablecoin"] --> L3
    Perp["AstroPerp v2<br/>Perp LP Collateral (aLLP)"] --> L2
    DApps["Gno.land dApps<br/>Sponsored Storage & ttl_v2"] --> Storage

    subgraph AstroLend["AstroLend & Gno Storage Market (gnoland-1 Beta)"]
        L3["Layer 4: vault_v2 (Prime Vault, 24h Timelock)<br/>router_v3 (1-Click Loop & Reverse Unwind)"] --> L2
        Storage["Storage Market Suite<br/>storage_vault_v2 (stGNOT) · bounty_dutch_v2<br/>storage_grants_v2 · storage_registry"] --> L2
        L2["Layer 3: irm_adaptive · oracle_adapter<br/>adp_perp_lp · adp_stgnot_v2 · swap_desk_v2 · registry"] --> L1
        L1["Layer 2: core_v1 Immutable Isolated Core<br/>Independent Markets · Virtual Shares · 0.05% Flash Loans"] --> L0
        L0["Layer 1: Pure Packages (p/)<br/>fp · types · interfaces · math · ttl_v2 · storage_if"]
    end
```

---

## 3. Gno.land Mainnet (`gnoland-1`) Production Contract Registry

All **19 production contracts** under namespace `nym-astro000` (`prefix: astrolend_beta`) are deployed and bootstrapped on **Gno.land Mainnet (`gnoland-1`, `https://rpc.gno.land:443`)**. Current GPAS status: **19/19 `LIVE`** with **5 isolated markets** (`GNOT / aUSDb`, `aUSDb / GNOT`, `sALP / aUSDb`, `ALP / aUSDb`, `stGNOT / aUSDb`), **Prime Vault (`vault_v2`)**, **Swap Desk (`swap_desk_v2`)**, and **Gno Storage Market v2** initialized on-chain.

### Pure Packages (`p/` — 6 Packages · All `LIVE`)

| Package | Role | Mainnet URL | Block | GPAS |
| :--- | :--- | :--- | :---: | :---: |
| `fp` | 128-bit/192-bit fixed-point arithmetic (`WExp`, `MulDivUp/Down`) | https://gno.land/p/nym-astro000/astrolend_beta/fp | `2342503` | `LIVE` |
| `types` | Market IDs, parameters, storage & error taxonomy | https://gno.land/p/nym-astro000/astrolend_beta/types | `2342506` | `LIVE` |
| `interfaces` | Standard cross-realm traits (`AssetAdapter`, `IRM`, `PriceOracle`, `FlashLoanReceiver`) | https://gno.land/p/nym-astro000/astrolend_beta/interfaces | `2342510` | `LIVE` |
| `math` | Virtual shares, Adaptive IRM curve, Dynamic LIF & Health Factor | https://gno.land/p/nym-astro000/astrolend_beta/math | `2342514` | `LIVE` |
| `ttl_v2` | Reusable Expiring State (TTL) library for Gno realms | https://gno.land/p/nym-astro000/astrolend_beta/ttl_v2 | `2342518` | `LIVE` |
| `storage_if` | Standard Storage Pool, Lease & Sweeper interfaces | https://gno.land/p/nym-astro000/astrolend_beta/storage_if | `2342521` | `LIVE` |

### Gno Storage Market Production Realms (`r/` — 5 Realms · All `LIVE`)

| Realm | Role | Mainnet URL | Derived Address | Block | GPAS |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `bounty_dutch_v2` | Dutch-auction escalating sweeper bounty controller | https://gno.land/r/nym-astro000/astrolend_beta/bounty_dutch_v2 | `g1skyzl2jcx7l5nmh2lwuh6zsu48v4xp06z0p4u8` | `2342547` | `LIVE` |
| `storage_registry` | Registry of enrolled dApps and TTL realms | https://gno.land/r/nym-astro000/astrolend_beta/storage_registry | `g1zc57dpg47zjcgehye9e7tvudc6ddqeh75z46lr` | `2342572` | `LIVE` |
| `storage_vault_v2` | Liquid Storage Vault (`stGNOT` GRC-20 & lease ledger) | https://gno.land/r/nym-astro000/astrolend_beta/storage_vault_v2 | `g1ya7qyjez2vqtkh9ysg4fzcskfya7f7d0qndslj` | `2342550` | `LIVE` |
| `adp_stgnot_v2` | `stGNOT` collateral adapter (Self-Repaying Storage Credit) | https://gno.land/r/nym-astro000/astrolend_beta/adp_stgnot_v2 | `g1dkaddvg3uqvnwl6vxc9edtepetjvpygkxuyvn9` | `2342565` | `LIVE` |
| `storage_grants_v2` | Sponsored Storage Deposit grants & credit lines | https://gno.land/r/nym-astro000/astrolend_beta/storage_grants_v2 | `g10hvs8t7yvxyzqe48gjhm839ft6al8scnna7366` | `2342568` | `LIVE` |

### Core Lending, Prime Vault & 1-Click Router Realms (`r/` — 8 Realms · All `LIVE`)

| Realm | Role | Mainnet URL | Derived Address | Block | GPAS |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `core_v1` | Immutable isolated lending core & virtual share accounting | https://gno.land/r/nym-astro000/astrolend_beta/core_v1 | `g1r0m44xwtncc339wyp3yzfuptdmta3hmm42ezr9` | `2342525` | `LIVE` |
| `registry` | Protocol market registry & adapter allowlist | https://gno.land/r/nym-astro000/astrolend_beta/registry | `g17m4zs7w8gkjq77cu4r3hpjgzkuafwnxmgrq5s6` | `2342543` | `LIVE` |
| `irm_adaptive` | Adaptive Curve IRM (`90%` target utilization) | https://gno.land/r/nym-astro000/astrolend_beta/irm_adaptive | `g12ka6qsrrxz98dr9w7796rne9rpswgfcvdrvyl3` | `2342529` | `LIVE` |
| `oracle_adapter` | Pull-based Ed25519 AstroOracle + `por_v2` Circuit Breaker | https://gno.land/r/nym-astro000/astrolend_beta/oracle_adapter | `g14a3nw0j820z7kwkrsz6ntzrcshskr6786l2wky` | `2342532` | `LIVE` |
| `adp_perp_lp` | AstroPerp v2 LP tranche collateral adapter | https://gno.land/r/nym-astro000/astrolend_beta/adp_perp_lp | `g1dp666q8yh2969mnk2fnt95jehxu2nzytkgtgqf` | `2342536` | `LIVE` |
| `swap_desk_v2` | Slippage-bounded swap desk for loops & liquidations | https://gno.land/r/nym-astro000/astrolend_beta/swap_desk_v2 | `g1amnmpker57lpyqcwxaks8yry79v9d6t07zfc5y` | `2342539` | `LIVE` |
| `vault_v2` | Curated Prime Yield Vault with 24h asymmetric timelock | https://gno.land/r/nym-astro000/astrolend_beta/vault_v2 | `g10dvgq9fdg4997xr72jwq87cxqmmhyxmnghkdja` | `2342554` | `LIVE` |
| `router_v3` | 1-Click atomic Flash-Loop & Reverse-Unwind router | https://gno.land/r/nym-astro000/astrolend_beta/router_v3 | `g1rcp7du9uc6t32kgz5xadcjjmakfgp2j8wfjgtt` | `2342558` | `LIVE` |

### Integrated Upstream Dependencies (`gnoland-1` · All `LIVE`)

- **AstroUSD (`aUSDb`):** [`ausd`](https://gno.land/r/nym-astro000/astrousd_beta/ausd) · [`cdp_engine`](https://gno.land/r/nym-astro000/astrousd_beta/cdp_engine) · [`stability_pool`](https://gno.land/r/nym-astro000/astrousd_beta/stability_pool) · [`psm`](https://gno.land/r/nym-astro000/astrousd_beta/psm)
- **AstroOracle & PoR v2:** [`types_v2`](https://gno.land/p/nym-astro000/astrooracle/types_v2) · [`oracle_v2`](https://gno.land/r/nym-astro000/astrooracle/oracle_v2) · [`por_v2`](https://gno.land/r/nym-astro000/astrooracle/por_v2)
- **AstroPerp v2:** [`math`](https://gno.land/p/nym-astro000/astroperp_v2/math) · [`types`](https://gno.land/p/nym-astro000/astroperp_v2/types) · [`lp_vault`](https://gno.land/r/nym-astro000/astroperp_v2/lp_vault) · [`engine`](https://gno.land/r/nym-astro000/astroperp_v2/engine)

> **Mainnet Default & Testnet Switcher:** [https://lend.astroteam.site](https://lend.astroteam.site) and `@astrolend/sdk` default to **Gno.land Mainnet (`gnoland-1`, `web/public/deployment-mainnet.json`)**. An interactive **Testnet (`onyx-1`, `astrolend_v3`)** remains selectable directly in the Web UI Header switcher (`web/public/deployment-onyx.json`).

---

## 4. Product Surface, SDK & Off-Chain Services

- **Multilingual Web dApp (`web/`, EN / VI / ZH / TR):**
  - **Overview & Documentation:** High-level introduction to Gno Storage Market, isolated lending, PoR safeguards, and interactive 4-step illustrated product guides (`/docs/guides`).
  - **Gno Storage Market (`/storage`):** Live `stGNOT` exchange rate, pooled GNOT sponsorship capacity, builder storage credit lines, pending Dutch-auction TTL sweeps, and `stGNOT` yield tracking.
  - **Prime Vault (`/earn`) & Isolated Markets (`/markets`):** One-click passive `aUSD` deposits, isolated borrow/supply markets with utilization curves, `1-Click Loop` / `1-Click Unwind` (`Close to aUSD` or `Keep Collateral`), and clean conditional `My Position` earnings/debt views.
  - **Portfolio & Risk Monitor (`/portfolio`, `/risk`):** Net Worth & APY summary, Storage `stGNOT` valuation, read-only **Watch Mode** (`g1...`), live Proof-of-Reserve status, and 24/7 solvency invariants.
- **TypeScript SDK (`sdk/ts/`):** Zero-dependency `@astrolend/sdk` with lossless `uint64` ABCI decoders, deterministic BigInt math helpers, AstroOracle Pull-API client, and single-popup Adena transaction builders. See [`sdk/ts/README.md`](sdk/ts/README.md).
- **Off-Chain Pure-Go Services (`offchain/`):** Static `CGO_ENABLED=0` binaries for `astrolend-indexer`, `astrolend-keeper` (liquidations, interest accrual, and TTL Dutch-auction sweeping), and `astrolend-solvency`. See [`offchain/README.md`](offchain/README.md).

---

## 5. Security Hardening, Testing & Build Commands

Every production contract and off-chain component underwent multi-wave security hardening ahead of `gnoland-1` submission:
- **Share-Inflation & Rounding Protection:** Virtual offsets ($V_{\text{shares}} = 10^6, V_{\text{assets}} = 1$), checked 128-bit/192-bit integer arithmetic, and strict protocol-favorable rounding across `core_v1`, `vault_v2`, and `storage_vault_v2`.
- **Oracle & PoR Isolation:** Single-verify signed Ed25519 price updates with freshness bounds and `por_v2` bridge circuit breakers (`Repay` and native `GNOT` / `stGNOT` markets always remain unaffected).
- **Bounded Sweeper Bounties & Grants:** Per-realm storage grant caps, epoch rent accounting, and bounded Dutch-auction payout curves to prevent bounty draining or griefing.

```powershell
# 1. Run Gno unit & filetest suites
cd gno
gno test -v -p 1 ./p/astrolend/fp ./p/astrolend/math ./p/astrolend/ttl_v2 ./r/astrolend/core_v1 ./r/astrolend/irm_adaptive ./r/astrolend/oracle_adapter ./r/astrolend/adp_perp_lp ./r/astrolend/adp_stgnot_v2 ./r/astrolend/adp_astrolock_v2 ./r/astrolend/swap_desk_v2 ./r/astrolend/registry ./r/astrolend/vault_v2 ./r/astrolend/router_v3 ./r/astrolend/bounty_dutch_v2 ./r/astrolend/storage_vault_v2 ./r/astrolend/storage_grants_v2 ./r/astrolend/storage_registry

# 2. Run Pure Go off-chain tests & differential fuzzers
cd ..\offchain
go test -count=1 -v ./...

# 3. Run TypeScript SDK typecheck & unit tests
cd ..\sdk\ts
npm install; npm run typecheck; npm test

# 4. Typecheck & build Web dApp
cd ..\web
npm install; npm run typecheck; npm run build

# 5. Stage Mainnet Beta / Onyx packages or verify live GPAS status
cd ..
.\scripts\deploy-mainnet.ps1 -CheckGPAS
.\scripts\deploy-mainnet.ps1 -StageOnly
```

---

## 6. Protocol Economics & Roadmap

- **Sustainable Real-Yield Fee Streams (Zero Inflationary Emissions):**
  1. **Storage Lease Fees & Grant Spreads:** Recurring `aUSD` / `GNOT` storage usage fees paid by enrolled dApps accrue primarily to `stGNOT` holders alongside a transparent protocol treasury cut.
  2. **Dutch-Auction Reclamation Efficiency:** Open sweepers discover the lowest gas-plus-margin cost to unlock expired Storage Deposits back into the vault.
  3. **Isolated Lending & Vault Fees:** Market reserve cuts (`10%–15%`), liquidation insurance reserve splits (`20%` of LIF), flash-loan fees (`0.05%`), Prime Vault dual fees on net realized yield, and atomic swap-desk execution spreads.
- **Execution Roadmap:**
  1. **Done (`gnoland-1` Mainnet Beta Live & `onyx-1` Testnet):** Modular 3-layer core, 4-layer Gno Storage Market suite, multi-wave security hardening, GPAS activation of all **19/19 production contracts** on `gnoland-1`, on-chain bootstrap of 5 isolated markets + `stGNOT` / `aUSDb` modules, and Mainnet-default Web UI & SDK.
  2. **Next (Ecosystem Growth & Sweepers):** Enable funded Mainnet Sweeper Keepers (`DRY_RUN=false` with dedicated Mainnet keeper wallet) and launch builder `ttl_v2` onboarding grants via `storage_grants_v2`.
  3. **Decentralization & Scale:** Permissionless B2B White-Label Curated Vaults (`80/20` split), external third-party audit, and multisig timelock governance handover.

---

## Further Reading

- [Technical Specification (`docs/TECHNICAL_SPEC.md`)](docs/TECHNICAL_SPEC.md)
- [Development Plan & Commercial Model (`docs/DEVELOPMENT_PLAN.md`)](docs/DEVELOPMENT_PLAN.md)
- [TypeScript SDK Documentation (`sdk/ts/README.md`)](sdk/ts/README.md)
- [Off-Chain Indexer, Keeper & Solvency Services (`offchain/README.md`)](offchain/README.md)
