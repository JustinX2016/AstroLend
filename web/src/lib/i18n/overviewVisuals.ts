import type { Locale } from "./types";

export interface OverviewSpotlight {
  badge: string;
  title: string;
  desc: string;
  bullets: string[];
  cta: string;
  targetTab: "earn" | "markets" | "risk" | "storage";
  imageAlt: string;
}

export interface OverviewVisualsCopy {
  heroTrustPills: string[];
  heroCaptionTag: string;
  heroCaptionTitle: string;
  heroCaptionSub: string;
  ctaPortfolio: string;
  spotlightsTitle: string;
  spotlightsSubtitle: string;
  spotlights: [OverviewSpotlight, OverviewSpotlight, OverviewSpotlight, OverviewSpotlight];
  bottomCtaTitle: string;
  bottomCtaSubtitle: string;
  bottomCtaPortfolio: string;
  bottomCtaDocs: string;
}

export const OVERVIEW_VISUALS: Record<Locale, OverviewVisualsCopy> = {
  en: {
    heroTrustPills: ["gnoland-1 Mainnet Live", "24h / 0s Timelock", "100% Solvency Verified"],
    heroCaptionTag: "3-Layer Protocol Topology",
    heroCaptionTitle: "Immutable Core · Pluggable Engines · Curated Vaults",
    heroCaptionSub: "Isolated liquidity architecture built natively on Gno.land",
    ctaPortfolio: "Portfolio",
    spotlightsTitle: "Built for Capital Safety & Effortless Execution",
    spotlightsSubtitle:
      "Four modular pillars turn passive stablecoins, isolated credit, perpetual liquidity, and Gno storage deposits into one cohesive market.",
    spotlights: [
      {
        badge: "Automated Yield · alAUSD",
        title: "Astro Prime Vault routes liquidity automatically",
        desc: "Supply aUSD once and let curated risk caps distribute deposits across vetted blue-chip markets. Withdraw anytime from the instant liquidity buffer or underlying pools.",
        bullets: [
          "Single-sided aUSD deposits earn auto-compounding borrower interest.",
          "Every cap increase or fee change waits 24 hours; emergency risk cuts apply in 0 seconds.",
          "Transparent on-chain allocation caps isolate each underlying market.",
        ],
        cta: "Open Prime Vault",
        targetTab: "earn",
        imageAlt: "AstroLend Prime Vault crystal sphere distributing blue liquidity into five market prisms",
      },
      {
        badge: "Pro Execution · 1-Click Router",
        title: "Multiply exposure or unwind debt in a single popup",
        desc: "Combine flash liquidity and fixed-spread internal swaps to open leveraged collateral positions or exit cleanly—either keeping collateral or settling directly to aUSD.",
        bullets: [
          "Supports 1-Click Loop opening and partial or full 1-Click Unwind.",
          "Choose Close to aUSD or Repay & Keep Collateral with adjustable slippage.",
          "Live Swap Desk liquidity and spread checks guard every execution.",
        ],
        cta: "Try 1-Click Strategy",
        targetTab: "markets",
        imageAlt: "AstroLend atomic flash-loop luminous glass ribbon cycle representing one-click leverage and unwind",
      },
      {
        badge: "Defense-in-Depth · PoR Shield",
        title: "Cryptographic prices paired with Proof-of-Reserve circuit breakers",
        desc: "Every borrow and liquidation verifies multi-signer Ed25519 market prices in real time, while bridge reserves and Perp LP valuations protect lenders against external shocks.",
        bullets: [
          "Market-by-market risk isolation stops bad debt from spreading across pairs.",
          "Wrapped assets pause new debt automatically if custodian backing dips below 100%.",
          "Continuous 24/7 solvency monitors verify ledger balance and liquidation readiness.",
        ],
        cta: "Inspect Live Risk & PoR",
        targetTab: "risk",
        imageAlt: "Faceted Astro Blue shield protecting four isolated chamber cubes with verification halo",
      },
      {
        badge: "Storage Economy · Self-Cleaning & stGNOT",
        title: "Expiring state sweepers turn trapped storage bytes into liquid credit",
        desc: "Instead of leaving old on-chain state to freeze GNOT forever, expired app leases open rising Dutch bounty auctions—freeing GNOT back to stGNOT lenders while earned rent auto-repays loans.",
        bullets: [
          "Rising Dutch bounties reward anyone who prunes expired app state and frees GNOT.",
          "Liquid stGNOT shares accrue real aUSD rent and work directly as isolated collateral.",
          "Built-in harvest routing lets storage yield pay down borrower debt automatically.",
        ],
        cta: "Explore Storage Market",
        targetTab: "storage",
        imageAlt: "Minimalist silver and Astro Blue orbital purification ring recycling pale frosted cubes into a central glowing blue crystal prism",
      },
    ],
    bottomCtaTitle: "Inspect live gnoland-1 Mainnet positions or dive into full technical documentation",
    bottomCtaSubtitle:
      "Explore any wallet in Read-Only Watch Mode on Portfolio or review verified realm contracts, economics, and TypeScript SDK guides.",
    bottomCtaPortfolio: "Open Portfolio Watch",
    bottomCtaDocs: "Read Full Docs",
  },

  vi: {
    heroTrustPills: ["Đang chạy Mainnet gnoland-1", "Khóa 24h / 0s", "Minh bạch Thanh toán 100%"],
    heroCaptionTag: "Cấu trúc Mô-đun 3 Tầng",
    heroCaptionTitle: "Lõi Bất biến · Mô-đun Rời · Curated Vaults",
    heroCaptionSub: "Kiến trúc thanh khoản cô lập được xây dựng thuần Gno.land",
    ctaPortfolio: "Danh mục",
    spotlightsTitle: "Thiết kế cho An toàn Vốn & Vận hành Tinh gọn",
    spotlightsSubtitle:
      "Bốn trụ cột mô-đun kết hợp dòng tiền gửi ổn định, tài sản thế chấp cô lập, đòn bẩy một chạm và thị trường Storage thuần Gno.",
    spotlights: [
      {
        badge: "Lợi suất Tự động · alAUSD",
        title: "Astro Prime Vault tự động tối ưu hóa dòng vốn aUSD",
        desc: "Chỉ cần gửi aUSD một lần để phân bổ vào các thị trường uy tín đã kiểm duyệt trần rủi ro. Hỗ trợ rút vốn linh hoạt từ đệm thanh khoản tức thì.",
        bullets: [
          "Gửi một tài sản aUSD duy nhất, lãi suất từ người vay tự động cộng dồn.",
          "Tăng hạn mức phải chờ 24 giờ công khai; cắt giảm rủi ro khẩn cấp thực thi trong 0 giây.",
          "Trần cấp vốn tách bạch giúp kiểm soát chặt chẽ tỷ trọng từng thị trường.",
        ],
        cta: "Mở Prime Vault",
        targetTab: "earn",
        imageAlt: "Hình minh họa Prime Vault với quả cầu pha lê phân bổ dòng thanh khoản xanh Astro vào 5 thị trường",
      },
      {
        badge: "Giao dịch Chuyên nghiệp · 1-Click Router",
        title: "Tăng đòn bẩy hoặc đóng nợ chỉ trong một lần ký ví",
        desc: "Kết hợp thanh khoản vay nhanh và bàn hoán đổi nội khối để mở vị thế khuếch đại hoặc tất toán gọn gàng theo chế độ giữ tài sản hay chốt sang aUSD.",
        bullets: [
          "Hỗ trợ cả mở Vòng lặp 1-Click lẫn Đóng 1-Click từng phần hoặc toàn bộ.",
          "Tùy chọn Đóng sang aUSD hoặc Trả nợ & Giữ Tài sản kèm kiểm soát trượt giá.",
          "Kiểm tra tồn kho Swap Desk và chênh lệch giá trực tiếp trước khi ký.",
        ],
        cta: "Mở Giao dịch 1-Click",
        targetTab: "markets",
        imageAlt: "Dải ánh sáng vòng lặp vô cực xanh Astro thể hiện giao dịch đòn bẩy và đóng vị thế một chạm",
      },
      {
        badge: "Bảo vệ Đa lớp · Cầu chì PoR",
        title: "Xác thực giá đa chữ ký gắn liền Chứng thực Dự trữ",
        desc: "Mọi thao tác vay và thanh lý đều kiểm tra giá thị trường ký Ed25519 ngay tại thời điểm thực thi, kết hợp cầu chì bảo vệ tài sản cầu nối.",
        bullets: [
          "Cô lập sổ cái từng cặp vay giúp rủi ro không bao giờ lan truyền chéo.",
          "Tài sản bridge tự động khóa vay mới nếu tỷ lệ bảo chứng tụt dưới 100%.",
          "Dịch vụ giám sát khả năng thanh toán hoạt động liên tục 24/7 theo từng block.",
        ],
        cta: "Xem Giám sát Rủi ro",
        targetTab: "risk",
        imageAlt: "Chiếc khiên pha lê xanh Astro bảo vệ bốn khoang tài sản cô lập",
      },
      {
        badge: "Kinh tế Lưu trữ · Tự dọn rác & stGNOT",
        title: "Tự động thu hồi state hết hạn để mở khóa vốn và tự trả nợ vay",
        desc: "Thay vì để dữ liệu quá hạn khóa chết GNOT mãi mãi, các gói thuê Storage hết hạn sẽ mở phiên đấu giá thưởng tăng dần để cộng đồng dọn rác, hoàn GNOT về pool và tự động trừ nợ cho người thế chấp stGNOT.",
        bullets: [
          "Cơ chế đấu giá Hà Lan thưởng ngay aUSD cho ai dọn dữ liệu hết hạn giải phóng GNOT.",
          "Cổ phần thanh khoản stGNOT vừa tích lãi thuê aUSD vừa làm tài sản thế chấp vay vốn.",
          "Tiền lãi Storage tự động điều hướng trả dần gốc và lãi vay cho chủ sở hữu stGNOT.",
        ],
        cta: "Mở Thị trường Storage",
        targetTab: "storage",
        imageAlt: "Vòng tinh lọc pha lê bạc và xanh Astro biến các khối băng mờ cũ thành tinh thể xanh rực sáng ở tâm",
      },
    ],
    bottomCtaTitle: "Kiểm tra vị thế thực tế trên gnoland-1 Mainnet hoặc đọc tài liệu đầy đủ",
    bottomCtaSubtitle:
      "Thử chế độ Xem Ví Demo ở mục Danh mục ngay cả khi chưa kết nối ví, hoặc xem chi tiết mô hình kinh tế và SDK lập trình.",
    bottomCtaPortfolio: "Mở Danh mục Xem trước",
    bottomCtaDocs: "Xem Tài liệu Chi tiết",
  },

  zh: {
    heroTrustPills: ["gnoland-1 主网运行中", "24h / 0s 时间锁", "100% 偿付能力验证"],
    heroCaptionTag: "三层协议拓扑结构",
    heroCaptionTitle: "不可变核心 · 可插拔引擎 · 策展收益金库",
    heroCaptionSub: "基于 Gno.land 原生构建的风险隔离流动性底层",
    ctaPortfolio: "我的资产",
    spotlightsTitle: "兼具机构级安全性与极简操作体验",
    spotlightsSubtitle:
      "四大核心模块将稳健生息金库、孤立抵押借贷、一键闪电杠杆与 Gno 原生存储市场融为一体。",
    spotlights: [
      {
        badge: "自动生息 · alAUSD",
        title: "Astro Prime 金库自动配置最优市场流动性",
        desc: "只需一次存入 aUSD，资金即按照严格的风控上限分散进入白名单市场，随时可通过缓冲池灵活赎回。",
        bullets: [
          "单币存入 aUSD，借款利息自动复利累积至 alAUSD 份额价值。",
          "上调风险上限或费率需等待 24 小时公示；降险紧急撤资零延迟执行。",
          "独立市场额度帽从底层隔离单个交易对的波动风险。",
        ],
        cta: "前往 Prime 金库",
        targetTab: "earn",
        imageAlt: "透明水晶金库球体将皇家蓝流动性光线均匀分配至五个对称棱镜节点",
      },
      {
        badge: "进阶交易 · 一键循环路由",
        title: "单次钱包弹窗即可放大敞口或一键平仓",
        desc: "结合原子闪电贷与低点差内部兑换台，一键构建杠杆抵押仓位，或灵活选择退回 aUSD / 保留原生抵押品退出。",
        bullets: [
          "完整支持一键杠杆开仓与 25%–100% 部分或全额去杠杆平仓。",
          "提供「平仓结算为 aUSD」与「还债并保留抵押品」双模式及滑点保护。",
          "实时校验 Swap Desk 库存深度与点差，保障交易确定性。",
        ],
        cta: "体验一键策略",
        targetTab: "markets",
        imageAlt: "精确对称的蓝色玻璃光带循环结构象征一键原子闪电杠杆与平仓",
      },
      {
        badge: "纵深防御 · PoR 储备盾",
        title: "多签价格证明搭配跨链储备自动熔断保护",
        desc: "每次借款与清算均在链上实时核验 Ed25519 多签报价，并结合储备证明与永续 LP 净值机制抵御外部脱锚冲击。",
        bullets: [
          "每个市场独立记账与保险缓冲，杜绝跨市场坏账传染。",
          "当桥接资产托管储备低于 100% 时自动冻结新借款扩张。",
          "7x24 偿付服务持续检验全网账本不变量与储备健康度。",
        ],
        cta: "查看风控监控",
        targetTab: "risk",
        imageAlt: "精密刻面的蓝色水晶护盾守护着四个互相隔离的透明发光立方体",
      },
      {
        badge: "存储经济 · 自动清理与 stGNOT",
        title: "过期状态荷兰拍清理让沉淀押金重获流动信用",
        desc: "不再让过期链上数据永久锁死 GNOT：到期租约会自动开启赏金递增的荷兰拍卖，释放 GNOT 回归存储池，并让 stGNOT 的租金收益自动抵扣借贷债务。",
        bullets: [
          "荷兰拍赏金激励全网节点清理过期状态，实时释放锁定的 GNOT。",
          "流动性凭证 stGNOT 持续累积 aUSD 租金，并可直接作为借贷抵押物。",
          "内置收益收获路径可将存储租金自动划转偿还借款本息。",
        ],
        cta: "探索存储市场",
        targetTab: "storage",
        imageAlt: "银色与皇室蓝玻璃环形净化轨道将淡化冰晶重新凝练为中心发光的蓝色水晶棱镜",
      },
    ],
    bottomCtaTitle: "立即查看 gnoland-1 主网链上实时仓位或查阅完整项目文档",
    bottomCtaSubtitle:
      "可在「我的资产」中免连接钱包体验只读观察模式，或在文档中心了解架构细节、经济模型与 TypeScript SDK。",
    bottomCtaPortfolio: "打开资产观察",
    bottomCtaDocs: "阅读完整文档",
  },

  tr: {
    heroTrustPills: ["gnoland-1 Mainnet Aktif", "24s / 0sn Kilit", "%100 Ödeme Gücü Kanıtlı"],
    heroCaptionTag: "3 Katmanlı Protokol Yapısı",
    heroCaptionTitle: "Değişmez Çekirdek · Tak-Çıkar Motorlar · Küratör Kasaları",
    heroCaptionSub: "Gno.land üzerinde yerel olarak geliştirilen izole likidite mimarisi",
    ctaPortfolio: "Portföy",
    spotlightsTitle: "Sermaye Güvenliği ve Zahmetsiz İşlem İçin Tasarlandı",
    spotlightsSubtitle:
      "Dört modüler sütun; pasif stablecoin getirisini, izole teminat kredilerini, tek tıkla kaldıracı ve Gno depolama pazarını birleştirir.",
    spotlights: [
      {
        badge: "Otomatik Getiri · alAUSD",
        title: "Astro Prime Kasası likiditeyi otomatik yönlendirir",
        desc: "aUSD varlığınızı tek seferde yatırın; küratör tavanları mevduatı onaylı piyasalara dağıtsın. Anlık likidite tamponundan dilediğiniz zaman çekim yapın.",
        bullets: [
          "Tek taraflı aUSD mevduatı borçlu faizini alAUSD değerine otomatik ekler.",
          "Risk tavanı artışları 24 saat bekler; acil risk azaltımları 0 saniyede uygulanır.",
          "Bağımsız piyasa tavanları her alt piyasadaki maruziyeti sınırlar.",
        ],
        cta: "Prime Kasayı Aç",
        targetTab: "earn",
        imageAlt: "Astro Mavisi likidite akışlarını beş piyasa prizmasına dağıtan kristal kasa küresi",
      },
      {
        badge: "Pro İşlem · 1-Tık Yönlendirici",
        title: "Tek onay penceresinde kaldıraç açın veya borcu kapatın",
        desc: "Flash likiditeyi sabit spread takas masasıyla birleştirerek kaldıraçlı pozisyon açın ya da teminatı koruyarak veya aUSD'ye dönerek çıkın.",
        bullets: [
          "Hem 1-Tık Kaldıraç açılışını hem %25–%100 1-Tık Kapatmayı destekler.",
          "aUSD Olarak Kapat veya Borcu Öde & Teminatı Tut modları ve kayma koruması sunar.",
          "Her işlem öncesi canlı Swap Desk likidite ve spread kontrolü yapar.",
        ],
        cta: "1-Tık Stratejiyi Dene",
        targetTab: "markets",
        imageAlt: "Tek tıkla atomik kaldıraç ve kapatmayı temsil eden mavi cam ışık döngüsü",
      },
      {
        badge: "Derin Savunma · PoR Kalkanı",
        title: "İmzalı fiyat kanıtları ve Proof-of-Reserve devre kesicileri",
        desc: "Her borçlanma ve likidasyon Ed25519 çoklu imzalı piyasa fiyatını doğrular; köprü rezervleri ise dış şoklara karşı kalkan oluşturur.",
        bullets: [
          "Piyasa bazlı tam izolasyon batık kredilerin yayılmasını önler.",
          "Köprü karşılığı %100 altına indiğinde yeni borçlanma otomatik durdurulur.",
          "7/24 çalışan ödeme gücü servisleri tüm muhasebe değişmezlerini denetler.",
        ],
        cta: "Risk & PoR İzle",
        targetTab: "risk",
        imageAlt: "Dört izole cam odayı koruyan mavi kristal kalkan illüstrasyonu",
      },
      {
        badge: "Depolama Ekonomisi · Otomatik Temizlik & stGNOT",
        title: "Süreli veri temizliği kilitli depolamayı likit krediye dönüştürür",
        desc: "Eski zincir verilerinin GNOT'u sonsuza dek kilitlemesi yerine, süresi dolan kiralar artan Dutch ödül açık artırmaları açarak GNOT'u serbest bırakır ve kira getirisi borçları otomatik öder.",
        bullets: [
          "Artan Dutch ödülleri süresi dolmuş verileri temizleyip GNOT açan herkesi ödüllendirir.",
          "Likit stGNOT payları gerçek aUSD kirası biriktirir ve doğrudan kredi teminatı olur.",
          "Yerleşik getiri yönlendirmesi depolama kirasını borç ödemesine otomatik aktarır.",
        ],
        cta: "Depolama Pazarını Keşfet",
        targetTab: "storage",
        imageAlt: "Soluk buzlu küpleri merkezdeki parlayan mavi kristal prizmaya dönüştüren gümüş ve Astro Mavisi yörünge halkası",
      },
    ],
    bottomCtaTitle: "Canlı gnoland-1 Mainnet pozisyonlarını inceleyin veya teknik dokümanlara geçin",
    bottomCtaSubtitle:
      "Portföy sekmesinde cüzdan bağlamadan Salt Okunur İzleme Modunu deneyin ya da ekonomi ve SDK rehberini inceleyin.",
    bottomCtaPortfolio: "Portföy İzlemeyi Aç",
    bottomCtaDocs: "Tam Dokümantasyon",
  },
};
