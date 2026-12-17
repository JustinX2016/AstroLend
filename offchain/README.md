# AstroLend Off-Chain Services (`offchain/`)

Pure **Go standard library** (`CGO_ENABLED=0`, zero external dependencies) off-chain services supporting **AstroLend** and **Gno Storage Market** on **Gno.land** (`gnoland-1` Mainnet Beta & `onyx-1` Testnet).

---

## Services

| Binary | Default Listen Address | Responsibility |
| :--- | :---: | :--- |
| **`astrolend-indexer`** | `127.0.0.1:8195` | Polls Gno RPC (`vm/qeval`) for isolated markets, Prime Vault state, `stGNOT` Storage Vault metrics, Storage Leases, AstroPerp LP NAVs, and Proof-of-Reserve backing, serving cached snapshots at `/api/indexer/v1/overview`. |
| **`astrolend-keeper`** | `127.0.0.1:8194` | Periodic maintenance worker performing block `AccrueInterest`, unhealthy position liquidations (with fresh AstroOracle Pull bundles), Prime Vault yield harvests, and expired TTL Dutch-auction sweeps (`DRY_RUN=true` safe default). |
| **`astrolend-solvency`** | `127.0.0.1:8196` | Continuous read-only invariant prover verifying core lending accounting, vault queue parity, swap-desk balances, storage-vault invariants, and `por_v2` bridge status at `/api/solvency/solvency`. |

---

## Key HTTP Endpoints

- `GET /api/indexer/v1/overview` — Full protocol, market, vault, and storage pool snapshot JSON.
- `GET /api/solvency/solvency` — Real-time core, vault, swap-desk, storage, and PoR bridge health attestation.
- `GET /health` — Service liveness probe for systemd watchdog monitoring.

---

## Configuration & Deployment

Environment templates, systemd unit files, nginx reverse-proxy configs, and auto-healing watchdog scripts live under `offchain/deploy/`:
- `offchain/deploy/.env.mainnet.example` — `gnoland-1` Mainnet Beta service configuration template.
- `offchain/deploy/.env.onyx.example` — `onyx-1` Testnet service configuration template.
- `offchain/deploy/astrolend-{indexer,keeper,solvency}.service` & `astro-watchdog.sh` — Hardened systemd units and health recovery script.

---

## Testing & Cross-Compilation

```powershell
# Run Go unit tests & deterministic 128-bit math parity fuzzers
cd offchain
go test -count=1 -v ./...

# Build static linux/amd64 production binaries (from repo root)
cd ..
.\scripts\build-vps.ps1
```
