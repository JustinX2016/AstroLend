import assert from "node:assert/strict";
import test from "node:test";
import { AstroLendClient, AstroOracleFetcher, applyDeploymentManifest, getNetworkPreset } from "../index.js";

test("AstroOracleFetcher v3 pull and batch validation", async () => {
  const fetcher = new AstroOracleFetcher({
    aggregatorUrl: "https://mock.astro.local",
    fetch: async (url) => {
      if (url.endsWith("/v3/batch")) {
        return new Response(
          JSON.stringify({
            chain_id: "gnoland-1",
            realm_path: "gno.land/r/nym-astro000/astrooracle/oracle_v3",
            committee_epoch: 5,
            timestamp: 1760000000,
            merkle_root_hex: "aa",
            signer_count: 3,
            threshold: 2,
            feeds: [{ feed_id: 4, feed_name: "GNOT/USD", price: 3613500, decimals: 8, flags: 0 }],
            batch_base64: "AQEbatch",
          })
        );
      }
      if (url.includes("/v3/pull/GNOT%2FUSD")) {
        return new Response(
          JSON.stringify({
            chain_id: "gnoland-1",
            realm_path: "gno.land/r/nym-astro000/astrooracle/oracle_v3",
            committee_epoch: 5,
            timestamp: 1760000000,
            merkle_root_hex: "aa",
            signer_count: 3,
            threshold: 2,
            feed: { feed_id: 4, feed_name: "GNOT/USD", price: 3613500, decimals: 8, flags: 0 },
            pull_base64: "AQEpullGnot",
          })
        );
      }
      return new Response(
        JSON.stringify({
          chain_id: "gnoland-1",
          realm_path: "gno.land/r/nym-astro000/astrooracle/oracle_v3",
          committee_epoch: 5,
          timestamp: 1760000000,
          merkle_root_hex: "aa",
          signer_count: 3,
          threshold: 2,
          feed: { feed_id: 4, feed_name: "GNOT/USD", price: 3613500, decimals: 8, flags: 0 },
          pull_base64: "AQEspoof",
        })
      );
    },
  });

  const opts = { version: "v3" as const, maxAgeSec: 60, nowUnixSec: 1760000010, expectedChainId: "gnoland-1" };
  const bundle = await fetcher.fetchPullBundleAuto("GNOT/USD", opts);
  assert.equal(bundle.packed_observations, "AQEpullGnot");
  assert.equal(bundle.median_price, 3613500);

  const prices = await fetcher.fetchPricesUsd8(opts);
  assert.equal(prices["GNOT/USD"], 3613500n);

  await assert.rejects(() => fetcher.fetchPullBundleAuto("ETH/USD", opts), /feed_name mismatch/);
});

test("applyDeploymentManifest v3 switches salp_v2 / alp_v2 / stgnot_v3 and SeniorApprove", () => {
  const net = applyDeploymentManifest(getNetworkPreset("mainnet"), {
    chainId: "gnoland-1",
    oracleVersion: "v3",
    realms: {
      oracleAdapter: "gno.land/r/nym-astro000/astrolend_beta/oracle_adapter_v3",
      adpPerpLp: "gno.land/r/nym-astro000/astrolend_beta/adp_perp_lp_v2",
      swapDesk: "gno.land/r/nym-astro000/astrolend_beta/swap_desk_v3",
      router: "gno.land/r/nym-astro000/astrolend_beta/router_v4",
      storageVault: "gno.land/r/nym-astro000/astrolend_beta/storage_vault_v3",
      adpStgnot: "gno.land/r/nym-astro000/astrolend_beta/adp_stgnot_v3",
    },
  });

  assert.equal(net.oracleVersion, "v3");
  assert.equal(net.tokens.salp?.registryKey, "salp_v2");
  assert.equal(net.tokens.alp?.registryKey, "alp_v2");
  assert.equal(net.tokens.stgnot?.registryKey, "stgnot_v3");

  const cl = new AstroLendClient({ network: net });
  const tx = cl.buildSupplyCollateralTx({
    caller: "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x",
    market: { marketId: "salp_v2_ausd", collKind: 2, collAsset: "salp", collTokenKey: "salp_v2" },
    amount: 1_000_000n,
  });
  assert.equal(tx.messages[0]?.value.func, "SeniorApprove");
});
