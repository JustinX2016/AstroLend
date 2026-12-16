package main

import (
	"context"
	"errors"
	"flag"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/AstroTeam/AstroLend/offchain/pkg/gno"
	"github.com/AstroTeam/AstroLend/offchain/pkg/solvency"
)

func envOr(k, def string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return def
}

func main() {
	rpcCSV := flag.String("rpc", envOr("ASTROLEND_GNO_RPC", "https://rpc.onyx.testnets.gno.land:443"), "comma-separated Gno RPC endpoints")
	coreRealm := flag.String("core", envOr("ASTROLEND_CORE_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v3/core_v1"), "core_v1 realm path")
	vaultRealm := flag.String("vault", envOr("ASTROLEND_VAULT_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v3/vault_v2"), "vault realm path")
	adapterRealm := flag.String("adapter", envOr("ASTROLEND_ADAPTER_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v3/oracle_adapter"), "oracle_adapter realm path")
	swapDeskRealm := flag.String("swap-desk", envOr("ASTROLEND_SWAP_DESK_REALM", ""), "swap_desk_v2 realm path")
	adpAstroLockRealm := flag.String("adp-astrolock", envOr("ASTROLEND_ADP_ASTROLOCK_REALM", ""), "adp_astrolock_v2 realm path")
	storagePoolRealm := flag.String("storage-pool", envOr("ASTROLEND_STORAGE_POOL_REALM", ""), "storage_pool_v2 realm path")
	storageVaultRealm := flag.String("storage-vault", envOr("ASTROLEND_STORAGE_VAULT_REALM", ""), "storage_vault_v1 realm path")
	adpStgnotRealm := flag.String("adp-stgnot", envOr("ASTROLEND_ADP_STGNOT_REALM", ""), "adp_stgnot_v1 realm path")
	storageGrantsRealm := flag.String("storage-grants", envOr("ASTROLEND_STORAGE_GRANTS_REALM", ""), "storage_grants_v1 realm path")
	porRealm := flag.String("por", envOr("ASTROLEND_POR_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrooracle/por_v2"), "por_v2 realm path")
	reservesCSV := flag.String("reserves", envOr("ASTROLEND_POR_RESERVES", "WETH_BRIDGE,IBCUSDC_BRIDGE"), "comma-separated required PoR reserve IDs")
	listenAddr := flag.String("listen", envOr("ASTROLEND_SOLVENCY_LISTEN", "127.0.0.1:8196"), "HTTP listen address")
	corsOrigin := flag.String("cors", envOr("ASTROLEND_CORS_ORIGIN", "https://lend.astroteam.site"), "CORS Access-Control-Allow-Origin")
	pollSec := flag.Int("poll-sec", 30, "solvency check interval seconds")
	flag.Parse()

	logger := log.New(os.Stdout, "[astrolend-solvency] ", log.LstdFlags)

	gnoCl, err := gno.NewClient(strings.Split(*rpcCSV, ","), 10*time.Second)
	if err != nil {
		logger.Fatalf("gno client: %v", err)
	}

	var reserves []string
	for _, r := range strings.Split(*reservesCSV, ",") {
		if t := strings.TrimSpace(r); t != "" {
			reserves = append(reserves, t)
		}
	}

	svc, err := solvency.New(solvency.Config{
		GnoClient:          gnoCl,
		CoreRealm:          *coreRealm,
		VaultRealm:         *vaultRealm,
		OracleAdapterRealm: *adapterRealm,
		SwapDeskRealm:      *swapDeskRealm,
		AdpAstroLockRealm:  *adpAstroLockRealm,
		StoragePoolRealm:   *storagePoolRealm,
		StorageVaultRealm:  *storageVaultRealm,
		AdpStgnotRealm:     *adpStgnotRealm,
		StorageGrantsRealm: *storageGrantsRealm,
		PoRRealm:           *porRealm,
		RequiredReserves:   reserves,
		PollInterval:       time.Duration(*pollSec) * time.Second,
		CORSOrigin:         *corsOrigin,
		Logger:             logger,
	})
	if err != nil {
		logger.Fatalf("solvency init: %v", err)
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
