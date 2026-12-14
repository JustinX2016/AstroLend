# Bản Đặc Tả Kỹ Thuật Chi Tiết: AstroLend (`Gno.land`)

> **Kiến trúc:** 3 Tầng Mô-đun (Immutable Core + Pluggable Adapters & Registry + Curated Vaults)  
> **Mạng mục tiêu:** Gno.land (`Gno 0.9` — Testnet `onyx-1` / Mainnet `gnoland-1`)  
> **Hệ sinh thái tích hợp:** `AstroOracle (oracle_v2 + por_v2)` · `AstroUSD (aUSD)` · `AstroPerpetual (sALP / ALP)` · `AstroLock` · `GnoSwap`  
> **Phiên bản tài liệu:** `v1.0-spec` (2026-12-14)

---

## 1. Tổng quan & Mục tiêu Thiết kế (Executive Summary)

**AstroLend** là giao thức thị trường tiền tệ cô lập (Isolated Money Market) và kho quản trị thanh khoản mô-đun (Curated Vaults) xây dựng thuần bằng ngôn ngữ **Gno** (`Gno 0.9`) cho **Gno.land**. AstroLend đóng vai trò **bộ điều phối vốn trung tâm (Capital Router)** kết nối trực tiếp toàn bộ hạ tầng hiện có của **AstroTeam**:

| Mảnh ghép AstroTeam | Realm / Địa chỉ live trên `onyx-1` (namespace `g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x`) | Vai trò trong AstroLend |
| :--- | :--- | :--- |
| **AstroOracle (`oracle_v2`)** | `.../astrooracle/oracle_v2` | Nguồn giá Ed25519 Pull + Push (`VerifyAndUpdateIfNewer`, `Decimals == 8`), chống stale oracle & free-option khi thanh lý. |
| **AstroOracle PoR (`por_v2`)** | `.../astrooracle/por_v2` | Kiểm tra bảo chứng tài sản bridge (`AssertMintAllowed(reserveID, 0)` cho `WETH_BRIDGE`, `IBCUSDC_BRIDGE`), tự động khóa vay mới nếu bridge mất bảo chứng. |
| **AstroUSD (`ausd_v3`)** | `.../ausd_v3/ausd` (`g1npghw4axhrea26k3m4k93g832lfv5yl67rcdcw`) | Tài sản cho vay chuẩn (loan asset 6 decimals) cho các thị trường `GNOT/aUSD`, `wETH/aUSD`, `sALP/aUSD`, `ALP/aUSD` và làm tài sản thế chấp vay `GNOT`. |
| **AstroPerpetual (`lp_vault`)** | `.../astroperp/lp_vault` (`sALP` Senior & `ALP` Junior) | Tài sản thế chấp sinh lời thực (Yield-Bearing Collateral) trong thị trường cô lập ở Pha 2 (kèm adapter kiểm tra cooldown rút/chuyển 15 phút & định giá `TrancheEquitiesUSD`). |
| **AstroLock (`locker`)** | `.../astrolock/locker` | Thế chấp quyền sở hữu vị thế LP blue-chip đang khóa (`TransferLockOwnership`) & tự động thu phí swap GnoSwap để trả nợ (`SetFeeRecipient` / `CollectLPFees`) ở Pha 3 mà không phá khóa. |

### 5 Nguyên tắc Kiến trúc GnoVM Cốt lõi
1. **Không dùng EVM Proxy / `delegatecall`:** Tránh hoàn toàn lỗi xung đột slot lưu trữ (storage collision). Thay vào đó, tách **Tầng 0 Pure (`/p/`) bất biến** + **Tầng 1 Core bất biến (`r/astrolend/core_v1`)** + **Tầng 2 Pluggable Adapters + `registry`** + **Tầng 3 Curated Vaults (`vault_v1`)**.
2. **Nâng cấp không đứt gãy cho người dùng cuối:** Thuật toán lãi suất (`irm`), Oracle (`oracle_adapter`) và loại tài sản thế chấp mới (`coll_adapter`) được gắn cắm nóng theo từng `MarketID` hoặc đăng ký qua `registry`. Khi nâng cấp từ `core_v1` lên `core_v2`, Curated Vault (sau thời gian Timelock công khai) tự động điều chuyển thanh khoản nhàn rỗi qua `Reallocate()` — người gửi tiền giữ nguyên token `alAUSD` mà không cần rút/nạp thủ công.
3. **Toán học Số nguyên 128-bit Thuần Go (Zero Floating Point):** Kế thừa `gno.land/p/astrooracle/types_v2` (`U128`/`I128`, `math/bits`) với `192-bit` phép nhân chia trung gian (`MulDivDown` / `MulDivUp`). Mọi phép tính làm tròn luôn **có lợi cho giao thức**.
4. **Phòng thủ GnoVM Gas & Storage Deposit:** Giới hạn cứng `MAX_MARKETS_PER_VAULT = 5`, chỉ xác thực chữ ký Ed25519 của `oracle_v2` **1 lần duy nhất** mỗi giao dịch (`VerifyAndUpdateIfNewer`), và thực hiện **Active Delete** (`delete(tree, key)`) khi vị thế về 0 để hoàn trả Storage Deposit.
5. **An toàn cô lập tuyệt đối (Strict Contagion Firewall):** Mọi thị trường cô lập sổ sách nợ, LLTV, lãi suất và trần nợ; **tuyệt đối không** dùng Stability Pool của `aUSD` để bù nợ xấu cho AstroLend.

---

## 2. Kiến trúc 3 Tầng & Sơ đồ Realm / Package DAG

### 2.1 Kiến trúc Tổng thể 4 Tầng (Bao gồm Pure Packages Tầng 0)

```mermaid
flowchart TD
    User["User / Borrower / Lender / DAO (Adena Wallet)"]
    Curator["Risk Curator / Allocator / Keeper Bot"]

    subgraph L3["TẦNG 3: CURATED VAULTS & ROUTER (Zero-Migration UX)"]
        Vault["r/astrolend/vault_v1 (Astro aUSD Prime Vault + Timelock + Dual Fee)"]
        Router["r/astrolend/router_v1 (1-Click Loop / Flash-Leverage / Batch Call)"]
    end

    subgraph L2["TẦNG 2: PLUGGABLE ADAPTERS & REGISTRY (Nâng cấp độc lập)"]
        Reg["r/astrolend/registry (Active Realms, LLTV Whitelist, Verified Markets)"]
        IRM["r/astrolend/irm_adaptive (Adaptive Curve IRM v1 / v2)"]
        Ora["r/astrolend/oracle_adapter (oracle_v2 + por_v2 Circuit Breaker)"]
        AdpCoin["r/astrolend/adp_ugnot & adp_grc20 (ugnot, aUSD, wETH, ibcUSDC)"]
        AdpEco["r/astrolend/adp_perp_lp & adp_astrolock (Pha 2 & Pha 3)"]
    end

    subgraph L1["TẦNG 1: IMMUTABLE CORE (Audit 1 lần, cố định vĩnh viễn)"]
        Core["r/astrolend/core_v1 (~700 LOC: Isolated Markets, Liquidations, FlashLoan, Invariants)"]
    end

    subgraph L0["TẦNG 0: PURE PACKAGES (Bất biến 100%, p/astrolend/*)"]
        PFp["p/astrolend/fp (U128/I128, MulDivUp/Down, WExp)"]
        PMath["p/astrolend/math (Virtual Shares, Adaptive IRM, Dynamic LIF, HF)"]
        PIface["p/astrolend/interfaces (IRM, PriceOracle, AssetAdapter, FlashLoanReceiver)"]
        PTypes["p/astrolend/types (MarketID SHA256, MarketParams, MarketState, Errors)"]
    end

    subgraph EXT["HẠ TẦNG ASTROTEAM & GNO.LAND"]
        AO["astrooracle/oracle_v2 & por_v2"]
        AUSD["ausd_v3/ausd (grc20reg)"]
        APerp["astroperp/lp_vault (sALP / ALP)"]
        ALock["astrolock/locker (LP Lock NFT)"]
    end

    User --> Vault
    User --> Router
    User --> Core
    Curator --> Vault
    Router --> Core
    Vault -->|"Withdraw Queue & Supply"| Core
    Core -->|"BorrowRate()"| IRM
    Core -->|"GetPriceUSD8() & AssertBridgeHealthy()"| Ora
    Core -->|"TransferIn / TransferOut"| AdpCoin
    Core -->|"TransferIn / TransferOut"| AdpEco
    Reg -.->|"Index & UI Metadata"| Vault
    Core --> L0
    Vault --> L0
    L2 --> L0
    Ora --> AO
    AdpCoin --> AUSD
    AdpEco --> APerp
    AdpEco --> ALock
```

### 2.2 Biểu đồ Phụ thuộc Deploy (Acyclic DAG — Levels 1–4)

```mermaid
flowchart LR
    subgraph LV1["Level 1: Pure Libraries (p/)"]
        P_TYPES["p/astrolend/types"]
        P_FP["p/astrolend/fp"]
        P_MATH["p/astrolend/math"]
        P_IFACE["p/astrolend/interfaces"]
    end

    subgraph LV2["Level 2: Leaf Adapters & Core Logic"]
        R_ORA["r/astrolend/oracle_adapter"]
        R_IRM["r/astrolend/irm_adaptive"]
        R_ADP_G["r/astrolend/adp_ugnot"]
        R_ADP_T["r/astrolend/adp_grc20"]
    end

    subgraph LV3["Level 3: Core Settlement & Registry"]
        R_CORE["r/astrolend/core_v1"]
        R_REG["r/astrolend/registry"]
    end

    subgraph LV4["Level 4: Vaults, Ecosystem Adapters & Router"]
        R_VAULT["r/astrolend/vault_v1"]
        R_ROUTER["r/astrolend/router_v1"]
        R_ADP_PERP["r/astrolend/adp_perp_lp"]
        R_ADP_LOCK["r/astrolend/adp_astrolock"]
    end

    P_TYPES --> P_MATH
    P_FP --> P_MATH
    P_TYPES --> P_IFACE
    P_IFACE --> R_IRM
    P_IFACE --> R_ORA
    P_IFACE --> R_ADP_G
    P_IFACE --> R_ADP_T
    P_MATH --> R_IRM
    P_MATH --> R_CORE
    P_IFACE --> R_CORE
    R_ORA --> R_CORE
    R_IRM --> R_CORE
    R_CORE --> R_REG
    R_CORE --> R_VAULT
    R_CORE --> R_ROUTER
    R_CORE --> R_ADP_PERP
    R_CORE --> R_ADP_LOCK
```

> **Lưu ý chống phụ thuộc vòng (No Circular Imports):** `core_v1` KHÔNG import cứng `adp_perp_lp`, `adp_astrolock` hay `vault_v1`. Thay vào đó, `core_v1` lưu danh sách các adapter đã được `Admin` kích hoạt thông qua interface `interfaces.AssetAdapter` (hoặc đăng ký từng adapter instance khi gọi `EnableAssetAdapter`), đảm bảo giữ nguyên DAG phẳng 4 tầng giống `deploy-onyx.ps1` của `AstroUSD`.

### 2.3 Luồng Thực thi `Borrow` (Đóng băng tức thì qua PoR + Pull Oracle 1-lần)

```mermaid
sequenceDiagram
    actor B as Borrower
    participant Core as core_v1
    participant IRM as irm_adaptive
    participant Ora as oracle_adapter
    participant PoR as astrooracle/por_v2
    participant OV2 as astrooracle/oracle_v2
    participant Adp as adp_grc20 (aUSD)

    B->>Core: Borrow(marketID, assets, shares, onBehalf, receiver, packedObs)
    Core->>Core: enterNonReentrant() & accrueInterest(marketID)
    Core->>IRM: BorrowRate(marketID, marketSnapshot)
    IRM-->>Core: newRatePerSecWAD
    Core->>Ora: AssertBridgeHealthy(params.CollateralReserveID)
    Ora->>PoR: AssertMintAllowed(reserveID, 0)
    alt Bridge hụt dự trữ (<100%) hoặc AutoPaused
        PoR-->>Core: panic(ErrBridgeUnhealthy) -> Rollback toàn bộ Tx
    end
    Ora-->>Core: healthy = true
    Core->>Ora: GetPriceUSD8(params.CollFeedID, params.LoanFeedID, packedObs)
    Ora->>OV2: VerifyAndUpdateIfNewer(collObs)
    Note over Ora,OV2: Xác thực Ed25519 chỉ 1 lần duy nhất cho cả Tx
    OV2-->>Ora: priceUSD8 (Decimals == 8, Fresh <= 60s)
    Ora-->>Core: collPriceUSD8, loanPriceUSD8
    Core->>Core: Kiểm tra Health Factor >= 1.0 & Borrow <= Supply & Borrow <= BorrowCap
    Core->>Adp: TransferOut(cross(cur), receiver, borrowAssets)
    Adp-->>B: Chuyển aUSD tới receiver
    Core-->>B: Emit Borrow(marketID, caller, onBehalf, receiver, assets, shares)
```

### 2.4 Cơ chế Nâng cấp Core Zero-Migration (`core_v1` → `core_v2`) qua Curated Vault

```mermaid
sequenceDiagram
    actor U as Lender (giữ alAUSD Vault Share)
    actor C as Curator / Guardian
    participant V as vault_v1 (Astro aUSD Prime)
    participant C1 as core_v1
    participant C2 as core_v2 (Mới triển khai)

    U->>V: Deposit(10,000 aUSD) -> Nhận alAUSD
    V->>C1: Supply(GNOT/aUSD_v1, 10,000 aUSD)
    Note over C,C2: Triển khai core_v2 đã audit xong
    C->>V: SubmitCap(marketV2_GNOT_aUSD, 500,000 aUSD)
    Note over V: Bắt buộc chờ Timelock 24h–72h (U có quyền rút miễn phí 100%)
    C->>V: AcceptCap(marketV2_GNOT_aUSD)
    C->>V: Reallocate([Withdraw(core_v1, idle), Supply(core_v2, idle)])
    V->>C1: Withdraw(idle aUSD)
    C1-->>V: Trả aUSD về Vault
    V->>C2: Supply(marketV2, aUSD)
    Note over U,V: Người dùng U giữ nguyên alAUSD, không cần ký Tx di chuyển vốn!
```

---

## 3. Đặc tả Chi tiết các Go Interfaces & Realm APIs (`Gno 0.9`)

### 3.1 Quy tắc Bảo mật Cross-Realm `Gno 0.9`
Kế thừa chuẩn bảo mật đã kiểm chứng từ `AstroLock` ([types.gno](file:///C:/Users/Hi/AstroLock/contracts/gno.land/p/astrolock/types/types.gno#L48-L62)):
- Mọi hàm thay đổi trạng thái trên adapter/receiver **bắt buộc** nhận tham số đầu tiên `cur realm` và được `core_v1` / `vault_v1` gọi bằng `cross(cur)`.
- Mọi adapter **bắt buộc** xác thực `cur.Previous().Address() == coreAddr` ở dòng đầu tiên của các hàm `TransferIn` / `TransferOut` để ngăn chặn tuyệt đối việc caller bên ngoài gọi thẳng vào adapter nhằm rút tiền ký quỹ.
- Tuyệt đối không dùng `cur.Origin()` để xác thực quyền sở hữu; luôn dùng `cur.Previous().Address()`.

### 3.2 Tầng 0: `p/astrolend/types` & `p/astrolend/interfaces`

```go
package types

import (
    "crypto/sha256"
    "encoding/hex"
    "errors"
    "strconv"
)

const (
    WAD            uint64 = 1_000_000_000_000_000_000 // 1e18
    PriceScale     uint64 = 100_000_000               // 1e8 (AstroOracle oracle_v2)
    BpsScale       uint64 = 10_000                    // 100.00%
    SecPerYear     uint64 = 31_536_000                // 365 * 86400
    MaxFeeBps      uint64 = 2_500                     // Tran phi giao thuc <= 25%
    MaxLLTVBps     uint64 = 9_500                     // Tran LLTV <= 95%
    MinMarketDust  uint64 = 1_000                     // Chống bụi vị thế
    MaxVaultMarkets       = 5                         // Tran O(N) loop chong OOG GnoVM
)

type MarketID string // hex(SHA256("ASTROLEND_MKT_V1" || LoanAdapter || CollAdapter || Oracle || IRM || LLTV))

type MarketParams struct {
    ID                  MarketID
    LoanAssetID         string // e.g. "ausd", "ugnot"
    LoanAdapterAddr     address
    LoanDecimals        uint8
    CollAssetID         string // e.g. "ugnot", "weth", "salp", "alp", "astrolock_lp"
    CollAdapterAddr     address
    CollDecimals        uint8
    OracleAddr          address
    CollFeedID          string // e.g. "GNOT/USD", "ETH/USD", "ALP/USD"
    LoanFeedID          string // e.g. "AUSD/USD" hoặc fixed "USD" (= 1e8 cho aUSD trong Pha 1 hoặc kết hợp depeg guard)
    CollPoRReserveID    string // e.g. "WETH_BRIDGE", "" cho native ugnot
    LoanPoRReserveID    string // e.g. "" cho native/aUSD
    IRMAddr             address
    LLTVBps             uint64 // Liquidation LTV, e.g. 7500 = 75.00%
}

type MarketState struct {
    TotalSupplyAssets   uint64 // Tổng tài sản đã nạp + lãi tích lũy (scaled theo LoanDecimals)
    TotalSupplyShares   uint64 // Tổng shares của người cho vay
    TotalBorrowAssets   uint64 // Tổng nợ đang vay + lãi tích lũy
    TotalBorrowShares   uint64 // Tổng shares nợ
    InsuranceReserve    uint64 // Quỹ dự phòng nợ xấu riêng của market này (LoanDecimals)
    ProtocolFeePending  uint64 // Phí giao thức chưa rút (hoặc đã mint thành fee shares)
    SupplyCapAssets     uint64 // Trần nạp tối đa (0 = unlimited nếu cần, khuyến nghị luôn đặt > 0)
    BorrowCapAssets     uint64 // Trần vay tối đa
    FeeBps              uint64 // Reserve Factor (e.g. 1000 = 10% lãi vay)
    LastUpdate          int64  // Unix timestamp cập nhật lãi gần nhất
    BorrowPaused        bool   // Guardian emergency freeze
    SupplyPaused        bool
    LiquidationPaused   bool   // Mặc định LUÔN false; chỉ bật bởi Admin timelock
}

type Position struct {
    SupplyShares uint64
    BorrowShares uint64
    Collateral   uint64 // Số lượng tài sản thế chấp (scaled theo CollDecimals)
}
```

```go
package interfaces

import "gno.land/p/astrolend/types"

// AssetAdapter chuẩn hóa lưu ký cho Native Coin (ugnot), GRC-20 (aUSD/wETH/ibcUSDC),
// AstroPerp LP shares (sALP/ALP), hoặc AstroLock NFT Position.
type AssetAdapter interface {
    AssetID() string
    Decimals() uint8
    // TransferIn thu tài sản từ user vào Core (bắt buộc check cur.Previous().Address() == coreAddr).
    TransferIn(cur realm, from address, amount uint64, auxData string) error
    // TransferOut trả tài sản từ Core ra recipient.
    TransferOut(cur realm, to address, amount uint64, auxData string) error
    // BalanceOf trả số dư hiện có thuộc quyền quản lý của Core.
    BalanceOf(owner address) uint64
    // ValidateTransferable kiểm tra ràng buộc đặc thù (ví dụ cooldown 15 phút của sALP/ALP trên AstroPerpetual).
    ValidateTransferable(owner address, amount uint64) error
}

// IRM (Interest Rate Model) — Stateful per-market, có thể hoán đổi phiên bản ở Tầng 2.
type IRM interface {
    // BorrowRate cập nhật trạng thái (rateAtTarget) và trả về borrowRatePerSec (scale WAD = 1e18).
    BorrowRate(cur realm, m types.MarketParams, s types.MarketState) uint64
    // BorrowRateView tính lãi suất hiện tại theo thời gian thực mà không ghi state (cho UI / Indexer).
    BorrowRateView(m types.MarketParams, s types.MarketState, nowUnix int64) uint64
}

// PriceOracle — Nối AstroOracle oracle_v2 + por_v2 Circuit Breaker.
type PriceOracle interface {
    // GetPriceUSD8 verify packedObs (nếu != "") qua VerifyAndUpdateIfNewer và trả giá (scale 1e8).
    GetPriceUSD8(cur realm, collFeedID, loanFeedID, packedObs string) (collUSD8, loanUSD8 uint64, ok bool)
    // GetPriceReadOnly trả giá gần nhất (dùng cho qeval/View/Solvency).
    GetPriceReadOnly(collFeedID, loanFeedID string) (collUSD8, loanUSD8 uint64, stale bool)
    // AssertBridgeHealthy gọi por_v2.AssertMintAllowed(reserveID, 0); panic nếu bridge hụt bảo chứng.
    AssertBridgeHealthy(reserveID string)
    // IsSafeMode trả true nếu oracle bị pause hoặc quá hạn SafeModeStaleSec.
    IsSafeMode(feedID string) bool
}

// FlashLoanReceiver — Giao diện nhận Flash-Loan miễn phí thế chấp trong cùng 1 Tx.
type FlashLoanReceiver interface {
    OnAstroFlashLoan(cur realm, initiator address, assetID string, amount, fee uint64, data string) error
}
```

### 3.3 Tầng 1: `r/astrolend/core_v1` (Immutable Core API)

| Hàm Public (`core_v1`) | Chữ ký hàm (`Gno 0.9`) | Chức năng & Ràng buộc bảo mật |
| :--- | :--- | :--- |
| `CreateMarket` | `CreateMarket(cur realm, params MarketParams, supplyCap, borrowCap, feeBps uint64) string` | Chỉ cho phép tạo market nếu `Oracle`, `IRM`, `LoanAdapter`, `CollAdapter`, và `LLTV` nằm trong whitelist của `registry` (hoặc được Admin cho phép). Khởi tạo `LastUpdate = time.Now().Unix()`, emit `MarketCreated`. |
| `Supply` | `Supply(cur realm, marketID string, assets, minShares uint64, onBehalf address) (uint64, uint64)` | Nạp `LoanAsset` cho `onBehalf`. Chấp nhận `send` `ugnot` nếu `LoanAssetID == "ugnot"`. Kiểm tra `SupplyPaused == false` & `TotalSupplyAssets + assets <= SupplyCapAssets`. Trả `(suppliedAssets, mintedShares)`. |
| `Withdraw` | `Withdraw(cur realm, marketID string, assets, shares uint64, onBehalf, receiver address) (uint64, uint64)` | Cho phép chỉ định `assets > 0` HOẶC `shares > 0`. Bắt buộc `caller == onBehalf` hoặc được ủy quyền (`isAuthorized`). Kiểm tra thanh khoản rỗi (`TotalSupplyAssets - TotalBorrowAssets >= assets`). Active Delete nếu vị thế về 0. |
| `SupplyCollateral` | `SupplyCollateral(cur realm, marketID string, amount uint64, onBehalf address, auxData string)` | Gửi tài sản thế chấp (GRC-20, `ugnot`, `sALP`, hoặc `LockID` ở Pha 3). Chặn nếu PoR `CollPoRReserveID` không lành mạnh? *Không chặn trả nợ/thêm thế chấp để user tự cứu HF!* |
| `WithdrawCollateral` | `WithdrawCollateral(cur realm, marketID string, amount uint64, onBehalf, receiver address, packedObs string)` | Rút tài sản thế chấp. Nếu `BorrowShares > 0`, bắt buộc verify giá (`packedObs`) và kiểm tra **Health Factor sau rút $\ge 1.0$** + **Oracle không ở Safe Mode** (hoặc dùng `LastGoodPrice` nếu giảm nợ). |
| `Borrow` | `Borrow(cur realm, marketID string, assets, maxShares uint64, onBehalf, receiver address, packedObs string) (uint64, uint64)` | Kiểm tra: `!BorrowPaused`, `AssertBridgeHealthy(CollPoRReserveID)`, `!IsSafeMode(CollFeedID)`, `TotalBorrowAssets + assets <= min(BorrowCapAssets, TotalSupplyAssets)`, `HF >= 1.0`. |
| `Repay` | `Repay(cur realm, marketID string, assets, shares uint64, onBehalf address) (uint64, uint64)` | Luôn khả dụng kể cả khi Oracle Safe Mode hoặc Bridge Pause (`Repay-Always-Open` invariant). Tính shares giảm làm tròn **xuống** nếu truyền `assets`, hoặc tính assets phải trả làm tròn **lên** nếu truyền `shares` (trả hết 100% nợ bằng `shares = pos.BorrowShares`). |
| `Liquidate` | `Liquidate(cur realm, marketID string, borrower address, seizedAssets, repaidShares uint64, receiver address, packedObs string) (uint64, uint64)` | Bắt buộc verify `packedObs` tươi (`<= 60s`). Cho phép thanh lý khi `HF < 1.0`. Tính thưởng động **LIF(LLTV)**; trích **20%** phần thưởng thanh lý vào `InsuranceReserve` của market. Nếu `Collateral == 0` mà vẫn còn nợ -> kích hoạt **2-Step Bad Debt Absorption**. |
| `FlashLoan` | `FlashLoan(cur realm, adapterAddr address, receiverAddr address, amount uint64, callbackData string)` | Khóa `enterNonReentrant()`, kiểm tra số dư thực trước & sau callback: `balAfter >= balBefore + flashFee`. |
| `AccrueInterest` | `AccrueInterest(cur realm, marketID string)` | Hàm công khai cho Keeper hoặc bất kỳ ai kích hoạt cập nhật lãi suất theo block thực. |
| `CheckInvariants` | `CheckInvariants() error` | Hàm `qeval` không sửa state kiểm tra đồng bộ **7 Bất biến Sổ kế toán & Escrow** trên toàn bộ các thị trường. |
| `ExportMarketJSON` / `Render` | `ExportMarketJSON(marketID string) string`, `Render(path string) string` | Phục vụ Off-chain Indexer, Solvency Monitor và hiển thị trực tiếp trên **GnoWeb** (`/r/astrolend/core_v1:market/<id>`). |

### 3.4 Tầng 2: `r/astrolend/registry` & Pluggable Adapters

- **`r/astrolend/registry`:**
  - Lưu ánh xạ phiên bản (`GetActiveCore()`, `GetActiveVaultFactory()`, `ListVerifiedMarkets()`).
  - Quản lý danh sách trắng (`EnableLLTV(lltvBps)`, `EnableIRM(addr)`, `EnableOracle(addr)`, `EnableAssetAdapter(assetID, addr)`). Chỉ `Admin` (sau Timelock) mới thêm whitelist được; `Guardian` có thể gắn cờ cảnh báo trên thị trường.
- **`r/astrolend/oracle_adapter`:**
  - Tái sử dụng trực tiếp mẫu cứng hóa từ [ausd/oracle_adapter](file:///c:/Users/Hi/Astro%20Hackathon/gno/r/ausd/oracle_adapter/adapter.gno):
    - Kiểm tra `Decimals == 8`, `Price > 0`, `VerifyAndUpdateIfNewer` + deviation guard chống stale/replay.
    - Hỗ trợ `FixedPegFeed` cho `aUSD` trong Pha 1 (`$1.00 = 100_000_000`) **kết hợp** kiểm tra đối chiếu với giá thị trường `USDC/USD` & `por_guard` hoặc feed `AUSD/USD` khi đủ thanh khoản GnoSwap TWAP (tránh thao túng giá `aUSD` làm thanh lý oan borrower hoặc bơm sức vay ảo).
    - Gọi `por_v2.AssertMintAllowed(reserveID, 0)` cho mọi tài sản bridge (`wETH`, `ibcUSDC`).
- **`r/astrolend/adp_perp_lp` (Pha 2 — `AstroPerpetual` `sALP` & `ALP`):**
  - Giao tiếp với `gno.land/r/.../astroperp/lp_vault` qua `SeniorTransferFrom` / `TransferFrom`.
  - **Ràng buộc quan trọng phát hiện từ mã nguồn [tranche.gno](file:///C:/Users/Hi/AstroPerpetual/gno/r/astroperp/lp_vault/tranche.gno):** `lp_vault` áp dụng **`WithdrawCooldownSec` / `SeniorWithdrawCooldownSec` (mặc định 900 giây = 15 phút)** cho cả chuyển token lẫn burn LP. Vì vậy:
    1. `ValidateTransferable` kiểm tra `now - SeniorLastDepositTime(owner) >= cooldownSec` trước khi thế chấp.
    2. Sau khi `core_v1` giữ `sALP`/`ALP`, chính địa chỉ `adp_perp_lp` không nạp thêm mới vào `lp_vault` nên toàn bộ `sALP`/`ALP` nằm trong escrow luôn vượt qua cooldown sau 15 phút đầu tiên -> **Liquidator luôn chuyển/rút được ngay lập tức khi thanh lý**.
  - Định giá `sALP` / `ALP` kết hợp **`lp_vault.TrancheEquitiesUSD(netUPnL)` chia cho tổng cung share**, bị chặn trần bởi độ trễ giá và chiết khấu haircut 10%–15% để đề phòng trader thắng đột biến trên Perp.
- **`r/astrolend/adp_astrolock` (Pha 3 — `AstroLock` Self-Repaying Credit):**
  - Nhận quyền sở hữu khóa LP blue-chip (`GNOT/aUSD LP` trên GnoSwap) thông qua `locker.TransferLockOwnership(lockID, adapterAddr)`.
  - Ngay khi thế chấp, `adp_astrolock` gọi `locker.SetFeeRecipient(lockID, adapterAddr)`. Định kỳ Keeper gọi `locker.CollectLPFees(lockID)` -> gom phí swap GnoSwap chuyển đổi/cộng trực tiếp vào `Repay` tự động giảm nợ cho người vay (**Self-Repaying Loan**).
  - Nếu bị thanh lý, `adp_astrolock` chuyển `TransferLockOwnership(lockID, liquidator)` -> Liquidator sở hữu toàn bộ Lock (vẫn giữ nguyên thời hạn khóa gốc, bảo toàn **Zero Rug-Pull** của `AstroLock`).

### 3.5 Tầng 3: `r/astrolend/vault_v1` (Curated Vault & Timelock)

- **Chuẩn Vault Share (kiểu MetaMorpho V2 trên Gno.land):**
  - Phát hành token GRC-20 đại diện cổ phần (`alAUSD`), tích hợp đăng ký `grc20reg`.
  - Giới hạn cứng **`WithdrawQueue` tối đa 5 thị trường** (`MaxVaultMarkets = 5`).
- **Quy tắc Governance Timelock Bất đối xứng (Asymmetric Timelock):**
  - **Tăng rủi ro** (thêm market mới vào `SupplyQueue`, tăng `Cap` của market, tăng `PerformanceFee`/`ManagementFee`, giảm `Timelock`): **BẮT BUỘC** qua `Submit...` $\to$ chờ tối thiểu `TimelockSec` (24h–72h) $\to$ `Accept...`.
  - **Giảm rủi ro** (hạ `Cap` về 0, `RevokePending...`, `EmergencyDeallocate` rút thanh khoản từ market rủi ro về market an toàn hoặc giữ idle trên Vault, `Guardian` pause nạp mới): **CÓ HIỆU LỰC NGAY LẬP TỨC (0 giây)**.

---

## 4. Công thức Toán học Chuẩn 128-bit Integer

Toàn bộ công thức dưới đây chạy thuần bằng số nguyên không dấu `uint64` / `types_v2.U128` và phép toán trung gian `192-bit` (trong `p/astrolend/fp` & `p/astrolend/math`), **tuyệt đối không sử dụng `float64`**.

### 4.1 Hằng số Quy chuẩn & Quy tắc Làm tròn Bảo vệ Giao thức
- $\text{WAD} = 10^{18}$, $\text{PRICE\_SCALE} = 10^{8}$, $\text{BPS} = 10\,000$, $\text{YEAR} = 31\,536\,000\text{ s}$.
- Hằng số chống lạm phát share (Virtual Offset):
  $$V_{\text{shares}} = 10^6, \qquad V_{\text{assets}} = 1$$

Với trạng thái tổng tài sản $A_{\text{tot}}$ và tổng cổ phần $S_{\text{tot}}$ (áp dụng đồng nhất cho cả **Supply**, **Borrow**, và **Curated Vault Shares**):

$$\text{ToSharesDown}(a) = \left\lfloor \frac{a \cdot (S_{\text{tot}} + V_{\text{shares}})}{A_{\text{tot}} + V_{\text{assets}}} \right\rfloor, \qquad \text{ToSharesUp}(a) = \left\lceil \frac{a \cdot (S_{\text{tot}} + V_{\text{shares}})}{A_{\text{tot}} + V_{\text{assets}}} \right\rceil$$

$$\text{ToAssetsDown}(s) = \left\lfloor \frac{s \cdot (A_{\text{tot}} + V_{\text{assets}})}{S_{\text{tot}} + V_{\text{shares}}} \right\rfloor, \qquad \text{ToAssetsUp}(s) = \left\lceil \frac{s \cdot (A_{\text{tot}} + V_{\text{assets}})}{S_{\text{tot}} + V_{\text{shares}}} \right\rceil$$

| Hành động | Đầu vào người dùng | Quy đổi trên Core/Vault | Hướng làm tròn bắt buộc |
| :--- | :---: | :--- | :--- |
| **Supply / Deposit** | `assets` | $\text{shares} = \text{ToSharesDown}(\text{assets})$ | **Làm tròn xuống** (không cấp dư share) |
| **Withdraw** | `assets` | $\text{shares} = \text{ToSharesUp}(\text{assets})$ | **Làm tròn lên** (trừ đủ share) |
| **Redeem** | `shares` | $\text{assets} = \text{ToAssetsDown}(\text{shares})$ | **Làm tròn xuống** (không rút thừa tài sản) |
| **Borrow** | `assets` | $\text{shares} = \text{ToSharesUp}(\text{assets})$ | **Làm tròn lên** (ghi nhận đủ nợ) |
| **Repay** | `assets` | $\text{shares} = \text{ToSharesDown}(\text{assets})$ | **Làm tròn xuống** (không xóa dư nợ) |
| **Repay** | `shares` | $\text{assets} = \text{ToAssetsUp}(\text{shares})$ | **Làm tròn lên** (thu đủ gốc + lãi) |

> **Kháng tấn công First-Depositor Inflation:** Với $V_{\text{shares}} = 10^6$, kẻ tấn công muốn làm lệch giá 1 share lên 1 tỷ lần phải đốt trực tiếp $10^{15}$ đơn vị tài sản mà vẫn tự chia phần lớn lại cho $V_{\text{shares}}$ ảo. Hơn nữa mọi phép nạp/rút bụi có `shares == 0` hoặc `assets == 0` đều bị từ chối.

---

### 4.2 Mô hình Lãi suất Tự thích nghi (Adaptive Curve IRM — `r/astrolend/irm_adaptive`)

Kế thừa mô hình AdaptiveCurveIRM (chuẩn Morpho) nhưng cài đặt thuần **128-bit integer trên GnoVM**:

#### Tham số cố định (Scale $\text{WAD} = 10^{18}$)
| Tham số | Ký hiệu | Giá trị thực | Giá trị WAD / Giây | Ý nghĩa |
| :--- | :---: | :---: | :--- | :--- |
| Mục tiêu sử dụng vốn | $u^*$ | `90.00%` | `0.9e18` | Điểm tối ưu cân bằng cung – cầu |
| Độ dốc đường cong | $C$ | `4.0` | `4e18` | Lãi suất tại $u=100\%$ gấp $4\times$ lãi tại $u^*$; tại $u=0\%$ bằng $\frac{1}{4}\times$ |
| Tốc độ thích nghi | $k_p$ | `50.0 / năm` | $\lfloor 50 \cdot 10^{18} / 31\,536\,000 \rfloor$ | Điều chỉnh $r_{\text{target}}$ khi lệch khỏi $u^*$ |
| Lãi khởi tạo | $r_{\text{init}}$ | `4.00% / năm` | $\lfloor 0.04 \cdot 10^{18} / 31\,536\,000 \rfloor$ | Lãi tại $u = u^*$ lúc mở thị trường |
| Trần / Sàn mục tiêu | $r_{\min}, r_{\max}$ | `0.10%` – `200.0% / năm` | chia cho `YEAR` | Chống kẹt ở 0% và chặn tràn số |

#### Bước 1: Tỷ lệ sử dụng vốn $u$ và Độ lệch chuẩn hóa $e \in [-1, +1]$
$$u = \begin{cases} 0, & A_{\text{supply}} = 0 \\ \min\left(\text{WAD},\ \left\lfloor \dfrac{A_{\text{borrow}} \cdot \text{WAD}}{A_{\text{supply}}} \right\rfloor\right), & A_{\text{supply}} > 0 \end{cases}$$

$$e = \begin{cases} \dfrac{u - u^*}{\text{WAD} - u^*}, & u \ge u^* \quad (\text{thiếu thanh khoản, } e \in [0, 1]) \\ \dfrac{u - u^*}{u^*}, & u < u^* \quad (\text{dư thanh khoản, } e \in [-1, 0)) \end{cases}$$

#### Bước 2: Hàm mũ thuần nguyên $\text{WExp}(x)$ ($x$ kiểu `I128`, scale `WAD`)
Để đảm bảo tính tất định 100% trên mọi node GnoVM mà không dùng `math.Exp`, cài đặt thuật toán **Cody–Waite Range Reduction + Taylor 12 bậc trên `U128`**:
1. Kẹp biên an toàn $x \in [-41.44 \cdot \text{WAD},\ +135.3 \cdot \text{WAD}]$ để kết quả nằm gọn trong miền `U128`.
2. Tách $x = q \cdot \ln(2)_{\text{WAD}} + r$ sao cho $|r| \le \frac{\ln 2}{2} \approx 0.34657 \cdot \text{WAD}$ (dùng hằng số mở rộng `LN2_HI`, `LN2_LO` để triệt tiêu sai số khử).
3. Tính $e^r$ bằng sơ đồ Horner trên `U128`:
   $$P(r) = 1 + r \cdot \left(1 + \frac{r}{2} \cdot \left(1 + \frac{r}{3} \cdot \left(\dots \left(1 + \frac{r}{12}\right)\dots\right)\right)\right)$$
   Với $|r| \le 0.3466$, phần dư $\frac{|r|^{13}}{13!} < 1.8 \times 10^{-16}$, đảm bảo độ chính xác tới 15–16 chữ số thập phân (sai số `< 1e-15 WAD`).
4. Dịch bit theo $q$: $\text{WExp}(x) = P(r) \cdot 2^q$ (`<< q` hoặc `>> (-q)`).

#### Bước 3: Thích nghi $r_{\text{target}}$ và Tích phân Hình thang (Trapezoidal Rule)
Gọi $\Delta t = t_{\text{now}} - t_{\text{last}} \ge 0$ và $x = e \cdot k_p \cdot \Delta t$:
$$r_{\text{start}} = r_{\text{target}}(t_{\text{last}}), \qquad r_{\text{end}} = \text{clamp}\Big( \left\lfloor \frac{r_{\text{start}} \cdot \text{WExp}(x)}{\text{WAD}} \right\rfloor,\ r_{\min},\ r_{\max} \Big)$$
$$\bar{r}_{\text{target}} = \frac{r_{\text{start}} + r_{\text{end}}}{2}$$

#### Bước 4: Áp đường cong gấp khúc $g(e)$
$$g(e) = \begin{cases} \text{WAD} + (C - \text{WAD}) \cdot e = 1 + 3e, & e \ge 0 \\ \text{WAD} + \left(\text{WAD} - \dfrac{\text{WAD}}{C}\right) \cdot e = 1 + 0.75e, & e < 0 \end{cases}$$

$$\bar{r}_{\text{borrow}} = \left\lfloor \frac{\bar{r}_{\text{target}} \cdot g(e)}{\text{WAD}} \right\rfloor \quad (\text{lãi suất tức thời/giây})$$

#### Bước 5: Tích lũy Lãi kép & Trích Phí Giao thức (Fee-Share Minting)
Lãi tích lũy trong $\Delta t$ giây được tính bằng chuỗi lũy thừa bậc 3 của $\text{WCompound}(r, \Delta t) = e^{r \Delta t} - 1$ (hoặc dùng chính $\text{WExp}(r \Delta t) - \text{WAD}$):
$$\Delta I = \text{MulDivUp}\Big(A_{\text{borrow}},\ \text{WExp}(\bar{r}_{\text{borrow}} \cdot \Delta t) - \text{WAD},\ \text{WAD}\Big)$$
$$A_{\text{borrow}}' = A_{\text{borrow}} + \Delta I, \qquad A_{\text{supply}}' = A_{\text{supply}} + \Delta I$$

Trích phần doanh thu giao thức ($\text{fee} = \text{FeeBps} / 10\,000$):
$$\Delta F_{\text{assets}} = \left\lfloor \frac{\Delta I \cdot \text{FeeBps}}{\text{BPS}} \right\rfloor$$
Thay vì trừ trực tiếp làm méo tỷ giá share, giao thức tách một phần vào `InsuranceReserve` (ví dụ 30% của $\Delta F_{\text{assets}}$) và phần còn lại ($\Delta F_{\text{treasury}}$) được **mint trực tiếp thành Supply Shares** cho `TreasuryRecipient`:
$$\Delta S_{\text{fee}} = \left\lfloor \frac{\Delta F_{\text{treasury}} \cdot (S_{\text{supply}} + V_{\text{shares}})}{(A_{\text{supply}}' - \Delta F_{\text{treasury}}) + V_{\text{assets}}} \right\rfloor$$

> **Lãi suất thực cho Lender:** $\text{APR}_{\text{supply}} = \bar{r}_{\text{borrow}} \cdot u \cdot \left(1 - \dfrac{\text{FeeBps}}{10\,000}\right) \cdot \text{YEAR}$.

---

### 4.3 Định giá Thế chấp, Health Factor, Dynamic LIF & Xử lý Nợ xấu

#### Quy đổi Tài sản Thế chấp sang Đơn vị Khoản vay (Cross-Decimal Exact Math)
Gọi $d_c = \text{CollDecimals}$, $d_\ell = \text{LoanDecimals}$, $P_c = \text{collPriceUSD8}$, $P_\ell = \text{loanPriceUSD8}$. Giá trị thế chấp quy đổi sang `LoanAsset` làm tròn **xuống**:
$$V_{\text{coll}\to\ell} = \left\lfloor \frac{\text{Collateral} \cdot P_c \cdot 10^{d_\ell}}{P_\ell \cdot 10^{d_c}} \right\rfloor$$
*(Thực thi qua phép nhân 192-bit để không tràn khi $d_c, d_\ell \in \{6, 8, 18\}$.)*

#### Sức vay Tối đa & Health Factor ($\text{HF}$)
$$B_{\max} = \left\lfloor \frac{V_{\text{coll}\to\ell} \cdot \text{LLTV}_{\text{bps}}}{\text{BPS}} \right\rfloor, \qquad B_{\text{cur}} = \text{ToAssetsUp}(\text{BorrowShares})$$
$$\text{Vị thế an toàn} \iff B_{\text{cur}} \le B_{\max} \quad \Longleftrightarrow \quad \text{HF} = \frac{B_{\max}}{B_{\text{cur}}} \ge 1.0$$

#### Hệ số Khuyến khích Thanh lý Động (Dynamic LIF)
Áp dụng công thức tự điều chỉnh theo độ rủi ro $\text{LLTV}$ để LLTV cao có biên độ phạt vừa phải (tránh thiệt hại quá lớn cho borrower), còn tài sản rủi ro thấp LTV có thưởng đủ hấp dẫn keeper:
$$\text{LIF}(\text{LLTV}) = \min\left(1.15,\ \frac{1}{1 - \beta \cdot (1 - \text{LLTV})}\right), \qquad \beta = 0.30$$

| Thị trường | LLTV | Phần thưởng thanh lý tổng ($\text{LIF} - 1$) | Keeper nhận (80%) | Insurance Reserve thị trường nhận (20%) |
| :--- | :---: | :---: | :---: | :---: |
| **`wETH / aUSD`** | `82.00%` | **`5.71%`** | `4.57%` | `1.14%` |
| **`GNOT / aUSD`** | `75.00%` | **`8.11%`** | `6.49%` | `1.62%` |
| **`aUSD / GNOT`** | `75.00%` | **`8.11%`** | `6.49%` | `1.62%` |
| **`sALP / aUSD` (Senior)** | `70.00%` | **`9.89%`** | `7.91%` | `1.98%` |
| **`ALP / aUSD` (Junior)** | `60.00%` | **`13.64%`** | `10.91%` | `2.73%` |
| **`AstroLock LP / aUSD`** | `40.00%` | **`15.00%`** (chạm trần) | `12.00%` | `3.00%` |

*(Ghi chú: Phần thưởng giao thức 20% được trích từ lượng collateral thu giữ của borrower hoặc quy đổi, cộng trực tiếp vào `InsuranceReserve` riêng của market đó.)*

#### Quy trình 2 Bước Xử lý Nợ xấu (Strict Market Isolation)
Khi một lệnh thanh lý rút hết `Collateral == 0` của borrower mà vẫn còn dư nợ `badDebtAssets > 0` (`badDebtShares > 0`):
1. **Bước 1 — Trừ Quỹ Bảo hiểm riêng của Market (`InsuranceReserve`):**
   $$\text{covered} = \min(\text{badDebtAssets},\ \text{InsuranceReserve})$$
   Giảm `InsuranceReserve -= covered` và đốt `covered` tài sản/nợ bằng nguồn quỹ dự phòng đã tích lũy trước đó (người gửi tiền hoàn toàn **không lỗ 1 xu** nếu quỹ đủ lớn).
2. **Bước 2 — Xã hội hóa minh bạch trong đúng Market đó (Isolated Socialization):**
   Nếu vẫn còn phần nợ xấu dư `remBadDebt = badDebtAssets - covered > 0`:
   $$\text{TotalSupplyAssets} \leftarrow \text{SatSub}(\text{TotalSupplyAssets},\ \text{remBadDebt})$$
   $$\text{TotalBorrowAssets} \leftarrow \text{SatSub}(\text{TotalBorrowAssets},\ \text{remBadDebt}), \qquad \text{TotalBorrowShares} \leftarrow \text{SatSub}(\text{TotalBorrowShares},\ \text{remShares})$$
   - Nợ xấu **được nhốt 100% trong đúng market đó**, hoàn toàn không chạm tới các market khác và **không bao giờ chạm Stability Pool của `aUSD`**.

---

### 4.4 Toán học Thu phí Kép trên Curated Vault (`r/astrolend/vault_v1`)

Tại mỗi thời điểm tương tác (`Deposit`, `Withdraw`, `Reallocate`, `AccrueFee`), Vault tính tổng tài sản hiện có:
$$T_{\text{now}} = \text{IdleAssets} + \sum_{m \in \text{SupplyQueue}} \text{ToAssetsDown}_m(\text{vaultSupplyShares}_m)$$

1. **Management Fee (Phí quản lý theo năm, trần cứng $\le 3.00\%$):**
   $$\Delta F_{\text{mgmt}} = \left\lfloor \frac{T_{\text{now}} \cdot \text{MgmtFeeBps} \cdot \Delta t}{\text{BPS} \cdot \text{YEAR}} \right\rfloor$$
2. **Performance Fee (Phí hiệu suất trên lợi nhuận dương ròng, trần cứng $\le 30.00\%$):**
   Gọi $T_{\text{last}}$ là tổng tài sản sau lần chốt phí trước (đã cộng thêm phần nạp ròng và trừ đi phần rút ròng — tức **chỉ tính trên phần lãi ròng tăng thêm $\Delta Y = \max(0, T_{\text{now}} - \Delta F_{\text{mgmt}} - T_{\text{last}})$**, chống thu phí trùng lên tiền nạp gốc):
   $$\Delta F_{\text{perf}} = \left\lfloor \frac{\Delta Y \cdot \text{PerfFeeBps}}{\text{BPS}} \right\rfloor$$
3. **Mint Fee Shares (Không trừ tiền mặt gây kẹt thanh khoản rút):**
   $$\Delta F_{\text{tot}} = \Delta F_{\text{mgmt}} + \Delta F_{\text{perf}}$$
   Mint $\text{ToSharesDown}(\Delta F_{\text{tot}})$ chia theo tỷ lệ B2B: `80%` về Curator & `20%` về AstroTeam Protocol Treasury (nếu là Vault của đối tác thứ 3), hoặc `100%` về AstroTeam Treasury đối với Flagship Vault.

---

## 5. Bảo mật, Bất biến Hệ thống (Invariants) & Tối ưu GnoVM

### 5.1 Bộ 7 Bất biến (`CheckInvariants()`) — Phải luôn trả `nil`
1. **Sổ kế toán Cung–Nợ:** Trên mọi market, `TotalSupplyAssets >= TotalBorrowAssets` (người vay không thể vay quá số tài sản thực tế có trong bể).
2. **Bảo chứng Ký quỹ Thực (Escrow Backing Invariant):** Với mọi `AssetAdapter`, số dư tài sản thực tế mà Core đang nắm giữ $\ge \sum (\text{TotalSupplyAssets} - \text{TotalBorrowAssets} + \text{InsuranceReserve} + \text{ProtocolFeePending})$ (đối với loan asset) $+\ \sum \text{Collateral}$ (đối với collateral asset).
3. **Bất biến Share vs Zero:** Nếu `TotalBorrowShares == 0` $\implies$ `TotalBorrowAssets == 0`.
4. **Hàng rào Trần nợ (Cap Enforcement):** Mọi giao dịch tăng cung hoặc vay đều thỏa `TotalSupplyAssets <= SupplyCapAssets` và `TotalBorrowAssets <= BorrowCapAssets` (nếu `> 0`).
5. **Bất biến Vault Queue:** Với mọi Vault, $\text{len}(\text{SupplyQueue}) \le 5$, $\text{len}(\text{WithdrawQueue}) \le 5$, mọi phần tử không trùng lặp, và tổng tài sản Vault phân bổ tại mỗi market $\le \text{Cap}_m$.
6. **Bất biến Không Reentrancy:** Cờ khóa `reentrancyGuard == 0` trước và sau mọi hàm mutating (`FlashLoan`, `TransferIn`/`TransferOut`, callback).
7. **Bất biến Hoàn trả Bộ nhớ (Clean Zero-State):** Khi một vị thế có `SupplyShares == 0 && BorrowShares == 0 && Collateral == 0`, khóa vị thế bị xóa khỏi `avl.Tree` (`Active Delete`).

### 5.2 Ma trận Phòng thủ Lỗ hổng (Threat Model)

| Mối đe dọa | Cơ chế phòng thủ trên AstroLend | Tham chiếu thiết kế đã kiểm chứng |
| :--- | :--- | :--- |
| **Stale Oracle / Liquidate sai giá** | Bắt buộc truyền `packedObs` tươi (`<= 60s`) qua `VerifyAndUpdateIfNewer` trong `Borrow`, `WithdrawCollateral`, `Liquidate`; kẹp deviation guard chống replay `RoundID == 0`. | `ausd/oracle_adapter` (GNO-C4, GNO-L6) |
| **Bridge Hack / Depeg rút cạn Lending Pool** | `por_guard` gọi `por_v2.AssertMintAllowed(reserveID, 0)` trước mỗi `Borrow`. Hụt dự trữ `< 100%` $\implies$ đóng băng vay mới tức thì, vẫn mở `Repay` & `Liquidate`. | `ausd/por_guard` |
| **Curator Rug-Pull (đẩy tiền sang market rác)** | Timelock bất đối xứng 24h–72h cho mọi thay đổi tăng rủi ro; tách quyền `Curator` vs `Allocator` (chỉ được di chuyển vốn trong phạm vi các market đã duyệt `Cap > 0`); `Guardian` có quyền `EmergencyDeallocate` ngay lập tức. | MetaMorpho V2 Asymmetric Timelock |
| **Tấn công Share Inflation** | Virtual Offset ($V_{\text{shares}}=10^6, V_{\text{assets}}=1$) + làm tròn bảo vệ giao thức + cấm mint 0 share. | `astroperp/lp_vault` & ERC-4626 |
| **Lây lan sang `aUSD` / `AstroPerp`** | Cô lập market 100%; giới hạn trần nợ chặt cho `ALP`/`sALP`; cấm tự thế chấp `aUSD` vay `aUSD`; tuyệt đối tách rời `aUSD` Stability Pool. | Chương 6 phân tích cộng hưởng |
| **Kẹt Thanh lý `sALP`/`ALP` do Cooldown** | `PerpTrancheAdapter.ValidateTransferable` kiểm tra cooldown 15 phút ngay lúc nạp; sau 15 phút giữ trong Core, tài sản luôn sạch cooldown cho Liquidator. | `astroperp/lp_vault/tranche.gno` |

### 5.3 Ngân sách Gas & Storage Deposit trên `onyx-1` (Từ số đo thực tế `ausd_v3`)

Từ các giao dịch chạy thật trên `onyx-1` (`ausd_v3` height `1850481`–`1850583`), xác thực chữ ký `oracle_v2` tốn ~65M–98M gas:
- **Quy tắc Single-Verify-Per-Tx:** Trong 1 giao dịch `Router` hoặc `Vault` + `Core`, chỉ gọi `VerifyAndUpdateIfNewer` đúng **1 lần cho mỗi Feed**, sau đó các phép tính nội bộ trong cùng block dùng kết quả vừa cập nhật $\to$ giữ gas giao dịch `Borrow` / `Liquidate` trong ngưỡng **`85M–115M gas`** (`gas-wanted = 140_000_000`).
- **Rút tiền ưu tiên 1-hop trên Curated Vault:** `WithdrawQueue` luôn xếp thứ tự từ idle / market thanh khoản cao trước $\to$ 90% giao dịch rút chỉ chạm **1 market**, giữ gas ~`25M–35M gas` (ngang `stability_pool.Deposit` đo được ~`20.6M–29.4M gas`).
- **Tiết kiệm Storage Deposit:** Mọi lịch sử sự kiện dài (lịch sử lãi suất, thống kê thanh lý) chỉ phát ra `chain.Emit(...)` để `astrolend-indexer` ghi nhận, **không** lưu mảng lịch sử tăng vô hạn trong state realm.
