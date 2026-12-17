import test from "node:test";
import assert from "node:assert/strict";
import {
  AstroLendClient,
  GAS_PRESETS,
  NETWORKS,
  buildGnokeyCli,
  decodeStoragePool,
  decodeTTLBoard,
  derivePkgAddress,
  executeManifest,
  isLeverageSupportedMarket,
  packObsPair,
  parseJSONLossless,
} from "../index.js";

const ALICE = "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x";

test("Adena 1-popup manifest builders & gnokey CLI", async () => {
  const cl = new AstroLendClient({ network: "onyx" });

  // GRC-20 collateral deposit bundles Approve + SupplyCollateral
  const colTx = cl.buildSupplyCollateralTx({
    caller: ALICE,
    market: {
      marketId: "mkt_weth_ausd",
      collKind: 1,
      collAsset: "weth",
      collTokenKey: cl.config.tokens.weth!.registryKey,
    },
    amount: 50_000_000n,
  });
  assert.equal(colTx.messages.length, 2);
  assert.equal(colTx.messages[0]!.value.func, "Approve");
  assert.equal(colTx.messages[0]!.value.args[0], derivePkgAddress(cl.config.realms.coreV1));
  assert.equal(colTx.messages[1]!.value.func, "SupplyCollateral");

  // Native ugnot collateral sets send coin with 1 message
  const gnotTx = cl.buildSupplyCollateralTx({
    caller: ALICE,
    market: { marketId: "mkt_gnot_ausd", collKind: 0, collAsset: "ugnot", collTokenKey: "" },
    amount: 100_000_000n,
  });
  assert.equal(gnotTx.messages.length, 1);
  assert.equal(gnotTx.messages[0]!.value.send, "100000000ugnot");

  // [P1-8] Custom adapter collateral (sALP kind=2) uses SeniorApprove targeting adpPerpLp
  const salpTx = cl.buildSupplyCollateralTx({
    caller: ALICE,
    market: { marketId: "mkt_salp_ausd", collKind: 2, collAsset: "salp", collTokenKey: "salp" },
    amount: 500_000_000n,
  });
  assert.equal(salpTx.messages.length, 2);
  assert.equal(salpTx.messages[0]!.value.pkg_path, cl.config.realms.perpLpVault);
  assert.equal(salpTx.messages[0]!.value.func, "SeniorApprove");
  assert.equal(salpTx.messages[0]!.value.args[0], derivePkgAddress(cl.config.realms.adpPerpLp!));

  // ALLP (kind=2) skips perpLpVault.Approve and emits atomic 3-msg ReservePledge -> TransferLockOwnership -> PledgeLock
  const allpColTx = cl.buildSupplyCollateralTx({
    caller: ALICE,
    market: { marketId: "mkt_allp_ausd", collKind: 2, collAsset: "allp", collTokenKey: "allp" },
    amount: 10_000_000n,
  });
  assert.equal(allpColTx.messages.length, 1);
  assert.equal(allpColTx.messages[0]!.value.func, "SupplyCollateral");

  const pledgeTx = cl.buildProposeAndPledgeLock({ caller: ALICE, lockId: 2, packedObs: "obs_gnot" });
  assert.equal(pledgeTx.messages.length, 3);
  assert.equal(pledgeTx.messages[0]!.value.pkg_path, cl.config.realms.adpAstroLock);
  assert.equal(pledgeTx.messages[0]!.value.func, "ReservePledge");
  assert.equal(pledgeTx.messages[1]!.value.pkg_path, cl.config.realms.astrolock);
  assert.equal(pledgeTx.messages[1]!.value.func, "TransferLockOwnership");
  assert.equal(pledgeTx.messages[1]!.value.args[1], derivePkgAddress(cl.config.realms.adpAstroLock!));
  assert.equal(pledgeTx.messages[2]!.value.pkg_path, cl.config.realms.adpAstroLock);
  assert.equal(pledgeTx.messages[2]!.value.func, "PledgeLock");

  // Wave 3 1-Click LeverageLong bundles SeniorApprove + SetAuth(true) + LeverageLong + SetAuth(false)
  const levTx = cl.buildLeverageLongTx({
    caller: ALICE,
    market: { marketId: "mkt_salp_ausd", collKind: 2, collAsset: "salp", collTokenKey: "salp" },
    userCollAmt: 1_000_000_000n,
    flashAusdAmt: 1_500_000_000n,
    minCollSwapped: 1_490_000_000n,
    packedObs: "obs1||obs2",
  });
  assert.equal(levTx.messages.length, 4);
  assert.equal(levTx.messages[0]!.value.func, "SeniorApprove");
  assert.equal(levTx.messages[1]!.value.func, "SetAuthorization");
  assert.equal(levTx.messages[1]!.value.args[1], "true");
  assert.equal(levTx.messages[2]!.value.func, "LeverageLong");
  assert.equal(levTx.messages[3]!.value.func, "SetAuthorization");
  assert.equal(levTx.messages[3]!.value.args[1], "false");

  // Borrow uses onyx-calibrated gas preset
  const borrowTx = cl.buildBorrowTx({
    caller: ALICE,
    marketId: "mkt_weth_ausd",
    assets: 500_000_000n,
    packedObs: "signed_obs",
  });
  assert.equal(borrowTx.gasWanted, GAS_PRESETS.borrow);
  const cli = buildGnokeyCli(borrowTx, "onyx-1", cl.config.rpcUrl, "mykey");
  assert.equal(cli.includes("-func='Borrow'"), true);

  // executeManifest enforces active chainId fail-closed
  await assert.rejects(
    executeManifest(
      {
        AddEstablish: async () => ({ status: "success" }),
        GetAccount: async () => ({ status: "success", data: { address: ALICE, chainId: "wrong-chain" } }),
        DoContract: async () => ({ status: "success", data: { hash: "abc" } }),
      },
      borrowTx,
      { expectedChainId: "onyx-1", expectedCaller: ALICE }
    ),
    /wrong-chain/
  );

  // Storage Pool decoders & 1-popup tx builders
  const sp = decodeStoragePool({
    address: "g1sp000",
    paused: false,
    ausd_token_key: "ausd",
    storage_price_ugnot: 100,
    total_gnot_assets: 15_000_000,
    total_leased_gnot: 5_000_000,
    idle_ugnot: 10_000_000,
    total_shares: 15_000_000,
    utilization_bps: 3333,
    rent_apr_bps: 713,
    min_coll_ratio_bps: 13500,
    liq_ratio_bps: 11000,
    protocol_fee_bps: 1500,
    total_pruned_items: 2,
    total_freed_bytes: 512,
    active_lease_count: 1,
    leases: [{ lease_id: 1, label: "AstroBoard", leased_ugnot: 5_000_000, active: true, has_prunable: true, expired_count: 1 }],
  });
  assert.equal(sp.totalGnotAssets, 15_000_000n);
  assert.equal(sp.leases[0]!.label, "AstroBoard");

  const bd = decodeTTLBoard({
    address: "g1bd000",
    bound_lease_id: 1,
    total_entries: 2,
    active_entries: 1,
    expired_entries: 1,
    stored_bytes: 500,
    total_pruned: 2,
    total_freed_bytes: 512,
    entries: [{ key: "p-00000001", expired: true, est_bytes: 256 }],
  });
  assert.equal(bd.expiredEntries, 1n);

  const openLeaseTx = cl.buildStorageOpenLeaseTx({
    caller: ALICE,
    label: "AstroBoard Demo",
    targetRealmPath: cl.config.realms.ttlDemoV1,
    sponsorAddr: ALICE,
    leasedUgnot: 5_000_000n,
    ausdDeposit: 15_000_000n,
    packedObs: "gnot_obs||usdc_obs",
  });
  assert.equal(openLeaseTx.messages.length, 2);
  assert.equal(openLeaseTx.messages[0]!.value.func, "Approve");
  assert.equal(openLeaseTx.messages[1]!.value.func, "OpenLease");

  const sweepTx = cl.buildStorageSweepTx({ caller: ALICE, leaseId: 1n, maxItems: 25, minBountyAusd: 100_000n, packedObs: "obs_gnot" });
  assert.equal(sweepTx.messages[0]!.value.func, "SweepLease");
  assert.deepEqual(sweepTx.messages[0]!.value.args, ["1", "25", "100000", "obs_gnot"]);
  assert.equal(cl.config.tokens.alAusd?.decimals, 9);
  assert.equal(cl.config.prefix, "astrolend_v3");
  const buyoutTx = cl.buildBuyoutSeizedLock({ caller: ALICE, lockId: 7n, maxAusdPay: 50_000_000n, packedObs: "obs1||obs2" });
  assert.equal(buyoutTx.messages.length, 2);
  assert.equal(buyoutTx.messages[1]!.value.func, "BuyoutSeizedLock");
  assert.ok(cl.config.realms.storagePool?.endsWith("/storage_pool_v2"));
  assert.ok(cl.config.realms.ttlDemo?.endsWith("/ttl_demo_v2"));
  assert.ok(cl.config.realms.router?.endsWith("/router_v3"));
  assert.ok(cl.config.realms.vaultV1.endsWith("/vault_v2"));
  assert.ok(cl.config.realms.swapDeskV1?.endsWith("/swap_desk_v2"));
  assert.ok(cl.config.realms.adpAstroLock?.endsWith("/adp_astrolock_v2"));

  // PostEphemeral on ttl_demo_v2 bundles 1-popup Approve(0.20 aUSD) + PostEphemeral
  const postTx = cl.buildPostEphemeralTx({
    caller: ALICE,
    category: "LIMIT_ORDER",
    title: "Order #99",
    payload: "amount=12345678901234567890",
    ttlSec: 60,
  });
  assert.equal(postTx.messages.length, 2);
  assert.equal(postTx.messages[0]!.value.func, "Approve");
  assert.equal(postTx.messages[0]!.value.args[1], "200000");
  assert.equal(postTx.messages[1]!.value.func, "PostEphemeral");
  assert.ok(buildGnokeyCli(sweepTx, "onyx-1", "https://rpc.onyx.testnets.gno.land:443").includes("-max-deposit=10000000ugnot"));

  // [P0-3] parseJSONLossless never corrupts 16+ digit numbers inside JSON strings
  const parsed = parseJSONLossless<{ bigIntField: string; payload: string }>(
    `{"bigIntField":12345678901234567890,"payload":"order:12345678901234567890,foo:[12345678901234567]"}`
  );
  assert.equal(parsed.bigIntField, "12345678901234567890");
  assert.equal(parsed.payload, "order:12345678901234567890,foo:[12345678901234567]");

  // packObsPair deduplicates identical feeds
  assert.equal(packObsPair("obsA", "obsA"), "obsA");
  assert.equal(packObsPair("obsA", "obsB"), "obsA||obsB");

  // stGNOT collateral uses storageVaultV2.ApproveShares(adpStgnotV2) & builds storage grants / dutch sweep txs
  assert.equal(cl.config.tokens.stgnot?.decimals, 9);
  assert.ok(cl.storageVaultRealm?.endsWith("/storage_vault_v2"));
  assert.ok(cl.stGnotAdapterRealm?.endsWith("/adp_stgnot_v2"));
  assert.ok(cl.storageGrantsRealm?.endsWith("/storage_grants_v2"));
  assert.ok(cl.ttlShowcaseRealm?.endsWith("/ttl_showcase_v2"));
  assert.ok(cl.vaultRealm.endsWith("/vault_v2"));
  assert.ok(cl.swapDeskRealm?.endsWith("/swap_desk_v2"));
  assert.ok(cl.routerRealm?.endsWith("/router_v3"));

  const stgCollTx = cl.buildSupplyCollateralTx({
    caller: ALICE,
    market: { marketId: "mkt_stgnot", collKind: 2, collAsset: "stgnot", collTokenKey: "stgnot" },
    amount: 500_000_000_000n,
  });
  assert.equal(stgCollTx.messages.length, 2);
  assert.equal(stgCollTx.messages[0]!.value.pkg_path, cl.storageVaultRealm);
  assert.equal(stgCollTx.messages[0]!.value.func, "ApproveShares");
  assert.equal(stgCollTx.messages[1]!.value.func, "SupplyCollateral");

  // stGNOT onBehalf != caller auto-populates behalf:<onBehalf>
  const bob = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";
  const stgBehalfTx = cl.buildSupplyCollateralTx({
    caller: ALICE,
    onBehalf: bob,
    market: { marketId: "mkt_stgnot", collKind: 2, collAsset: "stgnot", collTokenKey: "stgnot" },
    amount: 100_000_000_000n,
  });
  assert.equal(stgBehalfTx.messages[1]!.value.args[3], `behalf:${bob}`);

  // Leverage gating + mainnet preset check
  assert.equal(isLeverageSupportedMarket({ collKind: 2, collAsset: "stgnot", collTokenKey: "stgnot" }), false);
  assert.equal(isLeverageSupportedMarket({ collKind: 2, collAsset: "allp_v2", collTokenKey: "allp_v2" }), false);
  assert.equal(isLeverageSupportedMarket({ collKind: 1, collAsset: "weth", collTokenKey: "weth" }), true);
  assert.throws(() =>
    cl.buildLeverageLongTx({
      caller: ALICE,
      market: { marketId: "mkt_stgnot", collKind: 2, collAsset: "stgnot", collTokenKey: "stgnot" },
      userCollAmt: 100_000_000n,
      flashAusdAmt: 100_000_000n,
      minCollSwapped: 1n,
      packedObs: "obs",
    })
  );
  assert.equal(NETWORKS.mainnet.chainId, "gnoland-1");
  assert.equal(NETWORKS.mainnet.namespace, "nym-astro000");
  assert.equal(NETWORKS.mainnet.realms.ausd, "gno.land/r/nym-astro000/astrousd_beta/ausd");
  assert.equal(NETWORKS.mainnet.realms.perpLpVault, "gno.land/r/nym-astro000/astroperp_v2/lp_vault");
  assert.equal(NETWORKS.mainnet.tokens.ausd.symbol, "aUSDb");
  assert.equal(NETWORKS.mainnet.realms.adpAstroLock, "");
  assert.equal(NETWORKS.mainnet.realms.mockWeth, "");
  assert.equal(NETWORKS.mainnet.realms.mockIbcUsdc, "");

  const grantRevTx = cl.buildRouteProtocolRevenueTx({ caller: ALICE, leaseId: 4n, amountAusd: 10_000_000n });
  assert.equal(grantRevTx.messages.length, 2);
  assert.equal(grantRevTx.messages[0]!.value.func, "Approve");
  assert.equal(grantRevTx.messages[1]!.value.pkg_path, cl.storageGrantsRealm);
  assert.equal(grantRevTx.messages[1]!.value.func, "RouteProtocolRevenue");

  const dutchSweepTx = cl.buildVaultSweepLeaseTx({ caller: ALICE, leaseId: 4n, maxItems: 25, minBountyAusd: 500_000n, packedObs: "gnot_obs" });
  assert.equal(dutchSweepTx.messages[0]!.value.pkg_path, cl.storageVaultRealm);
  assert.deepEqual(dutchSweepTx.messages[0]!.value.args, ["4", "25", "500000", "gnot_obs"]);

  const harvestStgTx = cl.buildStGnotHarvestRepayTx({ caller: ALICE, marketId: "mkt_stgnot" });
  assert.equal(harvestStgTx.messages[0]!.value.pkg_path, cl.stGnotAdapterRealm);
  assert.equal(harvestStgTx.messages[0]!.value.func, "HarvestAndRepay");

  const defaultClient = new AstroLendClient();
  assert.equal(defaultClient.config.id, "mainnet");
  assert.equal(defaultClient.config.chainId, "gnoland-1");
  assert.equal(defaultClient.config.tokens.ausd.symbol, "aUSDb");
  assert.equal(defaultClient.config.realms.ttlDemo, "");
});
