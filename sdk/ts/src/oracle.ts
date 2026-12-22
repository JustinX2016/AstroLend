import { parseJSONLossless, toBig, toBool, toNum, toStr } from "./encoding.js";
import { BPS_SCALE, MAX_UINT64 } from "./math.js";
import type {
  AllPricesResponse,
  BatchV3Response,
  OracleVersion,
  PoRGuardReason,
  PoRHealthStatus,
  PoRReserve,
  PoRSnapshot,
  PriceBundle,
  PullOptions,
  PullV3Response,
} from "./types.js";

const DEFAULT_MAX_AGE_SEC = 60;
const SAFE_FEED_ID_RE = /^[A-Za-z0-9/_-]{1,64}$/;

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface AstroOracleFetcherOptions {
  aggregatorUrl: string;
  timeoutMs?: number;
  fetch?: FetchLike;
}

export function assertSafeFeedId(feedId: string): string {
  const clean = feedId.trim();
  if (!SAFE_FEED_ID_RE.test(clean)) throw new Error(`invalid feedID: "${feedId}"`);
  return clean;
}

export function validatePriceBundle(bundle: PriceBundle, opts: PullOptions = {}, expectedFeedId?: string): void {
  if (!bundle.feed_id) throw new Error("AstroOracle bundle missing feed_id");
  if (expectedFeedId && bundle.feed_id !== expectedFeedId) {
    throw new Error(`AstroOracle feed_id mismatch: got "${bundle.feed_id}", expected "${expectedFeedId}"`);
  }
  const minSigners = opts.minSigners ?? bundle.threshold ?? 0;
  if (minSigners < 1 || !bundle.quorum_met || bundle.signer_count < minSigners) {
    throw new Error(`AstroOracle quorum not met for ${bundle.feed_id}: ${bundle.signer_count}/${minSigners}`);
  }
  if (!Number.isFinite(bundle.median_price) || bundle.median_price <= 0) {
    throw new Error(`AstroOracle bundle for ${bundle.feed_id} has invalid median_price=${bundle.median_price}`);
  }
  if (!Number.isFinite(bundle.median_timestamp) || bundle.median_timestamp <= 0) {
    throw new Error(`AstroOracle bundle for ${bundle.feed_id} has invalid median_timestamp=${bundle.median_timestamp}`);
  }
  if (!bundle.packed_observations) {
    throw new Error(`AstroOracle bundle for ${bundle.feed_id} missing packed_observations`);
  }
  if (bundle.decimals !== 8) {
    throw new Error(`AstroOracle bundle for ${bundle.feed_id} has decimals=${bundle.decimals}, expected 8`);
  }
  const maxAge = opts.maxAgeSec ?? DEFAULT_MAX_AGE_SEC;
  if (maxAge > 0) {
    const now = opts.nowUnixSec ?? Math.floor(Date.now() / 1000);
    const age = now - bundle.median_timestamp;
    if (age < -30) throw new Error(`AstroOracle bundle timestamp too far in future for ${bundle.feed_id}: skew=${-age}s`);
    if (age > maxAge) throw new Error(`AstroOracle bundle stale for ${bundle.feed_id}: age=${age}s > ${maxAge}s`);
  }
}

export function validatePullV3Response(
  res: PullV3Response,
  opts: PullOptions = {},
  expectedFeedId?: string
): void {
  if (opts.expectedChainId && res.chain_id && res.chain_id !== opts.expectedChainId) {
    throw new Error(`AstroOracle v3 chain_id mismatch: got "${res.chain_id}", want "${opts.expectedChainId}"`);
  }
  if (opts.expectedRealmPath && res.realm_path && res.realm_path !== opts.expectedRealmPath) {
    throw new Error(`AstroOracle v3 realm_path mismatch: got "${res.realm_path}", want "${opts.expectedRealmPath}"`);
  }
  if (!res.feed || !res.feed.feed_name) throw new Error("AstroOracle v3 pull missing feed metadata");
  if (expectedFeedId && res.feed.feed_name !== expectedFeedId) {
    throw new Error(`AstroOracle v3 feed_name mismatch: got "${res.feed.feed_name}", expected "${expectedFeedId}"`);
  }
  const minSigners = opts.minSigners ?? res.threshold ?? 2;
  if (minSigners < 1 || res.signer_count < minSigners) {
    throw new Error(`AstroOracle v3 quorum not met for ${res.feed.feed_name}: ${res.signer_count}/${minSigners}`);
  }
  if (!Number.isFinite(res.feed.price) || res.feed.price <= 0) {
    throw new Error(`AstroOracle v3 invalid price for ${res.feed.feed_name}: ${res.feed.price}`);
  }
  if (res.feed.decimals !== 8) {
    throw new Error(`AstroOracle v3 decimals=${res.feed.decimals} for ${res.feed.feed_name}, expected 8`);
  }
  if (!Number.isFinite(res.timestamp) || res.timestamp <= 0) {
    throw new Error(`AstroOracle v3 invalid timestamp for ${res.feed.feed_name}: ${res.timestamp}`);
  }
  if (!res.pull_base64 || !res.pull_base64.trim()) {
    throw new Error(`AstroOracle v3 missing pull_base64 for ${res.feed.feed_name}`);
  }
  const maxAge = opts.maxAgeSec ?? DEFAULT_MAX_AGE_SEC;
  if (maxAge > 0) {
    const now = opts.nowUnixSec ?? Math.floor(Date.now() / 1000);
    const age = now - res.timestamp;
    if (age < -30) throw new Error(`AstroOracle v3 timestamp too far in future for ${res.feed.feed_name}: skew=${-age}s`);
    if (age > maxAge) throw new Error(`AstroOracle v3 pull stale for ${res.feed.feed_name}: age=${age}s > ${maxAge}s`);
  }
}

export function validateBatchV3Response(res: BatchV3Response, opts: PullOptions = {}): void {
  if (opts.expectedChainId && res.chain_id && res.chain_id !== opts.expectedChainId) {
    throw new Error(`AstroOracle v3 chain_id mismatch: got "${res.chain_id}", want "${opts.expectedChainId}"`);
  }
  if (opts.expectedRealmPath && res.realm_path && res.realm_path !== opts.expectedRealmPath) {
    throw new Error(`AstroOracle v3 realm_path mismatch: got "${res.realm_path}", want "${opts.expectedRealmPath}"`);
  }
  const minSigners = opts.minSigners ?? res.threshold ?? 2;
  if (minSigners < 1 || res.signer_count < minSigners) {
    throw new Error(`AstroOracle v3 batch quorum not met: ${res.signer_count}/${minSigners}`);
  }
  if (!Number.isFinite(res.timestamp) || res.timestamp <= 0) {
    throw new Error(`AstroOracle v3 batch invalid timestamp: ${res.timestamp}`);
  }
  if (!res.batch_base64 || !res.batch_base64.trim()) {
    throw new Error("AstroOracle v3 batch missing batch_base64");
  }
  if (!Array.isArray(res.feeds) || res.feeds.length === 0) {
    throw new Error("AstroOracle v3 batch has no feeds");
  }
  const maxAge = opts.maxAgeSec ?? DEFAULT_MAX_AGE_SEC;
  if (maxAge > 0) {
    const now = opts.nowUnixSec ?? Math.floor(Date.now() / 1000);
    const age = now - res.timestamp;
    if (age < -30) throw new Error(`AstroOracle v3 batch timestamp too far in future: skew=${-age}s`);
    if (age > maxAge) throw new Error(`AstroOracle v3 batch stale: age=${age}s > ${maxAge}s`);
  }
}

export function packObsPair(collObs: string, loanObs = ""): string {
  const c = collObs.trim();
  const l = loanObs.trim();
  if (!c) return l;
  if (!l || l === c) return c;
  return `${c}||${l}`;
}

export class AstroOracleFetcher {
  readonly aggregatorUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(opts: AstroOracleFetcherOptions) {
    if (!opts.aggregatorUrl) throw new Error("AstroOracleFetcher: aggregatorUrl is required");
    this.aggregatorUrl = opts.aggregatorUrl.trim().replace(/\/+$/, "");
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.fetchImpl = opts.fetch ?? ((input, init) => fetch(input, init));
  }

  private async getJSON<T>(url: string): Promise<T> {
    const res = await this.fetchImpl(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!res.ok) throw new Error(`AstroOracle HTTP ${res.status} for ${url}`);
    return (await res.json()) as T;
  }

  async fetchPullBundle(feedId: string, opts: PullOptions = {}): Promise<PriceBundle> {
    const id = assertSafeFeedId(feedId);
    const qs = opts.fresh ? "?fresh=1" : "";
    const bundle = await this.getJSON<PriceBundle>(`${this.aggregatorUrl}/v1/prices/${encodeURIComponent(id)}${qs}`);
    validatePriceBundle(bundle, opts, id);
    return bundle;
  }

  async fetchPullV3Bundle(feedId: string, opts: PullOptions = {}): Promise<PriceBundle> {
    const id = assertSafeFeedId(feedId);
    const res = await this.getJSON<PullV3Response>(`${this.aggregatorUrl}/v3/pull/${encodeURIComponent(id)}`);
    validatePullV3Response(res, opts, id);
    return {
      feed_id: res.feed.feed_name,
      decimals: res.feed.decimals,
      median_price: res.feed.price,
      median_timestamp: res.timestamp,
      signer_count: res.signer_count,
      threshold: res.threshold ?? res.signer_count,
      quorum_met: true,
      packed_observations: res.pull_base64,
    };
  }

  async fetchBatchV3(opts: PullOptions = {}): Promise<BatchV3Response> {
    const res = await this.getJSON<BatchV3Response>(`${this.aggregatorUrl}/v3/batch`);
    validateBatchV3Response(res, opts);
    return res;
  }

  async fetchPullBundleAuto(feedId: string, opts: PullOptions & { version?: OracleVersion } = {}): Promise<PriceBundle> {
    if (opts.version === "v3") return this.fetchPullV3Bundle(feedId, opts);
    return this.fetchPullBundle(feedId, opts);
  }

  async fetchAllPullBundles(opts: PullOptions & { filterValid?: boolean } = {}): Promise<PriceBundle[]> {
    const qs = opts.fresh ? "?fresh=1" : "";
    const res = await this.getJSON<AllPricesResponse>(`${this.aggregatorUrl}/v1/prices${qs}`);
    if (opts.expectedChainId && res.chain_id && res.chain_id !== opts.expectedChainId) {
      throw new Error(`AstroOracle chain_id mismatch: got "${res.chain_id}", want "${opts.expectedChainId}"`);
    }
    if (opts.expectedRealmPath && res.realm_path && res.realm_path !== opts.expectedRealmPath) {
      throw new Error(`AstroOracle realm_path mismatch: got "${res.realm_path}", want "${opts.expectedRealmPath}"`);
    }
    const feeds = Array.isArray(res.feeds) ? res.feeds : [];
    if (opts.filterValid === false) return feeds;
    return feeds.filter((b) => {
      try {
        validatePriceBundle(b, opts);
        return true;
      } catch {
        return false;
      }
    });
  }

  async fetchPricesUsd8(opts: PullOptions = {}): Promise<Record<string, bigint>> {
    const out: Record<string, bigint> = {};
    if (opts.version === "v3") {
      const batch = await this.fetchBatchV3(opts);
      for (const f of batch.feeds) {
        if (f.feed_name && f.decimals === 8 && f.price > 0) {
          out[f.feed_name] = BigInt(Math.round(f.price));
        }
      }
      return out;
    }
    for (const b of await this.fetchAllPullBundles(opts)) out[b.feed_id] = BigInt(Math.round(b.median_price));
    return out;
  }

  async fetchPackedObs(feedId: string, opts: PullOptions = {}): Promise<string> {
    return (await this.fetchPullBundleAuto(feedId, opts)).packed_observations;
  }
}

interface RawPoR {
  chain_id?: unknown;
  block_height?: unknown;
  block_time?: unknown;
  threshold?: unknown;
  signer_count?: unknown;
  reserves?: Array<Record<string, unknown>>;
}

export function parsePoRExportJSON(jsonText: string): PoRSnapshot {
  const raw = parseJSONLossless<RawPoR>(jsonText);
  if (!raw || typeof raw !== "object") throw new Error("por_v2: invalid ExportPoRJSON payload");
  const reserves: PoRReserve[] = (Array.isArray(raw.reserves) ? raw.reserves : []).map((r) => ({
    reserveId: toStr(r.reserve_id),
    assetSymbol: toStr(r.asset_symbol),
    custodian: toStr(r.custodian),
    assetType: toStr(r.asset_type),
    decimals: toNum(r.decimals),
    minBackingBps: toBig(r.min_backing_bps),
    maxAgeSec: toNum(r.max_age_sec),
    mintCapScaled: toBig(r.mint_cap_scaled),
    manualPaused: toBool(r.manual_paused),
    autoPaused: toBool(r.auto_paused),
    mintAllowed: toBool(r.mint_allowed),
    hasAttestation: toBool(r.has_attestation),
    reservesScaled: toBig(r.reserves_scaled),
    liabilitiesScaled: toBig(r.liabilities_scaled),
    navScaled: toBig(r.nav_scaled),
    backingRatioBps: toBig(r.backing_ratio_bps),
    timestamp: toNum(r.timestamp),
    blockHeight: toNum(r.block_height),
    roundId: toBig(r.round_id),
    signerCount: toNum(r.signer_count),
  }));
  return {
    chainId: toStr(raw.chain_id),
    blockHeight: toNum(raw.block_height),
    blockTime: toNum(raw.block_time),
    threshold: toNum(raw.threshold),
    signerCount: toNum(raw.signer_count),
    reserves,
  };
}

export function evaluatePoRHealth(reserve: PoRReserve | undefined, nowUnixSec: number, reserveId = ""): PoRHealthStatus {
  const id = reserve?.reserveId ?? reserveId;
  const status = (healthy: boolean, reason: PoRGuardReason): PoRHealthStatus => ({
    reserveId: id,
    healthy,
    reason,
    backingRatioBps: reserve?.backingRatioBps ?? 0n,
    minBackingBps: reserve?.minBackingBps ?? 0n,
    ageSec: reserve?.hasAttestation ? Math.max(0, nowUnixSec - reserve.timestamp) : -1,
  });
  if (!reserve) return status(false, "reserve_not_configured");
  if (reserve.manualPaused) return status(false, "manual_pause_active");
  if (reserve.autoPaused) return status(false, "undercollateralized_circuit_breaker");
  if (!reserve.hasAttestation) return status(false, "no_reserve_attestation");
  if (nowUnixSec - reserve.timestamp > reserve.maxAgeSec) return status(false, "attestation_expired");
  if (reserve.backingRatioBps < reserve.minBackingBps) return status(false, "backing_below_minimum_bps");
  if (reserve.liabilitiesScaled > 0n) {
    const projectedBps = (reserve.reservesScaled * BPS_SCALE) / reserve.liabilitiesScaled;
    if (projectedBps > MAX_UINT64 || projectedBps < reserve.minBackingBps) {
      return status(false, "mint_breaches_backing_ratio");
    }
  }
  if (reserve.mintCapScaled > 0n && reserve.liabilitiesScaled > reserve.mintCapScaled) {
    return status(false, "exceeds_mint_cap");
  }
  return status(true, "ok");
}

export function porHealthFor(snapshot: PoRSnapshot, reserveId: string, nowUnixSec = snapshot.blockTime): PoRHealthStatus {
  return evaluatePoRHealth(
    snapshot.reserves.find((r) => r.reserveId === reserveId),
    nowUnixSec,
    reserveId
  );
}
