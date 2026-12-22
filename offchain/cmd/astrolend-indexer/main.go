package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/AstroTeam/AstroLend/offchain/pkg/gno"
	"github.com/AstroTeam/AstroLend/offchain/pkg/indexer"
	"github.com/AstroTeam/AstroLend/offchain/pkg/oracle"
	"github.com/AstroTeam/AstroLend/offchain/pkg/store"
)

func envOr(k, def string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return def
}

func envInt(k string, def int) int {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			return n
		}
	}
	return def
}

func main() {
	devDefaults := flag.Bool("dev-defaults", false, "allow onyx dev default rpc/chain-id/core paths when env vars are unset")
	rpcCSV := flag.String("rpc", envOr("ASTROLEND_GNO_RPC", ""), "comma-separated Gno RPC endpoints")
	chainID := flag.String("chain-id", envOr("ASTROLEND_CHAIN_ID", ""), "chain id")
	pullCSV := flag.String("pull", envOr("ASTROLEND_ORACLE_PULL", oracle.DefaultPullURL), "comma-separated AstroOracle pull URLs")
	oracleVersion := flag.String("oracle-version", envOr("ASTROLEND_ORACLE_VERSION", "v2"), "oracle version (v2 or v3)")
	coreRealm := flag.String("core", envOr("ASTROLEND_CORE_REALM", ""), "core_v1 realm path")
	vaultRealm := flag.String("vault", envOr("ASTROLEND_VAULT_REALM", ""), "vault realm path")
	regRealm := flag.String("registry", envOr("ASTROLEND_REGISTRY_REALM", ""), "registry realm path")
	adapterRealm := flag.String("adapter", envOr("ASTROLEND_ADAPTER_REALM", ""), "oracle_adapter realm path")
	swapDeskRealm := flag.String("swap-desk", envOr("ASTROLEND_SWAP_DESK_REALM", ""), "swap_desk realm path")
	routerRealm := flag.String("router", envOr("ASTROLEND_ROUTER_REALM", ""), "router realm path")
	adpPerpLpRealm := flag.String("adp-perp-lp", envOr("ASTROLEND_ADP_PERP_LP_REALM", ""), "adp_perp_lp realm path")
	adpAstroLockRealm := flag.String("adp-astrolock", envOr("ASTROLEND_ADP_ASTROLOCK_REALM", ""), "adp_astrolock_v2 realm path")
	storagePoolRealm := flag.String("storage-pool", envOr("ASTROLEND_STORAGE_POOL_REALM", ""), "storage_pool realm path (deprecated)")
	storageVaultRealm := flag.String("storage-vault", envOr("ASTROLEND_STORAGE_VAULT_REALM", ""), "storage_vault_v2 realm path")
	adpStgnotRealm := flag.String("adp-stgnot", envOr("ASTROLEND_ADP_STGNOT_REALM", ""), "adp_stgnot_v2 realm path")
	storageGrantsRealm := flag.String("storage-grants", envOr("ASTROLEND_STORAGE_GRANTS_REALM", ""), "storage_grants_v2 realm path")
	storageRegRealm := flag.String("storage-registry", envOr("ASTROLEND_STORAGE_REGISTRY_REALM", ""), "storage_registry realm path")
	ttlShowcaseRealm := flag.String("ttl-showcase", envOr("ASTROLEND_TTL_SHOWCASE_REALM", ""), "ttl_showcase_v2 realm path")
	ttlDemoRealm := flag.String("ttl-demo", envOr("ASTROLEND_TTL_DEMO_REALM", ""), "ttl_demo_v2 realm path")
	porRealm := flag.String("por", envOr("ASTROLEND_POR_REALM", ""), "por_v2 realm path")
	storePath := flag.String("store", envOr("ASTROLEND_INDEXER_STORE", "/var/lib/astrolend/indexer.json"), "atomic JSON snapshot path")
	listenAddr := flag.String("listen", envOr("ASTROLEND_INDEXER_LISTEN", "127.0.0.1:8195"), "HTTP listen address")
	pollSec := flag.Int("poll-sec", envInt("ASTROLEND_INDEXER_POLL_SEC", 15), "poll interval in seconds")
	corsOrigin := flag.String("cors", envOr("ASTROLEND_CORS_ORIGIN", "https://lend.astroteam.site"), "CORS Access-Control-Allow-Origin")
	flag.Parse()

	logger := log.New(os.Stdout, "[astrolend-indexer] ", log.LstdFlags)

	if *devDefaults {
		if *rpcCSV == "" {
			*rpcCSV = "https://rpc.onyx.testnets.gno.land:443"
		}
		if *chainID == "" {
			*chainID = "onyx-1"
		}
		if *coreRealm == "" {
			*coreRealm = "gno.land/r/astrolend/core_v1"
		}
	}
	if strings.TrimSpace(*rpcCSV) == "" || strings.TrimSpace(*chainID) == "" || strings.TrimSpace(*coreRealm) == "" {
		logger.Fatalf("missing required configuration: set ASTROLEND_GNO_RPC, ASTROLEND_CHAIN_ID, and ASTROLEND_CORE_REALM (or pass -dev-defaults)")
	}

	gnoCl, err := gno.NewClient(strings.Split(*rpcCSV, ","), 10*time.Second)
	if err != nil {
		logger.Fatalf("gno client: %v", err)
	}
	var oraCl *oracle.Client
	if urls := oracle.SplitURLs(*pullCSV); len(urls) > 0 {
		oraCl, err = oracle.NewClient(oracle.Config{PullURLs: urls, OracleVersion: *oracleVersion, Fresh: true, MaxPriceAge: 120 * time.Second})
		if err != nil {
			logger.Fatalf("oracle client: %v", err)
		}
	}
	st, err := store.New(*storePath)
	if err != nil {
		logger.Fatalf("store: %v", err)
	}

	svc, err := indexer.New(indexer.Config{
		GnoClient:          gnoCl,
		OracleClient:       oraCl,
		Store:              st,
		CoreRealm:          *coreRealm,
		VaultRealm:         *vaultRealm,
		RegistryRealm:      *regRealm,
		OracleAdapterRealm: *adapterRealm,
		SwapDeskRealm:      *swapDeskRealm,
		RouterRealm:        *routerRealm,
		AdpPerpLpRealm:     *adpPerpLpRealm,
		AdpAstroLockRealm:    *adpAstroLockRealm,
		StoragePoolRealm:     *storagePoolRealm,
		StorageVaultRealm:    *storageVaultRealm,
		AdpStgnotRealm:       *adpStgnotRealm,
		StorageGrantsRealm:   *storageGrantsRealm,
		StorageRegistryRealm: *storageRegRealm,
		TTLShowcaseRealm:     *ttlShowcaseRealm,
		TTLDemoRealm:         *ttlDemoRealm,
		PoRRealm:           *porRealm,
		PollInterval:       time.Duration(*pollSec) * time.Second,
		CORSOrigin:         *corsOrigin,
		Logger:             logger,
	})
	if err != nil {
		logger.Fatalf("indexer init: %v", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	go svc.Run(ctx)

	srv := &http.Server{
		Addr:              *listenAddr,
		Handler:           svc.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	go func() {
		<-ctx.Done()
		shCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = srv.Shutdown(shCtx)
	}()

	logger.Printf("listening on %s (core=%s)", *listenAddr, *coreRealm)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		logger.Fatalf("http server: %v", err)
	}
}
