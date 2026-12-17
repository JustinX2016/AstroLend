import type { Locale } from "./types";

export type ProductGuideId = "vault" | "markets" | "leverage" | "storage";

export type GuideStepVisualKey =
  | "vault_1"
  | "vault_2"
  | "vault_3"
  | "vault_4"
  | "markets_1"
  | "markets_2"
  | "markets_3"
  | "markets_4"
  | "leverage_1"
  | "leverage_2"
  | "leverage_3"
  | "leverage_4"
  | "storage_1"
  | "storage_2"
  | "storage_3"
  | "storage_4";

export interface ProductGuideStep {
  step: string;
  title: string;
  summary: string;
  bullets: string[];
  tip: string;
  visualKey: GuideStepVisualKey;
  callouts: [string, string, string];
}

export interface ProductGuide {
  id: ProductGuideId;
  badge: string;
  title: string;
  tagline: string;
  whoFor: string;
  youNeed: string;
  coverImage: string;
  coverAlt: string;
  targetTab: "earn" | "markets" | "storage";
  ctaLabel: string;
  steps: [ProductGuideStep, ProductGuideStep, ProductGuideStep, ProductGuideStep];
}

export interface UserGuidesCopy {
  tabLabel: string;
  navDesc: string;
  sectionBadge: string;
  sectionTitle: string;
  sectionSubtitle: string;
  guideBtnLabel: string;
  whoForLabel: string;
  youNeedLabel: string;
  tipLabel: string;
  launchProductLabel: string;
  fullGuidesLinkLabel: string;
  prevStep: string;
  nextStep: string;
  stepPrefix: string;
  uiLabels: {
    connectWallet: string;
    depositTab: string;
    withdrawTab: string;
    amountLabel: string;
    estYield: string;
    confirmBtn: string;
    adenaConfirm: string;
    txSuccess: string;
    vaultEarnCard: string;
    pairCol: string;
    lltvCol: string;
    supplyAprCol: string;
    borrowMode: string;
    supplyMode: string;
    collateralBtn: string;
    borrowBtn: string;
    repayBtn: string;
    healthFactor: string;
    liqPrice: string;
    yourDebt: string;
    yourSupply: string;
    leverageSlider: string;
    slippage: string;
    flashLoopBtn: string;
    unwindCloseAusd: string;
    unwindKeepColl: string;
    unwindBtn: string;
    depositGnot: string;
    mintStGnot: string;
    claimRent: string;
    selfRepay: string;
    dappLease: string;
    daoGrant: string;
    expiredBadge: string;
    sweepBtn: string;
  };
  products: [ProductGuide, ProductGuide, ProductGuide, ProductGuide];
}

export const USER_GUIDES: Record<Locale, UserGuidesCopy> = {
  en: {
    tabLabel: "User Guides",
    navDesc: "Illustrated step-by-step walkthroughs for every AstroLend product",
    sectionBadge: "Step-by-Step Illustrated Guides",
    sectionTitle: "How to Use Every AstroLend Product",
    sectionSubtitle:
      "Clear visual walkthroughs for earning passive yield, borrowing safely against isolated collateral, looping positions in one click, and participating in the Gno Storage Market.",
    guideBtnLabel: "Guide",
    whoForLabel: "Best for",
    youNeedLabel: "What you need",
    tipLabel: "Safety Tip",
    launchProductLabel: "Open in App",
    fullGuidesLinkLabel: "Open Full Illustrated Guides",
    prevStep: "Previous",
    nextStep: "Next Step",
    stepPrefix: "Step",
    uiLabels: {
      connectWallet: "Connect Adena",
      depositTab: "Deposit",
      withdrawTab: "Withdraw",
      amountLabel: "Amount",
      estYield: "Est. Yield",
      confirmBtn: "Confirm",
      adenaConfirm: "Adena Wallet · 1-Click Approval",
      txSuccess: "Confirmed On-Chain",
      vaultEarnCard: "Your alAUSD Earnings",
      pairCol: "Pair",
      lltvCol: "Max LTV",
      supplyAprCol: "Supply APR",
      borrowMode: "Borrow & Collateral",
      supplyMode: "Supply & Earn",
      collateralBtn: "Collateral",
      borrowBtn: "Borrow",
      repayBtn: "Repay",
      healthFactor: "Health Factor",
      liqPrice: "Liq. Price",
      yourDebt: "Your Debt",
      yourSupply: "Your Supply",
      leverageSlider: "Target Leverage",
      slippage: "Slippage Guard",
      flashLoopBtn: "Open 1-Click Loop",
      unwindCloseAusd: "Close to aUSD",
      unwindKeepColl: "Repay & Keep Collateral",
      unwindBtn: "1-Click Close",
      depositGnot: "Deposit GNOT",
      mintStGnot: "Receive stGNOT",
      claimRent: "Claim aUSD Rent",
      selfRepay: "Auto-Repay Debt",
      dappLease: "Self-Funded Lease",
      daoGrant: "DAO Grant Sponsor",
      expiredBadge: "Expired Ready",
      sweepBtn: "Sweep & Earn Bounty",
    },
    products: [
      {
        id: "vault",
        badge: "Passive Yield · alAUSD",
        title: "Astro Prime Vault",
        tagline: "Deposit aUSD once and earn auto-compounding yield curated across vetted blue-chip markets.",
        whoFor: "aUSD holders seeking steady passive yield without managing individual loan pairs",
        youNeed: "aUSD in your Adena wallet + a small amount of GNOT for network gas",
        coverImage: "/images/feature-vault.webp",
        coverAlt: "Crystal vault sphere distributing blue liquidity into curated markets",
        targetTab: "earn",
        ctaLabel: "Go to Earn Vault",
        steps: [
          {
            step: "01",
            title: "Connect Your Adena Wallet & Check Balances",
            summary: "Open the Earn tab and connect your Adena browser wallet so AstroLend can read your live aUSD balance and vault holdings.",
            bullets: [
              "Click Connect Adena in the top-right header and confirm the network matches the app pill.",
              "Check your available aUSD wallet balance inside the Deposit box (or mint/bridge aUSD via the Mint aUSD shortcut).",
              "Review the top KPI strip for live Vault TVL, Net APY, and Instant Liquidity Buffer.",
            ],
            tip: "Keep at least 0.1 GNOT in your wallet to pay standard Gno.land transaction fees.",
            visualKey: "vault_1",
            callouts: ["Connect Adena", "Check Net APY", "Verify aUSD Balance"],
          },
          {
            step: "02",
            title: "Enter Your aUSD Amount & Preview Earnings",
            summary: "Type how much aUSD you want to supply (or tap MAX) and inspect your estimated annual yield and alAUSD shares before signing.",
            bullets: [
              "Make sure Deposit mode is selected at the top of the action card.",
              "Check the live preview card for the current alAUSD exchange rate and estimated annual earnings.",
              "Verify the slippage-protected share output before clicking Deposit aUSD.",
            ],
            tip: "alAUSD shares grow in value relative to aUSD as borrower interest compounds—your share count stays fixed while redeemable aUSD rises.",
            visualKey: "vault_2",
            callouts: ["Enter aUSD / MAX", "Review Est. Yield", "Click Deposit"],
          },
          {
            step: "03",
            title: "Approve in One Adena Popup & Mint alAUSD",
            summary: "Click Deposit to launch the transaction review modal, double-check the summary, and confirm once in Adena.",
            bullets: [
              "Inspect the exact deposit amount, minimum shares, and Vault contract destination in the confirmation sheet.",
              "Sign once in Adena—the protocol transfers your aUSD and mints alAUSD directly to your wallet.",
              "Wait a few seconds for block finality; the app automatically updates your vault balance.",
            ],
            tip: "Any curator cap increases enforce a 24-hour public timelock so vault rules never change unexpectedly.",
            visualKey: "vault_3",
            callouts: ["Review Summary", "Approve in Adena", "alAUSD Minted"],
          },
          {
            step: "04",
            title: "Track Live Yield & Withdraw Anytime",
            summary: "Watch your deposited value and annual/monthly estimated earnings update live, and redeem back to aUSD whenever needed.",
            bullets: [
              "Your Vault Balance card displays your live redeemable aUSD plus estimated yearly and monthly yield.",
              "To exit, switch to Withdraw, choose any share amount or MAX, and sign once to receive aUSD.",
              "Visit Portfolio anytime to track your Prime Vault share alongside other positions.",
            ],
            tip: "Check Instant Liquidity Buffer on the top KPI bar when making very large withdrawals.",
            visualKey: "vault_4",
            callouts: ["Live Yield KPI", "Switch to Withdraw", "Redeem aUSD"],
          },
        ],
      },
      {
        id: "markets",
        badge: "Isolated Lending · Custom LTV",
        title: "Borrow & Lend Markets",
        tagline: "Supply liquidity to specific pairs for higher APR, or pledge collateral to borrow aUSD or GNOT safely.",
        whoFor: "Lenders targeting higher single-pair APR and borrowers unlocking liquidity without selling assets",
        youNeed: "Collateral (GNOT, wETH, sALP, ALLP, stGNOT) or loan asset (aUSD / GNOT)",
        coverImage: "/images/guide-borrow-lend.webp",
        coverAlt: "Two isolated frosted glass chambers connected by a precision balance beam",
        targetTab: "markets",
        ctaLabel: "Open Markets",
        steps: [
          {
            step: "01",
            title: "Pick an Isolated Market & Inspect Risk Guards",
            summary: "Select any market row in the Markets table. Each pair runs an isolated ledger so risk in one pool never affects another.",
            bullets: [
              "Compare Max LTV (LLTV), Utilization, Supply APR, and Borrow APR across available pairs.",
              "Look for green PoR badges on bridged assets like wETH, and Self-Repay badges on stGNOT or AstroLock LP.",
              "Click any row to load that market into the action workbench below.",
            ],
            tip: "Higher utilization raises both Supply APR and Borrow APR automatically via the Adaptive Interest Rate model.",
            visualKey: "markets_1",
            callouts: ["Select Pair Row", "Check PoR & LLTV", "Compare APRs"],
          },
          {
            step: "02",
            title: "Choose Mode: Supply & Earn OR Collateralize",
            summary: "Use the clear 2-mode switch at the top of the action card—never get lost in unnecessary tabs.",
            bullets: [
              "To lend and earn interest: switch to Supply & Earn, enter your amount, preview your Est. Supply Earnings, and submit.",
              "To prepare for borrowing: stay in Borrow & Collateral, pick Collateral, and deposit your asset first.",
              "Already have collateral deposited? Skip straight to the Borrow tab.",
            ],
            tip: "In Supply & Earn mode, you never carry liquidation risk unless you open a separate borrow position.",
            visualKey: "markets_2",
            callouts: ["Pick Mode Switch", "Deposit Asset", "Preview Outcome"],
          },
          {
            step: "03",
            title: "Borrow Within Safe Health Factor Limits",
            summary: "In Borrow tab, watch the live Health Factor meter and Liquidation Price simulator adjust before you sign.",
            bullets: [
              "Keep your Health Factor comfortably above 1.35 (green) to withstand sudden price swings.",
              "Review your exact estimated Liquidation Price and Max Borrow ceiling in the blue simulation box.",
              "Click Submit and confirm in Adena; borrowed assets arrive immediately in your wallet.",
            ],
            tip: "Avoid borrowing right up to 100% of Max Borrow—leaving buffer protects you from liquidation fees.",
            visualKey: "markets_3",
            callouts: ["Enter Borrow Amt", "Keep HF >= 1.35", "Check Liq. Price"],
          },
          {
            step: "04",
            title: "Monitor Active Debt & Repay or Unlock Anytime",
            summary: "Your My Position panel highlights supplied earnings in green and active debt in rose with live Borrow APR.",
            bullets: [
              "Both the top Position Bar and the Market table's My Position column alert you immediately when you have debt.",
              "Open Repay (tap MAX to clear full debt) at any time—no lockup periods or exit penalties.",
              "Once debt reaches zero, use Withdraw Coll. to unlock 100% of your collateral.",
            ],
            tip: "For stGNOT and AstroLock LP markets, accumulated yield can pay down your debt automatically.",
            visualKey: "markets_4",
            callouts: ["Track Rose Debt", "Repay Anytime", "Unlock Collateral"],
          },
        ],
      },
      {
        id: "leverage",
        badge: "1-Click Router · Atomic Swap",
        title: "1-Click Flash-Loop & Unwind",
        tagline: "Multiply collateral exposure or deleverage cleanly in a single wallet signature with live slippage protection.",
        whoFor: "Active users amplifying yield/upside on supported aUSD pairs (wETH, GNOT, sALP) without manual looping",
        youNeed: "Collateral token (wETH, GNOT, or sALP) on a supported aUSD market",
        coverImage: "/images/feature-loop.webp",
        coverAlt: "Glowing royal-blue infinity glass ribbon representing atomic leverage and unwind",
        targetTab: "markets",
        ctaLabel: "Try 1-Click Loop",
        steps: [
          {
            step: "01",
            title: "Pick a Supported aUSD Market Pair",
            summary: "Select an active leverage-supported market such as WETH/aUSD, GNOT/aUSD, or sALP/aUSD and open Borrow & Collateral.",
            bullets: [
              "Ensure Borrow & Collateral mode is active and click the 1-Click Loop tab.",
              "The app automatically hides 1-Click Loop on markets without internal swap routing so you never submit a failing tx.",
              "Verify your starting collateral balance in your wallet.",
            ],
            tip: "Check Swap Desk Liquidity at the bottom of the panel before large loops.",
            visualKey: "leverage_1",
            callouts: ["Select Supported Pair", "Open 1-Click Loop", "Check Desk Inventory"],
          },
          {
            step: "02",
            title: "Dial Target Leverage & Slippage Protection",
            summary: "Enter your starting collateral, slide Target Leverage (e.g., 2.00x), and pick your slippage tolerance (0.5%, 1.0%, or 2.0%).",
            bullets: [
              "Watch Flash Borrow, Total Exposure, Net APY, and simulated Health Factor recalculate instantly.",
              "The slider automatically caps leverage well inside the market's LLTV safety margin.",
              "Confirm Swap Desk spread and available inventory checks pass.",
            ],
            tip: "Higher leverage magnifies both net APR and liquidation sensitivity—stay conservative on volatile assets.",
            visualKey: "leverage_2",
            callouts: ["Slide Target 2.00x", "Set Slippage", "Verify Post HF"],
          },
          {
            step: "03",
            title: "Sign Once for Atomic Flash-Loop Execution",
            summary: "One single Adena signature borrows aUSD, swaps into extra collateral via the Swap Desk, deposits everything, and opens your debt.",
            bullets: [
              "No tedious manual Borrow -> Swap -> Deposit loops or intermediate wallet popups.",
              "If price or slippage moves past your limit, the entire transaction reverts safely atomically.",
              "Your updated leveraged collateral and debt appear immediately under My Position.",
            ],
            tip: "Everything executes in one GnoVM block—no partial execution risk.",
            visualKey: "leverage_3",
            callouts: ["Flash Borrow aUSD", "Atomic Swap & Pledge", "Single Adena Tx"],
          },
          {
            step: "04",
            title: "Unwind 25%–100% in 1 Click Whenever Ready",
            summary: "Whenever you have active debt, the 1-Click Close tab appears—choose Close to aUSD or Repay & Keep Collateral.",
            bullets: [
              "Close to aUSD swaps needed collateral to repay debt and sends surplus aUSD profit straight to your wallet.",
              "Repay & Keep Collateral sells just enough collateral to wipe 25%–100% of debt and leaves remaining collateral unlocked.",
              "Pick a quick preset (25%, 50%, 75%, 100%), verify estimated surplus, and sign once.",
            ],
            tip: "Partial unwinds (25% or 50%) are the fastest way to boost Health Factor during market dips.",
            visualKey: "leverage_4",
            callouts: ["Pick Close Mode", "Choose 25–100%", "Settle in 1 Click"],
          },
        ],
      },
      {
        id: "storage",
        badge: "Pure Gno Infrastructure · 4 Layers",
        title: "Gno Storage Market",
        tagline: "Earn real aUSD rent by funding Gno.land storage deposits, borrow self-repaying aUSD, or earn keeper cleanup bounties.",
        whoFor: "GNOT holders seeking real aUSD yield, Gno dApp builders/DAOs needing storage without lockups, and keeper bots",
        youNeed: "GNOT for staking, or aUSD to fund app leases, or minimal gas GNOT to sweep expired state",
        coverImage: "/images/feature-storage-market.webp",
        coverAlt: "Luminous blue shared GNOT storage core feeding four modular application vaults",
        targetTab: "storage",
        ctaLabel: "Open Storage Market",
        steps: [
          {
            step: "01",
            title: "Deposit GNOT & Receive Liquid stGNOT",
            summary: "Open Storage -> Lenders & stGNOT, enter how much GNOT to supply, and mint transferable stGNOT shares.",
            bullets: [
              "Your GNOT funds real on-chain byte storage (100 ugnot/byte) for tenant dApps on Gno.land.",
              "In return, your stGNOT share accrues real aUSD storage rent from active leases.",
              "Your idle withdrawal liquidity badge is always visible at the top of the supply card.",
            ],
            tip: "stGNOT stays transferable and composable—you never lose access to DeFi while earning rent.",
            visualKey: "storage_1",
            callouts: ["Enter GNOT Amount", "Confirm Deposit", "Receive stGNOT"],
          },
          {
            step: "02",
            title: "Claim Real aUSD Rent or Borrow Self-Repaying aUSD",
            summary: "Track accrued rent on your Your Storage Earnings & Debt card—claim aUSD directly OR pledge stGNOT to borrow aUSD.",
            bullets: [
              "Click Claim Yield anytime to pull accumulated aUSD rent straight into your wallet.",
              "Want liquidity without selling? Click Borrow aUSD (60% Max LTV) to pledge stGNOT in Core Lending.",
              "While borrowed, incoming storage rent automatically pays down your aUSD debt via harvest.",
            ],
            tip: "Watch both Claimable Yield and Auto-Repay Yield Ready right inside Tab 1.",
            visualKey: "storage_2",
            callouts: ["Claim aUSD Yield", "Pledge stGNOT (60%)", "Auto-Repay Loan"],
          },
          {
            step: "03",
            title: "Sponsor dApp Storage or Apply for DAO Grants",
            summary: "Builders and DAOs avoid freezing treasury GNOT by opening aUSD-backed leases or capped B2B sponsorship grants.",
            bullets: [
              "Under dApp Leases & Showcase, specify your target realm, GNOT storage budget, and initial aUSD rent buffer.",
              "Under DAO Grants & Rev-Share, ecosystem DAOs fund builder programs and recoup costs automatically from app revenue.",
              "Use the live Storage Lease showcase tabs to test expiring records directly on Gno.land Mainnet (or switch to Onyx-1 Testnet).",
            ],
            tip: "Check Lease Health (stay above 160%) and top up aUSD rent before long runs.",
            visualKey: "storage_3",
            callouts: ["Bind Target Realm", "Deposit aUSD Rent", "Track Recoupment"],
          },
          {
            step: "04",
            title: "Sweep Expired State & Earn Dutch Auction Bounties",
            summary: "Anyone can become a cleanup keeper under Sweeper Auctions: prune expired records to unlock trapped GNOT and earn aUSD.",
            bullets: [
              "Expired app records wait in the Sweeper Auctions tab with real-time item counts and item age.",
              "As expired items age, the Dutch Auction policy automatically increases the aUSD bounty reward.",
              "Click Sweep & Earn Bounty, confirm in Adena, free GNOT back to lenders, and collect net aUSD profit.",
            ],
            tip: "Compare Live Quote vs network gas—waiting slightly longer raises the Dutch payout automatically.",
            visualKey: "storage_4",
            callouts: ["Check Auction Age", "Review Net Payout", "Sweep for Bounty"],
          },
        ],
      },
    ],
  },

  vi: {
    tabLabel: "Hướng dẫn",
    navDesc: "Hướng dẫn từng bước kèm hình minh họa cho từng sản phẩm AstroLend",
    sectionBadge: "Hướng dẫn Từng bước Kèm Hình ảnh",
    sectionTitle: "Hướng dẫn Sử dụng Từng Sản phẩm AstroLend",
    sectionSubtitle:
      "Chỉ dẫn trực quan dễ hiểu cho từng sản phẩm: gửi aUSD sinh lãi thụ động, vay thế chấp an toàn, đòn bẩy 1 chạm và tham gia Thị trường Lưu trữ Gno.",
    guideBtnLabel: "Hướng dẫn",
    whoForLabel: "Phù hợp với",
    youNeedLabel: "Cần chuẩn bị",
    tipLabel: "Mẹo An toàn",
    launchProductLabel: "Mở Ứng dụng",
    fullGuidesLinkLabel: "Xem Hướng dẫn Đầy đủ Kèm Hình ảnh",
    prevStep: "Bước trước",
    nextStep: "Bước tiếp",
    stepPrefix: "Bước",
    uiLabels: {
      connectWallet: "Kết nối Adena",
      depositTab: "Gửi tiền",
      withdrawTab: "Rút tiền",
      amountLabel: "Số lượng",
      estYield: "Lãi dự kiến",
      confirmBtn: "Xác nhận",
      adenaConfirm: "Ví Adena · Ký 1 chạm",
      txSuccess: "Đã xác nhận On-Chain",
      vaultEarnCard: "Số dư & Lãi alAUSD",
      pairCol: "Cặp vay",
      lltvCol: "Tỷ lệ tối đa",
      supplyAprCol: "Lãi gửi",
      borrowMode: "Vay & Thế chấp",
      supplyMode: "Gửi tiền Sinh lời",
      collateralBtn: "Thế chấp",
      borrowBtn: "Vay thêm",
      repayBtn: "Trả nợ",
      healthFactor: "Chỉ số An toàn",
      liqPrice: "Giá Thanh lý",
      yourDebt: "Nợ của Bạn",
      yourSupply: "Khoản Gửi",
      leverageSlider: "Đòn bẩy Mục tiêu",
      slippage: "Trượt giá Tối đa",
      flashLoopBtn: "Mở Vòng lặp 1-Click",
      unwindCloseAusd: "Đóng sang aUSD",
      unwindKeepColl: "Trả nợ & Giữ Tài sản",
      unwindBtn: "Đóng 1-Click",
      depositGnot: "Nạp GNOT",
      mintStGnot: "Nhận stGNOT",
      claimRent: "Nhận lãi aUSD",
      selfRepay: "Tự Trừ nợ Vay",
      dappLease: "Thuê Storage Tự túc",
      daoGrant: "Tài trợ Grants DAO",
      expiredBadge: "Hết hạn Chờ dọn",
      sweepBtn: "Dọn Rác & Nhận Thưởng",
    },
    products: [
      {
        id: "vault",
        badge: "Lãi Thụ động · alAUSD",
        title: "Astro Prime Vault",
        tagline: "Chỉ cần gửi aUSD một lần để tự động hưởng lãi kép từ các thị trường đã kiểm duyệt trần rủi ro.",
        whoFor: "Người nắm giữ aUSD muốn sinh lời ổn định mà không cần tự quản lý từng cặp vay",
        youNeed: "aUSD trong ví Adena + một ít GNOT làm phí mạng",
        coverImage: "/images/feature-vault.webp",
        coverAlt: "Quả cầu pha lê Prime Vault phân bổ thanh khoản vào các thị trường an toàn",
        targetTab: "earn",
        ctaLabel: "Mở Kho Sinh lời",
        steps: [
          {
            step: "01",
            title: "Kết nối Ví Adena & Kiểm tra Số dư aUSD",
            summary: "Vào mục Sinh lời (Earn) và kết nối ví Adena để hệ thống hiển thị số dư aUSD và phần vốn alAUSD hiện có.",
            bullets: [
              "Nhấn Kết nối Adena ở góc phải trên cùng và kiểm tra mạng trùng với thẻ mạng đang hiển thị.",
              "Kiểm tra số dư aUSD khả dụng trong khung Gửi tiền (hoặc nhấn Đúc aUSD nếu bạn chưa có aUSD).",
              "Xem nhanh 4 chỉ số đầu trang: Tổng TVL, APY ròng dự kiến và Đệm thanh khoản rút tức thì.",
            ],
            tip: "Luôn giữ sẵn tối thiểu 0.1 GNOT trong ví để thanh toán phí giao dịch trên Gno.land.",
            visualKey: "vault_1",
            callouts: ["Kết nối Ví Adena", "Xem APY Ròng", "Kiểm tra Số dư"],
          },
          {
            step: "02",
            title: "Nhập Số lượng aUSD & Xem Trước Lãi Dự kiến",
            summary: "Nhập số aUSD muốn gửi (hoặc bấm MAX) để xem trước tỷ giá alAUSD và ước tính tiền lãi mỗi năm.",
            bullets: [
              "Đảm bảo đang chọn tab Gửi tiền (Deposit) trên thẻ thao tác bên trái.",
              "Xem ngay dòng Lãi dự kiến/năm và số cổ phần alAUSD bạn sẽ nhận được.",
              "Hệ thống tự động đặt mức bảo vệ trượt giá an toàn trước khi bạn bấm Gửi.",
            ],
            tip: "Số lượng alAUSD giữ nguyên nhưng mỗi 1 alAUSD sẽ đổi được ngày càng nhiều aUSD khi lãi vay tích lũy.",
            visualKey: "vault_2",
            callouts: ["Nhập aUSD / MAX", "Xem Lãi Dự kiến", "Nhấn Gửi aUSD"],
          },
          {
            step: "03",
            title: "Xác nhận 1 Lần trên Ví Adena để Nhận alAUSD",
            summary: "Bấm nút Gửi để mở bảng tóm tắt giao dịch, kiểm tra lại thông số và ký xác nhận một lần trên Adena.",
            bullets: [
              "Kiểm tra kỹ số aUSD nạp vào và số cổ phần tối thiểu nhận về trong cửa sổ xác nhận.",
              "Bấm phê duyệt trên ví Adena — Vault sẽ chuyển aUSD vào kho và đúc alAUSD về ví bạn.",
              "Sau vài giây xác nhận block, số dư Vault và lợi nhuận dự kiến sẽ cập nhật ngay.",
            ],
            tip: "Mọi nâng cấp trần rủi ro đều phải chờ khóa công khai 24 giờ để bảo vệ người gửi tiền.",
            visualKey: "vault_3",
            callouts: ["Kiểm tra Tóm tắt", "Ký Ví Adena", "Nhận alAUSD"],
          },
          {
            step: "04",
            title: "Theo dõi Tiền lãi & Rút aUSD Bất cứ Lúc nào",
            summary: "Quan sát giá trị aUSD đang sinh lời theo thời gian thực ở ô KPI trên đầu và rút vốn về ví bất kỳ lúc nào.",
            bullets: [
              "Thanh Vị thế và ô KPI trên đầu hiển thị rõ giá trị aUSD cùng lãi ước tính theo năm và tháng.",
              "Khi muốn rút, chuyển sang tab Rút tiền (Withdraw), chọn số lượng hoặc MAX và ký xác nhận.",
              "Bạn cũng có thể theo dõi phần vốn này gộp chung tại trang Danh mục (Portfolio).",
            ],
            tip: "Kiểm tra chỉ số Đệm thanh khoản tức thì nếu bạn cần rút khoản vốn rất lớn cùng lúc.",
            visualKey: "vault_4",
            callouts: ["Theo dõi Lãi", "Chọn Rút tiền", "Nhận lại aUSD"],
          },
        ],
      },
      {
        id: "markets",
        badge: "Thị trường Cô lập · Tự chọn Cặp",
        title: "Thị trường Vay & Cho vay",
        tagline: "Gửi vốn trực tiếp vào cặp có lãi cao hoặc thế chấp tài sản (GNOT, wETH, sALP, stGNOT) để vay aUSD.",
        whoFor: "Người muốn lãi gửi cao theo từng cặp hoặc người cần vay aUSD mà không muốn bán tài sản gốc",
        youNeed: "Tài sản thế chấp (GNOT, wETH, sALP, ALLP, stGNOT) hoặc aUSD để cho vay",
        coverImage: "/images/guide-borrow-lend.webp",
        coverAlt: "Hai khoang kính mờ cô lập kết nối qua thanh cân bằng thanh khoản chính xác",
        targetTab: "markets",
        ctaLabel: "Mở Thị trường",
        steps: [
          {
            step: "01",
            title: "Chọn Cặp Thị trường Cô lập & Kiểm tra Thông số",
            summary: "Nhấp vào một hàng trong bảng Thị trường. Mỗi cặp dùng một sổ cái tách biệt nên rủi ro không bao giờ lây chéo.",
            bullets: [
              "So sánh tỷ lệ vay tối đa (LLTV), tỷ lệ sử dụng vốn, Lãi gửi (xanh lá) và Lãi vay (xanh dương).",
              "Chú ý huy hiệu PoR xanh lá trên tài sản cầu nối wETH và huy hiệu Tự trả nợ trên stGNOT / AstroLock LP.",
              "Nhấp chọn hàng để nạp cặp đó vào khung thao tác bên dưới.",
            ],
            tip: "Khi tỷ lệ sử dụng vốn tiến gần 90%, đường cong lãi suất thích ứng tự tăng lãi gửi để hút thêm thanh khoản.",
            visualKey: "markets_1",
            callouts: ["Chọn Cặp Vay", "Xem PoR & LLTV", "So sánh Lãi suất"],
          },
          {
            step: "02",
            title: "Chọn Chế độ: Gửi tiền Sinh lời HOẶC Thế chấp Vay",
            summary: "Dùng công tắc 2 chế độ ngay đầu bảng thao tác để chỉ hiện đúng các bước cần dùng.",
            bullets: [
              "Nếu chỉ muốn cho vay hưởng lãi: chọn Gửi tiền Sinh lời, nhập số lượng, xem khung Lãi dự kiến và xác nhận.",
              "Nếu muốn vay vốn: chọn Vay & Thế chấp -> tab Thế chấp để nạp tài sản đảm bảo vào cặp trước.",
              "Nếu đã nạp sẵn tài sản thế chấp, bạn có thể chuyển thẳng sang tab Vay thêm.",
            ],
            tip: "Ở chế độ Gửi tiền Sinh lời, bạn hoàn toàn không có rủi ro thanh lý tài sản.",
            visualKey: "markets_2",
            callouts: ["Chọn Chế độ", "Nạp Tài sản", "Xem Trước Kết quả"],
          },
          {
            step: "03",
            title: "Vay An toàn Theo Chỉ số Health Factor (HF)",
            summary: "Tại tab Vay thêm, quan sát thanh mô phỏng Chỉ số An toàn và Giá Thanh lý trước khi bấm ký ví.",
            bullets: [
              "Luôn giữ Health Factor từ 1.35 trở lên (màu xanh lá) để chịu được biến động giá thị trường.",
              "Kiểm tra hạn mức Vay tối đa và Giá Thanh lý ước tính ngay trong khung mô phỏng màu xanh dương.",
              "Bấm Gửi & xác nhận trên Adena; lượng aUSD hoặc GNOT vay được sẽ về ví ngay lập tức.",
            ],
            tip: "Tránh vay sát ngưỡng 100% hạn mức tối đa để chừa vùng đệm an toàn trước biến động giá.",
            visualKey: "markets_3",
            callouts: ["Nhập Số Vay", "Giữ HF >= 1.35", "Kiểm tra Thanh lý"],
          },
          {
            step: "04",
            title: "Theo dõi Nợ Vay & Trả nợ Rút Tài sản Bất kỳ Lúc nào",
            summary: "Khung Vị thế của tôi làm nổi bật khoản gửi (màu xanh) và số nợ vay (màu đỏ) cùng chi phí lãi vay/năm.",
            bullets: [
              "Cả Thanh Vị thế trên cùng và cột Vị thế trong bảng đều báo ngay khi bạn đang có nợ.",
              "Vào tab Trả nợ (chọn MAX để trả hết) bất kỳ lúc nào, không bị khóa kỳ hạn hay phạt trả trước.",
              "Sau khi trả hết nợ về 0, chuyển sang Rút thế chấp để lấy lại toàn bộ tài sản gốc.",
            ],
            tip: "Với cặp stGNOT và AstroLock LP, lãi sinh ra từ tài sản gốc có thể thu hoạch để tự trừ thẳng vào nợ vay.",
            visualKey: "markets_4",
            callouts: ["Theo dõi Nợ Đỏ", "Trả nợ Linh hoạt", "Rút Tài sản Gốc"],
          },
        ],
      },
      {
        id: "leverage",
        badge: "Bộ định tuyến 1 Chạm · Atomic",
        title: "Đòn bẩy & Đóng Vị thế 1-Click",
        tagline: "Nhân đôi/nhân ba vị thế hoặc tất toán nợ chỉ với một lần ký ví Adena, bảo vệ trượt giá tự động.",
        whoFor: "Người dùng muốn tối ưu hóa lợi nhuận trên các cặp aUSD hỗ trợ Swap Desk (wETH, GNOT, sALP)",
        youNeed: "Tài sản gốc (wETH, GNOT hoặc sALP) trên các cặp hỗ trợ Vòng lặp",
        coverImage: "/images/feature-loop.webp",
        coverAlt: "Dải vòng lặp pha lê xanh Astro đại diện cho giao dịch đòn bẩy nguyên tử một chạm",
        targetTab: "markets",
        ctaLabel: "Thử Vòng lặp 1-Click",
        steps: [
          {
            step: "01",
            title: "Chọn Cặp aUSD Hỗ trợ Giao dịch 1-Click",
            summary: "Chọn cặp hỗ trợ đòn bẩy như WETH/aUSD, GNOT/aUSD hoặc sALP/aUSD trong bảng Thị trường và mở Vòng lặp 1-Click.",
            bullets: [
              "Đảm bảo đang ở chế độ Vay & Thế chấp và chọn tab Vòng lặp 1-Click.",
              "Giao diện tự ẩn tính năng này ở các cặp chưa có Swap Desk để tránh thao tác nhầm.",
              "Kiểm tra tồn kho Swap Desk hiển thị ngay dưới thẻ để đảm bảo đủ thanh khoản khớp lệnh.",
            ],
            tip: "Chú ý chỉ số Chênh lệch giá (Spread) và Tồn kho Swap Desk trước khi mở vòng lặp lớn.",
            visualKey: "leverage_1",
            callouts: ["Chọn Cặp Hỗ trợ", "Mở Vòng lặp 1-Click", "Xem Tồn kho Desk"],
          },
          {
            step: "02",
            title: "Chỉnh Đòn bẩy Mục tiêu & Giới hạn Trượt giá",
            summary: "Nhập số tài sản gốc, kéo thanh Đòn bẩy (ví dụ 2.00x) và chọn mức Trượt giá tối đa (0.5%, 1.0%, 2.0%).",
            bullets: [
              "Xem tức thì lượng aUSD vay nhanh, Tổng tài sản mở rộng, Lãi ròng và Health Factor sau lệnh.",
              "Thanh trượt tự giới hạn mức đòn bẩy an toàn nằm gọn trong ngưỡng LLTV của cặp vay.",
              "Kiểm tra cảnh báo thanh khoản nếu thanh trượt báo vượt tồn kho Swap Desk.",
            ],
            tip: "Đòn bẩy càng cao thì Giá Thanh lý càng gần giá hiện tại — hãy giữ HF dự kiến an toàn.",
            visualKey: "leverage_2",
            callouts: ["Chọn Đòn bẩy 2.00x", "Chỉnh Trượt giá", "Kiểm tra HF mới"],
          },
          {
            step: "03",
            title: "Ký 1 Lần Để Hệ thống Tự Động Khớp Nguyên tử",
            summary: "Chỉ với 1 chữ ký Adena duy nhất, Router tự vay nhanh aUSD, đổi sang tài sản thế chấp, nạp kho và khóa nợ.",
            bullets: [
              "Không cần tự làm tay nhiều bước Vay -> Swap -> Nạp rời rạc tốn phí gas.",
              "Nếu giá vượt quá giới hạn trượt giá bạn chọn, toàn bộ giao dịch tự hoàn trả an toàn.",
              "Vị thế đòn bẩy mới sẽ hiển thị ngay trong khung Vị thế của tôi.",
            ],
            tip: "Toàn bộ chuỗi thao tác chạy trọn vẹn trong đúng 1 block của GnoVM.",
            visualKey: "leverage_3",
            callouts: ["Vay nhanh aUSD", "Hoán đổi & Thế chấp", "1 Chữ ký Duy nhất"],
          },
          {
            step: "04",
            title: "Đóng 25%–100% Vị thế Bằng Đóng 1-Click",
            summary: "Khi đã có nợ trên cặp hỗ trợ, tab Đóng 1-Click sẽ tự xuất hiện với 2 tùy chọn linh hoạt.",
            bullets: [
              "Đóng sang aUSD: bán lượng tài sản cần thiết để trả nợ và gửi phần lợi nhuận aUSD dôi dư về ví.",
              "Trả nợ & Giữ Tài sản: chỉ bán vừa đủ tài sản để xóa nợ và rút phần tài sản gốc còn lại.",
              "Chọn tỷ lệ nhanh (25%, 50%, 75%, 100%), kiểm tra kết quả ước tính và ký 1 lần.",
            ],
            tip: "Đóng bớt 25% hoặc 50% là cách nhanh nhất để kéo Health Factor về vùng an toàn khi thị trường biến động.",
            visualKey: "leverage_4",
            callouts: ["Chọn Chế độ Đóng", "Chọn Tỷ lệ 25–100%", "Tất toán 1 Chạm"],
          },
        ],
      },
      {
        id: "storage",
        badge: "Hạ tầng Thuần Gno · 4 Tầng",
        title: "Thị trường Gno Storage Pool",
        tagline: "Gửi GNOT tài trợ dung lượng on-chain để nhận lãi aUSD thực, thế chấp stGNOT tự trả nợ hoặc dọn rác nhận thưởng.",
        whoFor: "Người giữ GNOT muốn hưởng lãi thực bằng aUSD, nhà phát triển/DAO cần thuê Storage và Keeper dọn state",
        youNeed: "GNOT để ký quỹ nhận stGNOT, hoặc aUSD để thuê dung lượng cho dApp",
        coverImage: "/images/feature-storage-market.webp",
        coverAlt: "Lõi thanh khoản GNOT xanh Astro tài trợ dung lượng cho bốn mô-đun dApp",
        targetTab: "storage",
        ctaLabel: "Mở Thị trường Storage",
        steps: [
          {
            step: "01",
            title: "Nạp GNOT vào Kho Lưu trữ Để Đúc stGNOT",
            summary: "Mở mục Storage -> Tab Người gửi GNOT & stGNOT, nhập số GNOT muốn nạp và ký xác nhận để nhận stGNOT.",
            bullets: [
              "GNOT của bạn dùng để bảo chứng dung lượng lưu trữ on-chain (100 ugnot/byte) cho các dApp Gno.land.",
              "Cổ phần stGNOT tự động tích lũy tiền thuê thực bằng aUSD từ các ứng dụng đang thuê dung lượng.",
              "Bạn luôn nhìn thấy thanh khoản GNOT đang rảnh (Idle Liquidity) sẵn sàng cho phép rút.",
            ],
            tip: "stGNOT vừa sinh lãi thuê mỗi ngày vừa có thể chuyển nhượng hoặc mang đi thế chấp.",
            visualKey: "storage_1",
            callouts: ["Nhập Số GNOT", "Xác nhận Nạp", "Nhận stGNOT"],
          },
          {
            step: "02",
            title: "Nhận Lãi aUSD Hoặc Thế chấp stGNOT Vay Tự Trả Nợ",
            summary: "Xem tiền lãi thực tại thẻ Thu nhập Storage & Dư nợ — bấm Nhận lãi về ví hoặc mang stGNOT đi vay aUSD.",
            bullets: [
              "Nhấn Nhận lãi Storage bất kỳ lúc nào để rút phần aUSD đã tích lũy về ví Adena.",
              "Muốn có tiền mặt mà không bán stGNOT? Nhấn Vay aUSD từ stGNOT (tối đa 60% LTV).",
              "Khi đang có nợ vay bằng stGNOT, tiền thuê Storage tích lũy sẽ tự động khấu trừ dần nợ gốc & lãi.",
            ],
            tip: "Theo dõi song song hai chỉ số Lãi chờ nhận và Lãi sẵn sàng Tự trừ nợ ngay trong Tab 1.",
            visualKey: "storage_2",
            callouts: ["Nhận Lãi aUSD", "Thế chấp 60% LTV", "Tự Trừ nợ Vay"],
          },
          {
            step: "03",
            title: "Thuê Storage cho dApp Hoặc Dùng Tài trợ DAO Grants",
            summary: "Nhà phát triển và DAO không cần khóa chết GNOT ngân khố — chỉ cần mở gói thuê bằng aUSD hoặc xin hạn mức Grant.",
            bullets: [
              "Ở Tab Hợp đồng Thuê dApp: điền đường dẫn realm, hạn mức GNOT cần thuê và ký quỹ thuê bằng aUSD.",
              "Ở Tab Tài trợ Grants DAO: các DAO mở gói ngân sách bảo trợ Storage và thu hồi dần từ doanh thu ứng dụng.",
              "Thử ghi dữ liệu có hạn dùng (TTL) trực tiếp ở khung Thử nghiệm để quan sát vòng đời hết hạn.",
            ],
            tip: "Giữ tỷ lệ bảo chứng gói thuê (Health) trên 160% bằng cách nạp thêm aUSD định kỳ.",
            visualKey: "storage_3",
            callouts: ["Gắn Địa chỉ dApp", "Ký quỹ Thuê aUSD", "Hoàn vốn DAO"],
          },
          {
            step: "04",
            title: "Dọn Dữ liệu Hết hạn Đấu giá Hà Lan Để Nhận Thưởng",
            summary: "Bất kỳ ai cũng có thể vào Tab Đấu giá Dọn rác Keeper để xóa dữ liệu hết hạn, mở khóa GNOT và nhận bounty aUSD.",
            bullets: [
              "Khi dữ liệu tạm quá hạn sử dụng, phiên đấu giá thưởng sẽ hiển thị cùng tuổi quá hạn và mức thưởng.",
              "Theo cơ chế Đấu giá Hà Lan, dữ liệu quá hạn càng lâu thì tiền thưởng aUSD mỗi mục càng tăng.",
              "Nhấn Dọn Rác & Nhận Thưởng để giải phóng GNOT về cho người gửi và nhận ngay lợi nhuận ròng aUSD.",
            ],
            tip: "So sánh Thưởng ròng dự kiến với phí gas mạng — nếu quá hạn lâu, mức thưởng tự động tăng cao.",
            visualKey: "storage_4",
            callouts: ["Xem Tuổi Hết hạn", "Kiểm tra Thưởng Ròng", "Dọn Rác Nhận aUSD"],
          },
        ],
      },
    ],
  },

  zh: {
    tabLabel: "使用指南",
    navDesc: "AstroLend 全产品图文分步操作教程",
    sectionBadge: "图文分步指南",
    sectionTitle: "AstroLend 各产品使用指南",
    sectionSubtitle:
      "为每个核心产品提供直观的步骤说明与界面示意图：稳健金库生息、隔离借贷市场、一键闪电杠杆与 Gno 原生存储市场。",
    guideBtnLabel: "使用指南",
    whoForLabel: "适用人群",
    youNeedLabel: "前置准备",
    tipLabel: "安全提示",
    launchProductLabel: "前往使用",
    fullGuidesLinkLabel: "查看完整图文使用指南",
    prevStep: "上一步",
    nextStep: "下一步",
    stepPrefix: "步骤",
    uiLabels: {
      connectWallet: "连接 Adena",
      depositTab: "存入",
      withdrawTab: "取出",
      amountLabel: "数量",
      estYield: "预计收益",
      confirmBtn: "确认",
      adenaConfirm: "Adena 钱包 · 一键签名",
      txSuccess: "链上已确认",
      vaultEarnCard: "您的 alAUSD 收益",
      pairCol: "市场交易对",
      lltvCol: "最高抵押率",
      supplyAprCol: "存款年化",
      borrowMode: "抵押与借贷",
      supplyMode: "存款赚取收益",
      collateralBtn: "存入抵押品",
      borrowBtn: "借出",
      repayBtn: "还款",
      healthFactor: "健康度 HF",
      liqPrice: "预估清算价",
      yourDebt: "当前债务",
      yourSupply: "我的存款",
      leverageSlider: "目标杠杆倍数",
      slippage: "滑点保护",
      flashLoopBtn: "一键开启杠杆",
      unwindCloseAusd: "平仓结算为 aUSD",
      unwindKeepColl: "还债并保留抵押品",
      unwindBtn: "一键平仓",
      depositGnot: "存入 GNOT",
      mintStGnot: "获得 stGNOT",
      claimRent: "领取 aUSD 租金",
      selfRepay: "收益自动还款",
      dappLease: "自筹存储租约",
      daoGrant: "DAO 资助租约",
      expiredBadge: "已过期可清理",
      sweepBtn: "清理赚取赏金",
    },
    products: [
      {
        id: "vault",
        badge: "自动复利 · alAUSD",
        title: "Astro Prime 收益金库",
        tagline: "存入一次 aUSD，系统自动按风控额度分配至白名单借贷市场并持续复利生息。",
        whoFor: "希望稳健赚取被动收益、无需手动挑选单个借贷池的 aUSD 持有者",
        youNeed: "Adena 钱包中的 aUSD 及少量 GNOT 作为网络手续费",
        coverImage: "/images/feature-vault.webp",
        coverAlt: "水晶金库球体向五个安全市场分配蓝色流动性",
        targetTab: "earn",
        ctaLabel: "前往 Earn 金库",
        steps: [
          {
            step: "01",
            title: "连接 Adena 钱包并核对 aUSD 余额",
            summary: "进入「收益金库 (Earn)」页面并连接 Adena 浏览器钱包，实时同步可用 aUSD 与 alAUSD 余额。",
            bullets: [
              "点击右上角「连接 Adena」，确认钱包网络与页面顶部网络一致。",
              "查看操作面板中的可用 aUSD 余额（如需获取，可点击顶部快捷铸造链接）。",
              "查看顶部指标栏，掌握金库总锁仓、净年化收益率 (APY) 与即时可取流动缓冲。",
            ],
            tip: "建议钱包内始终保留至少 0.1 GNOT 以支付链上 Gas 费。",
            visualKey: "vault_1",
            callouts: ["连接钱包", "核对 APY", "确认余额"],
          },
          {
            step: "02",
            title: "输入存款数量并预览预计年化收益",
            summary: "在存入栏位输入金额（或点击 MAX），在签名前查看当前兑换率与年化预估收益。",
            bullets: [
              "确认顶部选项卡处于「存入 (Deposit)」模式。",
              "在预览面板查看 1 alAUSD 的实时净值及预计年收益。",
              "确认最低接收份额保护后点击「存入 aUSD」。",
            ],
            tip: "alAUSD 份额数量保持不变，随着借款利息不断计入，每份 alAUSD 可赎回的 aUSD 会自动增长。",
            visualKey: "vault_2",
            callouts: ["输入金额 / MAX", "查看预计收益", "发起存入"],
          },
          {
            step: "03",
            title: "在 Adena 钱包中单次签名确认",
            summary: "核对交易摘要弹窗内的存款金额与合约路径，在 Adena 中一键批准交易。",
            bullets: [
              "确认摘要中的存入金额和最低获得份额数无误。",
              "在 Adena 弹窗点击确认，金库将自动划转 aUSD 并铸造 alAUSD 至您的钱包。",
              "等待数秒出块确认后，页面指标将自动刷新为最新余额。",
            ],
            tip: "任何上调市场风险限额的变更均受 24 小时公开时间锁保护。",
            visualKey: "vault_3",
            callouts: ["核对摘要", "签名批准", "获得 alAUSD"],
          },
          {
            step: "04",
            title: "实时追踪收益并随时灵活赎回",
            summary: "在顶部卡片查看本金与年/月预估收益，需要资金时随时切换至「取出」赎回 aUSD。",
            bullets: [
              "顶部个人收益卡片实时显示可赎回 aUSD 价值与年化/月度预计收益。",
              "需退出时切换至「取出 (Withdraw)」，输入份额或勾选 MAX 并签名确认。",
              "也可前往「资产组合 (Portfolio)」统一管理所有生息与借贷仓位。",
            ],
            tip: "大额赎回时可先留意顶部「即时可取流动缓冲」余额。",
            visualKey: "vault_4",
            callouts: ["监控收益", "切换取出", "赎回 aUSD"],
          },
        ],
      },
      {
        id: "markets",
        badge: "风险隔离 · 自由借贷",
        title: "隔离借贷市场",
        tagline: "直接向单一交易对提供流动性赚取更高 APR，或抵押资产安全借出 aUSD / GNOT。",
        whoFor: "追求特定池高收益的存款人，以及希望盘活持仓流动性而不愿卖币的借款人",
        youNeed: "抵押资产（GNOT、wETH、sALP、ALLP、stGNOT）或可出借代币（aUSD / GNOT）",
        coverImage: "/images/guide-borrow-lend.webp",
        coverAlt: "两座隔离玻璃舱体通过精密平衡光束互联",
        targetTab: "markets",
        ctaLabel: "进入借贷市场",
        steps: [
          {
            step: "01",
            title: "挑选隔离市场并核查风控状态",
            summary: "在市场列表中点击任意交易对。每个市场独立记账与清算，风险绝不跨池传染。",
            bullets: [
              "对比各交易对的最高抵押率 (LLTV)、资金利用率、存款 APR（绿色）与借款 APR（蓝色）。",
              "确认 wETH 等跨链资产旁的绿色 PoR 储备证明徽章，及 stGNOT / AstroLock 的自动还款标记。",
              "点击任意一行即可在下方工作台加载该市场。",
            ],
            tip: "当市场利用率升至 90% 附近时，自适应利率曲线会自动提高存款年化以吸引资金。",
            visualKey: "markets_1",
            callouts: ["选择交易对", "核查 PoR / LLTV", "对比年化率"],
          },
          {
            step: "02",
            title: "切换模式：存款生息 或 抵押借贷",
            summary: "使用操作面板顶部的双模式切换器，只显示当前操作真正需要的选项卡。",
            bullets: [
              "仅想赚取利息：切换至「存款赚取收益」，输入金额并在下方查看预计年化收益后提交。",
              "准备抵押借款：保持在「抵押与借贷」，先选择「存入抵押品」将资产存入金库。",
              "若已有抵押品在仓，可直接切换至「借出」选项卡。",
            ],
            tip: "单纯处于「存款赚取收益」仓位不会产生任何被清算风险。",
            visualKey: "markets_2",
            callouts: ["选择操作模式", "存入资产", "查看模拟结果"],
          },
          {
            step: "03",
            title: "关注健康度与清算价安全借款",
            summary: "在「借出」选项卡输入借款数量，签名前观察实时更新的健康度进度条与预估清算价。",
            bullets: [
              "尽量将健康度 (Health Factor) 保持在 1.35 以上的绿色安全区。",
              "在蓝色模拟框内核对最大可借上限和预估清算价格。",
              "点击提交并在 Adena 签名，借出的资产即时到账。",
            ],
            tip: "避免借满 100% 额度，留出缓冲可有效防范市场剧烈波动带来的清算罚金。",
            visualKey: "markets_3",
            callouts: ["输入借款额", "保持 HF >= 1.35", "核对清算价"],
          },
          {
            step: "04",
            title: "追踪债务利息并随时还款解锁抵押品",
            summary: "「我的仓位」面板用醒目绿色显示存款收益，用红色警示未还债务与借款年化成本。",
            bullets: [
              "顶部全局仓位栏及市场表格中的「我的仓位」列会在您有债务时实时提醒。",
              "随时在「还款」选项卡点击 MAX 一键还清债务，无任何锁定期或提前还款罚金。",
              "债务归零后，切换至「提取抵押品」即可全额取回抵押资产。",
            ],
            tip: "stGNOT 与 AstroLock LP 市场支持收获租金或手续费收益自动抵扣债务。",
            visualKey: "markets_4",
            callouts: ["查看红色债务", "随时还款", "取回抵押品"],
          },
        ],
      },
      {
        id: "leverage",
        badge: "一键路由 · 原子兑换",
        title: "一键闪电杠杆与平仓",
        tagline: "单次钱包弹窗即可原子级放大敞口或一键降杠杆退出，全程内置滑点与库存检查。",
        whoFor: "希望在 wETH、GNOT、sALP 等支持市场快速构建或平仓杠杆头寸的用户",
        youNeed: "支持一键杠杆市场（wETH、GNOT 或 sALP）的原生抵押代币",
        coverImage: "/images/feature-loop.webp",
        coverAlt: "蓝色玻璃循环光带代表原子闪电杠杆与平仓",
        targetTab: "markets",
        ctaLabel: "体验一键策略",
        steps: [
          {
            step: "01",
            title: "选择支持 Swap Desk 路由的 aUSD 市场",
            summary: "在市场表中选择 WETH/aUSD、GNOT/aUSD 或 sALP/aUSD，并进入「一键杠杆」选项卡。",
            bullets: [
              "确认顶部处于「抵押与借贷」模式后点击「一键杠杆」。",
              "系统会在不支持内部兑换的市场自动隐藏该选项卡，防止误操作。",
              "核对面板底部的 Swap Desk 库存深度与点差是否满足开仓需求。",
            ],
            tip: "大额开仓前请确认 Swap Desk 库存充足。",
            visualKey: "leverage_1",
            callouts: ["选支持市场", "打开一键杠杆", "核对 Desk 库存"],
          },
          {
            step: "02",
            title: "调节目标倍数与滑点容差",
            summary: "输入初始抵押品数量，拖动目标杠杆滑块（如 2.00x），并设定 0.5%–2.0% 的滑点保护。",
            bullets: [
              "界面实时计算闪电贷借入量、总资产敞口、净杠杆 APY 与开仓后健康度。",
              "滑块上限已内置安全边界，始终低于市场清算红线。",
              "若提示 Swap Desk 库存不足，可适当下调目标倍数或初始金额。",
            ],
            tip: "杠杆倍数越高对价格波动越敏感，请确保开仓后健康度处于舒适区间。",
            visualKey: "leverage_2",
            callouts: ["设定 2.00x 杠杆", "配置滑点", "检查开仓后 HF"],
          },
          {
            step: "03",
            title: "单次 Adena 签名完成原子循环开仓",
            summary: "只需一次签名，路由自动借出闪电 aUSD、在 Swap Desk 兑换为更多抵押品并一并完成抵押入账。",
            bullets: [
              "免去手动重复「借出 -> 兑换 -> 存入」的繁琐步骤与多次签名。",
              "如市场价格或滑点超出设定阈值，整笔交易原子性安全回滚。",
              "成功后新杠杆敞口和债务将立即出现在「我的仓位」面板中。",
            ],
            tip: "所有动作在同一 GnoVM 区块内一次完成，不存在半途失败风险。",
            visualKey: "leverage_3",
            callouts: ["闪电借入 aUSD", "兑换并抵押", "单次钱包签名"],
          },
          {
            step: "04",
            title: "随时一键平仓 25%–100%",
            summary: "当仓位存在有效债务时，「一键平仓」选项卡会自动出现，支持双模式灵活退出。",
            bullets: [
              "平仓结算为 aUSD：卖出所需抵押品偿还全部或部分债务，剩余盈利以 aUSD 发回钱包。",
              "还债并保留抵押品：仅卖出刚好还债的部分抵押品，释放剩余原生代币。",
              "一键选择 25%、50%、75% 或 100%，核对预估回款后单次签名完成。",
            ],
            tip: "行情震荡时执行 25% 或 50% 部分平仓可迅速提升健康度。",
            visualKey: "leverage_4",
            callouts: ["选择平仓模式", "选 25–100% 比例", "一键完成平仓"],
          },
        ],
      },
      {
        id: "storage",
        badge: "纯正 Gno 基建 · 四层市场",
        title: "Gno 存储资金池与存储市场",
        tagline: "存入 GNOT 赚取真实 aUSD 存储租金，抵押 stGNOT 实现自动还款借贷，或清理过期状态赚取赏金。",
        whoFor: "寻求真实收益的 GNOT 持有者、免锁仓部署应用的开发者/DAO 以及清理节点",
        youNeed: "用于质押的 GNOT，或用于支付应用存储租约的 aUSD",
        coverImage: "/images/feature-storage-market.webp",
        coverAlt: "蓝色共享 GNOT 存储核心为四座应用金库供电",
        targetTab: "storage",
        ctaLabel: "进入存储市场",
        steps: [
          {
            step: "01",
            title: "存入 GNOT 铸造流动性凭证 stGNOT",
            summary: "进入「存储 (Storage)」页面 ->「存款人与 stGNOT」，输入 GNOT 数量并签名铸造可转让 stGNOT。",
            bullets: [
              "您存入的 GNOT 按 100 ugnot/byte 标准为 Gno.land 链上应用提供实际存储押金。",
              "作为回报，您的 stGNOT 持续累积租用方 dApp 支付的真实 aUSD 租金收益。",
              "卡片右上角随时显示当前可用于即时提现的闲置流动性余额。",
            ],
            tip: "stGNOT 是可自由流通且可作借贷抵押的生息资产，无需长期锁死。",
            visualKey: "storage_1",
            callouts: ["输入 GNOT 数量", "确认存入", "获得 stGNOT"],
          },
          {
            step: "02",
            title: "领取 aUSD 租金或抵押 stGNOT 自动还款借款",
            summary: "在「您的存储收益与债务」卡片中随时领取 aUSD 收益，或将 stGNOT 抵押借出 aUSD。",
            bullets: [
              "点击「领取租金收益」可随时将累积的 aUSD 租金提取到钱包。",
              "需要流动资金又不想退出？点击借出 aUSD（最高 60% LTV），直接用 stGNOT 作抵押。",
              "借款期间，后续产生的存储租金收益可一键触发自动抵扣贷款本息。",
            ],
            tip: "在 Tab 1 中可同时看到可领取收益和待自动还款收益。",
            visualKey: "storage_2",
            callouts: ["领取 aUSD 租金", "60% LTV 借贷", "收益自动还款"],
          },
          {
            step: "03",
            title: "为应用开立租约或申请 DAO 生态资助",
            summary: "开发者和 DAO 无需冻结自有 GNOT 金库，只需用 aUSD 租用空间或通过 Grants 资助计划启动。",
            bullets: [
              "在「dApp 租约与演示」中填写目标合约路径、所需 GNOT 存储容量和初期 aUSD 租金缓冲。",
              "在「DAO 资助与收入回流」中，DAO 可设立预算上限并从应用收入中自动收回成本。",
              "可直接使用交互式 TTL 面板在 Gno.land 主网 (或切换至 Onyx-1 测试网) 写入带过期时间的测试记录。",
            ],
            tip: "请保持租约健康度高于 160%，并定期补充 aUSD 租金缓冲。",
            visualKey: "storage_3",
            callouts: ["绑定应用合约", "存入 aUSD 租金", "收入自动回流"],
          },
          {
            step: "04",
            title: "荷兰拍清理过期状态赢取即时赏金",
            summary: "任何人都可在「清理拍卖 (Keeper Auctions)」清理过期记录，释放被占用的 GNOT 并获取 aUSD 赏金。",
            bullets: [
              "过期状态记录会在拍卖列表中显示条目数、最早过期时间及实时报价。",
              "根据荷兰拍卖政策，数据过期时间越长，单条清理赏金越高。",
              "点击「清理赚取赏金」并签名，即可归还 GNOT 至存储池并直接赚取净 aUSD 奖励。",
            ],
            tip: "建议对比净赏金收益与网络 Gas 成本，稍作等待往往收益更佳。",
            visualKey: "storage_4",
            callouts: ["查看过期时长", "核对净赏金", "清理获利 aUSD"],
          },
        ],
      },
    ],
  },

  tr: {
    tabLabel: "Kullanıcı Rehberi",
    navDesc: "Her AstroLend ürünü için görselli adım adım kullanım kılavuzları",
    sectionBadge: "Görselli Adım Adım Kılavuzlar",
    sectionTitle: "Her AstroLend Ürünü Nasıl Kullanılır?",
    sectionSubtitle:
      "Pasif stablecoin getirisi kazanma, izole teminatla güvenle borçlanma, tek tıkla kaldıraç ve Gno Depolama Pazarı için anlaşılır görsel rehberler.",
    guideBtnLabel: "Rehber",
    whoForLabel: "Kimler için",
    youNeedLabel: "Gerekenler",
    tipLabel: "Güvenlik İpucu",
    launchProductLabel: "Uygulamada Aç",
    fullGuidesLinkLabel: "Tüm Görselli Rehberleri Aç",
    prevStep: "Önceki Adım",
    nextStep: "Sonraki Adım",
    stepPrefix: "Adım",
    uiLabels: {
      connectWallet: "Adena Bağla",
      depositTab: "Yatır",
      withdrawTab: "Çek",
      amountLabel: "Miktar",
      estYield: "Tahmini Getiri",
      confirmBtn: "Onayla",
      adenaConfirm: "Adena Cüzdanı · 1-Tık Onay",
      txSuccess: "Zincirde Onaylandı",
      vaultEarnCard: "alAUSD Kazancınız",
      pairCol: "Çift",
      lltvCol: "Maks LTV",
      supplyAprCol: "Arz APR",
      borrowMode: "Teminat & Borç",
      supplyMode: "Arz & Getiri",
      collateralBtn: "Teminat",
      borrowBtn: "Borç Al",
      repayBtn: "Geri Öde",
      healthFactor: "Sağlık Faktörü",
      liqPrice: "Lik. Fiyatı",
      yourDebt: "Borcunuz",
      yourSupply: "Arzınız",
      leverageSlider: "Hedef Kaldıraç",
      slippage: "Kayma Koruması",
      flashLoopBtn: "1-Tık Döngü Aç",
      unwindCloseAusd: "aUSD Olarak Kapat",
      unwindKeepColl: "Öde & Teminatı Tut",
      unwindBtn: "1-Tık Kapat",
      depositGnot: "GNOT Yatır",
      mintStGnot: "stGNOT Al",
      claimRent: "aUSD Kirası Al",
      selfRepay: "Otomatik Borç Öde",
      dappLease: "Kendi Kendine Kira",
      daoGrant: "DAO Hibe Desteği",
      expiredBadge: "Temizliğe Hazır",
      sweepBtn: "Temizle & Ödül Al",
    },
    products: [
      {
        id: "vault",
        badge: "Pasif Getiri · alAUSD",
        title: "Astro Prime Kasası",
        tagline: "Tek seferde aUSD yatırın ve onaylı piyasalardan otomatik bileşik getiri kazanın.",
        whoFor: "Tekil piyasaları yönetmeden düzenli pasif getiri arayan aUSD sahipleri",
        youNeed: "Adena cüzdanında aUSD + ağ ücreti için az miktar GNOT",
        coverImage: "/images/feature-vault.webp",
        coverAlt: "Mavi likiditeyi onaylı piyasalara dağıtan kristal kasa küresi",
        targetTab: "earn",
        ctaLabel: "Earn Kasasına Git",
        steps: [
          {
            step: "01",
            title: "Adena Cüzdanınızı Bağlayın ve Bakiyeyi Kontrol Edin",
            summary: "Earn sekmesini açın ve canlı aUSD ile alAUSD bakiyenizi görmek için Adena cüzdanınızı bağlayın.",
            bullets: [
              "Sağ üstteki Adena Bağla düğmesine tıklayın ve ağın eşleştiğini doğrulayın.",
              "Yatır kutusunda kullanılabilir aUSD bakiyenizi kontrol edin.",
              "Üstteki KPI şeridinden Kasa TVL, Net APY ve Anlık Likidite Tamponunu inceleyin.",
            ],
            tip: "Gno.land işlem ücretleri için cüzdanınızda en az 0.1 GNOT bulundurun.",
            visualKey: "vault_1",
            callouts: ["Adena Bağla", "APY Kontrol Et", "aUSD Bakiyesi"],
          },
          {
            step: "02",
            title: "Yatırılacak aUSD Miktarını Girin ve Getiriyi Görün",
            summary: "Miktarı girin (veya MAX'a dokunun) ve imzalamadan önce yıllık tahmini getiriyi inceleyin.",
            bullets: [
              "İşlem kartının üstünde Yatır sekmesinin seçili olduğundan emin olun.",
              "Canlı önizlemede güncel alAUSD oranını ve yıllık tahmini kazancı kontrol edin.",
              "Kayma korumalı alAUSD çıktısını onaylayıp Yatır düğmesine basın.",
            ],
            tip: "Faiz biriktikçe sahip olduğunuz alAUSD paylarının aUSD değeri otomatik artar.",
            visualKey: "vault_2",
            callouts: ["Miktar / MAX", "Tahmini Getiri", "aUSD Yatır"],
          },
          {
            step: "03",
            title: "Tek Adena Onayıyla alAUSD Payınızı Alın",
            summary: "Özet penceresindeki miktarları kontrol edin ve Adena cüzdanında tek seferde imzalayın.",
            bullets: [
              "İşlem özetinde yatırılan aUSD ve minimum alAUSD payını doğrulayın.",
              "Adena üzerinden onay verin; paylar doğrudan cüzdanınıza basılır.",
              "Birkaç saniye içinde kasa bakiyeniz canlı güncellenir.",
            ],
            tip: "Küratör risk limiti artışları 24 saatlik halka açık zaman kilidine tabidir.",
            visualKey: "vault_3",
            callouts: ["Özeti İncele", "Adena'da Onayla", "alAUSD Alındı"],
          },
          {
            step: "04",
            title: "Canlı Getirinizi İzleyin ve İstediğiniz An Çekin",
            summary: "Üstteki Kazanç kartından yıllık/aylık getirinizi takip edin ve dilediğiniz an aUSD olarak çekin.",
            bullets: [
              "Kasa Bakiyesi kartı güncel aUSD değerinizi ve tahmini yıllık/aylık getiriyi gösterir.",
              "Çıkış için Çek sekmesine geçin, miktar veya MAX seçip tek onayla aUSD alın.",
              "Tüm varlıklarınızı toplu görmek için Portföy sekmesini ziyaret edin.",
            ],
            tip: "Çok büyük çekimlerde üst KPI çubuğundaki Anlık Likidite Tamponunu kontrol edin.",
            visualKey: "vault_4",
            callouts: ["Getiriyi İzle", "Çek Sekmesi", "aUSD Geri Al"],
          },
        ],
      },
      {
        id: "markets",
        badge: "İzole Kredi · Esnek LTV",
        title: "Borç Alma & Verme Piyasaları",
        tagline: "Yüksek APR için belirli çiftlere arz sağlayın veya varlıklarınızı satmadan aUSD borçlanın.",
        whoFor: "Tekil çiftlerden yüksek faiz arayanlar ve varlığını satmadan likidite isteyen borçlular",
        youNeed: "Teminat (GNOT, wETH, sALP, ALLP, stGNOT) veya kredi varlığı (aUSD / GNOT)",
        coverImage: "/images/guide-borrow-lend.webp",
        coverAlt: "Denge kirişiyle bağlı iki izole buzlu cam bölme",
        targetTab: "markets",
        ctaLabel: "Piyasaları Aç",
        steps: [
          {
            step: "01",
            title: "İzole Piyasa Çiftini Seçin ve Korumaları Kontrol Edin",
            summary: "Tablodan istediğiniz çifti seçin. Her çift ayrı muhasebe tutar; risk asla diğer çiftlere sıçramaz.",
            bullets: [
              "Maks LTV (LLTV), Kullanım, Arz APR ve Borç APR değerlerini karşılaştırın.",
              "Köprü varlıklardaki yeşil PoR kalkanını ve stGNOT / AstroLock otomatik ödeme rozetlerini inceleyin.",
              "Piyasayı aşağıdaki işlem paneline yüklemek için satıra tıklayın.",
            ],
            tip: "Kullanım oranı %90 hedefine yaklaştıkça faiz oranları arz çekmek için otomatik ayarlanır.",
            visualKey: "markets_1",
            callouts: ["Çift Seç", "PoR & LLTV", "APR Karşılaştır"],
          },
          {
            step: "02",
            title: "Mod Seçin: Arz & Getiri veya Teminat Yatırma",
            summary: "İşlem kartının üstündeki sade 2 mod anahtarıyla yalnızca ihtiyacınız olan adımları görün.",
            bullets: [
              "Faiz kazanmak için Arz & Getiri moduna geçin, miktar girip Tahmini Arz Getirisini görün.",
              "Borç almak için Teminat & Borç modunda kalın ve önce Teminat yatırın.",
              "Zaten teminatınız varsa doğrudan Borç Al sekmesine geçebilirsiniz.",
            ],
            tip: "Arz & Getiri modunda yalnızca borç vermiş olursunuz ve likidasyon riskiniz olmaz.",
            visualKey: "markets_2",
            callouts: ["Mod Seç", "Varlık Yatır", "Önizlemeyi Gör"],
          },
          {
            step: "03",
            title: "Güvenli Sağlık Faktörü İçinde Borçlanın",
            summary: "Borç Al sekmesinde imzalamadan önce canlı Sağlık Faktörü çubuğunu ve Likidasyon Fiyatını kontrol edin.",
            bullets: [
              "Piyasa dalgalanmalarına karşı Sağlık Faktörünü 1.35 üzerinde (yeşil) tutun.",
              "Mavi simülasyon kutusunda Maks Borç ve tahmini Likidasyon Fiyatını inceleyin.",
              "Gönder'e tıklayıp Adena'da onaylayın; borç tutarı anında cüzdanınıza geçer.",
            ],
            tip: "Maksimum borç sınırının %100'üne dayanmaktan kaçının; tampon bırakmak güvenlidir.",
            visualKey: "markets_3",
            callouts: ["Borç Gir", "HF >= 1.35 Tut", "Lik. Fiyatı Gör"],
          },
          {
            step: "04",
            title: "Borcunuzu İzleyin ve İstediğiniz Zaman Kapatın",
            summary: "Pozisyonum kartı arz getirilerini yeşil, aktif borcu ve yıllık maliyetini kırmızı ile öne çıkarır.",
            bullets: [
              "Üstteki Pozisyon Çubuğu ve tablodaki Pozisyonum sütunu aktif borçları hemen gösterir.",
              "İstediğiniz an Geri Öde (tamamı için MAX) ile cezasız şekilde borcunuzu kapatın.",
              "Borç sıfırlandığında Teminat Çek ile tüm teminatınızı geri alın.",
            ],
            tip: "stGNOT ve AstroLock LP piyasalarında biriken getiri borcunuzu otomatik düşebilir.",
            visualKey: "markets_4",
            callouts: ["Kırmızı Borç", "Geri Öde", "Teminatı Aç"],
          },
        ],
      },
      {
        id: "leverage",
        badge: "1-Tık Yönlendirici · Atomik",
        title: "1-Tık Kaldıraç ve Kapatma",
        tagline: "Tek cüzdan onayıyla kaldıraçlı pozisyon açın veya kayma korumasıyla pozisyonunuzu kolayca kapatın.",
        whoFor: "Desteklenen aUSD çiftlerinde (wETH, GNOT, sALP) maruziyetini tek işlemde büyütmek isteyenler",
        youNeed: "Desteklenen piyasanın teminat token'ı (wETH, GNOT veya sALP)",
        coverImage: "/images/feature-loop.webp",
        coverAlt: "Tek tıkla atomik kaldıraç ve kapatmayı temsil eden mavi cam ışık döngüsü",
        targetTab: "markets",
        ctaLabel: "1-Tık Stratejiyi Dene",
        steps: [
          {
            step: "01",
            title: "Desteklenen Bir aUSD Piyasası Seçin",
            summary: "Tablodan WETH/aUSD, GNOT/aUSD veya sALP/aUSD seçin ve 1-Tık Kaldıraç sekmesini açın.",
            bullets: [
              "Teminat & Borç modunun aktif olduğunu doğrulayın ve 1-Tık Kaldıraç'a geçin.",
              "Takas masası desteği olmayan çiftlerde bu sekme otomatik gizlenir.",
              "Alt kısımdaki Swap Desk likidite derinliğini kontrol edin.",
            ],
            tip: "Büyük işlemlerde Swap Desk stok durumunu mutlaka kontrol edin.",
            visualKey: "leverage_1",
            callouts: ["Çift Seç", "1-Tık Kaldıraç", "Desk Stoğu Gör"],
          },
          {
            step: "02",
            title: "Hedef Kaldıraç ve Kayma Korumasını Ayarlayın",
            summary: "Başlangıç teminatınızı girin, Hedef Kaldıracı (örn. 2.00x) ve kayma limitini (%0.5–%2.0) seçin.",
            bullets: [
              "Flash borç, Toplam Maruziyet, Net APY ve işlem sonrası HF anlık hesaplanır.",
              "Kaydırıcı kaldıraç üst sınırını piyasanın LLTV güvenliği içinde sınırlar.",
              "Yetersiz likidite uyarısı çıkarsa kaldıracı veya miktarı düşürün.",
            ],
            tip: "Yüksek kaldıraç likidasyon hassasiyetini artırır; işlem sonrası HF'yi yüksek tutun.",
            visualKey: "leverage_2",
            callouts: ["2.00x Ayarla", "Kayma Limiti", "HF Doğrula"],
          },
          {
            step: "03",
            title: "Atomik Döngü İçin Tek Seferde İmzalayın",
            summary: "Tek Adena onayı flash aUSD alır, Swap Desk üzerinden teminata çevirir ve borcu aynı blokta açar.",
            bullets: [
              "Çoklu Borç -> Takas -> Yatır işlemleriyle uğraşmanıza gerek kalmaz.",
              "Fiyat kayma sınırınızı aşarsa tüm işlem güvenli şekilde geri alınır.",
              "Yeni pozisyonunuz anında Pozisyonum kartında görünür.",
            ],
            tip: "Her şey tek bir GnoVM bloğunda atomik olarak gerçekleşir.",
            visualKey: "leverage_3",
            callouts: ["Flash aUSD", "Takas & Teminat", "Tek İmza"],
          },
          {
            step: "04",
            title: "İstediğiniz An Tek Tıkla %25–%100 Kapatın",
            summary: "Borcunuz varken 1-Tık Kapat sekmesi otomatik açılır; aUSD Olarak Kapat veya Teminatı Tut seçin.",
            bullets: [
              "aUSD Olarak Kapat borcu öder ve kalan net kârı aUSD olarak cüzdanınıza gönderir.",
              "Borcu Öde & Teminatı Tut yalnızca borca yetecek kadar teminatı satıp kalanı korur.",
              "%25, %50, %75 veya %100 seçip tahmini tutarı onaylayarak tek seferde kapatın.",
            ],
            tip: "Piyasa düşüşlerinde %25 veya %50 kapatma Sağlık Faktörünü hızla iyileştirir.",
            visualKey: "leverage_4",
            callouts: ["Çıkış Modu", "%25–%100 Seç", "1-Tık Kapat"],
          },
        ],
      },
      {
        id: "storage",
        badge: "Saf Gno Altyapısı · 4 Katman",
        title: "Gno Depolama Pazarı",
        tagline: "Gno.land depolama alanlarını finanse ederek aUSD kirası kazanın, otomatik ödenen kredi alın veya temizlik ödülü toplayın.",
        whoFor: "Gerçek aUSD getirisi isteyen GNOT sahipleri, kilit olmadan alan kiralayan geliştiriciler/DAO'lar ve keeper'lar",
        youNeed: "stGNOT almak için GNOT veya dApp kira tamponu için aUSD",
        coverImage: "/images/feature-storage-market.webp",
        coverAlt: "Dört uygulama depolama kasasını besleyen kobalt mavisi ortak GNOT çekirdeği",
        targetTab: "storage",
        ctaLabel: "Depolamayı Aç",
        steps: [
          {
            step: "01",
            title: "GNOT Yatırın ve Likit stGNOT Payı Alın",
            summary: "Storage -> Yatırımcılar & stGNOT sekmesini açın, GNOT miktarını girin ve transfer edilebilir stGNOT alın.",
            bullets: [
              "Yatırılan GNOT, Gno.land üzerindeki dApp'lerin byte başına 100 ugnot depolama ihtiyacını karşılar.",
              "Karşılığında stGNOT payınız aktif uygulamalardan gelen gerçek aUSD kira gelirini biriktirir.",
              "Anlık çekim için Havuz Boş Likiditesi üstte sürekli gösterilir.",
            ],
            tip: "stGNOT hem kira kazanır hem de istediğiniz an transfer veya teminat edilebilir.",
            visualKey: "storage_1",
            callouts: ["GNOT Gir", "Onayla", "stGNOT Al"],
          },
          {
            step: "02",
            title: "aUSD Kirası Alın veya Otomatik Ödenen Kredi Kullanın",
            summary: "Depolama Kazancınız kartından biriken aUSD kirasını çekin ya da stGNOT teminatıyla aUSD borçlanın.",
            bullets: [
              "Getiriyi Al düğmesiyle biriken aUSD kira payınızı cüzdanınıza çekin.",
              "Satmadan likidite için stGNOT ile %60 LTV'ye kadar aUSD borcu alın.",
              "Borç açıkken biriken yeni kiralar borcunuzu otomatik olarak düşer.",
            ],
            tip: "Tab 1 içinde hem çekilebilir getiriyi hem de otomatik ödeme bakiyesini görebilirsiniz.",
            visualKey: "storage_2",
            callouts: ["aUSD Kirası Al", "%60 LTV Borç", "Otomatik Ödeme"],
          },
          {
            step: "03",
            title: "dApp Depolama Kiralayın veya DAO Hibesi Başlatın",
            summary: "Geliştiriciler ve DAO'lar kendi GNOT'larını kilitlemeden aUSD kirası veya limitli hibelerle alan sağlar.",
            bullets: [
              "dApp Kiraları sekmesinde hedef uygulamayı, GNOT bütçesini ve aUSD kira tamponunu tanımlayın.",
              "DAO Hibeleri sekmesinde limitli programlar oluşturup uygulama gelirinden otomatik geri tahsil edin.",
              "Canlı TTL vitrininden süreli veri yazımını Gno.land Mainnet (veya Onyx-1 Testnet) üzerinde test edin.",
            ],
            tip: "Kira sağlığını %160 üzerinde tutmak için gerektiğinde aUSD tamponu ekleyin.",
            visualKey: "storage_3",
            callouts: ["Uygulama Bağla", "aUSD Tampon", "DAO Geri Ödeme"],
          },
          {
            step: "04",
            title: "Süresi Dolan Verileri Temizleyip Dutch Ödülü Kazanın",
            summary: "Keeper Açık Artırmaları sekmesinden herkes süresi dolmuş kayıtları silip kilitli GNOT'u açabilir ve aUSD kazanır.",
            bullets: [
              "Süresi dolan kayıtlar açık artırma listesinde yaş ve ödül tahminiyle sıralanır.",
              "Dutch açık artırma modeli veri eskidikçe ödenen aUSD ödülünü artırır.",
              "Temizle & Ödül Al ile GNOT'u havuza geri açın ve net aUSD kârı kazanın.",
            ],
            tip: "Net ödülü ağ işlem ücretiyle karşılaştırın; biraz beklemek ödülü artırır.",
            visualKey: "storage_4",
            callouts: ["Yaşı Kontrol Et", "Net Ödül Gör", "Temizle & Kazan"],
          },
        ],
      },
    ],
  },
};
