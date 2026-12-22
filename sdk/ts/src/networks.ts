import type { AstroLendNetworkConfig, DeploymentManifest, NetworkId, TokenConfig } from "./types.js";

export const DEFAULT_ADMIN_NAMESPACE = "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x";
export const DEFAULT_ASTROLEND_PREFIX = "astrolend_v3";
export const DEFAULT_AUSD_PREFIX = "ausd_v3";
export const DEFAULT_PERP_PREFIX = "astroperp_v3";

export const MAINNET_NAMESPACE = "nym-astro000";
export const MAINNET_ASTROLEND_PREFIX = "astrolend_beta";
export const MAINNET_AUSD_PREFIX = "astrousd_beta";
export const MAINNET_PERP_PREFIX = "astroperp_v2";

const MANIFEST_REALM_RE = /^gno\.land\/r(\/[A-Za-z0-9_.\-]+)+$/;

export function buildRealmsForNamespace(
  ns: string,
  prefix = DEFAULT_ASTROLEND_PREFIX,
  ausdPrefix = DEFAULT_AUSD_PREFIX,
  oracleNs = ns,
  perpNs = ns,
  perpPrefix = DEFAULT_PERP_PREFIX,
  lockNs = ns
) {
  const ast = `gno.land/r/${ns}/${prefix}`;
  const ausdBase = `gno.land/r/${ns}/${ausdPrefix}`;
  const oraBase = `gno.land/r/${oracleNs}/astrooracle`;
  const perpBase = `gno.land/r/${perpNs}/${perpPrefix}`;
  return {
    coreV1: `${ast}/core_v1`,
    irmAdaptive: `${ast}/irm_adaptive`,
    oracleAdapter: `${ast}/oracle_adapter`,
    registry: `${ast}/registry`,
    vault: `${ast}/vault_v2`,
    vaultV2: `${ast}/vault_v2`,
    vaultV1: `${ast}/vault_v2`,
    vaultLegacyV1: `${ast}/vault_v1`,
    adpPerpLp: `${ast}/adp_perp_lp`,
    adpAstroLock: `${ast}/adp_astrolock_v2`,
    adpAstroLockV2: `${ast}/adp_astrolock_v2`,
    adpAstroLockV1: `${ast}/adp_astrolock_v1`,
    storagePool: `${ast}/storage_pool_v2`,
    storagePoolV2: `${ast}/storage_pool_v2`,
    storagePoolV1: `${ast}/storage_pool_v1`,
    swapDesk: `${ast}/swap_desk_v2`,
    swapDeskV2: `${ast}/swap_desk_v2`,
    swapDeskV1: `${ast}/swap_desk_v2`,
    swapDeskLegacyV1: `${ast}/swap_desk_v1`,
    router: `${ast}/router_v3`,
    routerV3: `${ast}/router_v3`,
    routerV2: `${ast}/router_v2`,
    routerV1: `${ast}/router_v1`,
    ttlDemo: `${ast}/ttl_demo_v2`,
    ttlDemoV2: `${ast}/ttl_demo_v2`,
    ttlDemoV1: `${ast}/ttl_demo_v1`,
    bountyDutchV2: `${ast}/bounty_dutch_v2`,
    bountyDutchV1: `${ast}/bounty_dutch_v1`,
    storageVault: `${ast}/storage_vault_v2`,
    storageVaultV2: `${ast}/storage_vault_v2`,
    storageVaultV1: `${ast}/storage_vault_v2`,
    adpStgnot: `${ast}/adp_stgnot_v2`,
    adpStgnotV2: `${ast}/adp_stgnot_v2`,
    adpStgnotV1: `${ast}/adp_stgnot_v2`,
    storageGrants: `${ast}/storage_grants_v2`,
    storageGrantsV2: `${ast}/storage_grants_v2`,
    storageGrantsV1: `${ast}/storage_grants_v2`,
    storageRegistry: `${ast}/storage_registry`,
    ttlShowcase: `${ast}/ttl_showcase_v2`,
    ttlShowcaseV2: `${ast}/ttl_showcase_v2`,
    ttlShowcaseV1: `${ast}/ttl_showcase_v2`,
    oracleV2: `${oraBase}/oracle_v2`,
    oracleV3: `${oraBase}/oracle_v3`,
    porV2: `${oraBase}/por_v2`,
    ausd: `${ausdBase}/ausd`,
    mockWeth: `${ausdBase}/mock_bridged/mock_weth`,
    mockIbcUsdc: `${ausdBase}/mock_bridged/mock_ibcusdc`,
    perpLpVault: `${perpBase}/lp_vault`,
    perpEngine: `${perpBase}/engine`,
    astrolock: `gno.land/r/${lockNs}/astrolock`,
    astroswap: `gno.land/r/${lockNs}/astroswap`,
  };
}

export function buildDefaultTokens(
  realms: ReturnType<typeof buildRealmsForNamespace> & { storageVaultV3?: string },
  regKeys?: Record<string, string>,
  tokenOverrides?: { ausdSymbol?: string; ausdName?: string }
): Record<string, TokenConfig> {
  const ausdSymbol = tokenOverrides?.ausdSymbol?.trim() || "aUSD";
  const ausdName = tokenOverrides?.ausdName?.trim() || "Astro USD";
  return {
    ausd: {
      id: "ausd",
      symbol: ausdSymbol,
      name: ausdName,
      decimals: 6,
      kind: 1,
      realmPath: realms.ausd,
      registryKey: regKeys?.ausd ?? `${realms.ausd}.${ausdSymbol}`,
      oracleFeedId: "AUSD/USD",
    },
    ugnot: {
      id: "ugnot",
      symbol: "GNOT",
      name: "Native GNOT",
      decimals: 6,
      kind: 0,
      realmPath: "",
      registryKey: "",
      oracleFeedId: "GNOT/USD",
    },
    weth: {
      id: "weth",
      symbol: "wETH",
      name: "Bridged Wrapped ETH",
      decimals: 8,
      kind: 1,
      realmPath: realms.mockWeth ?? "",
      registryKey: regKeys?.weth ?? `${realms.mockWeth ?? ""}.wETH`,
      porReserveId: "WETH_BRIDGE",
      oracleFeedId: "ETH/USD",
    },
    ibcUSDC: {
      id: "ibcUSDC",
      symbol: "ibcUSDC",
      name: "Bridged IBC USDC",
      decimals: 6,
      kind: 1,
      realmPath: realms.mockIbcUsdc ?? "",
      registryKey: regKeys?.ibcUsdc ?? `${realms.mockIbcUsdc ?? ""}.ibcUSDC`,
      porReserveId: "IBCUSDC_BRIDGE",
      oracleFeedId: "USDC/USD",
    },
    salp: {
      id: "salp",
      symbol: "sALP",
      name: "AstroPerp Senior LP",
      decimals: 6,
      kind: 2,
      realmPath: realms.perpLpVault ?? "",
      registryKey: realms.adpPerpLp?.endsWith("/adp_perp_lp_v2") ? "salp_v2" : "salp",
      oracleFeedId: "SALP/USD",
    },
    alp: {
      id: "alp",
      symbol: "ALP",
      name: "AstroPerp Junior LP",
      decimals: 6,
      kind: 2,
      realmPath: realms.perpLpVault ?? "",
      registryKey: realms.adpPerpLp?.endsWith("/adp_perp_lp_v2") ? "alp_v2" : "alp",
      oracleFeedId: "ALP/USD",
    },
    allp: {
      id: "allp",
      symbol: "ALLP",
      name: "AstroLock Self-Repaying LP",
      decimals: 6,
      kind: 2,
      realmPath: realms.adpAstroLock ?? "",
      registryKey: realms.adpAstroLock?.endsWith("/adp_astrolock_v2") ? "allp_v2" : "allp",
      oracleFeedId: "ALLP/USD",
    },
    alAusd: {
      id: "alAusd",
      symbol: "alAUSD",
      name: "AstroLend Prime aUSD",
      decimals: 9,
      kind: 1,
      realmPath: realms.vault ?? realms.vaultV1,
      registryKey: regKeys?.alAusd ?? `${realms.vault ?? realms.vaultV1}.alAUSD`,
      oracleFeedId: "AUSD/USD",
    },
    stgnot: {
      id: "stgnot",
      symbol: "stGNOT",
      name: "Liquid Staked Storage GNOT",
      decimals: 9,
      kind: 2,
      realmPath: realms.storageVault ?? realms.storageVaultV3 ?? realms.storageVaultV2 ?? realms.storageVaultV1 ?? "",
      registryKey: realms.adpStgnot?.endsWith("/adp_stgnot_v3")
        ? "stgnot_v3"
        : realms.adpStgnot?.endsWith("/adp_stgnot_v2")
        ? "stgnot_v2"
        : "stgnot",
      oracleFeedId: "STGNOT/USD",
    },
  };
}

export function getNetworkPreset(id: NetworkId = "mainnet"): AstroLendNetworkConfig {
  if (id === "mainnet") {
    const baseRealms = buildRealmsForNamespace(
      MAINNET_NAMESPACE,
      MAINNET_ASTROLEND_PREFIX,
      MAINNET_AUSD_PREFIX,
      MAINNET_NAMESPACE,
      MAINNET_NAMESPACE,
      MAINNET_PERP_PREFIX,
      MAINNET_NAMESPACE
    );
    const ast = `gno.land/r/${MAINNET_NAMESPACE}/${MAINNET_ASTROLEND_PREFIX}`;
    const realms = {
      ...baseRealms,
      oracleAdapter: `${ast}/oracle_adapter_v3`,
      adpPerpLp: `${ast}/adp_perp_lp_v2`,
      swapDesk: `${ast}/swap_desk_v3`,
      swapDeskV2: `${ast}/swap_desk_v3`,
      router: `${ast}/router_v4`,
      routerV3: `${ast}/router_v4`,
      storageVault: `${ast}/storage_vault_v3`,
      storageVaultV2: `${ast}/storage_vault_v3`,
      adpStgnot: `${ast}/adp_stgnot_v3`,
      adpStgnotV2: `${ast}/adp_stgnot_v3`,
      storageGrants: `${ast}/storage_grants_v3`,
      storageGrantsV2: `${ast}/storage_grants_v3`,
      ttlShowcase: `${ast}/ttl_showcase_v3`,
      ttlShowcaseV2: `${ast}/ttl_showcase_v3`,
      mockWeth: "",
      mockIbcUsdc: "",
      ttlDemo: "",
      ttlDemoV2: "",
      ttlDemoV1: "",
      storagePool: "",
      storagePoolV2: "",
      storagePoolV1: "",
      adpAstroLock: "",
      adpAstroLockV2: "",
      adpAstroLockV1: "",
      astroswap: "",
    };
    return {
      id: "mainnet",
      label: "Gno.land Mainnet",
      chainId: "gnoland-1",
      rpcUrl: "https://rpc.gno.land:443",
      gnowebUrl: "https://gno.land",
      oracleVersion: "v3",
      oraclePullUrl: "https://lend.astroteam.site/api/mainnet-pull",
      oraclePorUrl: "https://www.astroteam.site/api/por",
      namespace: MAINNET_NAMESPACE,
      prefix: MAINNET_ASTROLEND_PREFIX,
      ausdPrefix: MAINNET_AUSD_PREFIX,
      perpPrefix: MAINNET_PERP_PREFIX,
      realms,
      tokens: buildDefaultTokens(realms, undefined, {
        ausdSymbol: "aUSDb",
        ausdName: "Astro USD Beta",
      }),
    };
  }

  if (id === "local") {
    const realms = {
      coreV1: "gno.land/r/astrolend/core_v1",
      irmAdaptive: "gno.land/r/astrolend/irm_adaptive",
      oracleAdapter: "gno.land/r/astrolend/oracle_adapter",
      registry: "gno.land/r/astrolend/registry",
      vault: "gno.land/r/astrolend/vault_v2",
      vaultV2: "gno.land/r/astrolend/vault_v2",
      vaultV1: "gno.land/r/astrolend/vault_v2",
      vaultLegacyV1: "gno.land/r/astrolend/vault_v1",
      adpPerpLp: "gno.land/r/astrolend/adp_perp_lp",
      adpAstroLock: "gno.land/r/astrolend/adp_astrolock_v2",
      adpAstroLockV2: "gno.land/r/astrolend/adp_astrolock_v2",
      adpAstroLockV1: "gno.land/r/astrolend/adp_astrolock_v1",
      storagePool: "gno.land/r/astrolend/storage_pool_v2",
      storagePoolV2: "gno.land/r/astrolend/storage_pool_v2",
      storagePoolV1: "gno.land/r/astrolend/storage_pool_v1",
      swapDesk: "gno.land/r/astrolend/swap_desk_v2",
      swapDeskV2: "gno.land/r/astrolend/swap_desk_v2",
      swapDeskV1: "gno.land/r/astrolend/swap_desk_v2",
      swapDeskLegacyV1: "gno.land/r/astrolend/swap_desk_v1",
      router: "gno.land/r/astrolend/router_v3",
      routerV3: "gno.land/r/astrolend/router_v3",
      routerV2: "gno.land/r/astrolend/router_v2",
      routerV1: "gno.land/r/astrolend/router_v1",
      ttlDemo: "gno.land/r/astrolend/ttl_demo_v2",
      ttlDemoV2: "gno.land/r/astrolend/ttl_demo_v2",
      ttlDemoV1: "gno.land/r/astrolend/ttl_demo_v1",
      bountyDutchV2: "gno.land/r/astrolend/bounty_dutch_v2",
      bountyDutchV1: "gno.land/r/astrolend/bounty_dutch_v1",
      storageVault: "gno.land/r/astrolend/storage_vault_v2",
      storageVaultV2: "gno.land/r/astrolend/storage_vault_v2",
      storageVaultV1: "gno.land/r/astrolend/storage_vault_v2",
      adpStgnot: "gno.land/r/astrolend/adp_stgnot_v2",
      adpStgnotV2: "gno.land/r/astrolend/adp_stgnot_v2",
      adpStgnotV1: "gno.land/r/astrolend/adp_stgnot_v2",
      storageGrants: "gno.land/r/astrolend/storage_grants_v2",
      storageGrantsV2: "gno.land/r/astrolend/storage_grants_v2",
      storageGrantsV1: "gno.land/r/astrolend/storage_grants_v2",
      storageRegistry: "gno.land/r/astrolend/storage_registry",
      ttlShowcase: "gno.land/r/astrolend/ttl_showcase_v2",
      ttlShowcaseV2: "gno.land/r/astrolend/ttl_showcase_v2",
      ttlShowcaseV1: "gno.land/r/astrolend/ttl_showcase_v2",
      oracleV2: "gno.land/r/astrooracle/oracle_v2",
      oracleV3: "gno.land/r/astrooracle/oracle_v3",
      porV2: "gno.land/r/astrooracle/por_v2",
      ausd: "gno.land/r/ausd/ausd",
      mockWeth: "gno.land/r/ausd/mock_bridged/mock_weth",
      mockIbcUsdc: "gno.land/r/ausd/mock_bridged/mock_ibcusdc",
      perpLpVault: "gno.land/r/astroperp/lp_vault",
      perpEngine: "gno.land/r/astroperp/engine",
      astrolock: "gno.land/r/astrolock/astrolock",
      astroswap: "gno.land/r/astrolock/astroswap",
    };
    return {
      id: "local",
      label: "Local gnodev",
      chainId: "dev",
      rpcUrl: "http://127.0.0.1:26657",
      gnowebUrl: "http://127.0.0.1:8888",
      oraclePullUrl: "https://www.astroteam.site/api/pull",
      oraclePorUrl: "https://www.astroteam.site/api/por",
      namespace: "astrolend",
      prefix: "v1",
      ausdPrefix: "v1",
      realms,
      tokens: buildDefaultTokens(realms),
    };
  }

  const realms = buildRealmsForNamespace(DEFAULT_ADMIN_NAMESPACE, DEFAULT_ASTROLEND_PREFIX, DEFAULT_AUSD_PREFIX);
  return {
    id: "onyx",
    label: "Gno.land Onyx Testnet",
    chainId: "onyx-1",
    rpcUrl: "https://rpc.onyx.testnets.gno.land:443",
    gnowebUrl: "https://onyx.testnets.gno.land",
    oraclePullUrl: "https://www.astroteam.site/api/pull",
    oraclePorUrl: "https://www.astroteam.site/api/por",
    namespace: DEFAULT_ADMIN_NAMESPACE,
    prefix: DEFAULT_ASTROLEND_PREFIX,
    ausdPrefix: DEFAULT_AUSD_PREFIX,
    realms,
    tokens: buildDefaultTokens(realms),
  };
}

export const NETWORKS: Record<NetworkId, AstroLendNetworkConfig> = {
  mainnet: getNetworkPreset("mainnet"),
  onyx: getNetworkPreset("onyx"),
  local: getNetworkPreset("local"),
};

function sanitizeHttpUrl(raw: string | undefined, fallback: string): string {
  const s = (raw ?? "").trim();
  if (!s) return fallback;
  try {
    const u = new URL(s);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString().replace(/\/+$/, "");
  } catch {
    // ignore invalid manifest URL
  }
  throw new Error(`unsafe or invalid URL in manifest: "${s}"`);
}

export function applyDeploymentManifest(
  base: AstroLendNetworkConfig,
  manifest: DeploymentManifest
): AstroLendNetworkConfig {
  if (manifest.chainId && manifest.chainId !== base.chainId) {
    throw new Error(`manifest chainId "${manifest.chainId}" does not match network "${base.chainId}"`);
  }
  const ns = manifest.namespace || base.namespace;
  const prefix = manifest.prefix || base.prefix;
  const ausdPrefix = manifest.ausdPrefix || base.ausdPrefix;
  const oraNs = manifest.oracleNamespace || ns;
  const perpNs = manifest.perpNamespace || ns;
  const perpPrefix = manifest.perpPrefix || base.perpPrefix || DEFAULT_PERP_PREFIX;
  const lockNs = manifest.lockNamespace || ns;
  const derived = buildRealmsForNamespace(ns, prefix, ausdPrefix, oraNs, perpNs, perpPrefix, lockNs);
  const overrideRealms: Record<string, string> = {};
  if (manifest.realms) {
    for (const [k, v] of Object.entries(manifest.realms)) {
      if (typeof v !== "string") continue;
      if (v === "") {
        overrideRealms[k] = "";
        continue;
      }
      if (!MANIFEST_REALM_RE.test(v)) {
        throw new Error(`unsafe realm path in manifest (${k}): "${v}"`);
      }
      overrideRealms[k] = v;
    }
  }
  const realms = { ...derived, ...overrideRealms };
  const oracleVersion =
    manifest.oracleVersion ??
    (realms.oracleAdapter?.endsWith("/oracle_adapter_v3") ? "v3" : (base.oracleVersion ?? "v2"));
  return {
    ...base,
    chainId: manifest.chainId || base.chainId,
    rpcUrl: sanitizeHttpUrl(manifest.rpcUrl, base.rpcUrl),
    gnowebUrl: sanitizeHttpUrl(manifest.gnowebUrl, base.gnowebUrl),
    oracleVersion,
    namespace: ns,
    prefix,
    ausdPrefix,
    perpPrefix,
    realms,
    tokens: buildDefaultTokens(realms, manifest.registryKeys, {
      ausdSymbol: manifest.ausdSymbol ?? base.tokens?.ausd?.symbol,
      ausdName: manifest.ausdName ?? base.tokens?.ausd?.name,
    }),
  };
}
