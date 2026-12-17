import test from "node:test";
import assert from "node:assert/strict";
import { packObsPair, parsePoRExportJSON, porHealthFor, validatePriceBundle } from "../oracle.js";

test("AstroOracle bundle validation & packObsPair", () => {
  const now = 1_760_000_010;
  validatePriceBundle(
    {
      feed_id: "GNOT/USD",
      decimals: 8,
      median_price: 200_000_000,
      median_timestamp: now - 5,
      signer_count: 2,
      threshold: 2,
      quorum_met: true,
      packed_observations: "obs1",
    },
    { nowUnixSec: now, maxAgeSec: 60 },
    "GNOT/USD"
  );
  assert.equal(packObsPair("cObs", ""), "cObs");
  assert.equal(packObsPair("", "lObs"), "lObs");
  assert.equal(packObsPair("cObs", "lObs"), "cObs||lObs");
  assert.throws(() =>
    validatePriceBundle({
      feed_id: "GNOT/USD",
      decimals: 8,
      median_price: 200_000_000,
      median_timestamp: now - 5,
      signer_count: 1,
      threshold: 0,
      quorum_met: true,
      packed_observations: "obs1",
    })
  );
});

test("por_v2 snapshot parser & bridge health check", () => {
  const snap = parsePoRExportJSON(
    JSON.stringify({
      chain_id: "onyx-1",
      block_height: 100,
      block_time: 1760000050,
      threshold: 1,
      signer_count: 1,
      reserves: [
        {
          reserve_id: "WETH_BRIDGE",
          min_backing_bps: 10000,
          max_age_sec: 3600,
          has_attestation: true,
          reserves_scaled: 100000000,
          liabilities_scaled: 100000000,
          backing_ratio_bps: 10000,
          timestamp: 1760000000,
        },
      ],
    })
  );
  const st = porHealthFor(snap, "WETH_BRIDGE");
  assert.equal(st.healthy, true);
  assert.equal(porHealthFor(snap, "MISSING").healthy, false);
});
