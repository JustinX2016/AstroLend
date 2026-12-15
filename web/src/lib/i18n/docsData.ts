import type { Locale } from "./types";

export interface DocsHighlight {
  label: string;
  value: string;
  sub: string;
}

export interface DocsComparison {
  challenge: string;
  legacyIssue: string;
  astroSolution: string;
}

export interface DocsArchLayer {
  tag: string;
  title: string;
  summary: string;
  bullets: string[];
}

export interface DocsFlywheelStep {
  product: string;
  role: string;
  flow: string;
}

export interface DocsUserGuide {
  badge: string;
  title: string;
  steps: string[];
}

export interface DocsIrmPoint {
  zone: string;
  title: string;
  desc: string;
}

export interface DocsRevenuePillar {
  name: string;
  rate: string;
  allocation: string;
  desc: string;
}

export interface DocsUnitEconTier {
  tvl: string;
  lenderYield: string;
  protocolRevenue: string;
  highlight: string;
}

export interface DocsGuarantee {
  title: string;
  badge: string;
  desc: string;
}

export interface DocsGovRole {
  role: string;
  scope: string;
  limit: string;
}

export interface DocsRoadmapPhase {
  phase: string;
  status: "live" | "next" | "planned";
  statusLabel: string;
  title: string;
  items: string[];
}

export interface DocsApiEndpoint {
  method: string;
  path: string;
  desc: string;
}

export interface DocsGasRow {
  action: string;
  gasWanted: string;
  maxFee: string;
  note: string;
}

export interface DocsContent {
  tabOverview: string;
  tabEconomics: string;
  tabSecurity: string;
  tabDev: string;

  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  highlights: DocsHighlight[];

  problemTitle: string;
  problemSubtitle: string;
  legacyCol: string;
  astroCol: string;
  comparisons: DocsComparison[];

  archTitle: string;
  archSubtitle: string;
  diagramTitle: string;
  archLayers: DocsArchLayer[];

  flywheelTitle: string;
  flywheelSubtitle: string;
  flywheelSteps: DocsFlywheelStep[];

  guidesTitle: string;
  guidesSubtitle: string;
  userGuides: DocsUserGuide[];

  marketsTitle: string;
  marketsSubtitle: string;
  marketMatrixNote: string;
  colPair: string;
  colCollateral: string;
  colLltv: string;
  colLif: string;
  colFee: string;
  colGuard: string;
  colLiveSupplyBorrow: string;

  irmTitle: string;
  irmSubtitle: string;
  irmPoints: DocsIrmPoint[];

  revenueTitle: string;
  revenueSubtitle: string;
  revenueRateLabel: string;
  revenueAllocLabel: string;
  revenuePillars: DocsRevenuePillar[];

  unitEconTitle: string;
  unitEconNote: string;
  unitEconTvlLabel: string;
  unitEconLenderLabel: string;
  unitEconRevLabel: string;
  unitEconTiers: DocsUnitEconTier[];

  securityTitle: string;
  securitySubtitle: string;
  guarantees: DocsGuarantee[];

  govTitle: string;
  govSubtitle: string;
  govRoleCol: string;
  govScopeCol: string;
  govLimitCol: string;
  govRoles: DocsGovRole[];

  roadmapTitle: string;
  roadmapSubtitle: string;
  roadmapPhases: DocsRoadmapPhase[];

  devTitle: string;
  devSubtitle: string;
  realmsTitle: string;
  sdkBorrowTitle: string;
  sdkLoopTitle: string;
  apiTitle: string;
  gasTitle: string;
  gasActionCol: string;
  gasWantedCol: string;
  gasFeeCol: string;
  gasNoteCol: string;
  copyLabel: string;
  copiedLabel: string;
  openJsonLabel: string;
  apiEndpoints: DocsApiEndpoint[];
  gasRows: DocsGasRow[];
}

export const DOCS_CONTENT: Record<Locale, DocsContent> = {
  en: {
    tabOverview: "Platform & Architecture",
    tabEconomics: "Markets & Economics",
    tabSecurity: "Security & Roadmap",
    tabDev: "Developer & SDK",

    heroBadge: "AstroLend Documentation · Live on Onyx-1 (v2)",
    heroTitle: "Institutional isolated lending, curated vaults & atomic leverage on Gno.land.",
    heroSubtitle:
      "AstroLend separates an unbreakable base lending ledger from upgradeable interest and oracle modules, topped with curated yield vaults and 1-click leverage workflows built natively for the AstroTeam DeFi stack.",
    highlights: [
      { label: "Modular Architecture", value: "3 Layers", sub: "Immutable core + hot-swappable adapters + curated vaults" },
      { label: "Isolated Pairs", value: "5 Markets", sub: "wETH, GNOT, aUSD, Senior sALP, and Junior ALP" },
      { label: "Safety Governance", value: "24h / 0s", sub: "24h wait to raise risk, 0-second emergency cuts" },
      { label: "Public Solvency", value: "100% Verified", sub: "Continuous on-chain invariants and PoR monitoring" },
    ],

    problemTitle: "Why AstroLend vs. Legacy Pooled Protocols",
    problemSubtitle:
      "Traditional money markets commingle every token inside one shared pool. AstroLend eliminates contagion while keeping capital efficient through curated vaults.",
    legacyCol: "Legacy Shared-Pool Lending",
    astroCol: "AstroLend 3-Layer Design",
    comparisons: [
      {
        challenge: "Cross-Market Contagion",
        legacyIssue: "One compromised collateral or illiquid long-tail asset can drain depositors across the entire protocol.",
        astroSolution: "Each collateral/loan pair operates its own ledger, debt cap, and insurance reserve—stress stays strictly inside that pair.",
      },
      {
        challenge: "Disruptive Core Upgrades",
        legacyIssue: "Upgrading shared pools forces every lender and borrower to withdraw and migrate funds manually.",
        astroSolution: "Interest models and price adapters swap cleanly without touching the base ledger, while Curated Vaults rebalance capital between core versions automatically.",
      },
      {
        challenge: "Bridge Depeg & Stale Prices",
        legacyIssue: "Delayed or stale oracle feeds let attackers mint unbacked loans when a cross-chain bridge loses backing.",
        astroSolution: "Fresh signed price proofs verify at execution time, paired with Proof-of-Reserve circuit breakers that halt borrowing immediately if bridge backing dips below 100%.",
      },
      {
        challenge: "Idle Ecosystem Liquidity",
        legacyIssue: "Stablecoins, perpetual LP shares, and native tokens sit in separate silos with low capital productivity.",
        astroSolution: "Native integration lets AstroUSD savers earn real borrow yield while AstroPerpetual LP holders unlock 1-click atomic leverage in a single wallet popup.",
      },
    ],

    archTitle: "The 3-Layer Modular Stack",
    archSubtitle:
      "Designed for clean separation of concerns: unbreakable custody at the bottom, flexible risk engines in the middle, and effortless UX on top.",
    diagramTitle: "Protocol Topology & Data Flow",
    archLayers: [
      {
        tag: "Layer 3 · Experience & Curation",
        title: "Curated Vaults (alAUSD) & 1-Click Router",
        summary:
          "Automates passive yield allocation across vetted markets and orchestrates flash-loan leverage or full debt unwind in one atomic signature.",
        bullets: [
          "Prime Vault allocates single-sided aUSD deposits across capped markets via strict supply and withdrawal queues.",
          "1-Click Loop & Unwind lets borrowers boost collateral exposure or pay off debt cleanly with slippage protection.",
          "Asymmetric timelock forces a 24-hour public wait to raise risk caps, while risk reductions take effect in 0 seconds.",
        ],
      },
      {
        tag: "Layer 2 · Pluggable Engines",
        title: "Adaptive Rates, Signed Oracles & Perp NAV",
        summary:
          "Modular adapters supply borrow pricing, verified market prices, Proof-of-Reserve checks, and perpetual LP vault valuations.",
        bullets: [
          "Adaptive rate engine smoothly targets 90% utilization to balance high lender yields and instant withdrawal liquidity.",
          "Pull-based multi-signer oracle feed verifies fresh signatures directly inside borrow and liquidation transactions.",
          "Perp LP adapter values Senior sALP and Junior ALP tranches directly from AstroPerpetual equity and enforces withdrawal cooldowns.",
        ],
      },
      {
        tag: "Layer 1 · Immutable Settlement",
        title: "Isolated Core Ledger & Flash-Loan Pool",
        summary:
          "Minimal, upgrade-free accounting kernel enforcing virtual-share math, physical balance checks, and isolated market safety.",
        bullets: [
          "Virtual share offsets prevent first-depositor rounding inflation attacks down to the smallest unit.",
          "Two-step bad debt buffer drains the market insurance reserve first before socialized share accounting is ever needed.",
          "Zero-balance flash loans power atomic 1-click leverage and deleverage without requiring external capital.",
        ],
      },
    ],

    flywheelTitle: "AstroTeam Ecosystem Flywheel",
    flywheelSubtitle: "Five interconnected protocols turning Gno.land liquidity into a self-reinforcing yield engine.",
    flywheelSteps: [
      { product: "AstroOracle + PoR", role: "Truth & Backing Layer", flow: "Streams Ed25519 signed price proofs and Proof-of-Reserve ratios." },
      { product: "AstroUSD (aUSD)", role: "Native Stablecoin Base", flow: "Users mint aUSD and deposit into AstroLend Prime Vaults for real yield." },
      { product: "AstroLend Core", role: "Modular Money Market", flow: "Isolated markets supply aUSD to borrowers against GNOT, wETH, and Perp LP." },
      { product: "AstroPerpetual", role: "Perps & Yield Collateral", flow: "sALP & ALP tranches serve as productive collateral with live on-chain NAV." },
      { product: "AstroLock (Next)", role: "Self-Repaying Credit", flow: "Locked LP positions unlock aUSD liquidity repaid automatically by swap fees." },
    ],

    guidesTitle: "User Walkthroughs",
    guidesSubtitle: "Choose the workflow that fits your goal—from passive stablecoin savings to active leveraged strategies.",
    userGuides: [
      {
        badge: "Passive Saver",
        title: "1. Earn Automated Yield in Prime Vault",
        steps: [
          "Open the Earn tab and connect your Adena wallet.",
          "Deposit aUSD once to receive liquid alAUSD shares that accrue borrower interest automatically.",
          "Redeem anytime—withdrawals pull from the instant buffer first, then across allocated markets.",
        ],
      },
      {
        badge: "Borrower",
        title: "2. Supply Collateral & Borrow Isolated",
        steps: [
          "Go to Markets and pick a pair such as wETH / aUSD or GNOT / aUSD.",
          "Deposit collateral first, preview your simulated Health Factor and liquidation price, then borrow aUSD safely.",
          "Maintain a Health Factor comfortably above 1.25 to weather sudden price swings.",
        ],
      },
      {
        badge: "Pro Strategy",
        title: "3. 1-Click Loop & 1-Click Unwind",
        steps: [
          "Use the 1-Click Loop tab to supply margin and multiply collateral exposure in a single popup.",
          "To exit or reduce risk, switch to 1-Click Unwind and pick Close to aUSD or Repay & Keep Collateral.",
          "Choose unwind percentage (25%–100%) and slippage tolerance; debt repayment and collateral swap settle atomically.",
        ],
      },
      {
        badge: "Analytics",
        title: "4. Portfolio Center & Read-Only Watch Mode",
        steps: [
          "Open Portfolio to see combined net worth, weighted net APY, liquidation distance %, and recent wallet activity.",
          "Use quick action buttons on any borrow row to jump straight into Unwind, Repay, Add Collateral, or Loop.",
          "Even without connecting a wallet, click Inspect Live Demo Wallet (or paste any g1 address) to audit positions safely.",
        ],
      },
    ],

    marketsTitle: "Live Isolated Markets & Risk Parameters",
    marketsSubtitle:
      "Parameters below sync live from onyx-1 on-chain state. Each market maintains independent caps, liquidation incentives, and bridge safety guards.",
    marketMatrixNote: "Dynamic Liquidation Incentive (LIF) scales inversely with LLTV and is strictly capped at 15%.",
    colPair: "Market Pair",
    colCollateral: "Collateral Type",
    colLltv: "Max LTV (LLTV)",
    colLif: "Liq. Bonus (LIF)",
    colFee: "Reserve Cut",
    colGuard: "Safety Guard",
    colLiveSupplyBorrow: "Live Supply / Borrow",

    irmTitle: "Adaptive Interest Rate Curve (Target 90% Utilization)",
    irmSubtitle:
      "Rates adapt autonomously over time so lenders stay liquid without governance micromanagement.",
    irmPoints: [
      {
        zone: "0% – 90% Utilization",
        title: "Gentle Borrower Growth",
        desc: "Below target utilization, borrow rates stay moderate so capital remains attractive for looping and hedging while lenders still earn steady yield.",
      },
      {
        zone: "90% Target Zone",
        title: "Equilibrium Rate Tuning",
        desc: "If utilization sits below 90%, the base rate drifts down gradually; if it hovers above 90%, the base rate climbs steadily to invite fresh deposits.",
      },
      {
        zone: "90% – 100% Spike",
        title: "Steep Withdrawal Protection",
        desc: "Above 90%, rates climb up to 4x sharply to encourage immediate repayments and protect lender withdrawal availability.",
      },
    ],

    revenueTitle: "Commercial Business Model (100% Real Yield)",
    revenueSubtitle:
      "AstroLend captures sustainable protocol revenue from genuine borrowing demand, vault curation, and ecosystem routing—never inflationary token emissions.",
    revenueRateLabel: "Fee Structure",
    revenueAllocLabel: "Allocation",
    revenuePillars: [
      {
        name: "Protocol Reserve Cut",
        rate: "10% – 15% of borrow interest",
        allocation: "70% Treasury / 30% Market Insurance",
        desc: "Automatically collected on every interest accrual as supply shares, steadily strengthening market cushions.",
      },
      {
        name: "Liquidation Insurance Split",
        rate: "20% of dynamic LIF bonus",
        allocation: "100% Market Insurance Reserve",
        desc: "A share of every liquidation bonus flows straight into the market's internal bad-debt shield before socialized loss can occur.",
      },
      {
        name: "Atomic Flash-Loan Fee",
        rate: "0.05% (5 bps) per flash loan",
        allocation: "Lenders + Treasury",
        desc: "Charged atomically on arbitrage, liquidations, and 1-Click Loop / Unwind executions.",
      },
      {
        name: "Prime Vault Dual Fee",
        rate: "0.5% Mgmt + 10% Perf (yield only)",
        allocation: "100% Curator / Treasury",
        desc: "Performance fees apply strictly to net positive borrower yield earned above the modest management rate.",
      },
      {
        name: "B2B White-Label Vaults",
        rate: "80% Curator / 20% Platform",
        allocation: "On-Chain Revenue Split",
        desc: "DAOs and external risk curators launch custom isolated vaults while sharing 20% of curated fee revenue with AstroTeam.",
      },
      {
        name: "1-Click Router & LP Credit",
        rate: "Execution & Swap Desk Spreads",
        allocation: "Inventory Yield + Treasury",
        desc: "Tight 0.20% Swap Desk spread monetizes high-velocity loop volume across sALP, ALP, wETH, and GNOT.",
      },
    ],

    unitEconTitle: "Projected Annual Unit Economics",
    unitEconNote: "Illustrative baseline assuming 75% average utilization and 8% average borrow APR across isolated markets (real yield only).",
    unitEconTvlLabel: "Protocol TVL",
    unitEconLenderLabel: "Net Paid to Lenders",
    unitEconRevLabel: "Annual AstroTeam Revenue",
    unitEconTiers: [
      { tvl: "$1M TVL", lenderYield: "~$48,600 / yr", protocolRevenue: "~$16,400 / yr", highlight: "Self-sustaining VPS, RPC & Keeper ops" },
      { tvl: "$10M TVL", lenderYield: "~$486,000 / yr", protocolRevenue: "~$195k – $225k / yr", highlight: "Includes liquidations & B2B vaults" },
      { tvl: "$50M TVL", lenderYield: "~$2.43M / yr", protocolRevenue: "~$950k – $1.15M / yr", highlight: "Flagship Gno.land DeFi cashflow engine" },
    ],

    securityTitle: "Defense-in-Depth Security Architecture",
    securitySubtitle: "Every layer enforces deterministic integer arithmetic, strict authorization scopes, and continuous solvency proofs.",
    guarantees: [
      {
        title: "Virtual Shares Anti-Inflation",
        badge: "Math Protection",
        desc: "Built-in virtual asset and share offsets make early-depositor rounding attacks mathematically unprofitable down to 1 micro-unit.",
      },
      {
        title: "Two-Step Bad Debt Absorption",
        badge: "Solvent Accounting",
        desc: "When collateral falls short on a violent crash, the market insurance buffer absorbs losses first before any lender reduction is considered.",
      },
      {
        title: "Proof-of-Reserve Circuit Breaker",
        badge: "Bridge Safety",
        desc: "Wrapped assets like bridged wETH automatically pause new debt expansion if custodian reserves drop under 100% or attestations expire.",
      },
      {
        title: "24h / 0s Asymmetric Timelock",
        badge: "Vault Safety",
        desc: "Increasing vault exposure caps waits a mandatory 24 hours; cutting caps or draining stressed liquidity executes immediately with zero delay.",
      },
      {
        title: "Perp LP Cooldown & Cooldown Guard",
        badge: "Perp Integration",
        desc: "Values sALP and ALP strictly from AstroPerpetual vault net equity and enforces cooldown maturity so unstaked tokens remain safe for liquidators.",
      },
      {
        title: "Continuous Solvency Watchdogs",
        badge: "24/7 Verification",
        desc: "Off-chain Go services verify 7 core, vault, and swap-desk accounting invariants every block cycle and expose public audit proofs.",
      },
    ],

    govTitle: "Role Separation & Governance Controls",
    govSubtitle: "Operational keys are strictly compartmentalized so no single guardian or curator key can seize user deposits.",
    govRoleCol: "Role",
    govScopeCol: "Authorized Scope",
    govLimitCol: "Hard Protocol Limit",
    govRoles: [
      { role: "Core Admin (Multisig Path)", scope: "Register markets, whitelist oracle/rate adapters, set reserve cuts & caps.", limit: "Cannot freeze repayments, liquidations, or withdraw user funds." },
      { role: "Guardian", scope: "Emergency pause on new borrows/supplies and instant vault deallocation.", limit: "Zero delay down-sizing only; cannot expand debt caps or redirect assets." },
      { role: "Vault Curator", scope: "Configure market caps and fee parameters inside Prime & B2B Vaults.", limit: "Every cap or fee increase enforces a public 24-hour timelock queue." },
      { role: "Vault Allocator", scope: "Rebalance deposited aUSD across pre-approved markets in the whitelist.", limit: "Bound strictly by Curator hard caps and valid withdrawal queues." },
    ],

    roadmapTitle: "Execution Roadmap (Wave 1 → Mainnet)",
    roadmapSubtitle: "Transparent delivery track from live testnet validation to full ecosystem credit and gnoland-1 mainnet.",
    roadmapPhases: [
      {
        phase: "Live Now · Baseline + Wave 3 + Gói A",
        status: "live",
        statusLabel: "Live on Onyx-1",
        title: "Core, Curated Vault, 1-Click Router & Portfolio",
        items: [
          "12 packages & realms active on Gno.land onyx-1 (astrolend_v2) with zero-error invariants.",
          "5 isolated markets seeded including wETH/aUSD, GNOT/aUSD, aUSD/GNOT, sALP/aUSD, and ALP/aUSD.",
          "Proven live 2.0x atomic LeverageLong on sALP/aUSD + 1-Click Unwind workbench & Portfolio Watch Mode on lend.astroteam.site.",
        ],
      },
      {
        phase: "Phase 1 · Weeks 1–2",
        status: "next",
        statusLabel: "Up Next",
        title: "Same-Block Oracle Gas Optimization & Live Keeper",
        items: [
          "Cache verified oracle prices per block to cut 1-Click Loop/Unwind gas by ~50% (target < 200M gas).",
          "Activate independent funded Keeper wallet (DRY_RUN=false) for autonomous liquidations & interest compounding.",
          "Run live chaos drills: PoR circuit-breaker halt test, liquidation auction test, and automated VPS service watchdogs.",
        ],
      },
      {
        phase: "Phase 2 · Weeks 3–5",
        status: "planned",
        statusLabel: "Ecosystem Expansion",
        title: "AstroLock Self-Repaying LP & DEX Aggregator",
        items: [
          "Launch AstroLock LP collateral adapter: transfer lock ownership on default without ever breaking market liquidity.",
          "Route swap fees directly to pay down borrower debt automatically (Self-Repaying Loan).",
          "Connect router_v1 to GnoSwap AMM pools & AstroUSD PSM alongside Swap Desk for unlimited trade depth.",
        ],
      },
      {
        phase: "Phase 3 · Weeks 6–8",
        status: "planned",
        statusLabel: "B2B Monetization",
        title: "B2B Vault Factory (80/20 Split) & Multisig Handover",
        items: [
          "Deploy permissionless Vault Factory & Curator Portal with on-chain 80/20 fee sharing.",
          "Add off-chain hourly liquidity snapshots in Indexer for transparent rewards and TVL campaigns.",
          "Transfer Core Admin to multi-signature timelock and execute a live zero-migration vault reallocation drill.",
        ],
      },
      {
        phase: "Phase 4 · Weeks 9–12",
        status: "planned",
        statusLabel: "Mainnet Readiness",
        title: "External Security Audit & Guarded gnoland-1 Launch",
        items: [
          "Code freeze, 1,000,000+ differential Go/Gno fuzz runs, bug bounty, and third-party security audit.",
          "Publish full demo suite showcasing AstroUSD ↔ AstroLend ↔ AstroPerpetual ↔ AstroLock flows.",
          "Launch on gnoland-1 Mainnet with conservative caps, scaling limits via 48h governance timelocks.",
        ],
      },
    ],

    devTitle: "Live Realms, TypeScript SDK & Public APIs",
    devSubtitle: "Integrate GnoVM lending markets, verify Ed25519 oracle bundles, and query real-time REST endpoints.",
    realmsTitle: "Active Onyx-1 Deployment Registry (astrolend_v2)",
    sdkBorrowTitle: "SDK Quickstart · Isolated Supply & Borrow",
    sdkLoopTitle: "SDK · 1-Click Flash-Loop & Slippage-Protected Unwind",
    apiTitle: "Public REST & Monitoring Endpoints",
    gasTitle: "Onyx-1 Calibrated Gas Presets",
    gasActionCol: "Operation",
    gasWantedCol: "Gas Wanted",
    gasFeeCol: "Max Gas Fee",
    gasNoteCol: "Calibrated Execution Note",
    copyLabel: "Copy",
    copiedLabel: "Copied",
    openJsonLabel: "Open JSON",
    apiEndpoints: [
      { method: "GET", path: "/api/indexer/v1/overview", desc: "Full market snapshots, utilization, APRs, live Perp NAVs, vault allocations & invariants." },
      { method: "GET", path: "/api/solvency/solvency", desc: "Real-time solvency health report covering core_v1, vault_v1, swap_desk_v1 & PoR alerts." },
      { method: "GET", path: "/deployment-onyx.json", desc: "Active onyx-1 realm paths, derived g1 addresses, block heights & registry keys." },
      { method: "GET", path: "/api/pull/v1/prices", desc: "Signed Ed25519 AstroOracle pull observations for ETH/USD, GNOT/USD & USDC/USD." },
    ],
    gasRows: [
      { action: "Supply / Withdraw / Repay / SupplyCollateral", gasWanted: "45,000,000", maxFee: "1.00 GNOT", note: "Fast ledger accounting & GRC20 / ugnot transfers." },
      { action: "Vault Deposit / Withdraw (alAUSD)", gasWanted: "70,000,000", maxFee: "1.00 GNOT", note: "Mints/burns shares and sweeps supply or withdraw queues." },
      { action: "Borrow / WithdrawCollateral", gasWanted: "120M – 130M", maxFee: "1.20 – 1.30 GNOT", note: "Includes cross-realm Ed25519 oracle signature & PoR checks." },
      { action: "Liquidate", gasWanted: "140,000,000", maxFee: "1.40 GNOT", note: "Oracle verification, dynamic LIF seizure & insurance buffer accounting." },
      { action: "1-Click LeverageLong / Deleverage", gasWanted: "450,000,000", maxFee: "4.50 GNOT", note: "Measured 373.1M gas on onyx-1 across SetAuth, FlashLoan, SwapDesk & Core." },
    ],
  },

  vi: {
    tabOverview: "Tổng quan & Kiến trúc",
    tabEconomics: "Thị trường & Kinh tế",
    tabSecurity: "Bảo mật & Lộ trình",
    tabDev: "Lập trình viên & SDK",

    heroBadge: "Tài liệu AstroLend · Đang chạy thực tế trên Onyx-1 (v2)",
    heroTitle: "Giao thức cho vay cô lập, Vault sinh lời & đòn bẩy một chạm trên Gno.land.",
    heroSubtitle:
      "AstroLend tách biệt hoàn toàn sổ cái cốt lõi bất biến khỏi mô-đun lãi suất và giá oracle có thể nâng cấp, kết hợp Prime Vault tự động tối ưu lợi suất cùng công cụ Vòng lặp 1-Click gắn kết hệ sinh thái AstroTeam.",
    highlights: [
      { label: "Kiến trúc Mô-đun", value: "3 Tầng", sub: "Lõi bất biến + Mô-đun rời + Curated Vaults" },
      { label: "Thị trường Cô lập", value: "5 Cặp vay", sub: "wETH, GNOT, aUSD, Senior sALP và Junior ALP" },
      { label: "Quản trị An toàn", value: "24h / 0s", sub: "Tăng rủi ro chờ 24h, cắt giảm rủi ro trong 0 giây" },
      { label: "Minh bạch Thanh toán", value: "100% Real-Time", sub: "Giám sát bất biến sổ cái & PoR liên tục 24/7" },
    ],

    problemTitle: "AstroLend giải quyết vấn đề gì so với mô hình Pool chung cũ?",
    problemSubtitle:
      "Các giao thức cho vay truyền thống dồn chung mọi tài sản vào một rổ lớn dễ gây hiệu ứng domino. AstroLend cô lập từng thị trường mà vẫn giữ thanh khoản tập trung qua Vault.",
    legacyCol: "Cho vay Pool chung truyền thống",
    astroCol: "Kiến trúc 3 Tầng của AstroLend",
    comparisons: [
      {
        challenge: "Lây lan rủi ro chéo giữa các tài sản",
        legacyIssue: "Chỉ cần một token thế chấp sụp giá hoặc mất thanh khoản, toàn bộ người gửi tiền trong pool chung có nguy cơ mất trắng.",
        astroSolution: "Mỗi cặp tài sản có sổ cái, trần nợ và quỹ dự phòng riêng biệt — biến động tại một cặp không bao giờ ảnh hưởng sang cặp khác.",
      },
      {
        challenge: "Nâng cấp phức tạp & phải rút tiền di chuyển",
        legacyIssue: "Mỗi lần cập nhật mô hình lãi suất hay hợp đồng mới, người dùng buộc phải tự rút vốn rồi nạp lại từ đầu.",
        astroSolution: "Lãi suất và nguồn giá cắm rời nâng cấp trực tiếp, còn Prime Vault có thể tái phân bổ dòng vốn giữa các phiên bản lõi không gián đoạn.",
      },
      {
        challenge: "Lỗ hổng giá cũ & sụt giảm dự trữ Bridge",
        legacyIssue: "Giá oracle cập nhật chậm hoặc tài sản bridge mất bảo chứng ngoài chuỗi dễ bị hacker lợi dụng vay rút cạn thanh khoản.",
        astroSolution: "Bằng chứng giá ký số được kiểm tra ngay trong giao dịch vay/thanh lý, kết hợp cầu chì Proof-of-Reserve tự ngắt vay khi dự trữ dưới 100%.",
      },
      {
        challenge: "Thanh khoản hệ sinh thái bị phân mảnh",
        legacyIssue: "Stablecoin, cổ phần sàn phái sinh và token gốc nằm tách rời, khó xoay vòng vốn hiệu quả trên Gno.land.",
        astroSolution: "Người giữ aUSD hưởng lãi suất thực từ vay mượn, trong khi LP của AstroPerpetual có thể tăng đòn bẩy sALP/ALP chỉ trong một lần xác nhận ví.",
      },
    ],

    archTitle: "Cấu trúc Kiến trúc 3 Tầng",
    archSubtitle:
      "Phân tách rõ trách nhiệm giữa an toàn lưu ký, mô hình rủi ro linh hoạt và trải nghiệm người dùng đơn giản.",
    diagramTitle: "Sơ đồ Tương tác Hệ thống AstroLend",
    archLayers: [
      {
        tag: "Tầng 3 · Trải nghiệm & Quản lý Danh mục",
        title: "Prime Vault (alAUSD) & Bộ định tuyến Đòn bẩy 1-Click",
        summary:
          "Giúp người gửi tiết kiệm nhận lãi chỉ bằng một thao tác gửi aUSD và giúp nhà giao dịch mở/đóng vị thế đòn bẩy nguyên tử.",
        bullets: [
          "Prime Vault tự động phân bổ aUSD vào danh sách tối đa 5 thị trường đã thẩm định với trần cấp vốn riêng.",
          "Công cụ 1-Click Loop & Unwind tự vay nhanh, hoán đổi tài sản qua Swap Desk và chốt vị thế trong đúng 1 popup ví Adena.",
          "Khóa thời gian bất đối xứng buộc chờ 24 giờ khi tăng hạn mức rủi ro, nhưng cắt giảm rủi ro hay rút khẩn cấp diễn ra tức thì.",
        ],
      },
      {
        tag: "Tầng 2 · Mô-đun Thích ứng Cắm rời",
        title: "Lãi suất Thích ứng, Oracle Chữ ký & Định giá Perp LP",
        summary:
          "Cung cấp thông số lãi suất tự cân bằng, xác thực giá đa chữ ký thời gian thực và định giá cổ phần LP từ sàn phái sinh.",
        bullets: [
          "Đường cong lãi suất thích ứng tự dò tìm mức lãi hợp lý xoay quanh mục tiêu 90% hiệu suất sử dụng vốn.",
          "Tích hợp AstroOracle chữ ký Ed25519 ngay khi giao dịch chạy, bảo vệ aUSD ở mốc neo chuẩn kèm cầu chì theo dõi USDC.",
          "Adapter định giá sALP & ALP theo giá trị tài sản ròng thực của AstroPerpetual và kiểm tra thời gian chờ rút vốn an toàn.",
        ],
      },
      {
        tag: "Tầng 1 · Sổ cái Thanh toán Bất biến",
        title: "Lõi Thị trường Cô lập & Bể Flash-Loan",
        summary:
          "Tầng kế toán cốt lõi tinh gọn, kiểm soát khớp từng đơn vị tài sản vật lý và không thể bị can thiệp tùy tiện.",
        bullets: [
          "Thuật toán cổ phần ảo ngăn chặn hoàn toàn tấn công làm tròn hay lạm phát cổ phần đối với người nạp đầu tiên.",
          "Cơ chế xử lý nợ xấu 2 bước: luôn trừ từ quỹ bảo hiểm riêng của thị trường trước khi ảnh hưởng tới người gửi tiền.",
          "Hỗ trợ vay nhanh nội khối phí 0.05% làm động cơ cho giao dịch đòn bẩy 1 chạm và thanh lý bảo vệ hệ thống.",
        ],
      },
    ],

    flywheelTitle: "Vòng quay Giá trị Hệ sinh thái AstroTeam",
    flywheelSubtitle: "5 trụ cột bổ trợ trực tiếp tạo nên dòng tiền thực và thanh khoản sâu trên Gno.land.",
    flywheelSteps: [
      { product: "AstroOracle + PoR", role: "Dữ liệu Giá & Dự trữ", flow: "Cung cấp giá ký đa chữ ký thời gian thực và chứng thực tài sản bridge." },
      { product: "AstroUSD (aUSD)", role: "Đồng tiền Thanh khoản", flow: "Người dùng đúc aUSD và gửi vào Prime Vault trên AstroLend để hưởng lãi." },
      { product: "AstroLend Core", role: "Thị trường Tiền tệ", flow: "Cho vay aUSD có thế chấp GNOT, wETH và cổ phần LP với rủi ro cô lập." },
      { product: "AstroPerpetual", role: "Phái sinh On-chain", flow: "Cổ phần sALP & ALP trở thành tài sản thế chấp sinh lợi kép trên AstroLend." },
      { product: "AstroLock (Sắp ra mắt)", role: "Tín dụng Tự trả nợ", flow: "Dùng LP đang khóa làm thế chấp vay aUSD, phí swap tự động trừ vào nợ." },
    ],

    guidesTitle: "Hướng dẫn Sử dụng theo Nhu cầu",
    guidesSubtitle: "Quy trình từng bước rõ ràng, không cần kiến thức lập trình.",
    userGuides: [
      {
        badge: "Gửi tiết kiệm",
        title: "1. Nhận lãi thụ động với Prime Vault",
        steps: [
          "Mở mục Sinh lời (Earn) và kết nối ví Adena.",
          "Nạp aUSD một lần để nhận cổ phần alAUSD; lãi từ người vay tự cộng dồn làm tăng tỷ giá alAUSD.",
          "Rút bất cứ lúc nào: hệ thống ưu tiên chi từ đệm thanh khoản nhàn rỗi trước rồi rút lần lượt từ các thị trường.",
        ],
      },
      {
        badge: "Người đi vay",
        title: "2. Thế chấp Tài sản & Vay An toàn",
        steps: [
          "Vào mục Thị trường (Markets) và chọn cặp phù hợp như wETH / aUSD hoặc GNOT / aUSD.",
          "Nạp tài sản thế chấp trước, quan sát Hệ số Sức khỏe (HF) và giá thanh lý dự kiến rồi mới nhập số vay.",
          "Nên duy trì HF từ 1.30 trở lên để an toàn trước các nhịp biến động mạnh của thị trường.",
        ],
      },
      {
        badge: "Đòn bẩy Pro",
        title: "3. Vòng lặp 1-Click & Đóng 1-Click",
        steps: [
          "Dùng tab Vòng lặp 1-Click để nạp ký quỹ ban đầu và khuếch đại vị thế chỉ qua một lần ký.",
          "Khi muốn chốt lời hoặc hạ nợ, chọn Đóng 1-Click với 2 chế độ: Đóng sang aUSD hoặc Trả nợ & Giữ Tài sản.",
          "Tùy chỉnh tỷ lệ đóng (25%–100%) và độ trượt giá tối đa; hệ thống tự động xử lý toàn bộ trong một giao dịch.",
        ],
      },
      {
        badge: "Quản trị Danh mục",
        title: "4. Trung tâm Danh mục & Chế độ Xem Chỉ đọc",
        steps: [
          "Vào Danh mục (Portfolio) để theo dõi Net Worth, APY ròng tổng hợp, khoảng cách tới giá thanh lý và lịch sử giao dịch.",
          "Bấm các nút thao tác nhanh ngay trên từng vị thế để nhảy thẳng vào Đóng 1-Click, Trả nợ hoặc Nạp thêm.",
          "Chưa cần ví vẫn có thể bấm Xem Ví Demo Live (hoặc dán địa chỉ g1 bất kỳ) để kiểm tra dữ liệu thực trên chuỗi.",
        ],
      },
    ],

    marketsTitle: "Bảng Thông số Thị trường Cô lập Trực tiếp",
    marketsSubtitle:
      "Dữ liệu dưới đây đồng bộ trực tiếp từ hợp đồng đang chạy trên onyx-1. Mỗi cặp có ngưỡng thanh lý, phí dự phòng và lớp bảo vệ riêng.",
    marketMatrixNote: "Mức thưởng thanh lý động (LIF) tự điều chỉnh theo tỷ lệ LLTV và bị khóa trần tối đa ở 15%.",
    colPair: "Cặp Thị trường",
    colCollateral: "Loại Thế chấp",
    colLltv: "Ngưỡng Thanh lý",
    colLif: "Thưởng Thanh lý",
    colFee: "Trích Quỹ",
    colGuard: "Bảo vệ Rủi ro",
    colLiveSupplyBorrow: "Cung / Vay Thực tế",

    irmTitle: "Đường cong Lãi suất Thích ứng (Mục tiêu 90%)",
    irmSubtitle: "Lãi suất tự điều chỉnh liên tục theo cung cầu thực tế mà không cần biểu quyết thủ công.",
    irmPoints: [
      {
        zone: "0% – 90% Hiệu suất vốn",
        title: "Khuyến khích Vay ổn định",
        desc: "Khi tỷ lệ vốn đang dùng thấp hơn mục tiêu 90%, lãi suất duy trì ở vùng êm dịu để thu hút nhu cầu vay và giao dịch vòng lặp.",
      },
      {
        zone: "Điểm cân bằng 90%",
        title: "Tự dò Lãi suất Mục tiêu",
        desc: "Nếu sử dụng vốn dưới 90% kéo dài, lãi suất cơ bản tự hạ nhẹ; nếu vượt 90%, đường cong tự nâng lãi suất nền lên theo thời gian.",
      },
      {
        zone: "90% – 100% Vùng bảo vệ",
        title: "Tăng dốc giữ Thanh khoản Rút",
        desc: "Vượt quá 90%, lãi vay tăng mạnh gấp nhiều lần để khuyến khích trả nợ ngay, đảm bảo người gửi luôn rút được tiền.",
      },
    ],

    revenueTitle: "Mô hình Kinh doanh Thương mại (100% Real Yield)",
    revenueSubtitle:
      "Doanh thu của AstroLend đến hoàn toàn từ hoạt động tín dụng, quản lý Vault và phí thực thi giao dịch — không phụ thuộc phát hành token lạm phát.",
    revenueRateLabel: "Mức phí",
    revenueAllocLabel: "Phân bổ",
    revenuePillars: [
      {
        name: "Phí Dự phòng Giao thức",
        rate: "10% – 15% trên lãi vay",
        allocation: "70% Treasury / 30% Quỹ Bảo hiểm",
        desc: "Tự động trích mỗi lần tích lũy lãi suất bằng cổ phần cung ứng, gia tăng lớp đệm bảo vệ cho từng cặp thị trường.",
      },
      {
        name: "Trích Phí Thanh lý",
        rate: "20% phần thưởng LIF",
        allocation: "100% Quỹ Bảo hiểm Thị trường",
        desc: "Giữ lại một phần tiền thưởng thanh lý ngay trong thị trường bị biến động để tự bù đắp rủi ro nợ xấu.",
      },
      {
        name: "Phí Vay nhanh (Flash Loan)",
        rate: "0.05% mỗi giao dịch",
        allocation: "Người gửi + Treasury",
        desc: "Thu nguyên tử ngay trong các lệnh chênh lệch giá, thanh lý hoặc Vòng lặp / Đóng vị thế 1 chạm.",
      },
      {
        name: "Phí Kép Prime Vault",
        rate: "0.5%/năm Quản lý + 10% Lãi ròng",
        allocation: "100% Curator / Treasury",
        desc: "Phí hiệu suất chỉ áp dụng trên phần lợi nhuận ròng thực dương sau khi đã trừ chi phí quản lý.",
      },
      {
        name: "B2B White-Label Vaults",
        rate: "80% Curator / 20% Nền tảng",
        allocation: "Chia sẻ On-chain",
        desc: "Các DAO và quỹ bên ngoài có thể tạo Vault riêng trên hạ tầng AstroLend và chia sẻ 20% doanh thu phí cho AstroTeam.",
      },
      {
        name: "Swap Desk & Tín dụng LP",
        rate: "Chênh lệch 0.20% + Phí LP",
        allocation: "Tồn kho Desk + Treasury",
        desc: "Chênh lệch hoán đổi nội khối trên Swap Desk tạo nguồn thu ổn định từ khối lượng giao dịch sALP, wETH và GNOT.",
      },
    ],

    unitEconTitle: "Ước tính Kinh tế Đơn vị theo Quy mô TVL",
    unitEconNote: "Ước tính tham khảo ở mức sử dụng vốn 75% và lãi suất vay bình quân 8%/năm (chỉ tính dòng tiền thực).",
    unitEconTvlLabel: "Quy mô TVL",
    unitEconLenderLabel: "Lãi ròng trả Người gửi",
    unitEconRevLabel: "Doanh thu AstroTeam / năm",
    unitEconTiers: [
      { tvl: "$1M TVL", lenderYield: "~$48,600 / năm", protocolRevenue: "~$16,400 / năm", highlight: "Dư trang trải VPS, RPC và Keeper 24/7" },
      { tvl: "$10M TVL", lenderYield: "~$486,000 / năm", protocolRevenue: "~$195k – $225k / năm", highlight: "Cộng hưởng phí thanh lý & Vault B2B" },
      { tvl: "$50M TVL", lenderYield: "~$2.43M / năm", protocolRevenue: "~$950k – $1.15M / năm", highlight: "Động cơ dòng tiền chủ lực của hệ Astro" },
    ],

    securityTitle: "Kiến trúc Bảo mật Đa lớp",
    securitySubtitle: "Kết hợp độ chính xác số nguyên 128-bit, phân quyền chặt chẽ và hệ thống giám sát ngoài chuỗi 24/7.",
    guarantees: [
      {
        title: "Chống Lạm phát Cổ phần Ảo",
        badge: "An toàn Toán học",
        desc: "Bù trừ cổ phần ảo khiến mọi chiêu thức thao túng tỷ giá cổ phần với người gửi tiền đầu tiên trở nên vô hiệu.",
      },
      {
        title: "Xử lý Nợ xấu 2 Bước",
        badge: "Bảo vệ Người gửi",
        desc: "Nếu tài sản thế chấp tụt giá quá nhanh, Quỹ Bảo hiểm của thị trường luôn gánh lỗ trước khi động chạm đến phần gửi.",
      },
      {
        title: "Cầu chì Proof-of-Reserve (PoR)",
        badge: "An toàn Bridge",
        desc: "Tài sản cầu nối như wETH tự động khóa vay mới nếu tỷ lệ dự trữ thực ngoài chuỗi giảm dưới 100% hoặc quá hạn chứng thực.",
      },
      {
        title: "Khóa thời gian Bất đối xứng 24h / 0s",
        badge: "Quản trị Vault",
        desc: "Nới rộng hạn mức phải chờ 24 giờ công khai; nhưng thu hẹp hạn mức hay rút vốn khẩn cấp luôn thực thi trong 0 giây.",
      },
      {
        title: "Kiểm soát Cooldown & NAV Perp LP",
        badge: "Liên kết Perp",
        desc: "Đọc trực tiếp giá trị ròng sALP/ALP từ kho AstroPerpetual và kiểm tra khóa cooldown rút vốn để bảo vệ quy trình thanh lý.",
      },
      {
        title: "Dịch vụ Kiểm toán Solvency Liên tục",
        badge: "Giám sát 24/7",
        desc: "Hệ thống Go off-chain rà soát 7 bất biến sổ cái của Core, Vault và Swap Desk theo từng block và xuất API công khai.",
      },
    ],

    govTitle: "Phân quyền Vận hành (Role Separation)",
    govSubtitle: "Không một khóa riêng lẻ nào có quyền vừa nâng trần rủi ro tức thì vừa rút tiền của người dùng.",
    govRoleCol: "Vai trò",
    govScopeCol: "Phạm vi Cho phép",
    govLimitCol: "Giới hạn Cứng trên Chuỗi",
    govRoles: [
      { role: "Core Admin (Hướng tới Multisig)", scope: "Mở thị trường mới, cấu hình adapter lãi suất/giá, đặt trần cung/vay.", limit: "Không thể chặn người dùng trả nợ, thanh lý hay rút tài sản ký quỹ." },
      { role: "Guardian (Bảo vệ Khẩn cấp)", scope: "Tạm dừng mở vay/gửi mới hoặc rút khẩn cấp vốn Vault khỏi cặp gặp sự cố.", limit: "Chỉ được giảm rủi ro ngay lập tức; không thể tăng trần hay chiếm đoạt vốn." },
      { role: "Vault Curator", scope: "Thiết lập danh sách thị trường, trần cấp vốn và mức phí của Vault.", limit: "Mọi lệnh tăng trần hoặc tăng phí đều phải đi qua hàng đợi chờ 24 giờ." },
      { role: "Vault Allocator", scope: "Tái cân bằng vốn aUSD nhàn rỗi giữa các cặp đã được Curator phê duyệt.", limit: "Bị khóa cứng trong mức trần từng cặp và hàng đợi rút tiền quy định." },
    ],

    roadmapTitle: "Lộ trình Phát triển Đầy đủ (Onyx-1 → Mainnet)",
    roadmapSubtitle: "Theo dõi các cột mốc đã hoàn tất trên chuỗi và các giai đoạn mở rộng hệ sinh thái tiếp theo.",
    roadmapPhases: [
      {
        phase: "Hiện tại · Đã hoàn tất Wave 3 + Gói A",
        status: "live",
        statusLabel: "Đang chạy Onyx-1",
        title: "Core v2, Prime Vault, Vòng lặp 1-Click & Trang Danh mục",
        items: [
          "12 package & realm astrolend_v2 hoạt động ổn định trên Gno.land onyx-1, toàn bộ bất biến đều chuẩn xác.",
          "Mở 5 thị trường cô lập thực tế: wETH/aUSD, GNOT/aUSD, aUSD/GNOT, sALP/aUSD và ALP/aUSD.",
          "Đã chứng minh giao dịch đòn bẩy 2.0x sALP/aUSD thành công trên chuỗi + hoàn thiện 1-Click Unwind & Portfolio Watch Mode.",
        ],
      },
      {
        phase: "Giai đoạn 1 · Tuần 1–2",
        status: "next",
        statusLabel: "Ưu tiên tiếp theo",
        title: "Tối ưu Gas Oracle cùng Block & Bật Keeper Live 24/7",
        items: [
          "Bộ nhớ đệm giá oracle đã xác thực trong cùng block giúp giảm ~50% phí gas Vòng lặp 1-Click (mục tiêu < 200M gas).",
          "Kích hoạt ví Keeper riêng (DRY_RUN=false) để tự động tích lũy lãi suất và thanh lý vị thế dưới chuẩn.",
          "Diễn tập PoR Circuit Breaker, đấu giá thanh lý thật và gắn Watchdog tự phục hồi cho máy chủ VPS.",
        ],
      },
      {
        phase: "Giai đoạn 2 · Tuần 3–5",
        status: "planned",
        statusLabel: "Mở rộng Hệ sinh thái",
        title: "AstroLock Tự trả nợ & Bộ định tuyến DEX GnoSwap",
        items: [
          "Ra mắt adapter thế chấp khóa LP trên AstroLock: chuyển quyền khóa khi thanh lý mà không phá vỡ thanh khoản thị trường.",
          "Tự động thu phí giao dịch LP để trừ dần vào dư nợ aUSD của người vay (Self-Repaying Loan).",
          "Nối bộ định tuyến sang GnoSwap AMM và PSM của AstroUSD song song với Swap Desk để mở rộng thanh khoản.",
        ],
      },
      {
        phase: "Giai đoạn 3 · Tuần 6–8",
        status: "planned",
        statusLabel: "Thương mại hóa B2B",
        title: "B2B Vault Factory (80/20) & Chuyển giao Multisig",
        items: [
          "Triển khai Vault Factory & Curator Portal cho phép bên thứ 3 tự mở Vault với cơ chế chia phí 80/20 on-chain.",
          "Bổ sung snapshot tính điểm thưởng (Points) hàng giờ trong Indexer phục vụ chiến dịch tăng trưởng TVL.",
          "Chuyển quyền Admin sang Multisig Timelock và diễn tập nâng cấp Core không gián đoạn qua Prime Vault.",
        ],
      },
      {
        phase: "Giai đoạn 4 · Tuần 9–12",
        status: "planned",
        statusLabel: "Sẵn sàng Mainnet",
        title: "Audit Độc lập & Ra mắt Guarded Mainnet gnoland-1",
        items: [
          "Đóng băng mã nguồn, chạy >= 1,000,000 lượt fuzzing đối chiếu Gno vs Go, mở Bug Bounty và kiểm toán độc lập.",
          "Hoàn thiện bộ video/tài liệu demo vòng quay thanh khoản AstroUSD ↔ AstroLend ↔ AstroPerpetual ↔ AstroLock.",
          "Triển khai Guarded Mainnet trên gnoland-1 với trần bảo thủ và nâng dần qua khóa thời gian 48 giờ.",
        ],
      },
    ],

    devTitle: "Hợp đồng Trực tiếp, TypeScript SDK & API Công khai",
    devSubtitle: "Thông số kết nối realm on-chain, đóng gói chữ ký giá Ed25519 và tài liệu tích hợp REST API.",
    realmsTitle: "Danh sách Realm đang chạy trên Onyx-1 (astrolend_v2)",
    sdkBorrowTitle: "SDK Quickstart · Gửi & Vay Cô lập trong 1 Popup",
    sdkLoopTitle: "SDK · Vòng lặp 1-Click & Đóng vị thế có Chống trượt giá",
    apiTitle: "Các API Dữ liệu & Giám sát Công khai",
    gasTitle: "Bảng Gas Hiệu chỉnh Thực tế trên Onyx-1",
    gasActionCol: "Thao tác",
    gasWantedCol: "Gas Khai báo",
    gasFeeCol: "Phí Tối đa",
    gasNoteCol: "Ghi chú Thực tế",
    copyLabel: "Sao chép",
    copiedLabel: "Đã chép",
    openJsonLabel: "Mở JSON",
    apiEndpoints: [
      { method: "GET", path: "/api/indexer/v1/overview", desc: "Toàn bộ trạng thái 5 thị trường, hiệu suất vốn, APR, NAV Perp LP, phân bổ Vault & bất biến." },
      { method: "GET", path: "/api/solvency/solvency", desc: "Báo cáo khả năng thanh toán thời gian thực của core_v1, vault_v1, swap_desk_v1 & cảnh báo PoR." },
      { method: "GET", path: "/deployment-onyx.json", desc: "File manifest chứa đường dẫn realm onyx-1, địa chỉ ví hợp đồng g1, block deploy & token key." },
      { method: "GET", path: "/api/pull/v1/prices", desc: "Dữ liệu giá ký số Ed25519 từ AstroOracle cho ETH/USD, GNOT/USD & USDC/USD." },
    ],
    gasRows: [
      { action: "Gửi / Rút / Trả nợ / Nạp Thế chấp", gasWanted: "45,000,000", maxFee: "1.00 GNOT", note: "Kế toán sổ cái cô lập và chuyển GRC20 / ugnot." },
      { action: "Gửi / Rút Prime Vault (alAUSD)", gasWanted: "70,000,000", maxFee: "1.00 GNOT", note: "Đúc/đốt alAUSD và phân bổ hoặc rút qua hàng đợi thị trường." },
      { action: "Vay / Rút Thế chấp", gasWanted: "120M – 130M", maxFee: "1.20 – 1.30 GNOT", note: "Bao gồm xác thực chữ ký giá oracle Ed25519 và kiểm tra PoR." },
      { action: "Thanh lý (Liquidate)", gasWanted: "140,000,000", maxFee: "1.40 GNOT", note: "Xác thực giá tươi, thu giữ thế chấp theo LIF động & trích quỹ bảo hiểm." },
      { action: "Vòng lặp 1-Click / Đóng 1-Click", gasWanted: "450,000,000", maxFee: "4.50 GNOT", note: "Đo thực tế ~373.1M gas trên onyx-1 cho chuỗi FlashLoan + SwapDesk + Core." },
    ],
  },

  zh: {
    tabOverview: "平台概览与架构",
    tabEconomics: "市场与经济模型",
    tabSecurity: "安全与路线图",
    tabDev: "开发者与 SDK",

    heroBadge: "AstroLend 官方文档 · 已部署 Onyx-1 (v2)",
    heroTitle: "面向 Gno.land 的机构级孤立借贷、策展金库与一键杠杆协议。",
    heroSubtitle:
      "AstroLend 将不可变核心账本与可热升级的利率、预言机模块彻底解耦，并结合受 24 小时安全时间锁保护的策展金库与一键杠杆路由，串联整个 AstroTeam 生态流动性。",
    highlights: [
      { label: "三层模块化架构", value: "3 层解耦", sub: "不可变账本 + 可插拔引擎 + 策展金库" },
      { label: "孤立借贷市场", value: "5 个交易对", sub: "wETH, GNOT, aUSD, 优先 sALP 与 次级 ALP" },
      { label: "非对称治理锁", value: "24h / 0s", sub: "扩容等待 24 小时，降险撤资零延迟生效" },
      { label: "透明偿付验证", value: "100% 实证", sub: "7 项链上不变量与储备证明持续监测" },
    ],

    problemTitle: "AstroLend 如何解决传统混池借贷的痛点？",
    problemSubtitle:
      "传统借贷把所有资产混在一个池子里，单点故障会导致全盘崩溃。AstroLend 通过孤立市场隔离风险，同时借助策展金库保留高资金效率。",
    legacyCol: "传统混池借贷协议",
    astroCol: "AstroLend 三层架构",
    comparisons: [
      {
        challenge: "跨资产风险传染",
        legacyIssue: "只要一种抵押品暴雷或预言机受损，所有存款人的资金池都会遭到坏账连累。",
        astroSolution: "每个抵押/借款交易对拥有独立的债务上限、清算参数和保险缓冲，风险严格锁定在单个市场内。",
      },
      {
        challenge: "升级需整体迁仓",
        legacyIssue: "更换核心协议版本时，所有出借人和借款人必须手动平仓并重新迁移资产。",
        astroSolution: "利率曲线和价格适配器可直接插拔替换；Prime 金库支持自动将资金从旧核心平滑重新分配至新核心。",
      },
      {
        challenge: "跨链桥脱锚与喂价延迟",
        legacyIssue: "价格滞后或跨链托管储备不足时，攻击者可低价抵押恶意铸出坏账债务。",
        astroSolution: "借款和清算强制实时校验证名价格，并结合 PoR 储备证明熔断器在桥接准备金低于 100% 时自动暂停借贷扩容。",
      },
      {
        challenge: "生态流动性孤岛",
        legacyIssue: "稳定币、永续合约 LP 份额与原生代币彼此割裂，难以形成飞轮效应。",
        astroSolution: "aUSD 储户获得真实借贷收益，同时 AstroPerpetual 的 sALP/ALP 持有者可在单次弹窗中完成一键杠杆循环。",
      },
    ],

    archTitle: "三层模块化技术架构",
    archSubtitle: "底层坚守资金安全，中层灵活演进风控引擎，顶层打造极简理财与杠杆体验。",
    diagramTitle: "协议拓扑与数据流转图",
    archLayers: [
      {
        tag: "第 3 层 · 收益策展与交易路由",
        title: "精选金库 (alAUSD) 与一键杠杆路由",
        summary: "为被动储户自动分散生息，并为进阶用户提供单次弹窗原子开仓与平仓体验。",
        bullets: [
          "Prime 金库将 aUSD 自动配置到最多 5 个受限白名单市场，并设有独立的供应与提取安全队列。",
          "一键杠杆循环与一键平仓借助闪电贷和 Swap Desk 在单笔原子交易内完成对冲与去杠杆。",
          "24 小时非对称时间锁确保上调上限公开透明，而紧急降低风险可零延迟执行。",
        ],
      },
      {
        tag: "第 2 层 · 可插拔风控与报价引擎",
        title: "自适应利率、签名预言机与 Perp NAV 适配器",
        summary: "提供随市场供需动态演进的利率算法、Ed25519 实时签名价格验证及永续合约净值喂价。",
        bullets: [
          "自适应曲线以 90% 资金利用率为均衡目标，自动调节利率以保障流动性供给。",
          "拉取式多签预言机直接在借款与清算路径验签，辅以 aUSD 锚定保护及 USDC 脱锚守卫。",
          "Perp LP 适配器直接读取 AstroPerpetual 金库实时净资产并检查提现冷却期。",
        ],
      },
      {
        tag: "第 1 层 · 不可变核心清算账本",
        title: "孤立市场内核与零成本闪电贷池",
        summary: "精简且永久不可变的记账内核，采用 128 位整数数学模型与实物托管一致性检验。",
        bullets: [
          "虚拟份额偏移量从数学层彻底杜绝针对首位存款人的舍入份额通胀攻击。",
          "两步坏账吸收机制先动用市场内部保险储备，最大限度保护出借人本金。",
          "0.05% 原子闪电贷为一健杠杆和清算机器人提供免前置资金的流动性引擎。",
        ],
      },
    ],

    flywheelTitle: "AstroTeam 生态协同飞轮",
    flywheelSubtitle: "五大协议原生联动，让 Gno.land 上的每一份抵押品都产生真实现金流。",
    flywheelSteps: [
      { product: "AstroOracle + PoR", role: "价格与储备真相层", flow: "推送 Ed25519 多签价格证明与跨链托管储备率。" },
      { product: "AstroUSD (aUSD)", role: "原生稳定币底座", flow: "用户铸造 aUSD 并存入 AstroLend Prime 金库获取真实息差。" },
      { product: "AstroLend Core", role: "模块化借贷内核", flow: "基于 GNOT、wETH 及永续 LP 提供隔离杠杆，回流稳定借贷需求。" },
      { product: "AstroPerpetual", role: "链上永续流动性", flow: "sALP 与 ALP 成为生息抵押品，在借贷中二次释放资本效率。" },
      { product: "AstroLock (规划中)", role: "自偿还 LP 信贷", flow: "锁仓 LP 作为抵押借出 aUSD，用做市手续费自动偿还本金。" },
    ],

    guidesTitle: "分角色使用指南",
    guidesSubtitle: "无论您是稳健存款人还是专业交易员，均可三步快速上手。",
    userGuides: [
      {
        badge: "稳健理财",
        title: "1. 通过 Prime 金库获取自动复利",
        steps: [
          "进入「理财 (Earn)」页面并连接 Adena 钱包。",
          "一次性存入 aUSD 即可铸造 alAUSD，底层市场借款利息自动沉淀提升份额净值。",
          "随时申请赎回，系统先从即时流动性缓冲池提取，再按顺序从各市场抽回。",
        ],
      },
      {
        badge: "隔离借贷",
        title: "2. 存入抵押物并安全借款",
        steps: [
          "在「借贷市场 (Markets)」页面选择如 wETH / aUSD 或 GNOT / aUSD 交易对。",
          "先存入抵押资产，结合右侧模拟健康因子与预估清算价格设定安全借款额度。",
          "建议长期维持健康因子 (HF) 高于 1.30 以从容应对市场急剧波动。",
        ],
      },
      {
        badge: "一键杠杆",
        title: "3. 一键开仓杠杆与一键平仓去杠杆",
        steps: [
          "在「一键杠杆循环」选项卡选择杠杆倍数和滑点，单次弹窗即可完成闪电放大敞口。",
          "平仓或降杠杆时切换至「一键平仓去杠杆」，可选「平仓结算为 aUSD」或「还债并保留抵押品」。",
          "支持 25%–100% 部分或全额去杠杆，闪电贷还款与兑换全程原子完成。",
        ],
      },
      {
        badge: "组合管理",
        title: "4. 我的资产总览与只读观察模式",
        steps: [
          "进入「我的资产 (Portfolio)」查看总净值、组合净 APY、清算价格缓冲及历史操作记录。",
          "直接点击任意借款仓位旁的快捷按钮，直达一键去杠杆、还款或补仓界面。",
          "无需连接钱包即可点击「查看实时演示钱包」或粘贴任意 g1 地址验证链上真实数据。",
        ],
      },
    ],

    marketsTitle: "Onyx-1 实时孤立市场风控矩阵",
    marketsSubtitle: "以下所有参数与供需金额均实时同步自 Onyx-1 链上核心合约与适配器。",
    marketMatrixNote: "动态清算激励 (LIF) 随清算阈值自动计算，最高严格封顶 15%。",
    colPair: "市场交易对",
    colCollateral: "抵押资产类型",
    colLltv: "清算 LTV",
    colLif: "清算激励",
    colFee: "协议储备提取",
    colGuard: "风控保护",
    colLiveSupplyBorrow: "实时供给 / 借款",

    irmTitle: "自适应利率曲线（目标利用率 90%）",
    irmSubtitle: "无需频繁人工投票，算法自动兼顾资金效率与提款安全性。",
    irmPoints: [
      {
        zone: "0% – 90% 利用率",
        title: "温和借款激励区间",
        desc: "在目标线以下利率保持平稳温和，降低杠杆交易者的融资成本并吸引持续需求。",
      },
      {
        zone: "90% 目标均衡点",
        title: "目标基准动态漂移",
        desc: "长期低于 90% 时基准利率缓慢下调；持续高于 90% 时逐步抬升以吸引新存款进入。",
      },
      {
        zone: "90% – 100% 防护区",
        title: "陡峭利率守卫提款流动性",
        desc: "利用率超过 90% 后利率迅速陡增至多倍，促使借款人主动还款并保护存款人随时可赎回。",
      },
    ],

    revenueTitle: "商业盈利模式（100% 真实收益流）",
    revenueSubtitle: "协议收入全部来自于真实的借贷息差、金库策展管理及路由兑换点差，不依赖高通胀补贴。",
    revenueRateLabel: "费率标准",
    revenueAllocLabel: "收益去向",
    revenuePillars: [
      {
        name: "协议利率储备抽成",
        rate: "借贷利息的 10% – 15%",
        allocation: "70% 国库 / 30% 市场保险储备",
        desc: "每次计息时自动以供给份额形式留存，随规模扩大持续增厚风险缓冲池。",
      },
      {
        name: "清算奖励保险分成",
        rate: "清算奖励 LIF 的 20%",
        allocation: "100% 留存本市场保险库",
        desc: "每次清算发生的 20% 奖金沉淀回该市场，优先用于对冲未来可能出现的坏账。",
      },
      {
        name: "原子闪电贷费",
        rate: "每笔 0.05% (5 bps)",
        allocation: "出借池 + 协议国库",
        desc: "在一键杠杆循环、套利及自动化清算调用期间无风险即时结算收取。",
      },
      {
        name: "Prime 金库双层费率",
        rate: "0.5% 年化管理 + 10% 净收益分成",
        allocation: "100% 策展人 / AstroTeam",
        desc: "防重复计费算法保证仅对扣除管理费后的正向净收益计提业绩分成。",
      },
      {
        name: "B2B 白标金库工厂",
        rate: "策展人 80% / 平台 20%",
        allocation: "链上自动分账",
        desc: "外部 DAO 或风控团队部署自定义金库并收取费率，其中 20% 归属 AstroTeam 平台。",
      },
      {
        name: "Swap Desk 与一键路由",
        rate: "0.20% 固定点差及路由费",
        allocation: "做市库存收益 + 国库",
        desc: "为 sALP、ALP、wETH 和 GNOT 的高频循环交易提供低滑点流动性并捕获点差收益。",
      },
    ],

    unitEconTitle: "不同 TVL 规模下的年化经济估算",
    unitEconNote: "基于平均 75% 资金利用率与 8% 借款年化利率（仅计算纯真实利息收益与金库费用）进行参考估算。",
    unitEconTvlLabel: "协议 TVL 规模",
    unitEconLenderLabel: "出借人实得年化收益",
    unitEconRevLabel: "AstroTeam 年化收入",
    unitEconTiers: [
      { tvl: "$1M TVL", lenderYield: "约 $48,600 / 年", protocolRevenue: "约 $16,400 / 年", highlight: "足以覆盖全套 VPS、RPC 与 Keeper 运维" },
      { tvl: "$10M TVL", lenderYield: "约 $486,000 / 年", protocolRevenue: "约 $195k – $225k / 年", highlight: "叠加清算分成与早期 B2B 金库收益" },
      { tvl: "$50M TVL", lenderYield: "约 $2.43M / 年", protocolRevenue: "约 $950k – $1.15M / 年", highlight: "成为 Gno.land 核心 DeFi 现金流引擎" },
    ],

    securityTitle: "纵深安全防护与不变量验证",
    securitySubtitle: "从 128 位定点数精度到跨合约权限隔离，确保极端行情下账本严丝合缝。",
    guarantees: [
      {
        title: "虚拟份额抗通胀机制",
        badge: "数学安全",
        desc: "内置虚拟资产与虚拟份额偏移量，消除首笔小额存款操纵份额兑换率的可能性。",
      },
      {
        title: "两步坏账缓冲机制",
        badge: "储户保护",
        desc: "在极端暴跌出现穿仓时优先扣除市场保险储备，尽最大可能免于扣减储户本金。",
      },
      {
        title: "跨链资产 PoR 熔断",
        badge: "跨链安全",
        desc: "当 wETH 等跨链资产储备证明低于 100% 或超时过期时自动冻结新借款，同时保留还款畅通。",
      },
      {
        title: "24 小时非对称时间锁",
        badge: "金库治理",
        desc: "提高金库风险上限必须公示等待 24 小时；降低上限或紧急撤回异常市场敞口即时生效。",
      },
      {
        title: "Perp LP 净值与冷却守卫",
        badge: "衍生品协同",
        desc: "严格读取 AstroPerpetual 实时净值并校验提现冷却状态，保障抵押品可顺利清算变现。",
      },
      {
        title: "7x24 链下偿付监控",
        badge: "持续审计",
        desc: "纯 Go 编写的 Solvency 与 Indexer 服务每轮区块自动校验 Core、Vault 及 Swap Desk 不变量。",
      },
    ],

    govTitle: "多角色权责分离模型",
    govSubtitle: "所有特权钥匙功能互不重叠，单一管理私钥无法私自转走或恶意锁死用户资金。",
    govRoleCol: "角色",
    govScopeCol: "权限范围",
    govLimitCol: "链上硬性约束",
    govRoles: [
      { role: "Core Admin（计划移交 Multisig）", scope: "创建新孤立市场、配置适配器白名单及调整费率/总上限。", limit: "无权挪用托管资金，亦不可关闭用户还款和清算通道。" },
      { role: "Guardian（紧急守护者）", scope: "触发市场暂停开关，并紧急撤回金库在异常市场中的资金。", limit: "仅限即时缩减敞口，无权提高上限或挪用资金。" },
      { role: "Vault Curator（金库策展人）", scope: "设置金库支持的市场清单、风险 cap 及管理/业绩费率。", limit: "任何扩大风险或上调费率的操作均强制锁定期 24 小时。" },
      { role: "Vault Allocator（资金调拨员）", scope: "在已批复的白名单市场之间重新调配空闲资金。", limit: "严格受限于 Curator 硬性上限与提现队列约束。" },
    ],

    roadmapTitle: "完整演进路线图（Onyx-1 → Mainnet）",
    roadmapSubtitle: "从当前已验证的 Onyx-1 v2 生产基线逐步迈向生态全闭环与正式主网。",
    roadmapPhases: [
      {
        phase: "当前基线 · Wave 3 + Gói A 已上线",
        status: "live",
        statusLabel: "Onyx-1 运行中",
        title: "astrolend_v2 核心、精选金库、一键杠杆平仓与资产组合页面",
        items: [
          "12 个合约包与 Realm 已在 Gno.land onyx-1 激活，所有不变量校验均返回健康。",
          "5 个隔离市场已注入真实流动性并完成借贷及 2.0x sALP/aUSD 一键杠杆链上实测。",
          "已完成一键平仓去杠杆、Swap Desk 流动性保护及跨页面只读观察模式部署至 lend.astroteam.site。",
        ],
      },
      {
        phase: "第 1 阶段 · 第 1–2 周",
        status: "next",
        statusLabel: "即将推进",
        title: "同区块预言机 Gas 优化与 Keeper 实盘上线",
        items: [
          "优化跨合约同区块已验签价格缓存，将一键杠杆与平仓 Gas 消耗压低约 50%（目标 < 200M gas）。",
          "启用独立充值的 Keeper 钱包（DRY_RUN=false）全天候执行计息与低健康度仓位清算。",
          "开展 PoR 断路演练、真实清算测试以及 VPS 全套服务自动看门狗配置。",
        ],
      },
      {
        phase: "第 2 阶段 · 第 3–5 周",
        status: "planned",
        statusLabel: "生态扩展",
        title: "AstroLock 自偿还 LP 信贷与 GnoSwap 聚合路由",
        items: [
          "上线 AstroLock 锁仓 LP 抵押适配器：违约时仅转移锁仓所有权而不破坏市场底层流动性。",
          "接入交易手续费归集，实现做市手续费自动替借款人偿还 aUSD 债务。",
          "扩展 router_v1 对接 GnoSwap AMM 与 AstroUSD PSM，提供不受单仓库存限制的交易深度。",
        ],
      },
      {
        phase: "第 3 阶段 · 第 6–8 周",
        status: "planned",
        statusLabel: "B2B 商业化",
        title: "B2B 金库工厂 (80/20 分成) 与多签治理移交",
        items: [
          "上线白标金库工厂与策展人门户，支持合作项目链上 80/20 分润合作。",
          "在 Indexer 增加每小时资产快照记录，支撑积分及流动性激励体系。",
          "将 Admin 权限移交至 48 小时多签时间锁并执行无迁仓升级实战演练。",
        ],
      },
      {
        phase: "第 4 阶段 · 第 9–12 周",
        status: "planned",
        statusLabel: "主网就绪",
        title: "第三方安全审计与 gnoland-1 护栏主网首发",
        items: [
          "代码冻结，执行百万次级 Go/Gno 差分模糊测试并邀请外部审计机构完成审计。",
          "发布涵盖 AstroUSD ↔ AstroLend ↔ AstroPerpetual ↔ AstroLock 的全链路演示材料。",
          "以保守初始限额在 gnoland-1 主网上线，通过 48 小时时间锁稳步释放产能上限。",
        ],
      },
    ],

    devTitle: "链上合约地址、TypeScript SDK 与开放 API",
    devSubtitle: "面向 Gno.land 开发者提供零依赖 SDK 示例、实时 REST 接口及 Gas 预算参考。",
    realmsTitle: "Onyx-1 现网合约部署清单 (astrolend_v2)",
    sdkBorrowTitle: "TypeScript SDK 快速上手 · 单弹窗隔离借款",
    sdkLoopTitle: "SDK 进阶 · 一键杠杆循环与带滑点保护平仓",
    apiTitle: "公开 REST 与偿付监测接口",
    gasTitle: "Onyx-1 实测校准 Gas 预算表",
    gasActionCol: "合约操作",
    gasWantedCol: "Gas 预算",
    gasFeeCol: "最高网络费",
    gasNoteCol: "说明",
    copyLabel: "复制",
    copiedLabel: "已复制",
    openJsonLabel: "打开 JSON",
    apiEndpoints: [
      { method: "GET", path: "/api/indexer/v1/overview", desc: "返回 5 个孤立市场供需、APR、Perp 实时净值、金库分配及账本不变量快照。" },
      { method: "GET", path: "/api/solvency/solvency", desc: "实时检查 core_v1、vault_v1、swap_desk_v1 偿付能力与 PoR 储备告警。" },
      { method: "GET", path: "/deployment-onyx.json", desc: "包含 Onyx-1 全套激活 Realm 路径、g1 地址、部署区块高度与代币注册键。" },
      { method: "GET", path: "/api/pull/v1/prices", desc: "从 AstroOracle 获取 ETH/USD、GNOT/USD 与 USDC/USD 最新 Ed25519 签名证明。" },
    ],
    gasRows: [
      { action: "存款 / 取款 / 还款 / 存入抵押物", gasWanted: "45,000,000", maxFee: "1.00 GNOT", note: "基础记账与 GRC20 / ugnot 资产划转。" },
      { action: "Prime 金库存入 / 赎回 (alAUSD)", gasWanted: "70,000,000", maxFee: "1.00 GNOT", note: "铸造或销毁份额并自动遍历资金分配队列。" },
      { action: "借款 / 提取抵押物", gasWanted: "120M – 130M", maxFee: "1.20 – 1.30 GNOT", note: "包含跨合约 Ed25519 签名验证与跨链储备证明检查。" },
      { action: "清算仓位 (Liquidate)", gasWanted: "140,000,000", maxFee: "1.40 GNOT", note: "价格验证、动态激励扣押抵押品及保险准备金记账。" },
      { action: "一键杠杆循环 / 一键去杠杆平仓", gasWanted: "450,000,000", maxFee: "4.50 GNOT", note: "Onyx-1 实测耗费约 373.1M gas（覆盖闪电贷、Swap Desk 与核心记账）。" },
    ],
  },

  tr: {
    tabOverview: "Platform ve Mimari",
    tabEconomics: "Piyasalar ve Ekonomi",
    tabSecurity: "Güvenlik ve Yol Haritası",
    tabDev: "Geliştirici ve SDK",

    heroBadge: "AstroLend Dokümantasyonu · Onyx-1 Üzerinde Aktif (v2)",
    heroTitle: "Gno.land için kurumsal düzeyde izole borçlanma, küratör kasaları ve tek tıkla kaldıraç.",
    heroSubtitle:
      "AstroLend, değişmez temel muhasebe defterini yükseltilebilir faiz ve kâhin modüllerinden ayırır; 24 saatlik zaman kilidiyle korunan kasalar ve AstroTeam ekosistemini birleştiren tek tıkla kaldıraç yönlendiricisi sunar.",
    highlights: [
      { label: "Modüler Yapı", value: "3 Katman", sub: "Değişmez çekirdek + tak-çıkar motorlar + kasalar" },
      { label: "İzole Piyasalar", value: "5 Çift", sub: "wETH, GNOT, aUSD, Senior sALP ve Junior ALP" },
      { label: "Güvenli Yönetişim", value: "24s / 0sn", sub: "Risk artışı 24 saat bekler, azaltım 0 saniyede işler" },
      { label: "Ödeme Gücü Kanıtı", value: "%100 Doğrulandı", sub: "Zincir üstü değişmezler ve PoR sürekli izlenir" },
    ],

    problemTitle: "Neden Klasik Havuzlar Yerine AstroLend?",
    problemSubtitle:
      "Klasik para piyasaları tüm varlıkları tek bir havuzda birleştirerek bulaşma riski yaratır. AstroLend her piyasayı izole ederken küratör kasalarıyla verimliliği korur.",
    legacyCol: "Klasik Paylaşımlı Havuzlar",
    astroCol: "AstroLend 3 Katmanlı Mimari",
    comparisons: [
      {
        challenge: "Çapraz Piyasa Bulaşma Riski",
        legacyIssue: "Tek bir teminat varlığının çökmesi tüm havuzdaki mevduat sahiplerinin zarar görmesine yol açabilir.",
        astroSolution: "Her kredi çiftinin kendi defteri, borç tavanı ve sigorta tamponu vardır; stres yalnızca ilgili çiftte kalır.",
      },
      {
        challenge: "Zorunlu Likidite Göçleri",
        legacyIssue: "Çekirdek sözleşmeyi yükseltmek tüm kullanıcıların fonlarını çekip yeniden yatırmasını gerektirir.",
        astroSolution: "Faiz ve oracle adaptörleri kesintisiz değişir; Prime Kasa ise likiditeyi yeni çekirdek sürümlere otomatik aktarır.",
      },
      {
        challenge: "Köprü Depeg & Bayat Fiyat Riski",
        legacyIssue: "Gecikmeli fiyat akışları veya karşılığı azalan köprü varlıkları protokolde batık borç oluşturabilir.",
        astroSolution: "İşlem anında imzalı taze fiyat kanıtı doğrulanır; PoR devre kesicisi köprü karşılığı %100 altına düştüğünde borçlanmayı durdurur.",
      },
      {
        challenge: "Parçalı Ekosistem Likiditesi",
        legacyIssue: "Stablecoin mevduatları, vadeli LP payları ve yerel varlıklar ayrı silolarda atıl kalır.",
        astroSolution: "aUSD sahipleri gerçek kredi getirisi kazanırken, AstroPerpetual LP sahipleri tek Adena onayında kaldıraçlı pozisyon açabilir.",
      },
    ],

    archTitle: "3 Katmanlı Modüler Mimari",
    archSubtitle: "Alt katmanda sarsılmaz saklama, ortada esnek risk motorları, üstte ise tek tıkla kullanıcı deneyimi.",
    diagramTitle: "Protokol Topolojisi ve Veri Akışı",
    archLayers: [
      {
        tag: "Katman 3 · Deneyim ve Kürasyon",
        title: "Prime Kasa (alAUSD) & 1-Tık Kaldıraç Yönlendiricisi",
        summary: "Pasif yatırımcılar için tek seferde getiri optimizasyonu, aktif kullanıcılar için ise atomik kaldıraç/kapatma sağlar.",
        bullets: [
          "Prime Kasa, yatırılan aUSD'yi onaylı ve tavanlı piyasalara otomatik arz ve çekim kuyruklarıyla dağıtır.",
          "1-Tık Kaldıraç ve Kapatma, flash kredi ve Swap Desk üzerinden kayma korumalı atomik işlem gerçekleştirir.",
          "Asimetrik zaman kilidi risk artışlarını 24 saat bekletirken acil durum çekimlerini 0 saniyede uygular.",
        ],
      },
      {
        tag: "Katman 2 · Tak-Çıkar Motorlar",
        title: "Uyarlanabilir Faiz, İmzalı Oracle & Perp NAV",
        summary: "Arz-talebe göre ayarlanan faiz oranları, kriptografik fiyat doğrulama ve Perp LP değerlemesi sunar.",
        bullets: [
          "Uyarlanabilir eğri çekim likiditesini korumak için %90 kullanım hedefini otomatik izler.",
          "Çoklu Ed25519 imzalı fiyat kanıtları doğrudan borçlanma ve likidasyon içinde doğrulanır.",
          "Perp LP adaptörü sALP ve ALP değerini gerçek AstroPerpetual özsermayesinden okuyup bekleme süresini denetler.",
        ],
      },
      {
        tag: "Katman 1 · Değişmez Çekirdek Defter",
        title: "İzole Kredi Çekirdeği & Flash Kredi Havuzu",
        summary: "128-bit tamsayı matematiği ve fiziksel varlık tutarlılık kontrolleriyle korunan yükseltilmez çekirdek.",
        bullets: [
          "Sanal pay dengeleyicisi ilk mevduat sahibine yönelik yuvarlama saldırılarını matematiksel olarak engeller.",
          "İki aşamalı batık kredi mekanizması önce piyasa sigorta tamponunu kullanarak mevduat sahiplerini korur.",
          "%0.05 ücretli atomik flash krediler harici sermaye gerekmeden tek tıkla kaldıraç döngüsünü çalıştırır.",
        ],
      },
    ],

    flywheelTitle: "AstroTeam Ekosistem Çarkı",
    flywheelSubtitle: "Gno.land likiditesini sürdürülebilir gerçek getiriye dönüştüren beş entegre protokol.",
    flywheelSteps: [
      { product: "AstroOracle + PoR", role: "Fiyat & Rezerv Katmanı", flow: "Gerçek zamanlı Ed25519 imzalı fiyatlar ve köprü rezerv kanıtı sağlar." },
      { product: "AstroUSD (aUSD)", role: "Yerel Stablecoin Temeli", flow: "Kullanıcılar aUSD basıp gerçek borçlanma faizi için AstroLend'e yatırır." },
      { product: "AstroLend Core", role: "Modüler Para Piyasası", flow: "GNOT, wETH ve Perp LP teminatıyla aUSD borç talebi oluşturur." },
      { product: "AstroPerpetual", role: "Zincir Üstü Vadeli İşlem", flow: "sALP ve ALP payları canlı NAV ile verimli teminat olarak kullanılır." },
      { product: "AstroLock (Sırada)", role: "Kendi Kendini Ödeyen Kredi", flow: "Kilitli LP'ler karşılığında aUSD borcu açar; swap ücretleri borcu öder." },
    ],

    guidesTitle: "Kullanıcı Rehberi",
    guidesSubtitle: "Hedefinize uygun akışı seçin: pasif getiri, izole borçlanma veya tek tıkla kaldıraç.",
    userGuides: [
      {
        badge: "Pasif Yatırımcı",
        title: "1. Prime Kasa ile Otomatik Getiri",
        steps: [
          "Kazanç (Earn) sekmesini açıp Adena cüzdanınızı bağlayın.",
          "aUSD yatırarak likit alAUSD payı alın; borçlulardan gelen faiz pay değerini otomatik artırır.",
          "İstediğiniz an çekin: çekimler önce anlık likidite tamponunu, ardından onaylı piyasaları kullanır.",
        ],
      },
      {
        badge: "Borçlu",
        title: "2. Teminat Yatırın & Güvenle Borç Alın",
        steps: [
          "Piyasalar (Markets) sekmesinden wETH / aUSD veya GNOT / aUSD gibi bir çift seçin.",
          "Önce teminat yatırın, tahmini Sağlık Faktörünü (HF) ve likidasyon fiyatını inceleyip borç alın.",
          "Piyasa dalgalanmalarına karşı Sağlık Faktörünü 1.30 üzerinde tutmanız önerilir.",
        ],
      },
      {
        badge: "Pro Strateji",
        title: "3. 1-Tık Kaldıraç & 1-Tık Kapatma",
        steps: [
          "1-Tık Kaldıraç sekmesinde başlangıç teminatınızı ve hedef çarpanı belirleyip tek pencerede pozisyon açın.",
          "Çıkmak için 1-Tık Kapat sekmesine geçip aUSD Olarak Kapat veya Borcu Öde & Teminatı Tut modunu seçin.",
          "%25–%100 kapatma oranı ve kayma toleransı belirleyin; tüm adımlar atomik olarak tamamlanır.",
        ],
      },
      {
        badge: "Analitik",
        title: "4. Portföy Merkezi & İzleme Modu",
        steps: [
          "Portföy sekmesinden net değeri, portföy net APY oranını, likidasyon mesafesini ve son işlemleri görün.",
          "Her pozisyondaki hızlı işlem düğmeleriyle doğrudan Kapat, Geri Öde veya Teminat Ekle sekmesine geçin.",
          "Cüzdan bağlamadan Canlı Demo Cüzdanı Gör ile zincir üstü gerçek pozisyonları salt okunur inceleyebilirsiniz.",
        ],
      },
    ],

    marketsTitle: "Canlı İzole Piyasa Risk Matrisi",
    marketsSubtitle: "Aşağıdaki tüm veriler Onyx-1 üzerindeki canlı akıllı sözleşmelerden gerçek zamanlı okunur.",
    marketMatrixNote: "Dinamik Likidasyon Teşviki (LIF) LLTV'ye göre ölçeklenir ve en fazla %15 ile sınırlıdır.",
    colPair: "Piyasa Çifti",
    colCollateral: "Teminat Türü",
    colLltv: "Likidasyon LTV",
    colLif: "Likidasyon Bonusu",
    colFee: "Rezerv Payı",
    colGuard: "Güvenlik Koruması",
    colLiveSupplyBorrow: "Canlı Arz / Borç",

    irmTitle: "Uyarlanabilir Faiz Eğrisi (%90 Kullanım Hedefi)",
    irmSubtitle: "Yönetişim müdahalesi gerektirmeden arz-talebi dengeler.",
    irmPoints: [
      {
        zone: "%0 – %90 Kullanım",
        title: "Dengeli Borçlanma Büyümesi",
        desc: "Hedefin altında borçlanma faizleri ılımlı kalarak kaldıraç ve kredi talebini destekler.",
      },
      {
        zone: "%90 Hedef Noktası",
        title: "Dinamik Taban Ayarı",
        desc: "Kullanım %90 altında kalırsa taban faiz yavaşça düşer; %90 üzerinde kalırsa taze mevduat çekmek için yükselir.",
      },
      {
        zone: "%90 – %100 Koruma",
        title: "Likidite Kalkanı",
        desc: "%90 aşıldığında faizler hızla artarak geri ödemeleri teşvik eder ve mevduat sahiplerinin çekim yapabilmesini korur.",
      },
    ],

    revenueTitle: "Ticari Gelir Modeli (%100 Gerçek Getiri)",
    revenueSubtitle: "Gelirler tamamen gerçek borçlanma faizi, kasa kürasyon ücretleri ve takas hacminden oluşur; enflasyonist token baskısına dayanmaz.",
    revenueRateLabel: "Ücret Oranı",
    revenueAllocLabel: "Dağıtım",
    revenuePillars: [
      {
        name: "Protokol Rezerv Kesintisi",
        rate: "Borç faizinin %10 – %15'i",
        allocation: "%70 Hazine / %30 Piyasa Sigortası",
        desc: "Her faiz tahakkukunda arz payı olarak otomatik ayrılır ve piyasa güvenlik tamponunu büyütür.",
      },
      {
        name: "Likidasyon Sigorta Payı",
        rate: "LIF bonusunun %20'si",
        allocation: "%100 Piyasa Sigorta Rezervi",
        desc: "Likidasyon teşvikinin beşte biri piyasanın kendi batık borç kalkanına aktarılır.",
      },
      {
        name: "Atomik Flash Kredi Ücreti",
        rate: "İşlem başına %0.05 (5 bps)",
        allocation: "Likidite Sağlayıcılar + Hazine",
        desc: "1-Tık kaldıraç döngüsü, arbitraj ve likidasyon işlemlerinde tek atomik adımda alınır.",
      },
      {
        name: "Prime Kasa Çift Ücret",
        rate: "%0.5 Yönetim + %10 Net Getiri Payı",
        allocation: "%100 Küratör / Hazine",
        desc: "Performans ücreti yalnızca yıllık yönetim ücreti düşüldükten sonraki net pozitif getiriden kesilir.",
      },
      {
        name: "B2B White-Label Kasalar",
        rate: "%80 Küratör / %20 Platform",
        allocation: "Zincir Üstü Paylaşım",
        desc: "DAO'lar kendi izole kasalarını başlatırken kürasyon gelirinin %20'sini AstroTeam ile paylaşır.",
      },
      {
        name: "Swap Desk & Yönlendirici",
        rate: "%0.20 Spread + LP Kredi Ücreti",
        allocation: "Envanter Getirisi + Hazine",
        desc: "sALP, ALP, wETH ve GNOT döngü hacminden düşük kaymalı takas geliri elde edilir.",
      },
    ],

    unitEconTitle: "Ölçek Bazlı Tahmini Birim Ekonomisi",
    unitEconNote: "%75 ortalama kullanım ve %8 ortalama borçlanma faizi varsayımıyla yalnızca gerçek nakit akışı baz alınmıştır.",
    unitEconTvlLabel: "TVL Ölçeği",
    unitEconLenderLabel: "Mevduat Sahiplerine Ödenen",
    unitEconRevLabel: "Yıllık AstroTeam Geliri",
    unitEconTiers: [
      { tvl: "$1M TVL", lenderYield: "~$48,600 / yıl", protocolRevenue: "~$16,400 / yıl", highlight: "VPS, RPC ve Keeper maliyetlerini karşılar" },
      { tvl: "$10M TVL", lenderYield: "~$486,000 / yıl", protocolRevenue: "~$195k – $225k / yıl", highlight: "Likidasyon ve B2B kasalar dahil" },
      { tvl: "$50M TVL", lenderYield: "~$2.43M / yıl", protocolRevenue: "~$950k – $1.15M / yıl", highlight: "Gno.land lider nakit akışı motoru" },
    ],

    securityTitle: "Çok Katmanlı Güvenlik Mimarisi",
    securitySubtitle: "128-bit deterministik matematik, katı yetki ayrımı ve kesintisiz zincir dışı doğrulama.",
    guarantees: [
      {
        title: "Sanal Pay Enflasyon Koruması",
        badge: "Matematik Güvencesi",
        desc: "Sanal varlık ve pay dengelemesi, ilk yatırımcıları hedef alan yuvarlama saldırılarını etkisiz kılar.",
      },
      {
        title: "İki Aşamalı Batık Kredi Tamponu",
        badge: "Mevduat Koruması",
        desc: "Teminat yetersizliğinde önce piyasanın kendi sigorta rezervi kullanılır; genel mevduatlar son çaredir.",
      },
      {
        title: "Proof-of-Reserve Devre Kesici",
        badge: "Köprü Güvenliği",
        desc: "Bridged wETH rezervi %100 altına düştüğünde veya kanıt süresi dolduğunda yeni borçlanma otomatik durur.",
      },
      {
        title: "24 Saat Asimetrik Zaman Kilidi",
        badge: "Kasa Koruması",
        desc: "Risk tavanı artışları 24 saat bekler; risk düşürme ve acil durum çıkışı 0 saniyede uygulanır.",
      },
      {
        title: "Perp LP NAV & Bekleme Denetimi",
        badge: "Perp Entegrasyonu",
        desc: "sALP ve ALP fiyatını doğrudan AstroPerpetual kasasından okur ve çekim bekleme süresi dolmuş payları kabul eder.",
      },
      {
        title: "Kesintisiz Solvency Denetimi",
        badge: "7/24 İzleme",
        desc: "Go tabanlı indeksleyici ve ödeme gücü servisleri her blokta 7 temel muhasebe değişmezini doğrular.",
      },
    ],

    govTitle: "Yetki Ayrımı ve Yönetişim Sınırları",
    govSubtitle: "Hiçbir tekil anahtar kullanıcı fonlarına el koyamaz veya onay olmadan ani risk artışı yapamaz.",
    govRoleCol: "Rol",
    govScopeCol: "Yetki Kapsamı",
    govLimitCol: "Zincir Üstü Sert Sınır",
    govRoles: [
      { role: "Core Admin (Multisig Yolu)", scope: "Yeni piyasa açma, adaptör onaylama, rezerv ve tavan belirleme.", limit: "Geri ödemeleri, likidasyonları durduramaz veya fon çekemez." },
      { role: "Guardian (Koruyucu)", scope: "Yeni borç/arzı duraklatma ve stresli piyasalardan acil çıkış.", limit: "Yalnızca riski düşürebilir; tavanları artıramaz veya fon aktaramaz." },
      { role: "Vault Curator", scope: "Kasa piyasa listesini, sermaye tavanlarını ve ücretleri yapılandırır.", limit: "Her tavan veya ücret artışı 24 saatlik zaman kilidi kuyruğuna girer." },
      { role: "Vault Allocator", scope: "Onaylı piyasalar arasında boş aUSD likiditesini yeniden dengeler.", limit: "Curator tavanları ve çekim kuyruğu kurallarıyla sınırlıdır." },
    ],

    roadmapTitle: "Geliştirme Yol Haritası (Onyx-1 → Mainnet)",
    roadmapSubtitle: "Canlı testnet doğrulamasından ekosistem entegrasyonlarına ve gnoland-1 ana ağına uzanan plan.",
    roadmapPhases: [
      {
        phase: "Şu An Yayında · Wave 3 + Paket A",
        status: "live",
        statusLabel: "Onyx-1 Aktif",
        title: "Core v2, Prime Kasa, 1-Tık Kaldıraç/Kapatma & Portföy",
        items: [
          "12 paket ve realm Gno.land onyx-1 üzerinde hatasız değişmezlerle aktif çalışıyor.",
          "wETH/aUSD, GNOT/aUSD, aUSD/GNOT, sALP/aUSD ve ALP/aUSD piyasaları canlı likidite ile açıldı.",
          "sALP/aUSD üzerinde 2.0x atomik LeverageLong doğrulandı; 1-Tık Kapat ve Portföy İzleme Modu yayında.",
        ],
      },
      {
        phase: "Aşama 1 · Hafta 1–2",
        status: "next",
        statusLabel: "Sıradaki Adım",
        title: "Blok İçi Oracle Gas Optimizasyonu & Canlı Keeper",
        items: [
          "Aynı bloktaki doğrulanmış oracle fiyatlarını önbelleğe alarak 1-Tık döngü gas maliyetini ~%50 düşürme (< 200M gas).",
          "Otomatik faiz tahakkuku ve likidasyon için bağımsız fonlanmış Keeper botunu (DRY_RUN=false) etkinleştirme.",
          "Canlı PoR devre kesici tatbikatı, likidasyon testi ve VPS otomatik kurtarma watchdog kurulumu.",
        ],
      },
      {
        phase: "Aşama 2 · Hafta 3–5",
        status: "planned",
        statusLabel: "Ekosistem Genişlemesi",
        title: "AstroLock Kendi Kendini Ödeyen Kredi & DEX Yönlendirici",
        items: [
          "AstroLock LP kilit adaptörü: temerrüt halinde piyasa likiditesini bozmadan kilit sahipliğini devretme.",
          "Swap ücretlerini otomatik toplayıp borçlunun aUSD borcundan düşen mekanizma.",
          "Sınırsız takas derinliği için router_v1'i GnoSwap AMM ve AstroUSD PSM havuzlarına bağlama.",
        ],
      },
      {
        phase: "Aşama 3 · Hafta 6–8",
        status: "planned",
        statusLabel: "B2B Ticarileşme",
        title: "B2B Kasa Fabrikası (%80/%20) & Multisig Devri",
        items: [
          "Harici DAO ve küratörler için %80/%20 zincir üstü gelir paylaşımlı kasa fabrikası ve portalı.",
          "TVL büyüme kampanyaları için saatlik indeksleyici anlık görüntüleri.",
          "Admin yetkisinin 48 saatlik Multisig zaman kilidine devri ve sıfır kesintili yükseltme tatbikatı.",
        ],
      },
      {
        phase: "Aşama 4 · Hafta 9–12",
        status: "planned",
        statusLabel: "Mainnet Hazırlığı",
        title: "Bağımsız Denetim & Korumalı gnoland-1 Mainnet",
        items: [
          "Kod dondurma, 1M+ Go/Gno fark testleri, ödül programı ve harici güvenlik denetimi.",
          "Tüm Astro ekosistem döngüsünü gösteren demo paketinin yayınlanması.",
          "gnoland-1 Mainnet'te muhafazakar tavanlarla kademeli güvenli lansman.",
        ],
      },
    ],

    devTitle: "Canlı Realm'ler, TypeScript SDK & Genel API'ler",
    devSubtitle: "GnoVM borçlanma modüllerini entegre edin, Ed25519 fiyat kanıtları çekin ve canlı uç noktaları sorgulayın.",
    realmsTitle: "Aktif Onyx-1 Dağıtım Kaydı (astrolend_v2)",
    sdkBorrowTitle: "SDK Hızlı Başlangıç · Tek Pencerede İzole Borçlanma",
    sdkLoopTitle: "SDK · 1-Tık Kaldıraç Döngüsü & Kayma Korumalı Kapatma",
    apiTitle: "Genel REST ve İzleme Uç Noktaları",
    gasTitle: "Onyx-1 Kalibre Edilmiş Gas Limitleri",
    gasActionCol: "İşlem",
    gasWantedCol: "Gas Limiti",
    gasFeeCol: "Maks. Ağ Ücreti",
    gasNoteCol: "Kalibrasyon Notu",
    copyLabel: "Kopyala",
    copiedLabel: "Kopyalandı",
    openJsonLabel: "JSON Aç",
    apiEndpoints: [
      { method: "GET", path: "/api/indexer/v1/overview", desc: "Tüm piyasa durumları, kullanım oranları, APR, canlı Perp NAV ve kasa dağılımı." },
      { method: "GET", path: "/api/solvency/solvency", desc: "core_v1, vault_v1, swap_desk_v1 ödeme gücü ve PoR rezerv uyarı durumu." },
      { method: "GET", path: "/deployment-onyx.json", desc: "Aktif onyx-1 realm yolları, türetilmiş g1 adresleri, blok yükseklikleri ve anahtarlar." },
      { method: "GET", path: "/api/pull/v1/prices", desc: "ETH/USD, GNOT/USD ve USDC/USD için imzalı Ed25519 AstroOracle fiyat kanıtları." },
    ],
    gasRows: [
      { action: "Arz / Çekim / Geri Ödeme / Teminat Ekleme", gasWanted: "45,000,000", maxFee: "1.00 GNOT", note: "Hızlı defter muhasebesi ve GRC20 / ugnot transferleri." },
      { action: "Prime Kasa Yatırma / Çekme (alAUSD)", gasWanted: "70,000,000", maxFee: "1.00 GNOT", note: "Pay basımı/yakımı ve piyasa kuyruklarına dağıtım." },
      { action: "Borç Alma / Teminat Çekme", gasWanted: "120M – 130M", maxFee: "1.20 – 1.30 GNOT", note: "Çapraz realm Ed25519 imza doğrulaması ve PoR kontrollerini içerir." },
      { action: "Likidasyon (Liquidate)", gasWanted: "140,000,000", maxFee: "1.40 GNOT", note: "Fiyat doğrulaması, dinamik LIF teminat el koyma ve sigorta muhasebesi." },
      { action: "1-Tık LeverageLong / Deleverage", gasWanted: "450,000,000", maxFee: "4.50 GNOT", note: "Onyx-1 üzerinde SetAuth, FlashLoan, SwapDesk ve Core için ~373.1M gas ölçüldü." },
    ],
  },
};
