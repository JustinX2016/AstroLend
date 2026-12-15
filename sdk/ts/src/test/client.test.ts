import test from "node:test";
import assert from "node:assert/strict";
import { AstroLendClient, GAS_PRESETS, buildGnokeyCli, derivePkgAddress, executeManifest } from "../index.js";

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
});
