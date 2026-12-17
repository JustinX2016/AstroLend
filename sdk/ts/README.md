# `@astrolend/sdk`

Zero-dependency TypeScript SDK for **AstroLend** and **Gno Storage Market** on **Gno.land** (`gnoland-1` Mainnet Beta & `onyx-1` Testnet).

- Lossless `uint64` ABCI `vm/qeval` decoders & deterministic BigInt math (`fp` / `math.ts`)
- Built-in AstroOracle Ed25519 Pull-API bundle fetcher & `por_v2` health inspection (`withFreshPrice`, `getPoRSnapshot`)
- Single-popup **Adena Wallet** multi-message transaction manifest builders (`executeManifest`)
- Calibrated `GAS_PRESETS` for isolated lending, Prime Vault, 1-Click Loop/Unwind, and Storage Market transactions

---

## Quickstart

```ts
import { AstroLendClient, executeManifest } from "@astrolend/sdk";

const client = new AstroLendClient({ network: "onyx" }); // or "mainnet"

// 1. Inspect Storage Vault & Isolated Markets
const storageVault = await client.getStorageVault();
const markets = await client.getMarkets();

// 2. Deposit GNOT into the Liquid Storage Vault to mint stGNOT
const depositTx = client.buildVaultDepositGnotTx({
  caller: userAddress,
  ugnotAmount: 50_000_000n, // 50 GNOT
});
await executeManifest(window.adena, depositTx);

// 3. Supply stGNOT collateral & borrow aUSD with fresh signed AstroOracle proof
const stgnotMarket = markets.find((m) => m.collSymbol === "STGNOT")!;
const collTx = client.buildSupplyCollateralTx({
  caller: userAddress,
  market: stgnotMarket,
  amount: 40_000_000n,
});
await executeManifest(window.adena, collTx);

const borrowTx = await client.withFreshPrice(
  "STGNOT/USD",
  (packedObs) =>
    client.buildBorrowTx({
      caller: userAddress,
      market: stgnotMarket,
      assets: 20_000_000n, // 20 aUSD
      packedObs,
    }),
  {},
  "AUSD/USD"
);
await executeManifest(window.adena, borrowTx);
```

---

## Client Capabilities (`AstroLendClient`)

- **Gno Storage Market (`storage_vault_v2`, `storage_grants_v2`, `storage_registry`, `adp_stgnot_v2`):**
  - Reads: `getStorageVault()`, `getStorageLeases()`, `getStorageVaultLender()`, `getStorageVaultInvariant()`, `getStGnotAdapter()`, `getStGnotBalance()`, `getStGnotPendingYield()`, `getStorageGrants()`, `getStorageRegistry()`.
  - Builders: `buildVaultDepositGnotTx`, `buildVaultWithdrawGnotTx`, `buildVaultClaimYieldTx`, `buildVaultOpenLeaseTx`, `buildVaultTopUpRentTx`, `buildVaultRepayGnotTx`, `buildVaultCloseLeaseTx`, `buildVaultSweepLeaseTx`, `buildStGnotHarvestRepayTx`, `buildStGnotClaimYieldTx`, `buildCreateGrantProgramTx`, `buildFundGrantProgramTx`, `buildSponsorRealmLeaseTx`.
- **Isolated Lending & Prime Vault (`core_v1`, `vault_v2`):**
  - Reads: `getMarkets()`, `getMarket()`, `getPosition()`, `getBorrowPositions()`, `getVault()`, `getRegistry()`.
  - Builders: `buildSupplyTx`, `buildWithdrawTx`, `buildSupplyCollateralTx`, `buildWithdrawCollateralTx`, `buildBorrowTx`, `buildRepayTx`, `buildLiquidateTx`, `buildVaultDepositTx`, `buildVaultWithdrawTx`.
- **1-Click Atomic Router & Ecosystem Adapters (`router_v3`, `swap_desk_v2`, `adp_astrolock_v2`):**
  - Reads: `getSwapDesk()`, `getAstroLockAdapter()`, `getAstroLockBalance()`, `getPoRSnapshot()`, `checkInvariants()`.
  - Builders: `buildLeverageLongTx`, `buildDeleverageTx`, `buildProposeAndPledgeLock`, `buildHarvestAndRepay`, `buildBuyoutSeizedLock`.

---

## Development & Testing

```powershell
cd sdk/ts
npm install
npm run typecheck
npm test
```
