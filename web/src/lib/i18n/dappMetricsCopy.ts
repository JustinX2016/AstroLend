import type { Locale } from "./types";

export interface DappMetricsCopy {
  yourPosition: string;
  earningValue: string;
  estAnnualYield: string;
  estMonthlyYield: string;
  claimableYield: string;
  activeDebt: string;
  annualBorrowCost: string;
  lowestHf: string;
  viewPortfolio: string;
  debtFree: string;
  noPositionInMarket: string;
  yourEarningsCardTitle: string;
  vaultTvlLabel: string;
  borrowMode: string;
  lendMode: string;
  showCurve: string;
  hideCurve: string;
  vaultDetails: string;
  showTransfer: string;
  showCalculator: string;
  showDevCode: string;
  showFeeModel: string;
  showZeroBalances: string;
  hideZeroBalances: string;
  noNonZeroBalances: string;
  storageRowLabel: string;
  myPositionCol: string;
  suppliedShort: string;
  collateralShort: string;
  debtShort: string;
  estEarningsPreview: string;
  projectedTotalYield: string;
  storageEarningsTitle: string;
  stakedValueLabel: string;
  stGnotActiveDebtLabel: string;
  autoRepayReadyLabel: string;
  docsFooterHint: string;
  docsFooterBtn: string;
  perYear: string;
  perMonth: string;
}

export const DAPP_METRICS_COPY: Record<Locale, DappMetricsCopy> = {
  en: {
    yourPosition: "Your Active Position",
    earningValue: "Supplied & Earning",
    estAnnualYield: "Est. Earnings",
    estMonthlyYield: "Monthly Est.",
    claimableYield: "Claimable Yield",
    activeDebt: "Active Debt",
    annualBorrowCost: "Borrow Cost",
    lowestHf: "Min HF",
    viewPortfolio: "Portfolio",
    debtFree: "No active debt",
    noPositionInMarket: "No active supply, collateral, or debt in this market yet.",
    yourEarningsCardTitle: "Your Vault Balance & Est. Yield",
    vaultTvlLabel: "Total Vault Assets",
    borrowMode: "Borrow & Collateral",
    lendMode: "Supply & Earn",
    showCurve: "Show IRM Chart",
    hideCurve: "Hide IRM Chart",
    vaultDetails: "Governance & Fee Rules",
    showTransfer: "Transfer stGNOT Shares",
    showCalculator: "Storage & Yield Estimator",
    showDevCode: "Gno ttl_v2 Integration Code",
    showFeeModel: "Fee Schedule (4 Revenue Streams)",
    showZeroBalances: "Show all",
    hideZeroBalances: "Hide zero balances",
    noNonZeroBalances: "No non-zero asset balances in this wallet.",
    storageRowLabel: "Gno Storage Pool (stGNOT)",
    myPositionCol: "My Position",
    suppliedShort: "Supplied",
    collateralShort: "Coll.",
    debtShort: "Debt",
    estEarningsPreview: "Estimated Supply Earnings",
    projectedTotalYield: "Projected Annual Yield",
    storageEarningsTitle: "Your Storage Earnings & Debt",
    stakedValueLabel: "Staked Storage Value",
    stGnotActiveDebtLabel: "Active stGNOT Debt",
    autoRepayReadyLabel: "Auto-Repay Yield Ready",
    docsFooterHint: "Want full architecture diagrams, fee breakdowns, and integration code?",
    docsFooterBtn: "Open Storage Docs",
    perYear: "/ yr",
    perMonth: "/ mo",
  },
  vi: {
    yourPosition: "Vị thế của Bạn",
    earningValue: "Vốn gửi Sinh lời",
    estAnnualYield: "Ước tính Lãi",
    estMonthlyYield: "Mỗi tháng",
    claimableYield: "Lãi chờ nhận",
    activeDebt: "Tổng Nợ vay",
    annualBorrowCost: "Chi phí vay",
    lowestHf: "HF thấp nhất",
    viewPortfolio: "Danh mục",
    debtFree: "Không có nợ vay",
    noPositionInMarket: "Bạn chưa có vị thế gửi, thế chấp hay vay trong cặp này.",
    yourEarningsCardTitle: "Số dư & Lãi dự kiến của Bạn",
    vaultTvlLabel: "Tổng tài sản Vault",
    borrowMode: "Vay & Thế chấp",
    lendMode: "Gửi tiền Sinh lời",
    showCurve: "Xem Biểu đồ Lãi suất",
    hideCurve: "Ẩn Biểu đồ Lãi suất",
    vaultDetails: "Chi tiết Khóa & Biểu phí",
    showTransfer: "Chuyển cổ phần stGNOT",
    showCalculator: "Công cụ Ước tính Lãi & Dung lượng",
    showDevCode: "Mã tích hợp Gno ttl_v2",
    showFeeModel: "Biểu phí Thương mại (4 dòng)",
    showZeroBalances: "Hiện tất cả",
    hideZeroBalances: "Ẩn ví bằng 0",
    noNonZeroBalances: "Ví này hiện chưa có tài sản khác 0.",
    storageRowLabel: "Gno Storage Pool (stGNOT)",
    myPositionCol: "Vị thế",
    suppliedShort: "Đã gửi",
    collateralShort: "Thế chấp",
    debtShort: "Nợ vay",
    estEarningsPreview: "Ước tính Lãi suất Gửi",
    projectedTotalYield: "Lãi dự kiến mỗi năm",
    storageEarningsTitle: "Thu nhập Storage & Dư nợ stGNOT của Bạn",
    stakedValueLabel: "Giá trị GNOT đang gửi",
    stGnotActiveDebtLabel: "Dư nợ vay stGNOT",
    autoRepayReadyLabel: "Lãi sẵn sàng Tự trừ nợ",
    docsFooterHint: "Cần xem sơ đồ kiến trúc, chi tiết mô hình kinh tế và code mẫu?",
    docsFooterBtn: "Mở Tài liệu Storage",
    perYear: "/ năm",
    perMonth: "/ tháng",
  },
  zh: {
    yourPosition: "您的活跃仓位",
    earningValue: "生息本金",
    estAnnualYield: "预计收益",
    estMonthlyYield: "月均预计",
    claimableYield: "可领取收益",
    activeDebt: "当前借贷债务",
    annualBorrowCost: "借款利息支出",
    lowestHf: "最低健康度",
    viewPortfolio: "资产组合",
    debtFree: "暂无未偿债务",
    noPositionInMarket: "您在此市场暂无存款、抵押或借款仓位。",
    yourEarningsCardTitle: "您的金库余额与预估收益",
    vaultTvlLabel: "金库总资产",
    borrowMode: "抵押与借贷",
    lendMode: "存款赚取收益",
    showCurve: "展开利率曲线图",
    hideCurve: "收起利率曲线图",
    vaultDetails: "锁定期与费率细则",
    showTransfer: "转让 stGNOT 凭证",
    showCalculator: "存储与收益估算器",
    showDevCode: "Gno ttl_v2 集成代码",
    showFeeModel: "商业费率结构 (4项)",
    showZeroBalances: "显示全部",
    hideZeroBalances: "隐藏零余额",
    noNonZeroBalances: "当前钱包暂无非零代币余额。",
    storageRowLabel: "Gno 存储资金池 (stGNOT)",
    myPositionCol: "我的仓位",
    suppliedShort: "已存",
    collateralShort: "抵押",
    debtShort: "债务",
    estEarningsPreview: "预计存款利息收益",
    projectedTotalYield: "年化预计总收益",
    storageEarningsTitle: "您的存储收益与 stGNOT 债务",
    stakedValueLabel: "已质押存储价值",
    stGnotActiveDebtLabel: "stGNOT 活跃债务",
    autoRepayReadyLabel: "待自动还款收益",
    docsFooterHint: "需要查看完整架构图、费用明细与开发者集成示例？",
    docsFooterBtn: "打开存储文档",
    perYear: "/ 年",
    perMonth: "/ 月",
  },
  tr: {
    yourPosition: "Aktif Pozisyonunuz",
    earningValue: "Yatırılan & Getiri",
    estAnnualYield: "Tahmini Getiri",
    estMonthlyYield: "Aylık Tahmini",
    claimableYield: "Talep Edilebilir",
    activeDebt: "Aktif Borç",
    annualBorrowCost: "Borç Maliyeti",
    lowestHf: "Min HF",
    viewPortfolio: "Portföy",
    debtFree: "Aktif borç yok",
    noPositionInMarket: "Bu piyasada henüz aktif arz, teminat veya borcunuz yok.",
    yourEarningsCardTitle: "Kasa Bakiyeniz & Tahmini Getiri",
    vaultTvlLabel: "Toplam Kasa Varlığı",
    borrowMode: "Teminat & Borç",
    lendMode: "Arz & Getiri",
    showCurve: "Faiz Eğrisini Göster",
    hideCurve: "Faiz Eğrisini Gizle",
    vaultDetails: "Kilit & Ücret Kuralları",
    showTransfer: "stGNOT Payı Transfer Et",
    showCalculator: "Depolama & Getiri Hesaplayıcı",
    showDevCode: "Gno ttl_v2 Entegrasyon Kodu",
    showFeeModel: "Ücret Tarifesi (4 Gelir Akışı)",
    showZeroBalances: "Tümünü göster",
    hideZeroBalances: "Sıfırları gizle",
    noNonZeroBalances: "Bu cüzdanda sıfır olmayan bakiye yok.",
    storageRowLabel: "Gno Storage Pool (stGNOT)",
    myPositionCol: "Pozisyonum",
    suppliedShort: "Arz",
    collateralShort: "Teminat",
    debtShort: "Borç",
    estEarningsPreview: "Tahmini Arz Getirisi",
    projectedTotalYield: "Yıllık Tahmini Getiri",
    storageEarningsTitle: "Depolama Getiriniz & stGNOT Borcu",
    stakedValueLabel: "Yatırılan Depolama Değeri",
    stGnotActiveDebtLabel: "Aktif stGNOT Borcu",
    autoRepayReadyLabel: "Otomatik Ödeme Getirisi",
    docsFooterHint: "Tam mimari diyagramları, ücret detayları ve geliştirici rehberi için:",
    docsFooterBtn: "Depolama Dokümanları",
    perYear: "/ yıl",
    perMonth: "/ ay",
  },
};
