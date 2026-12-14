# Kế Hoạch Phát Triển & Mô Hình Kinh Tế Thương Mại: AstroLend

> **Kiến trúc chuẩn:** 3 Tầng Mô-đun (theo [astrolend_technical_spec.md](file:///C:/Users/Hi/.gemini/antigravity/brain/b3026923-3da9-4f3a-a0a4-e03b006917ce/astrolend_technical_spec.md))  
> **Repository đề xuất:** `C:\Users\Hi\AstroLend` (đồng bộ chuẩn `AstroPerpetual` / `AstroUSD`)  
> **Hạ tầng triển khai:** Gno.land `onyx-1` (Testnet) $\to$ `gnoland-1` (Mainnet) & VPS `104.238.176.108`

---

## 1. Mô Hình Kinh Tế Thương Mại & Ma Trận Rủi Ro Thị Trường

### 1.1 Ma trận Thông số Rủi ro từng Thị trường (Pha 1 $\to$ Pha 3)

| Pha | Thị trường (`Coll / Loan`) | LLTV | Dynamic LIF (Tổng phạt) | Reserve Factor (`FeeBps`) | Oracle Feed (`oracle_v2`) | PoR Guard (`por_v2`) | Trần nợ khởi điểm (`BorrowCap`) | Hàng rào chống lây lan |
| :---: | :--- | :---: | :---: | :---: | :--- | :--- | :---: | :--- |
| **Pha 1** | **`wETH / aUSD`** | `82.00%` | `5.71%` | `10%` (`1000`) | `ETH/USD` | `WETH_BRIDGE` | `\$250,000` | Khóa vay ngay nếu `WETH_BRIDGE` tụt dự trữ `<100%` |
| **Pha 1** | **`GNOT / aUSD`** | `75.00%` | `8.11%` | `10%` (`1000`) | `GNOT/USD` | — | `\$150,000` | Bắt buộc Pull Oracle tươi `<= 60s` + Deviation Guard |
| **Pha 1** | **`aUSD / GNOT`** | `75.00%` | `8.11%` | `12%` (`1200`) | `AUSD/USD` (hoặc Fixed+Guard) | `IBCUSDC_BRIDGE` (nếu qua PSM) | `\$100,000` | Cấm dùng `aUSD` thế chấp vay chính `aUSD`; hỗ trợ bán khống `GNOT` |
| **Pha 2** | **`sALP / aUSD`** (Senior Perp LP) | `70.00%` | `9.89%` | `12%` (`1200`) | `sALP NAV` + Haircut `10%` | — | `\$150,000` (hoặc `<=15%` TVL Vault) | Kiểm tra hết cooldown 15 phút của `lp_vault` trước khi thế chấp |
| **Pha 2** | **`ALP / aUSD`** (Junior Perp LP) | `60.00%` | `13.64%` | `15%` (`1500`) | `ALP NAV` + Haircut `15%` | — | `\$75,000` (hoặc `<=10%` TVL Vault) | Hạn chế rủi ro trader thắng đột biến trên Perp |
| **Pha 3** | **`AstroLock LP / aUSD`** | `40.00%` | `15.00%` | `15%` (`1500`) | `GnoSwap TWAP` + `oracle_v2` | — | `\$50,000` | Chỉ duyệt cặp blue-chip (`GNOT/aUSD`); thanh lý chuyển quyền Lock, **không phá khóa** |

### 1.2 Mô hình Doanh thu Thương mại Đa tầng (100% Real Yield)

| Nguồn thu | Tầng phát sinh | Mức phí đề xuất | Cơ chế thu tự động | Phân bổ |
| :--- | :--- | :---: | :--- | :--- |
| **1. Protocol Reserve Cut** | Tầng 1 (`core_v1`) | **`10%–15%`** lãi vay | Mint Supply Shares tự động mỗi lần tích lũy lãi | `70%` Protocol Treasury + `30%` Insurance Reserve của market |
| **2. Liquidation Protocol Split** | Tầng 1 (`core_v1`) | **`20%`** của phần thưởng LIF (`1.1%–3.0%` tài sản thu giữ) | Cộng thẳng vào `InsuranceReserve` của market bị thanh lý | `100%` bù lớp đệm bảo hiểm nợ xấu |
| **3. Flash-Loan Fee** | Tầng 1 (`core_v1`) | **`0.05%`** (5 bps) trên vốn vay nhanh | Thu trực tiếp vào Treasury / Supply Pool trong cùng Tx | `50%` Lenders + `50%` Protocol Treasury |
| **4. Flagship Vault Fees** | Tầng 3 (`vault_v1` — `Astro aUSD Prime`) | **`10%`** Performance Fee + **`0.5%/năm`** Management Fee | Mint `alAUSD` fee shares định kỳ từ lãi ròng | `100%` AstroTeam Treasury |
| **5. B2B White-Label Vaults** | Tầng 3 (Vault Factory cho DAO / Dự án ngoài) | Setup Fee + **`20%` Platform Cut** trên Curator Fee | Cấu hình cứng trong Factory lúc tạo Vault | `80%` External Curator + `20%` AstroTeam |
| **6. Self-Repaying LP Origination** | Tầng 2 (`adp_astrolock`) | **`0.5%`** Origination Fee + **`10%`** trên LP fees thu hộ | Thu khi mở khoản vay / gọi `CollectLPFees` | `100%` AstroTeam Treasury |
| **7. 1-Click Leverage Router** | Tầng 3 (`router_v1`) | **`0.05%–0.10%`** Execution Fee | Trích trên khối lượng giao dịch looping | `100%` AstroTeam Treasury |
| **8. In-House Keeper Liquidation** | Off-chain (`astrolend-keeper`) | **`80%`** phần thưởng LIF (`4.6%–12.0%`) | Bot của AstroTeam tự cạnh tranh thanh lý | Bù 100% chi phí VPS, RPC, Oracle Relayer |

#### Ước tính Kinh tế Đơn vị (Unit Economics Tham khảo)
Giả định tỷ lệ sử dụng vốn trung bình $u = 75\%$, lãi suất vay bình quân $8\%/\text{năm}$ ($\text{Doanh thu lãi gộp} = \text{TVL} \times 75\% \times 8\% = 6\%\text{ TVL}/\text{năm}$), sử dụng Flagship Vault (`10%` Protocol Reserve Cut + `10%` Performance Fee + `0.5%` Management Fee):
- **Tại quy mô `\$1,000,000` TVL:**
  - Lãi trả cho người gửi: `~\$48,600/năm` ($\approx 4.86\%\text{ APY}$ thực).
  - Doanh thu định kỳ AstroTeam (Reserve + Vault Fees, chưa tính Liquidation & Flash-Loan): **`~\$16,400/năm`** (dư chi phí hạ tầng VPS & RPC).
- **Tại quy mô `\$10,000,000` TVL:**
  - Doanh thu định kỳ (Reserve + Vault Fees): **`~\$164,000/năm`**.
  - Cộng ước tính Liquidation Split + Flash-Loan + B2B Curators (`~\$30k–\$60k/năm`): **`~\$195,000–\$225,000/năm`**.
- **Tại quy mô `\$50,000,000` TVL:**
  - Doanh thu tổng hợp hệ thống: **`~\$950,000–\$1,150,000/năm`**, biến `aUSD` + `AstroLend` + `AstroPerp` thành tổ hợp sinh dòng tiền thực hàng đầu trên Gno.land.

### 1.3 Quản trị Quyền hạn (Two-Tier + Timelock Separation)
- **Tầng 1 (`core_v1`):** `Admin` chuyển về Multisig / Timelock 48h (chỉ chỉnh `FeeBps`, `SupplyCap`, `BorrowCap`, whitelist adapter). **`Guardian`** chỉ có 2 quyền phòng thủ: bật `BorrowPaused`/`SupplyPaused` và **không** được phép tắt `Liquidation` hay chạm vào tiền ký quỹ.
- **Tầng 3 (`vault_v1`):** Tách 4 vai trò riêng biệt: `Owner` (nâng cấp/cài đặt Timelock), `Curator` (quản lý danh sách market & `Cap` qua Timelock 24h–72h), `Allocator` (cân bằng vốn qua `Reallocate` giữa các market đã duyệt mà không vượt `Cap`), `Guardian` (hủy pending tx xấu hoặc gọi `EmergencyDeallocate` tức thì).

---

## 2. Cấu Trúc Repository & Hạ Tầng Dùng Chung

### 2.1 Cấu trúc Thư mục `C:\Users\Hi\AstroLend` (Chuẩn hóa theo `AstroUSD` & `AstroPerpetual`)

```text
AstroLend/
├── gno/
│   ├── gnowork.toml
│   ├── p/astrolend/
│   │   ├── fp/                   # U128/I128, MulDivUp/Down, WExp (Cody-Waite + Taylor)
│   │   ├── types/                # MarketID SHA256, MarketParams, MarketState, Errors
│   │   ├── interfaces/           # AssetAdapter, IRM, PriceOracle, FlashLoanReceiver
│   │   └── math/                 # VirtualShares, AdaptiveIRM pure math, Dynamic LIF, HF
│   ├── r/astrolend/
│   │   ├── oracle_adapter/       # Nối astrooracle/oracle_v2 + por_v2 Circuit Breaker
│   │   ├── irm_adaptive/         # Stateful Adaptive Curve IRM (rateAtTarget per MarketID)
│   │   ├── adp_ugnot/            # Native coin custody adapter (ugnot)
│   │   ├── adp_grc20/            # Fungible GRC-20 adapter (aUSD, wETH, ibcUSDC)
│   │   ├── core_v1/              # Immutable Core (Market, Supply/Borrow, Liquidate, FlashLoan)
│   │   ├── registry/             # Version registry, LLTV/IRM/Oracle whitelist
│   │   ├── vault_v1/             # Curated Vault (alAUSD shares, Timelock, Dual Fee) [Pha 2]
│   │   ├── adp_perp_lp/          # AstroPerpetual sALP / ALP Collateral Adapter [Pha 2]
│   │   ├── adp_astrolock/        # AstroLock LP Lock NFT Self-Repaying Adapter [Pha 3]
│   │   └── router_v1/            # 1-Click Leverage / Looping Router [Pha 3]
│   ├── p/astrooracle/            # Sync từ ../AstroOracle (types_v2, verifier_v2, ringbuf_v2)
│   └── r/astrooracle/            # Mirror cho local gno test
├── offchain/                     # Pure Go stdlib (CGO_ENABLED=0, zero third-party deps)
│   ├── cmd/
│   │   ├── astrolend-indexer/    # REST API + Gno event/block sync
│   │   ├── astrolend-keeper/     # AccrueInterest + Auto-Liquidate với AstroOracle fresh obs
│   │   └── astrolend-solvency/   # Stateless invariant + Escrow + PoR digest monitor
│   └── pkg/{gno, oracle, store, mathfuzz, indexer, keeper, solvency}
├── sdk/ts/                       # Zero-dependency TypeScript SDK + Adena 1-popup manifest builders
├── web/                          # React 19 + Vite + Adena Wallet (White & Astro Blue UI, đa ngôn ngữ EN/VI/ZH/TR)
├── scripts/
│   ├── sync-astrooracle.ps1      # Đồng bộ AstroOracle v2 + por_v2 mirrors
│   ├── deploy-onyx.ps1           # Stage DAG Levels 1–4, test, deploy & -Bootstrap lên onyx-1
│   └── build-vps.ps1             # Cross-compile static linux/amd64 binaries
└── docs/
    ├── ARCHITECTURE.md
    ├── RISK_AND_ECONOMICS.md
    └── SECURITY_CHECKLIST.md
```

### 2.2 Hạ tầng Dùng chung trên VPS `104.238.176.108`

Tận dụng máy chủ hiện có để chi phí hạ tầng tăng thêm gần như **0 USD**:

| Dịch vụ | Port nội bộ VPS | Nguồn dữ liệu / Kết nối | Trạng thái |
| :--- | :---: | :--- | :--- |
| `astrooracle-api` (hiện có) | `:8791` | Pull-API `http://127.0.0.1:8791/api/pull` | Đang chạy |
| `ausd-keeper / indexer / solvency` (hiện có) | `:8191–:8193` | `ausd_v3` trên `onyx-1` | Đang chạy |
| **`astrolend-keeper`** (mới) | **`:8194`** | Dùng lại RPC + `127.0.0.1:8791/api/pull` | Pha 1 |
| **`astrolend-indexer`** (mới) | **`:8195`** | Phục vụ Web dApp tại `lend.astroteam.site` | Pha 1 |
| **`astrolend-solvency`** (mới) | **`:8196`** | Giám sát 7 invariants + `por_v2` health | Pha 1 |

---

## 3. Lộ Trình Phát Triển 3 Pha & 10 Milestones Chi Tiết

```mermaid
flowchart LR
    subgraph P1["PHA 1: MVP Core & Onyx Live (Tuần 1–3)"]
        M1["M1: p/astrolend Math & 128-bit Fuzz"] --> M2["M2: core_v1 + IRM + Oracle/PoR + Registry"]
        M2 --> M3["M3: Off-chain Go Indexer/Keeper/Solvency"]
        M3 --> M4["M4: TS SDK + Web dApp + Deploy onyx-1 + VPS"]
    end

    subgraph P2["PHA 2: Curated Vaults & Perp Synergy (Tuần 4–5)"]
        M5["M5: vault_v1 (Timelock + Dual Fee) & Astro aUSD Prime"] --> M6["M6: FlashLoan + adp_perp_lp (sALP / ALP)"]
        M6 --> M7["M7: Chaos/Depeg Stress Test & Security Audit"]
    end

    subgraph P3["PHA 3: B2B & Hệ sinh thái Mainnet (Tuần 6–8)"]
        M8["M8: adp_astrolock + Self-Repaying Fee Sweep"] --> M9["M9: B2B Vault Factory & Curator Portal"]
        M9 --> M10["M10: 1-Click Leverage Router & gnoland-1 Mainnet"]
    end

    P1 --> P2 --> P3
```

### Pha 1 — MVP Core + 3 Thị trường chuẩn trên `onyx-1` (3 tuần)
- **M1 — Pure Math & Interfaces (`p/astrolend/*`):**
  - Hoàn thiện `fp` (`U128`/`I128`, `MulDivUp`/`Down`, `WExp` Cody–Waite + Taylor 12 bậc), `types`, `interfaces`, `math` (Virtual Shares, Adaptive IRM, Dynamic LIF, Health Factor).
  - Bắt buộc qua `gno test` 100% và `go test -fuzz` đối chiếu parity `Gno vs Go` ($\ge 1\,000\,000$ lượt mỗi fuzzer, sai số `<= 1 wei`).
- **M2 — Core & Level-2 Realms (`r/astrolend/*`):**
  - Viết `oracle_adapter` (kế thừa GNO-C4/L6/M8b + `por_v2`), `irm_adaptive`, `adp_ugnot`, `adp_grc20`, `core_v1`, `registry`.
  - Viết bộ `filetest` cho toàn bộ vòng đời: `Supply`, `Borrow`, `Repay`, `Withdraw`, `Liquidate` (partial + full + 2-step bad debt), `PoR Auto-Pause`, `Oracle Safe Mode`, `CheckInvariants()`.
- **M3 — Off-chain Go Stack (`offchain/`):**
  - Nhân bản cấu trúc pure stdlib Go từ `AstroUSD` cho `astrolend-indexer`, `astrolend-keeper` (dry-run flag mặc định, batch `AccrueInterest` & `Liquidate`), `astrolend-solvency` (`/solvency` báo toàn bộ invariant & PoR).
- **M4 — TypeScript SDK, Web dApp & Deploy Onyx + VPS:**
  - Xây dựng `@astrolend/sdk` (Adena 1-popup manifest builders, `GAS_PRESETS` chuẩn `120M–140M` cho `Borrow`/`Liquidate`) và Web UI (trắng & xanh Astro, hỗ trợ **EN / VI / ZH / TR**, 2 chế độ **Simple Earn** và **Pro Markets**).
  - Deploy lên `onyx-1` bằng `scripts/deploy-onyx.ps1`, nạp dữ liệu mẫu 3 market (`wETH/aUSD`, `GNOT/aUSD`, `aUSD/GNOT`), đẩy GitHub và cập nhật VPS tại `lend.astroteam.site`.

### Pha 2 — Curated Vaults, Thương mại hóa & Tích hợp `AstroPerpetual` (2 tuần)
- **M5 — `vault_v1` & Ra mắt `Astro aUSD Prime Vault`:**
  - Triển khai token share `alAUSD`, `WithdrawQueue` tối đa 5 market (rút 1-hop tối ưu gas), `SubmitCap`/`AcceptCap` Timelock 24h–72h, `EmergencyDeallocate` 0s, và cơ chế thu phí kép (Management + Performance Fee trên lãi ròng).
- **M6 — `FlashLoan` & Thế chấp `sALP / ALP` (`adp_perp_lp`):**
  - Mở khóa `FlashLoan` trong `core_v1` (có `reentrancyGuard` + kiểm tra số dư nguyên tử).
  - Viết `adp_perp_lp` đọc `SeniorLastDepositTime` & `TrancheEquitiesUSD` từ `AstroPerpetual/lp_vault`, mở 2 thị trường cô lập có trần chặt **`sALP / aUSD`** và **`ALP / aUSD`**.
- **M7 — Kiểm thử Căng thẳng & Audit Pha 2:**
  - Mô phỏng kịch bản: trader thắng lớn làm tụt NAV `ALP`, cầu `WETH_BRIDGE` tụt tỷ lệ bảo chứng `< 100%`, sử dụng vốn chạm `100%`, và nâng cấp thử nghiệm `core_v1` $\to$ `core_v2` qua Vault `Reallocate` không gián đoạn.

### Pha 3 — Mở rộng B2B, `AstroLock` Self-Repaying Credit & Mainnet (2–3 tuần)
- **M8 — `adp_astrolock` (Vay `aUSD` từ LP NFT đang khóa trên `AstroLock`):**
  - Chuyển quyền sở hữu Lock làm tài sản bảo đảm (`TransferLockOwnership`), tự động trỏ `SetFeeRecipient` để Keeper thu phí swap GnoSwap trả bớt nợ (`Self-Repaying Loan`).
- **M9 — B2B Vault Factory & Curator Portal:**
  - Triển khai `vault_factory_v1` cho phép DAO/Quỹ bên thứ 3 mở Vault riêng với doanh thu chia sẻ `80/20` on-chain và dashboard quản lý Cap / Timelock.
- **M10 — 1-Click Leverage Router & Sẵn sàng `gnoland-1` Mainnet:**
  - Tích hợp GnoSwap router cho phép Loop đòn bẩy `GNOT`/`wETH`/`sALP` chỉ trong 1 popup Adena, kèm Multisig/Timelock chuyển giao `Admin` trước khi deploy mainnet.

---

## 4. Chiến Lược Kiểm Thử, Fuzzing & Cổng Kiểm Duyệt Go-Live (Security Gates)

Trước khi chuyển sang Pha tiếp theo hoặc lên Mainnet, mọi bản build **bắt buộc vượt qua 100% các cổng sau**:

### 4.1 Cổng Kiểm thử Toán học & Smart Contract
- **Gno Unit & Filetests (`gno test -v ./p/astrolend/... ./r/astrolend/...`):** Phủ `100%` các nhánh lỗi (tràn số, chia cho 0, bụi vị thế, làm tròn sai hướng, reentrancy, unauthorized cross-realm caller).
- **Go Math Parity Fuzzers (`go test -fuzz=... ./pkg/mathfuzz`):**
  - `FuzzWExpAccuracy`: So sánh `WExp(x)` thuần nguyên với `math.Exp` IEEE-754 trên hàng triệu mẫu ngẫu nhiên ($x \in [-40\text{ WAD}, +100\text{ WAD}]$), sai số tương đối phải `< 1e-13`.
  - `FuzzAdaptiveIRMConservation`: Kiểm tra `r_target` luôn bị kẹp trong `[r_min, r_max]` và lãi tích lũy đơn điệu theo $\Delta t$ & $u$.
  - `FuzzVirtualSharesInflation`: Khẳng định kẻ gửi đầu tiên không thể tạo lãi suất ảo > 1 wei gây lỗ cho người gửi thứ hai.
  - `FuzzLiquidationLIFAndBadDebt`: Khẳng định sau thanh lý toàn bộ, `InsuranceReserve` luôn được trừ trước khi xã hội hóa và tổng nợ toàn market khớp `TotalBorrowAssets`.

### 4.2 Cổng Kiểm thử GnoVM Gas, PoR & Vận hành Thực tế trên `onyx-1`
- **Gas Benchmark trên `onyx-1`:** Mọi hàm cốt lõi (`Supply`, `Withdraw`, `Borrow`, `Liquidate`, Vault `Deposit`/`Withdraw`) phải chạy dư giả dưới trần gas block (`<= 120M gas`), không dính lỗi OOG như bài học `ausd_v3`.
- **Diễn tập PoR Circuit Breaker:** Giả lập `WETH_BRIDGE` giảm tỷ lệ bảo chứng xuống `99.5%` $\implies$ `core_v1.Borrow` trên `wETH/aUSD` phải revert ngay lập tức, trong khi `Repay`, `Liquidate`, và toàn bộ thị trường `GNOT/aUSD` vẫn hoạt động bình thường `100%`.
- **Solvency Check liên tục:** `astrolend-solvency /solvency` phải báo `"healthy": true` và `"invariants.all_ok": true` liên tục trước khi công bố rộng rãi.
