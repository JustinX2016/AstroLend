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
