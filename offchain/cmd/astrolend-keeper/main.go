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
	"github.com/AstroTeam/AstroLend/offchain/pkg/keeper"
	"github.com/AstroTeam/AstroLend/offchain/pkg/oracle"
)

func envOr(k, def string) string {
	if v := strings.TrimSpace(os.Getenv(k)); v != "" {
		return v
	}
	return def
}

func envBool(k string, def bool) bool {
	v := strings.ToLower(strings.TrimSpace(os.Getenv(k)))
	if v == "false" || v == "0" || v == "no" {
		return false
	}
	if v == "true" || v == "1" || v == "yes" {
		return true
	}
	return def
}

func main() {
	rpcCSV := flag.String("rpc", envOr("ASTROLEND_GNO_RPC", "https://rpc.onyx.testnets.gno.land:443"), "comma-separated Gno RPC endpoints")
	chainID := flag.String("chain-id", envOr("ASTROLEND_CHAIN_ID", "onyx-1"), "chain id")
	pullCSV := flag.String("pull", envOr("ASTROLEND_ORACLE_PULL", oracle.DefaultPullURL), "comma-separated AstroOracle pull URLs")
	coreRealm := flag.String("core", envOr("ASTROLEND_CORE_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v3/core_v1"), "core_v1 realm path")
	vaultRealm := flag.String("vault", envOr("ASTROLEND_VAULT_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v3/vault_v2"), "vault realm path")
	adapterRealm := flag.String("adapter", envOr("ASTROLEND_ADAPTER_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrolend_v3/oracle_adapter"), "oracle_adapter realm path")
	oracleV2Realm := flag.String("oracle-v2", envOr("ASTROLEND_ORACLE_REALM", "gno.land/r/g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x/astrooracle/oracle_v2"), "astrooracle oracle_v2 realm path")
	adpPerpLpRealm := flag.String("adp-perp-lp", envOr("ASTROLEND_ADP_PERP_LP_REALM", ""), "adp_perp_lp realm path")
	adpAstroLockRealm := flag.String("adp-astrolock", envOr("ASTROLEND_ADP_ASTROLOCK_REALM", ""), "adp_astrolock_v2 realm path")
	storagePoolRealm := flag.String("storage-pool", envOr("ASTROLEND_STORAGE_POOL_REALM", ""), "storage_pool_v2 realm path")
	storageVaultRealm := flag.String("storage-vault", envOr("ASTROLEND_STORAGE_VAULT_REALM", ""), "storage_vault_v1 realm path")
	adpStgnotRealm := flag.String("adp-stgnot", envOr("ASTROLEND_ADP_STGNOT_REALM", ""), "adp_stgnot_v1 realm path")
	ttlShowcaseRealm := flag.String("ttl-showcase", envOr("ASTROLEND_TTL_SHOWCASE_REALM", ""), "ttl_showcase_v1 realm path")
	ttlDemoRealm := flag.String("ttl-demo", envOr("ASTROLEND_TTL_DEMO_REALM", ""), "ttl_demo_v2 realm path")
	keyName := flag.String("key", envOr("ASTROLEND_KEEPER_KEY", ""), "gnokey account name")
	homeDir := flag.String("home", envOr("ASTROLEND_GNOKEY_HOME", ""), "gnokey home dir")
	receiver := flag.String("receiver", envOr("ASTROLEND_KEEPER_RECEIVER", "g1fh3ywykhh6lsfe8w35wd2jewux7v9sf2jec68x"), "seized collateral receiver address")
	dryRun := flag.Bool("dry-run", envBool("ASTROLEND_KEEPER_DRY_RUN", true), "log actions without broadcasting")
	listenAddr := flag.String("listen", envOr("ASTROLEND_KEEPER_LISTEN", "127.0.0.1:8194"), "HTTP listen address")
	tickSec := flag.Int("tick-sec", 12, "keeper loop interval seconds")
	flag.Parse()

	keyPass := strings.TrimSpace(os.Getenv("ASTROLEND_KEEPER_PASSWORD"))

	logger := log.New(os.Stdout, "[astrolend-keeper] ", log.LstdFlags)

	remotes := strings.Split(*rpcCSV, ",")
	gnoCl, err := gno.NewClient(remotes, 10*time.Second)
	if err != nil {
		logger.Fatalf("gno client: %v", err)
	}
	var oraCl *oracle.Client
	if urls := oracle.SplitURLs(*pullCSV); len(urls) > 0 {
		oraCl, err = oracle.NewClient(oracle.Config{PullURLs: urls, Fresh: true, MaxPriceAge: 45 * time.Second})
		if err != nil {
			logger.Fatalf("oracle client: %v", err)
		}
	}
	bc, err := gno.NewBroadcaster(gno.BroadcasterConfig{
		KeyName:  *keyName,
		Password: keyPass,
		HomeDir:  *homeDir,
		ChainID:  *chainID,
		Remotes:  remotes,
		GasFee:   envOr("ASTROLEND_GAS_FEE", "1000000ugnot"),
		DryRun:   *dryRun,
	})
	if err != nil {
		logger.Fatalf("broadcaster: %v", err)
	}

	svc, err := keeper.New(keeper.Config{
		GnoClient:          gnoCl,
		OracleClient:       oraCl,
		Broadcaster:        bc,
		CoreRealm:          *coreRealm,
		VaultRealm:         *vaultRealm,
		OracleAdapterRealm: *adapterRealm,
		OracleV2Realm:      *oracleV2Realm,
		AdpPerpLpRealm:     *adpPerpLpRealm,
		AdpAstroLockRealm:  *adpAstroLockRealm,
		StoragePoolRealm:   *storagePoolRealm,
		StorageVaultRealm:  *storageVaultRealm,
		AdpStgnotRealm:     *adpStgnotRealm,
		TTLShowcaseRealm:   *ttlShowcaseRealm,
		TTLDemoRealm:       *ttlDemoRealm,
		ReceiverAddress:    *receiver,
		TickInterval:       time.Duration(*tickSec) * time.Second,
		DryRun:             *dryRun,
		Logger:             logger,
	})
	if err != nil {
		logger.Fatalf("keeper init: %v", err)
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

	logger.Printf("listening on %s (dry-run=%v, core=%s)", *listenAddr, *dryRun, *coreRealm)
	if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		logger.Fatalf("http server: %v", err)
	}
}
