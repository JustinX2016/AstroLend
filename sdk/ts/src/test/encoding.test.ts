import test from "node:test";
import assert from "node:assert/strict";
import {
  derivePkgAddress,
  isGnoAddress,
  parseJSONLossless,
  qevalBigInt,
  qevalBool,
  qevalError,
  qevalString,
} from "../encoding.js";

test("bech32 & derivePkgAddress", () => {
  const addr = derivePkgAddress("gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v1/core_v1");
  assert.equal(isGnoAddress(addr), true);
  assert.equal(isGnoAddress("g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x"), true);
  assert.equal(isGnoAddress("invalid"), false);
});

test("qeval decoders and lossless uint64 JSON", () => {
  assert.equal(qevalString(`("hello world" string)`), "hello world");
  assert.equal(qevalBigInt(`(12345678901234567890 uint64)`), 12345678901234567890n);
  assert.equal(qevalBool(`(true bool)`), true);
  assert.equal(qevalError(`(nil error)`), null);
  assert.equal(qevalError(`("astrolend: broken" *errors.errorString)`), "astrolend: broken");

  const obj = parseJSONLossless<{ rate: string }>(`{"rate":1234567890123456789}`);
  assert.equal(obj.rate, "1234567890123456789");
});
