import type { Locale } from "./types";

export interface StorageHomePillar {
  badge: string;
  title: string;
  desc: string;
}

export interface StorageHomeStep {
  step: string;
  role: string;
  title: string;
  desc: string;
}

export interface StorageLayerCard {
  tag: string;
  title: string;
  summary: string;
  bullets: string[];
}

export interface StorageRevenueStream {
  name: string;
  rate: string;
  allocation: string;
  desc: string;
}

export interface StorageRoleGuide {
  badge: string;
  title: string;
  steps: string[];
}

export interface StorageDocsCopy {
  home: {
    badge: string;
    title: string;
    subtitle: string;
    ctaOpenMarket: string;
    ctaReadDocs: string;
    visualTag: string;
    visualTitle: string;
    visualSub: string;
    visualAlt: string;
    problemLabel: string;
    problemDesc: string;
    flowTitle: string;
    steps: [StorageHomeStep, StorageHomeStep, StorageHomeStep];
    kpiLiquidityLabel: string;
    kpiLiquiditySub: string;
    kpiAprLabel: string;
    kpiAprSub: string;
    kpiStgnotLabel: string;
    kpiStgnotSub: string;
    kpiPrunedLabel: string;
    kpiPrunedSub: string;
    pillars: [StorageHomePillar, StorageHomePillar, StorageHomePillar, StorageHomePillar];
  };
  docs: {
    tabLabel: string;
    heroBadge: string;
    heroTitle: string;
    heroSubtitle: string;
    ctaOpenApp: string;
    highlights: Array<{ label: string; value: string; sub: string }>;
    problemTitle: string;
    problemSubtitle: string;
    legacyLabel: string;
    solutionLabel: string;
    comparisons: Array<{ challenge: string; legacy: string; solution: string }>;
    archTitle: string;
    archSubtitle: string;
    diagramBadge: string;
    layers: [StorageLayerCard, StorageLayerCard, StorageLayerCard, StorageLayerCard];
    revenueTitle: string;
    revenueSubtitle: string;
    rateLabel: string;
    allocLabel: string;
    revenueStreams: [StorageRevenueStream, StorageRevenueStream, StorageRevenueStream, StorageRevenueStream];
    guidesTitle: string;
    guidesSubtitle: string;
    guides: [StorageRoleGuide, StorageRoleGuide, StorageRoleGuide, StorageRoleGuide];
    realmsTitle: string;
    realmsSubtitle: string;
    devGnoTitle: string;
    devGnoDesc: string;
    devSdkTitle: string;
    devSdkDesc: string;
  };
}

export const STORAGE_DOCS: Record<Locale, StorageDocsCopy> = {
  en: {
    home: {
      badge: "Gno-Native Infrastructure · 4-Layer Storage Market",
      title: "Gno Storage Pool & Liquid Storage Market",
      subtitle:
        "On Gno.land, every on-chain record locks GNOT as a storage deposit. AstroLend turns that requirement into a liquid marketplace: GNOT holders earn real aUSD rent via stGNOT, apps lease storage without freezing treasury GNOT, and automated sweepers clean expired data.",
      ctaOpenMarket: "Open Storage Market",
      ctaReadDocs: "Storage Market Docs",
      visualTag: "GnoVM Storage Economy · 100 ugnot / byte",
      visualTitle: "Shared GNOT Storage Vault · Liquid stGNOT · Auto-Cleaning State",
      visualSub: "Funding on-chain app data while keeping GNOT capital liquid and productive",
      visualAlt:
        "Minimalist 3D glass and royal-blue studio render of a shared GNOT storage core supplying hexagonal modular app storage vaults",
      problemLabel: "Why It Matters",
      problemDesc:
        "Data-heavy apps like orderbooks, games, and social feeds freeze huge amounts of GNOT permanently—while expired posts and old orders sit idle forever. Storage Market unlocks that trapped capital with predictable aUSD rent and automatic state cleanup.",
      flowTitle: "How the Storage Market Works in 3 Steps",
      steps: [
        {
          step: "01",
          role: "GNOT Lenders",
          title: "Deposit GNOT & Mint Liquid stGNOT",
          desc: "Supply idle GNOT into the shared storage vault to receive transferable stGNOT shares that earn real aUSD rent from tenant apps—and remain usable as lending collateral.",
        },
        {
          step: "02",
          role: "dApps & DAOs",
          title: "Rent On-Chain Bytes Without Lockups",
          desc: "Applications and ecosystem DAOs lease storage capacity in predictable aUSD fees or capped builder grants instead of locking up their own GNOT treasury.",
        },
        {
          step: "03",
          role: "State Sweepers",
          title: "Prune Expired Data & Reclaim GNOT",
          desc: "Temporary app records carry built-in expiration dates. Once expired, open sweepers clear stale state in rising Dutch auctions, freeing GNOT back to the pool for instant bounties.",
        },
      ],
      kpiLiquidityLabel: "Sponsored Storage Liquidity",
      kpiLiquiditySub: "GNOT backing on-chain bytes",
      kpiAprLabel: "Storage Rent & Collected Fee",
      kpiAprSub: "Paid in aUSD by tenant apps",
      kpiStgnotLabel: "stGNOT NAV & Active Leases",
      kpiStgnotSub: "Liquid yield-bearing GNOT share",
      kpiPrunedLabel: "Reclaimed State & Bounties",
      kpiPrunedSub: "Expired records pruned automatically",
      pillars: [
        {
          badge: "Vault · stGNOT",
          title: "Liquid Storage Staking",
          desc: "Deposit GNOT into the shared storage vault to mint transferable stGNOT shares that accrue real aUSD rent paid by active apps.",
        },
        {
          badge: "Credit · Auto-Repay",
          title: "Self-Repaying stGNOT Loans",
          desc: "Pledge stGNOT as collateral in Core Lending—accumulated storage rent automatically pays down your aUSD debt over time.",
        },
        {
          badge: "TTL · Dutch Auction",
          title: "Expiring State & Sweepers",
          desc: "Apps tag temporary records with expiration timers. Once expired, open sweepers prune stale state to unlock GNOT and earn bounties.",
        },
        {
          badge: "B2B · Paymaster",
          title: "DAO Grants & Revenue Routing",
          desc: "DAOs sponsor builder storage budgets with spending caps and automatically recoup costs from shared application revenue.",
        },
      ],
    },
    docs: {
      tabLabel: "Storage Market",
      heroBadge: "Pure Gno Infrastructure · Upgradeable 4-Layer Suite",
      heroTitle: "Turning Gno.land Storage Deposits into a Liquid, Self-Cleaning Market",
      heroSubtitle:
        "Designed specifically for GnoVM's deterministic byte-storage economics (100 ugnot/byte), the modular v2 suite separates expiring data primitives, GNOT custody, Dutch bounty pricing, Core Lending self-repayment, and B2B sponsorship grants so each component can evolve cleanly.",
      ctaOpenApp: "Launch Storage Market",
      highlights: [
        { label: "Gno Storage Rate", value: "100 ugnot / byte", sub: "Deterministic VM deposit funded by pool GNOT" },
        { label: "Modular Architecture", value: "4 Layers · 8 Realms", sub: "Hot-swappable discovery via storage_registry" },
        { label: "Liquidation / Cleanup", value: "Dutch Auction", sub: "bounty_dutch_v2 scales payout by expired age & bytes" },
        { label: "Lender Receipt", value: "stGNOT (9 dec)", sub: "Liquid share token usable as lending collateral" },
      ],
      problemTitle: "Why Gno.land Needs a Storage Market",
      problemSubtitle: "Capital efficiency bottlenecks on state-rent chains and how the modular v2 suite eliminates them.",
      legacyLabel: "Raw On-Chain Storage",
      solutionLabel: "AstroLend Storage Suite v2",
      comparisons: [
        {
          challenge: "Upfront GNOT Lockup for Data-Heavy Apps",
          legacy: "Orderbooks, games, and social feeds must freeze large amounts of idle GNOT permanently just to store user state.",
          solution: "dApps lease storage capacity from storage_vault_v2 and pay predictable recurring rent in aUSD instead of tying up treasury GNOT.",
        },
        {
          challenge: "Orphaned State & Dead Capital Bloat",
          legacy: "Closed orders, old sessions, and stale posts remain on-chain forever because nobody has an incentive to prune them.",
          solution: "p/astrolend/ttl_v2 tracks items in dual expiration AVL trees so any permissionless keeper calling SweepLease() frees GNOT and collects aUSD rewards.",
        },
        {
          challenge: "Illiquid Validator / Pool Deposits",
          legacy: "Staked GNOT sits idle in single-purpose pools with no way to unlock working liquidity.",
          solution: "stGNOT wraps vault deposits with time-weighted aUSD yield indexing and plugs into Core Lending via adp_stgnot_v2 for self-repaying aUSD credit.",
        },
        {
          challenge: "Ecosystem Grant Misalignment",
          legacy: "DAOs hand out lump-sum tokens upfront with no programmatic clawback or automatic infrastructure cost recovery.",
          solution: "storage_grants_v2 sponsors leases directly under strict per-tenant caps, recouping 100% of spent storage rent from dApp revenue.",
        },
      ],
      archTitle: "Upgradeable 4-Layer Storage Suite Architecture",
      archSubtitle: "Immutable core custody paired with swappable bounty policies, lending adapters, B2B grants, and showcase apps.",
      diagramBadge: "4-Layer v2 Topology",
      layers: [
        {
          tag: "Layer 1 · Core Primitives",
          title: "Expiring State & Shared Interfaces",
          summary: "Stateless packages embedded directly by tenant Gno realms to expose pruneable TTL records safely.",
          bullets: [
            "ttl_v2 manages bounded FIFO/expiry AVL indices and enforces UTF-8 key limits.",
            "storage_if defines cross-realm interfaces for Vault, BountyPolicy, Grants, and Showcase.",
            "Tenant realms implement PruneExpired(cur, maxItems) and bind leases permissionlessly.",
          ],
        },
        {
          tag: "Layer 2 · Custody & Bounties",
          title: "Storage Vault v2 & Dutch Bounty Engine",
          summary: "Holds pooled GNOT liquidity, tracks tenant aUSD escrow buffers, and prices permissionless state pruning.",
          bullets: [
            "storage_vault_v2 mints stGNOT shares, sponsors active leases, and tracks cooldown withdrawals.",
            "Insurance reserve + solvency invariants isolate bad debt if a lease fails liquidation.",
            "bounty_dutch_v2 prices sweeps dynamically from oldest expired item age and reclaimed byte weight.",
          ],
        },
        {
          tag: "Layer 3 · Financialization",
          title: "stGNOT Adapter & B2B Storage Grants",
          summary: "Connects Storage Vault yield to AstroLend Core markets and DAO-backed paymaster sponsorships.",
          bullets: [
            "adp_stgnot_v2 harvests unclaimed aUSD rent to repay borrower Core debt automatically.",
            "Discounted NAV + bad-debt isolation guards Core lenders against storage collateral shocks.",
            "storage_grants_v2 lets DAOs create capped grant programs with automated RouteProtocolRevenue recoupment.",
          ],
        },
        {
          tag: "Layer 4 · Registry & Demos",
          title: "Module Discovery & Multi-Vertical Showcases",
          summary: "On-chain directory and live example applications demonstrating ephemeral storage reclamation.",
          bullets: [
            "storage_registry indexes active Vault, Bounty, Adapter, Grants, and Showcase realm addresses.",
            "ttl_showcase_v2 simulates orderbooks, game sessions, and cached oracle snapshots with auto-TTL.",
            "ttl_demo_v2 provides an AstroBoard ephemeral feed integrated with Dutch sweeper bounties.",
          ],
        },
      ],
      revenueTitle: "Commercial Economics · 4 On-Chain Revenue Streams",
      revenueSubtitle: "Every fee split is enforced deterministically in Gno smart contracts between stGNOT lenders, insurance reserves, keepers, and protocol treasury.",
      rateLabel: "Fee Mechanism",
      allocLabel: "Distribution",
      revenueStreams: [
        {
          name: "1. Lease Origination Fee",
          rate: "0.50% (50 bps) on initial rent deposit",
          allocation: "100% to Protocol Treasury / Vault Reserve",
          desc: "Deterring micro-lease spam at creation while compensating vault accounting overhead upfront.",
        },
        {
          name: "2. Recurring Storage Rent",
          rate: "Utilization-driven APR (aUSD)",
          allocation: "stGNOT Yield (~80%) · Insurance (10%) · Treasury (10%)",
          desc: "Tenants fund an aUSD escrow buffer continuously streamed to GNOT depositors as claimable real yield.",
        },
        {
          name: "3. Dutch Sweeper Bounty Cut",
          rate: "10% protocol cut (sweeperProtoFeeBps)",
          allocation: "90% to Keeper · 10% to Protocol Treasury",
          desc: "Permissionless keepers compete in Dutch auctions once state expires, keeping the protocol net-profitable per prune.",
        },
        {
          name: "4. B2B Grant Platform Fee",
          rate: "5% (500 bps) on sponsored lease funding",
          allocation: "Protocol Treasury + automated DAO revenue recoupment",
          desc: "DAOs and L1 foundations fund builder storage budgets with built-in fee recoupment from app revenue.",
        },
      ],
      guidesTitle: "How Each Participant Uses the Storage Market",
      guidesSubtitle: "Four distinct user roles interact seamlessly across the same on-chain suite.",
      guides: [
        {
          badge: "GNOT Lender",
          title: "Earn aUSD Yield via Liquid stGNOT",
          steps: [
            "Open the Storage page and deposit native GNOT into storage_vault_v2 to receive stGNOT shares.",
            "Watch pending aUSD storage rent accrue in real time as dApps lease pool liquidity.",
            "Claim accumulated aUSD yield directly or pledge stGNOT into Lending Markets to borrow against it.",
          ],
        },
        {
          badge: "Self-Repaying Borrower",
          title: "Borrow aUSD Against stGNOT Automatically",
          steps: [
            "Supply stGNOT collateral to the stGNOT / aUSD market backed by adp_stgnot_v2.",
            "Borrow aUSD up to the isolated 60% LLTV ceiling without unstaking or losing storage rent.",
            "Trigger HarvestAndRepay anytime so earned storage rent repays your principal and interest automatically.",
          ],
        },
        {
          badge: "dApp Builder / DAO",
          title: "Sponsor Realms Without Freezing GNOT",
          steps: [
            "Embed p/astrolend/ttl_v2 in your realm and bind its lease ID on storage_vault_v2.",
            "Fund aUSD rent directly or apply under a DAO program in storage_grants_v2.",
            "Route a small share of app fees via RouteProtocolRevenue to recoup sponsorship automatically.",
          ],
        },
        {
          badge: "Sweeper Keeper",
          title: "Earn Bounties Pruning Expired State",
          steps: [
            "Monitor active leases on Storage -> Sweeper Auctions or query GetLeasesJSON().",
            "Wait until expired items age past threshold so bounty_dutch_v2 raises net aUSD payout above gas.",
            "Execute SweepLease() to free locked GNOT back to lenders and claim net aUSD profit instantly.",
          ],
        },
      ],
      realmsTitle: "Active Storage Market Realms",
      realmsSubtitle: "Verified modular contracts wired for the active network.",
      devGnoTitle: "Gno Realm Integration (`ttl_v2` Expiring State)",
      devGnoDesc: "Minimal Gno pattern for storing temporary state that auto-expires and rewards keepers via storage_vault_v2.",
      devSdkTitle: "TypeScript SDK Storage Market Flow",
      devSdkDesc: "Deposit GNOT for stGNOT, sponsor a lease under a B2B grant, or execute a profitable Dutch sweep.",
    },
  },

  vi: {
    home: {
      badge: "Hạ tầng Thuần Gno · Thị trường Storage 4 Tầng",
      title: "Gno Storage Pool & Thị trường Lưu trữ Thanh khoản",
      subtitle:
        "Trên Gno.land, mọi dữ liệu ghi lên chuỗi đều phải khóa GNOT làm ký quỹ lưu trữ. AstroLend biến nút thắt đó thành một thị trường thanh khoản trọn vẹn: người giữ GNOT đúc stGNOT hưởng lãi thuê aUSD thực, dApp thuê dung lượng không cần chôn vốn, còn dữ liệu hết hạn được dọn tự động.",
      ctaOpenMarket: "Mở Thị trường Storage",
      ctaReadDocs: "Tài liệu Storage",
      visualTag: "Kinh tế Lưu trữ GnoVM · 100 ugnot / byte",
      visualTitle: "Kho GNOT Dùng Chung · stGNOT Thanh khoản · Tự Dọn State Hết hạn",
      visualSub: "Tài trợ dung lượng lưu trữ cho dApp mà vẫn giữ dòng vốn GNOT linh hoạt sinh lời",
      visualAlt:
        "Hình minh họa 3D kính mờ và xanh Astro của lõi thanh khoản GNOT đang cấp dung lượng lưu trữ cho bốn mô-đun ứng dụng",
      problemLabel: "Bài toán Giải quyết",
      problemDesc:
        "Các dApp nhiều dữ liệu như sàn sổ lệnh, game hay mạng xã hội thường phải đóng băng lượng lớn GNOT, trong khi bài đăng hay lệnh cũ hết hạn lại nằm chôn vốn vĩnh viễn. Thị trường Storage giúp mở khóa nguồn vốn đó với phí thuê aUSD dễ dự đoán và cơ chế tự động dọn rác.",
      flowTitle: "Cách Thị trường Storage Vận hành trong 3 Bước",
      steps: [
        {
          step: "01",
          role: "Người giữ GNOT",
          title: "Gửi GNOT & Nhận stGNOT Sinh lãi",
          desc: "Nạp GNOT nhàn rỗi vào kho tài trợ lưu trữ để nhận cổ phần thanh khoản stGNOT, hưởng tiền thuê thực trả bằng aUSD và có thể mang đi thế chấp vay vốn.",
        },
        {
          step: "02",
          role: "dApp & DAO",
          title: "Thuê Dung lượng Không cần Chôn vốn",
          desc: "Ứng dụng hoặc quỹ tài trợ DAO trả phí thuê định kỳ bằng aUSD hoặc dùng gói cấp hạn mức thay vì tự đóng băng ngân khố GNOT.",
        },
        {
          step: "03",
          role: "Keeper Dọn rác",
          title: "Xóa Dữ liệu Hết hạn & Mở khóa GNOT",
          desc: "Dữ liệu tạm được gắn hạn sử dụng sẵn. Khi quá hạn, các bot đấu giá Hà Lan tự động dọn sạch để giải phóng GNOT về pool và nhận thưởng tức thì.",
        },
      ],
      kpiLiquidityLabel: "Thanh khoản Tài trợ Storage",
      kpiLiquiditySub: "GNOT bảo chứng byte dữ liệu on-chain",
      kpiAprLabel: "Lãi thuê & Doanh thu Storage",
      kpiAprSub: "Trả bằng aUSD từ các dApp thuê",
      kpiStgnotLabel: "Giá stGNOT & Hợp đồng Thuê",
      kpiStgnotSub: "Cổ phần lỏng có thể mang đi thế chấp",
      kpiPrunedLabel: "Dữ liệu Đã dọn & Tiền thưởng",
      kpiPrunedSub: "Bản ghi hết hạn được dọn tự động",
      pillars: [
        {
          badge: "Vault · stGNOT",
          title: "Ký quỹ Storage Thanh khoản",
          desc: "Nạp GNOT vào kho lưu trữ dùng chung để nhận stGNOT hưởng lãi thuê thực bằng aUSD từ các ứng dụng trên mạng.",
        },
        {
          badge: "Tín dụng · Tự trả nợ",
          title: "Vay aUSD Tự Trả Nợ từ stGNOT",
          desc: "Dùng stGNOT làm tài sản thế chấp vay aUSD — tiền lãi thuê tích lũy sẽ tự động khấu trừ dần vào dư nợ vay.",
        },
        {
          badge: "TTL · Đấu giá Hà Lan",
          title: "State Tự Hết Hạn & Dọn rác",
          desc: "Ứng dụng gắn sẵn hạn dùng cho dữ liệu tạm. Khi quá hạn, hệ thống mở thưởng đấu giá Hà Lan để keeper dọn rác và mở khóa GNOT.",
        },
        {
          badge: "B2B · Paymaster",
          title: "Tài trợ Grants & Hoàn vốn Doanh thu",
          desc: "DAO cấp hạn mức tài trợ lưu trữ cho đội ngũ phát triển và tự động thu hồi chi phí từ dòng doanh thu của ứng dụng.",
        },
      ],
    },
    docs: {
      tabLabel: "Thị trường Storage",
      heroBadge: "Hạ tầng Thuần Gno · Bộ Mô-đun 4 Tầng Nâng cấp Độc lập",
      heroTitle: "Biến Ký quỹ Lưu trữ Gno.land thành Thị trường Thanh khoản & Tự Làm Sạch",
      heroSubtitle:
        "Được thiết kế riêng cho kinh tế Storage Deposit của GnoVM (100 ugnot/byte), bộ v2 tách bạch gói TTL dữ liệu hết hạn, kho lưu ký GNOT, chính sách đấu giá Hà Lan, adapter vay tự trả nợ và quỹ tài trợ B2B để từng lớp dễ dàng nâng cấp độc lập.",
      ctaOpenApp: "Truy cập Thị trường Storage",
      highlights: [
        { label: "Đơn giá Lưu trữ Gno", value: "100 ugnot / byte", sub: "Ký quỹ VM được tài trợ bởi pool GNOT" },
        { label: "Kiến trúc Mô-đun", value: "4 Tầng · 8 Realms", sub: "Định tuyến linh hoạt qua storage_registry" },
        { label: "Cơ chế Dọn Rác", value: "Đấu giá Hà Lan", sub: "bounty_dutch_v2 tăng thưởng theo tuổi & dung lượng byte" },
        { label: "Token Đại diện", value: "stGNOT (9 số lẻ)", sub: "Cổ phần lỏng dùng làm tài sản thế chấp vay" },
      ],
      problemTitle: "Bài toán Hạ tầng Thực tế trên Gno.land",
      problemSubtitle: "Những điểm nghẽn vốn khi phát triển dApp nặng dữ liệu và giải pháp từ bộ Storage Suite v2.",
      legacyLabel: "Lưu trữ Thô truyền thống",
      solutionLabel: "AstroLend Storage Suite v2",
      comparisons: [
        {
          challenge: "Chôn vốn GNOT trả trước cho dApp nặng dữ liệu",
          legacy: "Sổ lệnh, game on-chain hay mạng xã hội phải đóng băng lượng lớn GNOT nhàn rỗi chỉ để giữ trạng thái người dùng.",
          solution: "dApp thuê dung lượng từ storage_vault_v2 và chỉ trả phí thuê định kỳ bằng aUSD thay vì khóa chết GNOT dự trữ.",
        },
        {
          challenge: "Rác State Hết hạn Đọng Vĩnh viễn",
          legacy: "Lệnh cũ, phiên chơi đã kết thúc hay bài đăng quá hạn nằm mãi trên state vì không có động lực kinh tế để xóa.",
          solution: "p/astrolend/ttl_v2 lập chỉ mục hạn dùng bằng cây AVL kép; keeper gọi SweepLease() giải phóng GNOT và nhận bounty aUSD.",
        },
        {
          challenge: "Tiền Ký quỹ Kém Thanh khoản",
          legacy: "Người giữ GNOT bỏ vào pool tài trợ thì bị kẹt vốn, không thể tận dụng làm tài sản thế chấp ở nơi khác.",
          solution: "stGNOT vừa tích lũy lãi aUSD liên tục vừa cắm thẳng vào Core Lending qua adp_stgnot_v2 để vay tự trả nợ.",
        },
        {
          challenge: "Thiếu Cơ chế Hoàn vốn Tài trợ Hệ sinh thái",
          legacy: "DAO cấp grant một lần rất khó kiểm soát lạm dụng byte hoặc tự động thu hồi chi phí hạ tầng khi dApp có doanh thu.",
          solution: "storage_grants_v2 tài trợ lease theo trần từng tenant và tự động khấu trừ hoàn vốn qua RouteProtocolRevenue.",
        },
      ],
      archTitle: "Kiến trúc 4 Tầng Nâng cấp Độc lập",
      archSubtitle: "Tách lõi lưu ký bất biến khỏi chính sách bounty, adapter tín dụng, quỹ Grants B2B và các dApp trình diễn.",
      diagramBadge: "Sơ đồ 4 Tầng v2",
      layers: [
        {
          tag: "Tầng 1 · Gói Dữ liệu Cốt lõi",
          title: "State Có Hạn Dùng & Chuẩn Giao tiếp",
          summary: "Package không trạng thái được nhúng trực tiếp vào các realm thuê Storage.",
          bullets: [
            "ttl_v2 quản lý cây AVL theo thời điểm hết hạn, giới hạn độ dài khóa UTF-8 an toàn.",
            "storage_if định nghĩa interface liên kết Vault, BountyPolicy, Grants và Showcase.",
            "dApp chỉ cần triển khai PruneExpired(cur, maxItems) để tham gia thị trường dọn state.",
          ],
        },
        {
          tag: "Tầng 2 · Kho Lưu ký & Đấu giá",
          title: "Storage Vault v2 & Chính sách Đấu giá Hà Lan",
          summary: "Nắm giữ GNOT nhàn rỗi, quản lý đệm ký quỹ aUSD của bên thuê và định giá thưởng dọn rác.",
          bullets: [
            "storage_vault_v2 phát hành stGNOT, cấp vốn thuê Storage và áp cooldown chống rút ồ ạt.",
            "Tích hợp quỹ bảo hiểm + bất biến kế toán cô lập nợ xấu nếu bên thuê cạn tiền.",
            "bounty_dutch_v2 tăng dần tiền thưởng theo tuổi mục hết hạn lâu nhất và trọng số byte.",
          ],
        },
        {
          tag: "Tầng 3 · Tài chính hóa & Tài trợ B2B",
          title: "Adapter stGNOT & Hệ thống Storage Grants",
          summary: "Kết nối lợi suất Storage vào Core Lending và mở kênh tài trợ B2B cho DAO.",
          bullets: [
            "adp_stgnot_v2 thu hoạch lãi thuê aUSD chưa nhận để tự động trừ nợ vay trên Core Lending.",
            "Tính giá NAV có chiết khấu an toàn và cô lập rủi ro cho người cho vay aUSD.",
            "storage_grants_v2 cho phép DAO mở gói tài trợ có trần và thu hồi vốn tự động từ phí dApp.",
          ],
        },
        {
          tag: "Tầng 4 · Danh bạ & Ứng dụng Mẫu",
          title: "Storage Registry & Multi-Vertical Showcases",
          summary: "Sổ đăng ký địa chỉ mô-đun đang chạy và các dApp minh họa dữ liệu tự hủy.",
          bullets: [
            "storage_registry lưu cấu hình hoạt động của Vault, Bounty, Adapter, Grants và Showcase.",
            "ttl_showcase_v2 trình diễn sổ lệnh, phiên game và cache oracle tự dọn sau khi hết hạn.",
            "ttl_demo_v2 (AstroBoard) cho phép đăng thông điệp có TTL gắn trực tiếp với bounty đấu giá.",
          ],
        },
      ],
      revenueTitle: "Mô hình Kinh tế · 4 Dòng Doanh thu On-Chain",
      revenueSubtitle: "Mọi tỷ lệ chia doanh thu được thực thi minh bạch bằng hợp đồng Gno giữa người gửi GNOT, quỹ bảo hiểm, keeper và ngân khố.",
      rateLabel: "Cơ chế thu phí",
      allocLabel: "Phân bổ",
      revenueStreams: [
        {
          name: "1. Phí Khởi tạo Lease",
          rate: "0.50% (50 bps) trên tiền ký quỹ thuê ban đầu",
          allocation: "100% về Quỹ Dự trữ Vault / Ngân khố",
          desc: "Ngăn chặn spam tạo hàng loạt hợp đồng thuê nhỏ lẻ và bù đắp chi phí quản trị trạng thái.",
        },
        {
          name: "2. Tiền thuê Storage Định kỳ",
          rate: "Lãi suất biến động theo tỷ lệ sử dụng GNOT",
          allocation: "Lãi stGNOT (~80%) · Quỹ Bảo hiểm (10%) · Ngân khố (10%)",
          desc: "Bên thuê nạp aUSD trả tiền thuê liên tục, tạo dòng lợi suất thực bằng stablecoin cho người nắm giữ stGNOT.",
        },
        {
          name: "3. Phí Giao thức từ Sweeper Bounty",
          rate: "10% trên tiền thưởng (sweeperProtoFeeBps)",
          allocation: "90% thưởng Keeper · 10% Ngân khố",
          desc: "Keeper cạnh tranh dọn state hết hạn trong phiên đấu giá Hà Lan, giúp giao thức luôn có thặng dư mỗi lần dọn.",
        },
        {
          name: "4. Phí Nền tảng Tài trợ B2B",
          rate: "5% (500 bps) trên gói tài trợ Grant",
          allocation: "Ngân khố Giao thức + Hoàn vốn cho DAO tài trợ",
          desc: "Các DAO tài trợ chi phí Storage cho dự án mới kèm cơ chế thu hồi chi phí tự động từ doanh thu thực tế.",
        },
      ],
      guidesTitle: "Hướng dẫn Tham gia theo 4 Vai trò",
      guidesSubtitle: "Quy trình rõ ràng cho người cung cấp GNOT, người vay, nhà phát triển và keeper.",
      guides: [
        {
          badge: "Người gửi GNOT",
          title: "Nhận lãi aUSD thụ động qua stGNOT",
          steps: [
            "Vào trang Storage, nạp GNOT vào storage_vault_v2 để nhận cổ phần stGNOT.",
            "Lãi thuê Storage bằng aUSD tích lũy liên tục theo dung lượng dApp đang sử dụng.",
            "Nhận thẳng lãi aUSD về ví hoặc đem stGNOT sang Thị trường vay làm tài sản thế chấp.",
          ],
        },
        {
          badge: "Người vay Tự trả nợ",
          title: "Thế chấp stGNOT vay aUSD không tốn lãi ròng",
          steps: [
            "Nạp stGNOT vào thị trường stGNOT / aUSD kết nối qua adapter adp_stgnot_v2.",
            "Vay aUSD tới ngưỡng LLTV 60% mà vẫn giữ nguyên quyền hưởng lãi thuê GNOT.",
            "Gọi HarvestAndRepay để hệ thống tự gom lãi aUSD trả thẳng vào khoản nợ đang vay.",
          ],
        },
        {
          badge: "Nhà phát triển / DAO",
          title: "Chạy dApp nặng State không cần khóa GNOT",
          steps: [
            "Nhúng package p/astrolend/ttl_v2 vào realm và đăng ký Lease ID tại storage_vault_v2.",
            "Tự nạp đệm aUSD hoặc đăng ký tài trợ qua chương trình của DAO trên storage_grants_v2.",
            "Chia một phần nhỏ phí giao dịch qua RouteProtocolRevenue để tự động hoàn tiền tài trợ.",
          ],
        },
        {
          badge: "Sweeper Keeper",
          title: "Kiếm thưởng aUSD nhờ dọn Rác State",
          steps: [
            "Theo dõi các lease có mục hết hạn tại mục Đấu giá Sweeper hoặc qua ExportLeasesJSON.",
            "Chờ bounty đấu giá Hà Lan tăng vượt chi phí gas thực thi trên GnoVM.",
            "Gọi SweepLease() để mở khóa GNOT trả về pool và nhận ngay lợi nhuận ròng bằng aUSD.",
          ],
        },
      ],
      realmsTitle: "Danh sách Realm Thị trường Storage đang hoạt động",
      realmsSubtitle: "Các hợp đồng mô-đun v2 được cấu hình cho mạng hiện tại.",
      devGnoTitle: "Tích hợp Gno Realm (`ttl_v2` Dữ liệu Tự Hết Hạn)",
      devGnoDesc: "Mẫu code Gno tối giản để gắn hạn dùng cho dữ liệu tạm và thưởng keeper qua storage_vault_v2.",
      devSdkTitle: "Tương tác Thị trường Storage bằng TypeScript SDK",
      devSdkDesc: "Gửi GNOT nhận stGNOT, tài trợ lease B2B hoặc thực thi SweepLease trong một popup Adena.",
    },
  },

  zh: {
    home: {
      badge: "Gno 原生基础设施 · 四层存储市场",
      title: "Gno 存储资金池与流动性存储市场",
      subtitle:
        "在 Gno.land 上，每次链上写入都要锁定 GNOT 作为存储押金。AstroLend 将这一机制转化为流动性市场：GNOT 持有者获得赚取真实 aUSD 租金的 stGNOT，应用按需租用存储无需冻结金库资产，过期数据则由系统自动回收释放。",
      ctaOpenMarket: "进入存储市场",
      ctaReadDocs: "查看存储文档",
      visualTag: "GnoVM 存储经济 · 100 ugnot / byte",
      visualTitle: "共享 GNOT 存储金库 · 流动性 stGNOT · 自动状态回收",
      visualSub: "为链上应用提供数据存储赞助，同时保持 GNOT 资金的流动性与收益性",
      visualAlt: "白色极简工作室风格 3D 渲染：皇室蓝共享 GNOT 核心为四座六边形模块化应用存储金库输送能量",
      problemLabel: "核心痛点与破局",
      problemDesc:
        "订单簿、链游和社交应用等高频数据项目不得不永久冻结大量 GNOT，而过期订单和旧帖子却长期占用链上空间。存储市场通过可预测的 aUSD 租金与自动状态清理机制彻底释放这部分被锁资金。",
      flowTitle: "三步理解存储市场运作流程",
      steps: [
        {
          step: "01",
          role: "GNOT 持有者",
          title: "存入 GNOT 铸造生息 stGNOT",
          desc: "将闲置 GNOT 存入共享存储资金池，获取可自由流通的 stGNOT 凭证，持续赚取租用方支付的 aUSD 租金并可随时作为借贷抵押品。",
        },
        {
          step: "02",
          role: "dApp 与 DAO",
          title: "免锁仓按需租用链上空间",
          desc: "应用方或生态 DAO 只需支付稳定的 aUSD 租金或申请专项资助额度，无需冻结自有 GNOT 金库即可支撑高并发写入。",
        },
        {
          step: "03",
          role: "清理 Keeper",
          title: "回收过期状态释放 GNOT 押金",
          desc: "临时链上记录自带过期时间。数据到期后，任何清理节点均可通过递增荷兰拍清除冗余状态，释放 GNOT 并赢取即时赏金。",
        },
      ],
      kpiLiquidityLabel: "受赞助存储流动性",
      kpiLiquiditySub: "链上字节背后的 GNOT 押金池",
      kpiAprLabel: "存储租金率与已收费用",
      kpiAprSub: "由租用方 dApp 以 aUSD 支付",
      kpiStgnotLabel: "stGNOT 净值与活跃租约",
      kpiStgnotSub: "可用于借贷抵押的生息份额",
      kpiPrunedLabel: "已清理状态与赏金",
      kpiPrunedSub: "自动清理释放的过期记录与赏金",
      pillars: [
        {
          badge: "金库 · stGNOT",
          title: "流动性质押存储份额",
          desc: "向共享存储金库存入 GNOT 铸造可转让 stGNOT，持续累积应用支付的真实 aUSD 租金收益。",
        },
        {
          badge: "信贷 · 自动还款",
          title: "stGNOT 自动偿还借贷",
          desc: "将 stGNOT 抵押至核心借贷市场借出 aUSD，所赚取的存储租金收益将自动用于抵扣贷款本息。",
        },
        {
          badge: "TTL · 荷兰拍清理",
          title: "过期状态自动回收",
          desc: "应用为临时数据配置有效期索引，到期后开放式清理节点按荷兰拍机制回收 GNOT 并领取赏金。",
        },
        {
          badge: "B2B · 生态赞助",
          title: "DAO 资助与收入回流",
          desc: "DAO 为开发者提供带预算上限的存储资助，并通过应用协议手续费实现自动化成本回收。",
        },
      ],
    },
    docs: {
      tabLabel: "存储市场",
      heroBadge: "纯正 Gno 基建 · 可升级四层存储套件",
      heroTitle: "将 Gno.land 存储押金转化为高流动性、可自清洁的市场",
      heroSubtitle:
        "专为 GnoVM 确定性字节押金机制（100 ugnot/byte）打造。模块化 v2 套件将过期数据结构、GNOT 托管金库、荷兰拍定价策略、核心借贷适配器与 B2B 赞助系统彻底解耦，便于独立平滑升级。",
      ctaOpenApp: "打开存储市场",
      highlights: [
        { label: "Gno 存储费率", value: "100 ugnot / 字节", sub: "由 GNOT 资金池统一代垫链上存储押金" },
        { label: "模块化架构", value: "4 层 · 8 合约", sub: "通过 storage_registry 动态索引升级模块" },
        { label: "过期清理定价", value: "荷兰拍卖", sub: "bounty_dutch_v2 按过期时长与字节权重递增赏金" },
        { label: "流动性凭证", value: "stGNOT (9位精度)", sub: "可在核心借贷市场抵押的生息份额" },
      ],
      problemTitle: "为什么 Gno.land 需要存储市场",
      problemSubtitle: "高频状态链面临的资金占用痛点及 AstroLend Storage Suite v2 的破局方案。",
      legacyLabel: "原生直接存储",
      solutionLabel: "AstroLend 存储套件 v2",
      comparisons: [
        {
          challenge: "数据密集型应用的高额 GNOT 预锁仓",
          legacy: "订单簿、全链游戏与社交协议必须永久冻结大量 GNOT 才能保存用户状态。",
          solution: "dApp 向 storage_vault_v2 租用存储额度，以可预测的 aUSD 周期性租金替代一次性 GNOT 锁仓。",
        },
        {
          challenge: "过期状态垃圾长期堆积",
          legacy: "已完成订单、过期游戏局与陈旧帖子因缺乏清理激励而永久占用链上资金。",
          solution: "p/astrolend/ttl_v2 用双 AVL 树记录到期时间，Keeper 调用 SweepLease() 即可解放 GNOT 并赚取赏金。",
        },
        {
          challenge: "存储押金缺乏二级流动性",
          legacy: "存入赞助池的 GNOT 被动锁定，无法兼顾其他 DeFi 收益场景。",
          solution: "stGNOT 在累积 aUSD 租金的同时，可通过 adp_stgnot_v2 接入 Core Lending 成为自动还款抵押品。",
        },
        {
          challenge: "生态资助缺乏成本回收闭环",
          legacy: "DAO 传统一次性拨款无法精准限制存储浪费或自动回收基建投入。",
          solution: "storage_grants_v2 实行租户限额控制，并通过 RouteProtocolRevenue 自动从应用分成中回收支出。",
        },
      ],
      archTitle: "可独立升级的四层存储架构",
      archSubtitle: "不可变资金托管与可插拔赏金策略、借贷适配器、B2B 资助及示例应用清晰分离。",
      diagramBadge: "四层 v2 拓扑",
      layers: [
        {
          tag: "第 1 层 · 原语与接口",
          title: "过期状态引擎与共享接口",
          summary: "供租用方 Gno 合约直接嵌入的无状态基础设施库。",
          bullets: [
            "ttl_v2 基于 FIFO/过期时间双 AVL 树管理可清理记录并限制 UTF-8 键长度。",
            "storage_if 统一定义 Vault、BountyPolicy、Grants 与 Showcase 跨合约标准接口。",
            "业务合约只需实现 PruneExpired(cur, maxItems) 即可无缝接入清理市场。",
          ],
        },
        {
          tag: "第 2 层 · 托管与赏金",
          title: "Storage Vault v2 与荷兰拍引擎",
          summary: "保管池内 GNOT 流动性、管理租户 aUSD 缓冲金并计算清理赏金。",
          bullets: [
            "storage_vault_v2 发行 stGNOT、匹配租约押金并设置冷静期提取防护。",
            "内置保险储备与链上不变量检查，隔离坏账风险。",
            "bounty_dutch_v2 依据最老过期记录年龄和回收字节数实时抬高清理赏金。",
          ],
        },
        {
          tag: "第 3 层 · 金融化与赞助",
          title: "stGNOT 适配器与 B2B 资助账户",
          summary: "将存储租金流打通至核心借贷与 DAO 生态资助。",
          bullets: [
            "adp_stgnot_v2 支持收割未领取的 aUSD 租金自动偿还借款人核心债务。",
            "采用折价净值评估与坏账隔离，保护核心资金池出借人安全。",
            "storage_grants_v2 支持 DAO 创建带预算上限与自动回款的资助计划。",
          ],
        },
        {
          tag: "第 4 层 · 注册表与示范",
          title: "模块注册中心与多场景展厅",
          summary: "管理已激活模块地址，并展示订单簿/游戏会话/预言机缓存的自动过期回收。",
          bullets: [
            "storage_registry 集中索引 Vault、Bounty、Adapter、Grants 与 Showcase 合约地址。",
            "ttl_showcase_v2 演示多垂直场景的短期数据写入与到期清理。",
            "ttl_demo_v2 提供带防刷费与自动赏金绑定的 AstroBoard 面板。",
          ],
        },
      ],
      revenueTitle: "商业经济模型 · 四大链上收入来源",
      revenueSubtitle: "所有费率与分成均由 Gno 合约自动结算分配至 stGNOT 出借人、保险池、Keeper 与协议国库。",
      rateLabel: "费率机制",
      allocLabel: "分配方案",
      revenueStreams: [
        {
          name: "1. 租约开户费",
          rate: "初始租金存款的 0.50% (50 bps)",
          allocation: "100% 归入协议金库与风险储备",
          desc: "防止恶意创建微额垃圾租约，同时覆盖链上状态管理成本。",
        },
        {
          name: "2. 周期性存储租金",
          rate: "按资金利用率动态调整的 aUSD APR",
          allocation: "stGNOT 收益 (~80%) · 保险储备 (10%) · 国库 (10%)",
          desc: "租用方维持 aUSD 押金缓冲池，持续向 stGNOT 持有者分配真实稳定币收益。",
        },
        {
          name: "3. 荷兰拍清理赏金抽成",
          rate: "赏金总额的 10% (sweeperProtoFeeBps)",
          allocation: "90% 归执行 Keeper · 10% 归协议国库",
          desc: "Keeper 竞相清理过期字节释放 GNOT，保证每次清理对协议而言均为净正收益。",
        },
        {
          name: "4. B2B 资助平台服务费",
          rate: "赞助预算注资额的 5% (500 bps)",
          allocation: "协议国库 + DAO 成本自动回流",
          desc: "为项目方与生态基金提供精细化代付基础设施并按协议收入自动收回资助款。",
        },
      ],
      guidesTitle: "四大角色参与指南",
      guidesSubtitle: "四类市场参与者围绕同一套存储市场各取所需、形成闭环。",
      guides: [
        {
          badge: "GNOT 出借人",
          title: "质押 GNOT 获取 stGNOT 真实租金收益",
          steps: [
            "进入存储市场页面，向 storage_vault_v2 存入原生 GNOT 获取 stGNOT 份额。",
            "随着 dApp 租用存储空间，账户可实时累积可领取的 aUSD 租金分红。",
            "既可随时领取 aUSD，也可将 stGNOT 存入借贷市场作为生息抵押物。",
          ],
        },
        {
          badge: "自动还款借款人",
          title: "抵押 stGNOT 借出 aUSD 实现收益自动抵债",
          steps: [
            "在支持 adp_stgnot_v2 的 stGNOT / aUSD 市场中存入 stGNOT 抵押物。",
            "在 60% LLTV 安全上限内借出 aUSD 流动性，同时不中断存储租金累计。",
            "随时触发 HarvestAndRepay，将未领取的存储收益直接用于偿还借款本息。",
          ],
        },
        {
          badge: "开发者 / DAO",
          title: "无需长期锁仓 GNOT 即可运行重状态应用",
          steps: [
            "在业务合约中嵌入 p/astrolend/ttl_v2 并于 storage_vault_v2 绑定租约。",
            "自主充值 aUSD 租金或申请接入 DAO 的 storage_grants_v2 资助计划。",
            "通过 RouteProtocolRevenue 路由少量业务手续费即可全自动完成赞助回款。",
          ],
        },
        {
          badge: "清理 Keeper",
          title: "清理过期状态赚取 aUSD 赏金",
          steps: [
            "监控存储市场中的清理拍卖面板或调用 ExportLeasesJSON() 追踪过期条目。",
            "等待荷兰拍随过期时长推高单位赏金至覆盖执行 Gas 的盈利区间。",
            "调用 SweepLease() 释放被占用的 GNOT 返回池中，并即时赚取 aUSD 净收益。",
          ],
        },
      ],
      realmsTitle: "已部署存储市场核心合约",
      realmsSubtitle: "当前网络已配置的 v2 模块化存储合约地址。",
      devGnoTitle: "Gno 合约集成 (`ttl_v2` 过期状态库)",
      devGnoDesc: "将临时状态接入 TTL 自动过期索引并与 storage_vault_v2 清理赏金绑定。",
      devSdkTitle: "TypeScript SDK 存储市场开发示例",
      devSdkDesc: "一行构建存入 GNOT 铸造 stGNOT、B2B 资助开租与执行荷兰拍清理的 Adena 交易。",
    },
  },

  tr: {
    home: {
      badge: "Gno-Yerel Altyapı · 4 Katmanlı Depolama Pazarı",
      title: "Gno Storage Pool ve Likit Depolama Pazarı",
      subtitle:
        "Gno.land'de zincir üstü her kayıt GNOT'u depolama teminatı olarak kilitler. AstroLend bu zorunluluğu likit bir pazara dönüştürür: GNOT sahipleri gerçek aUSD kira getirisi biriktiren stGNOT alır, uygulamalar GNOT dondurmadan alan kiralar ve süresi dolan veriler otomatik temizlenir.",
      ctaOpenMarket: "Depolama Pazarını Aç",
      ctaReadDocs: "Depolama Dokümanları",
      visualTag: "GnoVM Depolama Ekonomisi · 100 ugnot / byte",
      visualTitle: "Ortak GNOT Depolama Kasası · Likit stGNOT · Otomatik Temizlik",
      visualSub: "GNOT sermayesini likit ve verimli tutarken zincir üstü uygulama verilerini finanse eder",
      visualAlt:
        "Dört altıgen modüler depolama kasasını besleyen kobalt mavisi ortak GNOT çekirdeğinin minimalist 3D stüdyo görseli",
      problemLabel: "Neden Önemli?",
      problemDesc:
        "Emir defterleri, oyunlar ve sosyal uygulamalar yüksek miktarda GNOT'u kalıcı olarak dondurmak zorunda kalırken süresi dolmuş kayıtlar boşa yer kaplar. Depolama Pazarı, öngörülebilir aUSD kirası ve otomatik veri temizliğiyle bu kilitli sermayeyi serbest bırakır.",
      flowTitle: "Depolama Pazarı 3 Adımda Nasıl Çalışır?",
      steps: [
        {
          step: "01",
          role: "GNOT Sahipleri",
          title: "GNOT Yatırın ve Likit stGNOT Alın",
          desc: "Atıl GNOT varlıklarınızı ortak depolama kasasına yatırarak uygulamalardan gelen aUSD kira gelirini biriktiren ve kredi teminatı olabilen stGNOT payları alın.",
        },
        {
          step: "02",
          role: "dApp'ler ve DAO'lar",
          title: "GNOT Kilitlemeden Alan Kiralayın",
          desc: "Uygulamalar ve ekosistem DAO'ları kendi GNOT hazinelerini dondurmak yerine öngörülebilir aUSD ücretleriyle veya limitli hibelerle depolama kiralar.",
        },
        {
          step: "03",
          role: "Temizlik Keeper'ları",
          title: "Süresi Dolan Veriyi Silin ve Ödül Alın",
          desc: "Geçici kayıtlar son kullanma tarihi taşır. Süre dolduğunda açık artırma temizleyicileri eski veriyi siler, GNOT'u havuza döndürür ve anında ödül kazanır.",
        },
      ],
      kpiLiquidityLabel: "Sponsorlu Depolama Likiditesi",
      kpiLiquiditySub: "Zincir üstü verileri destekleyen GNOT",
      kpiAprLabel: "Depolama Kirası ve Geliri",
      kpiAprSub: "Kiracı uygulamalar tarafından aUSD ile ödenir",
      kpiStgnotLabel: "stGNOT NAV ve Aktif Kiralar",
      kpiStgnotSub: "Kredi teminatı olarak kullanılabilen hisse",
      kpiPrunedLabel: "Temizlenen Veri ve Ödüller",
      kpiPrunedSub: "Otomatik olarak temizlenen süresi dolmuş kayıtlar",
      pillars: [
        {
          badge: "Kasa · stGNOT",
          title: "Likit Depolama Payı",
          desc: "Ortak depolama kasasına GNOT yatırarak aktif dApp kiralarından gerçek aUSD getirisi biriktiren stGNOT alın.",
        },
        {
          badge: "Kredi · Otomatik Ödeme",
          title: "Kendi Kendini Ödeyen Krediler",
          desc: "stGNOT'u kredi teminatı olarak gösterip aUSD borçlanın; biriken kira geliri zamanla borcunuzu otomatik düşer.",
        },
        {
          badge: "TTL · Dutch Açık Artırma",
          title: "Süreli Veri ve Durum Temizliği",
          desc: "Uygulamalar geçici kayıtlara son kullanma süresi ekler; süre dolduğunda temizleyiciler veriyi silip GNOT'u açar ve ödül alır.",
        },
        {
          badge: "B2B · Paymaster",
          title: "DAO Hibeleri ve Gelir Geri Kazanımı",
          desc: "DAO'lar geliştiricilere limitli depolama bütçesi sponsorluğu sağlar ve uygulama gelirinden maliyeti otomatik geri toplar.",
        },
      ],
    },
    docs: {
      tabLabel: "Depolama Pazarı",
      heroBadge: "Saf Gno Altyapısı · 4 Katmanlı Modüler Paket",
      heroTitle: "Gno.land Depolama Teminatlarını Likit ve Kendi Kendini Temizleyen Bir Pazara Dönüştürmek",
      heroSubtitle:
        "GnoVM'in byte başına 100 ugnot depozito ekonomisi için tasarlanan v2 mimarisi; süreli veri yapılarını, GNOT kasasını, Hollanda açık artırma fiyatlamasını, stGNOT kredi adaptörünü ve B2B hibe yönetimini birbirinden ayırarak kolay güncelleme sağlar.",
      ctaOpenApp: "Depolama Pazarını Başlat",
      highlights: [
        { label: "Gno Depolama Ücreti", value: "100 ugnot / byte", sub: "Havuz GNOT likiditesiyle karşılanan VM depozitosu" },
        { label: "Modüler Yapı", value: "4 Katman · 8 Realm", sub: "storage_registry üzerinden yükseltilebilir modüller" },
        { label: "Temizlik Fiyatlaması", value: "Dutch Açık Artırma", sub: "bounty_dutch_v2 gecikme süresi ve byte ağırlığına göre artar" },
        { label: "Havuz Makbuzu", value: "stGNOT (9 ondalık)", sub: "Çekirdek piyasalarda teminat geçerli likit hisse" },
      ],
      problemTitle: "Gno.land Neden Bir Depolama Pazarına İhtiyaç Duyar?",
      problemSubtitle: "Yüksek veri yazan uygulamalardaki sermaye kilitlenme sorunları ve Storage Suite v2 çözümleri.",
      legacyLabel: "Ham Zincir Üstü Depolama",
      solutionLabel: "AstroLend Storage Suite v2",
      comparisons: [
        {
          challenge: "Veri Yoğun Uygulamalarda GNOT Kilitlenmesi",
          legacy: "Emir defterleri, oyunlar ve sosyal uygulamalar sadece veri tutmak için hazinelerindeki büyük GNOT miktarlarını kilitlemek zorundadır.",
          solution: "dApp'ler storage_vault_v2'den kapasite kiralar ve toplu GNOT kilitlemek yerine öngörülebilir aUSD kira öder.",
        },
        {
          challenge: "Süresi Dolmuş Atıl Durum Şişmesi",
          legacy: "Kapanan emirler veya eski oyun oturumları temizlik teşviki olmadığı için sonsuza kadar zincirde kalır.",
          solution: "p/astrolend/ttl_v2 verileri son kullanma ağacıyla izler; SweepLease() çağıran her keeper GNOT açar ve aUSD ödül alır.",
        },
        {
          challenge: "Likit Olmayan Depolama Teminatları",
          legacy: "Havuzda bekleyen GNOT diğer DeFi fırsatlarında teminat olarak değerlendirilemez.",
          solution: "stGNOT bir yandan kira getirisi toplarken diğer yandan adp_stgnot_v2 ile kendi kendini ödeyen kredilere teminat olur.",
        },
        {
          challenge: "Geri Dönüşümsüz Ekosistem Hibeleri",
          legacy: "DAO'ların dağıttığı tek seferlik bütçelerde israfı önleyecek veya altyapı giderini geri alacak mekanizma yoktur.",
          solution: "storage_grants_v2 kiracı bazlı tavan koyar ve RouteProtocolRevenue ile uygulama gelirinden otomatik geri ödeme alır.",
        },
      ],
      archTitle: "Yükseltilebilir 4 Katmanlı Depolama Mimarisi",
      archSubtitle: "Değişmez kasa saklaması; değiştirilebilir ödül politikaları, kredi adaptörü, hibeler ve vitrin uygulamalarından ayrılır.",
      diagramBadge: "4 Katmanlı v2 Topolojisi",
      layers: [
        {
          tag: "Katman 1 · Temel Paketler",
          title: "Süreli Veri Yapıları ve Arayüzler",
          summary: "Kiracı dApp realm'lerinin doğrudan içe aktardığı durumsuz Gno paketleri.",
          bullets: [
            "ttl_v2 çift AVL ağacıyla son kullanma indekslemesi yapar ve UTF-8 anahtar sınırlarını korur.",
            "storage_if; Vault, BountyPolicy, Grants ve Showcase arası standart arayüzleri tanımlar.",
            "Uygulamalar PruneExpired(cur, maxItems) uygulayarak izin gerektirmeyen temizliğe açılır.",
          ],
        },
        {
          tag: "Katman 2 · Saklama ve Ödül Motoru",
          title: "Storage Vault v2 ve Hollanda Açık Artırması",
          summary: "GNOT likiditesini tutar, kiracı aUSD bakiyelerini izler ve temizlik ödüllerini fiyatlar.",
          bullets: [
            "storage_vault_v2 stGNOT basar, kiraları finanse eder ve bekleme süreli çekimleri yönetir.",
            "Sigorta rezervi ve muhasebe değişmezleri kötü borcu çekirdek sistemden yalıtır.",
            "bounty_dutch_v2 en eski kaydın yaşı ve byte hacmine göre dinamik ödül hesaplar.",
          ],
        },
        {
          tag: "Katman 3 · Finansallaştırma ve Hibeler",
          title: "stGNOT Adaptörü ve B2B Depolama Hibeleri",
          summary: "Depolama getirisini AstroLend Core kredilerine ve DAO sponsorluk programlarına bağlar.",
          bullets: [
            "adp_stgnot_v2 birikmiş aUSD kiralarını hasat edip borçlunun Core borcunu otomatik öder.",
            "İskontolu NAV değeri ve kötü borç izolasyonu aUSD likidite sağlayıcılarını korur.",
            "storage_grants_v2 DAO'ların tavanlı hibe açıp uygulama gelirinden geri tahsil etmesini sağlar.",
          ],
        },
        {
          tag: "Katman 4 · Dizin ve Örnekler",
          title: "Modül Dizini ve Çok Dikeyli Vitrin",
          summary: "Aktif kontratları listeler ve emir defteri/oyun/oracle önbellek ömrünü canlı gösterir.",
          bullets: [
            "storage_registry; Vault, Bounty, Adapter, Grants ve Showcase adreslerini indeksler.",
            "ttl_showcase_v2 kısa ömürlü emir, oyun oturumu ve önbellek verilerinin temizliğini kanıtlar.",
            "ttl_demo_v2 (AstroBoard) spam korumalı geçici mesajları Dutch ödülleriyle eşleştirir.",
          ],
        },
      ],
      revenueTitle: "Ticari Model · 4 Zincir Üstü Gelir Akışı",
      revenueSubtitle: "Tüm oranlar stGNOT yatırımcıları, sigorta rezervi, keeper'lar ve hazine arasında akıllı sözleşmeyle paylaştırılır.",
      rateLabel: "Ücret Oranı",
      allocLabel: "Dağılım",
      revenueStreams: [
        {
          name: "1. Kira Başlatma Ücreti",
          rate: "İlk kira depozitosunun %0.50'si (50 bps)",
          allocation: "%100 Protokol Hazinesi / Kasa Rezervi",
          desc: "Mikro spam kira açılışlarını önler ve başlangıç kayıt yükünü karşılar.",
        },
        {
          name: "2. Sürekli Depolama Kirası",
          rate: "Kullanım oranına duyarlı aUSD APR",
          allocation: "stGNOT Getirisi (~%80) · Sigorta (%10) · Hazine (%10)",
          desc: "Kiracıların tuttuğu aUSD bakiyesinden GNOT sağlayıcılarına düzenli sabit coin getirisi aktarılır.",
        },
        {
          name: "3. Dutch Ödül Protokol Payı",
          rate: "Temizlik ödülünün %10'u (sweeperProtoFeeBps)",
          allocation: "%90 Keeper Ödülü · %10 Protokol Hazinesi",
          desc: "Keeper'lar süresi dolan byte'ları temizleyerek GNOT'u geri açar, protokol her işlemde net kâr üretir.",
        },
        {
          name: "4. B2B Hibe Platform Ücreti",
          rate: "Hibe fonlamasının %5'i (500 bps)",
          allocation: "Protokol Hazinesi + DAO için otomatik geri ödeme",
          desc: "DAO'ların geliştirici depolama bütçelerini uygulama gelirinden otomatik geri tahsilatla yönetmesini sağlar.",
        },
      ],
      guidesTitle: "4 Rol İçin Kullanım Rehberi",
      guidesSubtitle: "Yatırımcılar, borçlular, geliştiriciler ve keeper'lar aynı pazarda birbirini tamamlar.",
      guides: [
        {
          badge: "GNOT Sağlayıcı",
          title: "stGNOT ile Gerçek aUSD Kirası Kazanın",
          steps: [
            "Depolama sayfasından storage_vault_v2'ye yerel GNOT yatırarak stGNOT hissesi alın.",
            "dApp'ler kapasite kiraladıkça biriken aUSD kira getirinizi canlı izleyin.",
            "Biriken aUSD'yi talep edin veya stGNOT'u borç alma piyasasında teminat olarak kullanın.",
          ],
        },
        {
          badge: "Kendi Kendini Ödeyen Borçlu",
          title: "stGNOT Karşılığı aUSD Borçlanın",
          steps: [
            "adp_stgnot_v2 ile desteklenen stGNOT / aUSD piyasasına stGNOT teminatı ekleyin.",
            "Kira getirinizi kaybetmeden %60 LLTV sınırına kadar aUSD kredi çekin.",
            "Biriken kiranın borcunuzu otomatik düşmesi için HarvestAndRepay işlemini tetikleyin.",
          ],
        },
        {
          badge: "Geliştirici / DAO",
          title: "GNOT Dondurmadan Veri Yoğun Realm Çalıştırın",
          steps: [
            "Kontratınıza p/astrolend/ttl_v2 paketini ekleyin ve storage_vault_v2 kirasına bağlayın.",
            "aUSD kira tamponu yatırın veya storage_grants_v2 altında bir DAO hibe programına katılın.",
            "RouteProtocolRevenue ile uygulama ücretlerinin küçük bir payını geri ödemeye yönlendirin.",
          ],
        },
        {
          badge: "Temizlik Keeper'ı",
          title: "Süresi Dolmuş Verileri Silip aUSD Kazanın",
          steps: [
            "Depolama -> Temizlik Açık Artırmaları ekranını veya ExportLeasesJSON() çıktısını izleyin.",
            "bounty_dutch_v2 ödülü gaz maliyetini aşana kadar yaşlanan kayıtları takip edin.",
            "SweepLease() ile kilitli GNOT'u havuza döndürün ve net aUSD kârını cüzdanınıza alın.",
          ],
        },
      ],
      realmsTitle: "Aktif Depolama Pazarı Kontratları",
      realmsSubtitle: "Seçili ağ için yapılandırılmış modüler v2 depolama paketleri.",
      devGnoTitle: "Gno Realm Entegrasyonu (`ttl_v2` Süreli Durum)",
      devGnoDesc: "Geçici durum kayıtlarını otomatik son kullanma ağacına bağlayan örnek Gno kalıbı.",
      devSdkTitle: "TypeScript SDK Depolama Pazarı Akışı",
      devSdkDesc: "Tek Adena onayıyla GNOT yatırımı, B2B hibe sponsorluğu ve Dutch temizliği oluşturun.",
    },
  },
};
