<#
.SYNOPSIS
    Stages, validates, deploys (Levels 1-4 DAG), and bootstraps the AstroLend protocol on Gno.land Onyx Testnet (onyx-1).
.DESCRIPTION
    1. Runs pre-flight `gno test -v -p 1` across AstroLend packages & realms (unless -SkipTests).
    2. Stages non-test sources into build/onyx/gno with namespace rewrites (UTF-8 no BOM):
       - AstroLend packages & realms -> gno.land/<p|r>/<Namespace>/<Prefix>/<pkg>
       - Live AstroOracle v2 + por_v2 mirrors -> gno.land/<p|r>/<OracleNamespace>/astrooracle/<pkg>
       - Live AstroUSD v3 mirrors -> gno.land/<p|r>/<AusdNamespace>/<AusdPrefix>/<pkg>
       - Live AstroPerpetual v3 mirrors -> gno.land/<p|r>/<PerpNamespace>/<PerpPrefix>/<pkg>
       - Standard library mirrors (p/nt/*, r/nt/grc20reg/v0, p/onbloc, p/moul)
    3. Asserts zero unrewritten gno.land/(p|r)/(astrolend|ausd|astrooracle|astroperp)/ paths remain in staged AstroLend sources.
    4. Runs `gno list ./...` inside build/onyx/gno to verify the staged DAG.
    5. Unless -StageOnly:
       - Verifies live AstroOracle + AstroUSD + AstroPerpetual dependencies on-chain.
       - Deploys Levels 1-4 idempotently with `gnokey maketx addpkg`.
       - Writes `.env.onyx` and `web/public/deployment-onyx.json`.
       - With -Bootstrap: authorizes IRM, Oracle, Perp LP Adapter & Router modules, enables LLTVs (8200, 7500, 7000, 6000),
         configures feeds (+ AUSD/USD fixed $1.00 + USDC $0.985 guard), creates launch
         markets (wETH/aUSD, GNOT/aUSD, aUSD/GNOT, sALP/aUSD, ALP/aUSD), wires swap_desk_v1, registers them,
         sets zero-supply Prime Vault caps & fees, and verifies CheckInvariants() on core_v1, vault_v1 & swap_desk_v1.
#>
[CmdletBinding()]
param(
    [string]$Namespace = $env:ASTROLEND_NAMESPACE,
    [string]$Prefix = "astrolend_v3",
    [string]$OracleNamespace = $env:ASTROORACLE_NAMESPACE,
    [string]$AusdNamespace = $env:ASTROLEND_AUSD_NAMESPACE,
    [string]$AusdPrefix = "ausd_v3",
    [string]$PerpNamespace = $env:ASTROLEND_PERP_NAMESPACE,
    [string]$PerpPrefix = "astroperp_v3",
    [string]$LockNamespace = $env:ASTROLEND_LOCK_NAMESPACE,

    [string]$KeyName,
    [SecureString]$Password,
    [string]$PasswordFile,
    [switch]$InsecurePasswordStdin,
    [string]$HomeDir,

    [string]$ChainID = "onyx-1",
    [string]$Remote = "https://rpc.onyx.testnets.gno.land:443",
    [string]$GnoWebUrl = "https://onyx.testnets.gno.land",
    [string]$GasFee = "1000000ugnot",
    [string]$GasWanted = "150000000",
    [string]$CallGasFee = "300000ugnot",
    [string]$CallGasWanted = "50000000",
    [string]$MaxDeposit = "200000000ugnot",
    [string]$GnokeyBin = "gnokey",
    [string]$GnoBin = "gno",
    [int]$EnableWaitSec = 180,

    [switch]$SkipTests,
    [switch]$StageOnly,
    [switch]$SimulateOnly,
    [switch]$AllowInert,
    [switch]$Bootstrap
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$GnoRoot = Join-Path $RepoRoot "gno"
$StageRoot = Join-Path $RepoRoot "build\onyx\gno"
$Utf8NoBom = [System.Text.UTF8Encoding]::new($false)

if ([string]::IsNullOrWhiteSpace($Namespace)) {
    throw "-Namespace (or ASTROLEND_NAMESPACE env var) is required."
}
if ([string]::IsNullOrWhiteSpace($OracleNamespace)) { $OracleNamespace = $Namespace }
if ([string]::IsNullOrWhiteSpace($AusdNamespace)) { $AusdNamespace = $Namespace }
if ([string]::IsNullOrWhiteSpace($PerpNamespace)) { $PerpNamespace = $Namespace }
if ([string]::IsNullOrWhiteSpace($LockNamespace)) { $LockNamespace = $Namespace }

if ($Namespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -Namespace '$Namespace'" }
if ($Prefix -notmatch '^[a-z][a-z0-9_]{0,31}$') { throw "Invalid -Prefix '$Prefix'" }
if ($OracleNamespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -OracleNamespace '$OracleNamespace'" }
if ($AusdNamespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -AusdNamespace '$AusdNamespace'" }
if ($AusdPrefix -notmatch '^[a-z][a-z0-9_]{0,31}$') { throw "Invalid -AusdPrefix '$AusdPrefix'" }
if ($PerpNamespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -PerpNamespace '$PerpNamespace'" }
if ($PerpPrefix -notmatch '^[a-z][a-z0-9_]{0,31}$') { throw "Invalid -PerpPrefix '$PerpPrefix'" }
if ($LockNamespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -LockNamespace '$LockNamespace'" }

function Write-Utf8NoBom {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][AllowEmptyString()][string]$Content
    )
    $parent = Split-Path -Parent $Path
    if ($parent -and -not (Test-Path $parent)) {
        New-Item -ItemType Directory -Force -Path $parent | Out-Null
    }
    [System.IO.File]::WriteAllText($Path, $Content, $Utf8NoBom)
}

function Copy-StageDir {
    param(
        [Parameter(Mandatory = $true)][string]$SourceDir,
        [Parameter(Mandatory = $true)][string]$DestDir,
        [scriptblock]$Transform
    )
    if (-not (Test-Path $SourceDir)) {
        throw "Source directory not found: $SourceDir"
    }
    New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
    Get-ChildItem -Path $SourceDir -File | Where-Object {
        $_.Name -eq "gnomod.toml" -or ($_.Extension -eq ".gno" -and $_.Name -notlike "*_test.gno" -and $_.Name -notlike "*_filetest.gno")
    } | ForEach-Object {
        $text = [System.IO.File]::ReadAllText($_.FullName)
        if ($text.Length -gt 0 -and $text[0] -eq [char]0xFEFF) {
            $text = $text.Substring(1)
        }
        if ($null -ne $Transform) {
            $text = & $Transform $text
        }
        Write-Utf8NoBom -Path (Join-Path $DestDir $_.Name) -Content $text
    }
}

$RewriteAstroOracle = {
    param([string]$Text)
    $t = $Text.Replace("gno.land/p/astrooracle/", "gno.land/p/$OracleNamespace/astrooracle/")
    $t = $t.Replace("gno.land/r/astrooracle/", "gno.land/r/$OracleNamespace/astrooracle/")
    return $t
}

$RewriteAUSD = {
    param([string]$Text)
    $t = $Text.Replace("gno.land/p/ausd/", "gno.land/p/$AusdNamespace/$AusdPrefix/")
    $t = $t.Replace("gno.land/r/ausd/", "gno.land/r/$AusdNamespace/$AusdPrefix/")
    $t = $t.Replace("gno.land/p/astrooracle/", "gno.land/p/$OracleNamespace/astrooracle/")
    $t = $t.Replace("gno.land/r/astrooracle/", "gno.land/r/$OracleNamespace/astrooracle/")
    return $t
}

$RewriteAstroPerp = {
    param([string]$Text)
    $t = $Text.Replace("gno.land/p/astroperp/", "gno.land/p/$PerpNamespace/$PerpPrefix/")
    $t = $t.Replace("gno.land/r/astroperp/", "gno.land/r/$PerpNamespace/$PerpPrefix/")
    $t = $t.Replace("gno.land/p/astrooracle/", "gno.land/p/$OracleNamespace/astrooracle/")
    $t = $t.Replace("gno.land/r/astrooracle/", "gno.land/r/$OracleNamespace/astrooracle/")
    return $t
}

$RewriteAstroLock = {
    param([string]$Text)
    $t = $Text.Replace("gno.land/p/astrolock/", "gno.land/p/$LockNamespace/")
    $t = $t.Replace("gno.land/r/astrolock/astrolock", "gno.land/r/$LockNamespace/astrolock")
    $t = $t.Replace("gno.land/r/astrolock/astroswap", "gno.land/r/$LockNamespace/astroswap")
    return $t
}

$RewriteAstroLend = {
    param([string]$Text)
    $t = $Text.Replace("gno.land/p/astrolend/", "gno.land/p/$Namespace/$Prefix/")
    $t = $t.Replace("gno.land/r/astrolend/", "gno.land/r/$Namespace/$Prefix/")
    $t = $t.Replace("gno.land/p/ausd/", "gno.land/p/$AusdNamespace/$AusdPrefix/")
    $t = $t.Replace("gno.land/r/ausd/", "gno.land/r/$AusdNamespace/$AusdPrefix/")
    $t = $t.Replace("gno.land/p/astrooracle/", "gno.land/p/$OracleNamespace/astrooracle/")
    $t = $t.Replace("gno.land/r/astrooracle/", "gno.land/r/$OracleNamespace/astrooracle/")
    $t = $t.Replace("gno.land/p/astroperp/", "gno.land/p/$PerpNamespace/$PerpPrefix/")
    $t = $t.Replace("gno.land/r/astroperp/", "gno.land/r/$PerpNamespace/$PerpPrefix/")
    $t = $t.Replace("gno.land/p/astrolock/", "gno.land/p/$LockNamespace/")
    $t = $t.Replace("gno.land/r/astrolock/astrolock", "gno.land/r/$LockNamespace/astrolock")
    $t = $t.Replace("gno.land/r/astrolock/astroswap", "gno.land/r/$LockNamespace/astroswap")
    return $t
}

$AstroLendDag = @(
    # Level 1: Pure packages
    @{ Level = 1; Kind = "p"; Rel = "fp" },
    @{ Level = 1; Kind = "p"; Rel = "types" },
    @{ Level = 1; Kind = "p"; Rel = "interfaces" },
    @{ Level = 1; Kind = "p"; Rel = "math" },
    @{ Level = 1; Kind = "p"; Rel = "ttl_v2" },
    @{ Level = 1; Kind = "p"; Rel = "storage_if" },
    # Level 2: Immutable Core
    @{ Level = 2; Kind = "r"; Rel = "core_v1" },
    # Level 3: Pluggable Adapters, Swap Desk, Storage Pool, Policies & Storage Vault
    @{ Level = 3; Kind = "r"; Rel = "irm_adaptive" },
    @{ Level = 3; Kind = "r"; Rel = "oracle_adapter" },
    @{ Level = 3; Kind = "r"; Rel = "adp_perp_lp" },
    @{ Level = 3; Kind = "r"; Rel = "swap_desk_v2" },
    @{ Level = 3; Kind = "r"; Rel = "adp_astrolock_v2" },
    @{ Level = 3; Kind = "r"; Rel = "storage_pool_v2" },
    @{ Level = 3; Kind = "r"; Rel = "registry" },
    @{ Level = 3; Kind = "r"; Rel = "bounty_dutch_v2" },
    @{ Level = 3; Kind = "r"; Rel = "storage_vault_v2" },
    # Level 4: Curated Vault, 1-Click Leverage Router, TTL Showcase, stGNOT Adapter & Grants
    @{ Level = 4; Kind = "r"; Rel = "vault_v2" },
    @{ Level = 4; Kind = "r"; Rel = "router_v3" },
    @{ Level = 4; Kind = "r"; Rel = "ttl_demo_v2" },
    @{ Level = 4; Kind = "r"; Rel = "adp_stgnot_v2" },
    @{ Level = 4; Kind = "r"; Rel = "storage_grants_v2" },
    # Level 5: Storage Module Discovery Registry & Multi-Vertical Showcase
    @{ Level = 5; Kind = "r"; Rel = "storage_registry" },
    @{ Level = 5; Kind = "r"; Rel = "ttl_showcase_v2" }
)

$missingPkgs = @()
foreach ($item in $AstroLendDag) {
    $srcPath = Join-Path $GnoRoot ("$($item.Kind)\astrolend\" + $item.Rel.Replace("/", "\"))
    if (-not (Test-Path (Join-Path $srcPath "gnomod.toml"))) {
        $missingPkgs += "gno.land/$($item.Kind)/astrolend/$($item.Rel) (missing $srcPath\gnomod.toml)"
    }
}
if ($missingPkgs.Count -gt 0) {
    throw ("Required AstroLend DAG packages are not present:`n" + ($missingPkgs -join "`n"))
}

function Invoke-Native {
    param(
        [Parameter(Mandatory = $true)][string]$FilePath,
        [string[]]$Arguments = @()
    )
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        & $FilePath @Arguments 2>&1 | ForEach-Object { Write-Host ($_.ToString()) }
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $prevPref
    }
    if ($code -ne 0) {
        throw ("{0} {1} failed with exit code {2}" -f $FilePath, ($Arguments -join " "), $code)
    }
}

if (-not $SkipTests) {
    Write-Host "=== [1/5] Pre-flight gno test ===" -ForegroundColor Cyan
    Push-Location $GnoRoot
    try {
        Invoke-Native -FilePath $GnoBin -Arguments @(
            "test", "-v", "-p", "1",
            "./p/astrolend/fp", "./p/astrolend/math", "./p/astrolend/ttl_v2",
            "./r/astrolend/core_v1", "./r/astrolend/irm_adaptive",
            "./r/astrolend/oracle_adapter", "./r/astrolend/registry",
            "./r/astrolend/vault_v2",
            "./r/astrolend/adp_perp_lp", "./r/astrolend/adp_astrolock_v2",
            "./r/astrolend/swap_desk_v2", "./r/astrolend/storage_pool_v2",
            "./r/astrolend/router_v3", "./r/astrolend/ttl_demo_v2",
            "./r/astrolend/bounty_dutch_v2", "./r/astrolend/storage_vault_v2",
            "./r/astrolend/adp_stgnot_v2", "./r/astrolend/storage_grants_v2",
            "./r/astrolend/storage_registry", "./r/astrolend/ttl_showcase_v2"
        )
    } finally {
        Pop-Location
    }
} else {
    Write-Host "=== [1/5] Skipping pre-flight gno test (-SkipTests) ===" -ForegroundColor Yellow
}

Write-Host "=== [2/5] Staging Onyx workspace in $StageRoot ===" -ForegroundColor Cyan
if (Test-Path $StageRoot) {
    Remove-Item -Recurse -Force $StageRoot
}
New-Item -ItemType Directory -Force -Path $StageRoot | Out-Null
Write-Utf8NoBom -Path (Join-Path $StageRoot "gnowork.toml") -Content "# Staged Onyx deployment workspace for AstroLend`n"

# 2a. Stdlib mirrors
foreach ($mirrorRoot in @("p\nt", "r\nt", "p\onbloc", "p\moul")) {
    $srcRoot = Join-Path $GnoRoot $mirrorRoot
    if (Test-Path $srcRoot) {
        Get-ChildItem -Path $srcRoot -Recurse -Filter "gnomod.toml" | ForEach-Object {
            $pkgDir = $_.Directory.FullName
            $relDir = $pkgDir.Substring($GnoRoot.Length + 1)
            Copy-StageDir -SourceDir $pkgDir -DestDir (Join-Path $StageRoot $relDir)
        }
    }
}

# 2b. Live AstroOracle v2 + por_v2 mirrors
foreach ($oracleRel in @(
    "p\astrooracle\types_v2",
    "p\astrooracle\verifier_v2",
    "p\astrooracle\ringbuf_v2",
    "p\astrooracle\gnoswap_twap",
    "r\astrooracle\oracle_v2",
    "r\astrooracle\por_v2"
)) {
    $src = Join-Path $GnoRoot $oracleRel
    if (Test-Path $src) {
        $kind = $oracleRel.Substring(0, 1)
        $leaf = Split-Path -Leaf $oracleRel
        Copy-StageDir -SourceDir $src -DestDir (Join-Path $StageRoot "$kind\$OracleNamespace\astrooracle\$leaf") -Transform $RewriteAstroOracle
    }
}

# 2c. Live AstroUSD v3 mirrors (deps for oracle_adapter/vault_v1/tests)
foreach ($ausdRel in @(
    "p\ausd\fp",
    "p\ausd\types",
    "r\ausd\ausd",
    "r\ausd\mock_bridged\mock_weth",
    "r\ausd\mock_bridged\mock_ibcusdc"
)) {
    $src = Join-Path $GnoRoot $ausdRel
    if (Test-Path $src) {
        $kind = $ausdRel.Substring(0, 1)
        $sub = $ausdRel.Substring(7) # strip "p\ausd\" or "r\ausd\"
        Copy-StageDir -SourceDir $src -DestDir (Join-Path $StageRoot "$kind\$AusdNamespace\$AusdPrefix\$sub") -Transform $RewriteAUSD
    }
}

# 2c-bis. Live AstroPerpetual v3 mirrors (deps for adp_perp_lp / swap_desk_v1 / router_v1)
foreach ($perpRel in @(
    "p\astroperp\fp",
    "p\astroperp\ledger",
    "p\astroperp\types",
    "p\astroperp\math",
    "r\astroperp\ausdc",
    "r\astroperp\oracle_adapter",
    "r\astroperp\lp_vault",
    "r\astroperp\engine"
)) {
    $src = Join-Path $GnoRoot $perpRel
    if (Test-Path $src) {
        $kind = $perpRel.Substring(0, 1)
        $sub = $perpRel.Substring(12) # strip "p\astroperp\" or "r\astroperp\"
        Copy-StageDir -SourceDir $src -DestDir (Join-Path $StageRoot "$kind\$PerpNamespace\$PerpPrefix\$sub") -Transform $RewriteAstroPerp
    }
}

# 2c-ter. Live AstroLock & AstroSwap mirrors (deps for adp_astrolock)
foreach ($lockRel in @(
    "p\astrolock\astrolock_types",
    "r\astrolock\astrolock",
    "r\astrolock\astroswap"
)) {
    $src = Join-Path $GnoRoot $lockRel
    if (Test-Path $src) {
        $kind = $lockRel.Substring(0, 1)
        $leaf = Split-Path -Leaf $lockRel
        Copy-StageDir -SourceDir $src -DestDir (Join-Path $StageRoot "$kind\$LockNamespace\$leaf") -Transform $RewriteAstroLock
    }
}

# 2d. Stage AstroLend Levels 1-4
foreach ($item in $AstroLendDag) {
    $relWin = $item.Rel.Replace("/", "\")
    $src = Join-Path $GnoRoot "$($item.Kind)\astrolend\$relWin"
    $dst = Join-Path $StageRoot "$($item.Kind)\$Namespace\$Prefix\$relWin"
    Copy-StageDir -SourceDir $src -DestDir $dst -Transform $RewriteAstroLend
}

Write-Host "=== [3/5] Scanning staged AstroLend files for unrewritten import paths ===" -ForegroundColor Cyan
$leakHits = @()
foreach ($scanDir in @(
    (Join-Path $StageRoot "p\$Namespace\$Prefix"),
    (Join-Path $StageRoot "r\$Namespace\$Prefix")
)) {
    if (Test-Path $scanDir) {
        Get-ChildItem -Path $scanDir -Recurse -File | ForEach-Object {
            $content = [System.IO.File]::ReadAllText($_.FullName, $Utf8NoBom)
            if ($content -match 'gno\.land/(p|r)/(astrolend|ausd|astrooracle|astroperp|astrolock)/') {
                $leakHits += "$($_.FullName): matched $($Matches[0])"
            }
        }
    }
}
if ($leakHits.Count -gt 0) {
    throw ("Unrewritten import paths detected in staged AstroLend sources:`n" + ($leakHits -join "`n"))
}

Write-Host "=== [4/5] Verifying staged import graph with gno list ./... ===" -ForegroundColor Cyan
Push-Location $StageRoot
try {
    Invoke-Native -FilePath $GnoBin -Arguments @("list", "./...")
} finally {
    Pop-Location
}

if ($StageOnly) {
    Write-Host "StageOnly complete. Staged workspace verified at: $StageRoot" -ForegroundColor Green
    exit 0
}

if ([string]::IsNullOrWhiteSpace($KeyName)) {
    throw "-KeyName is required when not running with -StageOnly."
}
if ($KeyName.StartsWith("-")) {
    throw "-KeyName cannot start with '-'"
}
if ($PasswordFile) {
    if (-not (Test-Path $PasswordFile)) { throw "PasswordFile not found: $PasswordFile" }
    $InsecurePasswordStdin = $true
} elseif ($Password) {
    $InsecurePasswordStdin = $true
} elseif ($InsecurePasswordStdin) {
    $Password = Read-Host -Prompt "gnokey password" -AsSecureString
}

function Invoke-GnoKeyTx {
    param([string[]]$TxArgs)
    $subCount = if ($TxArgs.Count -ge 2 -and $TxArgs[0] -eq "maketx") { 2 } else { 0 }
    $extraFlags = @()
    if ($HomeDir) { $extraFlags += "-home=$HomeDir" }
    if ($InsecurePasswordStdin) { $extraFlags += "-insecure-password-stdin" }
    if ($subCount -gt 0) {
        $tail = if ($TxArgs.Count -gt $subCount) { $TxArgs[$subCount..($TxArgs.Count - 1)] } else { @() }
        $fullArgs = $TxArgs[0..($subCount - 1)] + $extraFlags + $tail
    } else {
        $fullArgs = $extraFlags + $TxArgs
    }

    $maxAttempts = 6
    $transientRegex = 'unexpected node|GetBlockNode|invalid sequence|timeout|deadline exceeded|unable to send request|dial tcp|EOF|502|503|504|connection reset|i/o timeout'

    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            if ($InsecurePasswordStdin) {
                $gnokeyExe = (Get-Command $GnokeyBin -CommandType Application | Select-Object -First 1).Source
                if (-not $gnokeyExe) { $gnokeyExe = $GnokeyBin }
                $psi = [System.Diagnostics.ProcessStartInfo]::new($gnokeyExe)
                $escapedArgs = foreach ($a in $fullArgs) {
                    '"' + ($a -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"'
                }
                $psi.Arguments = $escapedArgs -join " "
                $psi.UseShellExecute = $false
                $psi.RedirectStandardInput = $true
                $psi.RedirectStandardOutput = $true
                $psi.RedirectStandardError = $true
                $psi.StandardOutputEncoding = $Utf8NoBom
                $psi.StandardErrorEncoding = $Utf8NoBom
                $proc = [System.Diagnostics.Process]::Start($psi)
                $bstr = [IntPtr]::Zero
                [byte[]]$bytes = $null
                try {
                    if ($PasswordFile) {
                        [byte[]]$rawBytes = [System.IO.File]::ReadAllBytes($PasswordFile)
                        try {
                            $trimLen = $rawBytes.Length
                            while ($trimLen -gt 0 -and ($rawBytes[$trimLen - 1] -eq 10 -or $rawBytes[$trimLen - 1] -eq 13)) {
                                $trimLen--
                            }
                            $bytes = New-Object byte[] ($trimLen + 1)
                            if ($trimLen -gt 0) {
                                [Array]::Copy($rawBytes, 0, $bytes, 0, $trimLen)
                            }
                            $bytes[$trimLen] = 10
                        } finally {
                            [Array]::Clear($rawBytes, 0, $rawBytes.Length)
                        }
                    } elseif ($Password) {
                        $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($Password)
                        $plain = [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
                        $bytes = $Utf8NoBom.GetBytes($plain + "`n")
                        $plain = $null
                    } else {
                        throw "No password source available for -InsecurePasswordStdin."
                    }
                    $proc.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
                    $proc.StandardInput.BaseStream.Flush()
                    $proc.StandardInput.Close()
                } finally {
                    if ($bstr -ne [IntPtr]::Zero) {
                        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
                    }
                    if ($bytes) {
                        [Array]::Clear($bytes, 0, $bytes.Length)
                    }
                }
                $stdoutTask = $proc.StandardOutput.ReadToEndAsync()
                $stderrTask = $proc.StandardError.ReadToEndAsync()
                $proc.WaitForExit()
                $combined = ($stdoutTask.Result + "`n" + $stderrTask.Result).Trim()
                $out = if ($combined) { $combined -split "`r?`n" } else { @() }
                $exitCode = $proc.ExitCode
            } else {
                $out = & $GnokeyBin @fullArgs 2>&1
                $exitCode = $LASTEXITCODE
            }
        } finally {
            $ErrorActionPreference = $prevPref
        }

        $joined = ($out | Out-String)
        $out | ForEach-Object { Write-Host $_ }
        if ($exitCode -eq 0) {
            if (-not $SimulateOnly) { Start-Sleep -Seconds 3 }
            return $joined
        }
        if ($joined -match $transientRegex -and $attempt -lt $maxAttempts) {
            Write-Host "Transient RPC error ($attempt/$maxAttempts), retrying in 5s..." -ForegroundColor Yellow
            Start-Sleep -Seconds 5
            continue
        }
        throw "gnokey transaction failed with exit code $exitCode"
    }
}

function Test-PkgDeployed {
    param([string]$PkgPath)
    $qArgs = @("query")
    if ($HomeDir) { $qArgs += "-home=$HomeDir" }
    $qArgs += @("-remote=$Remote", "-data=$PkgPath/gnomod.toml", "vm/qfile")

    $maxAttempts = 5
    $transientRegex = 'unexpected node|GetBlockNode|timeout|deadline exceeded|unable to send request|dial tcp|EOF|502|503|504|connection reset|i/o timeout'
    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $out = & $GnokeyBin @qArgs 2>&1
            $exitCode = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevPref
        }
        if ($exitCode -eq 0) { return $true }
        $joined = ($out | Out-String)
        if ($joined -match $transientRegex -and $attempt -lt $maxAttempts) {
            Start-Sleep -Seconds 3
            continue
        }
        return $false
    }
    return $false
}

function Query-RealmEval {
    param([string]$Expr)
    $cliExpr = $Expr.Replace('"', '\"')
    $qArgs = @("query")
    if ($HomeDir) { $qArgs += "-home=$HomeDir" }
    $qArgs += @("-remote=$Remote", "-data=$cliExpr", "vm/qeval")

    $maxAttempts = 5
    $transientRegex = 'unexpected node|GetBlockNode|timeout|deadline exceeded|unable to send request|dial tcp|EOF|502|503|504|connection reset|i/o timeout'
    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $out = & $GnokeyBin @qArgs 2>&1
            $exitCode = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevPref
        }
        $joined = ($out | Out-String)
        if ($exitCode -eq 0) { return $joined }
        if ($joined -match $transientRegex -and $attempt -lt $maxAttempts) {
            Start-Sleep -Seconds 3
            continue
        }
        throw "vm/qeval failed for ${Expr}: $joined"
    }
}

function Extract-QuotedString {
    param([string]$EvalOutput)
    if ($EvalOutput -match 'data:\s*\(?"((?:[^"\\]|\\.)*)"') {
        return [System.Text.RegularExpressions.Regex]::Unescape($Matches[1])
    }
    if ($EvalOutput -match 'data:\s*\(\s*string\)') {
        return ""
    }
    throw "Could not parse quoted string from qeval output: $EvalOutput"
}

function Derive-GnoPkgAddress {
    param([string]$PkgPath)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    $bytes = $sha.ComputeHash($Utf8NoBom.GetBytes("pkgPath:$PkgPath"))[0..19]
    $charset = "qpzry9x8gf2tvdw0s3jn54khce6mua7l"
    $gen = @(0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3)
    $words = New-Object System.Collections.Generic.List[int]
    $acc = 0; $bits = 0
    foreach ($b in $bytes) {
        $acc = ($acc -shl 8) -bor $b
        $bits += 8
        while ($bits -ge 5) {
            $bits -= 5
            $words.Add(($acc -shr $bits) -band 31)
        }
    }
    if ($bits -gt 0) { $words.Add(($acc -shl (5 - $bits)) -band 31) }
    $hrp = "g"
    $chkVals = New-Object System.Collections.Generic.List[int]
    $chkVals.Add([int][char]$hrp -shr 5); $chkVals.Add(0); $chkVals.Add([int][char]$hrp -band 31)
    foreach ($w in $words) { $chkVals.Add($w) }
    for ($i = 0; $i -lt 6; $i++) { $chkVals.Add(0) }
    [uint32]$chk = 1
    foreach ($v in $chkVals) {
        $top = $chk -shr 25
        $chk = (($chk -band 0x1ffffff) -shl 5) -bxor [uint32]$v
        for ($i = 0; $i -lt 5; $i++) {
            if (($top -shr $i) -band 1) { $chk = $chk -bxor [uint32]$gen[$i] }
        }
    }
    $pm = $chk -bxor 1
    $sb = [System.Text.StringBuilder]::new("g1")
    foreach ($w in $words) { [void]$sb.Append($charset[$w]) }
    for ($i = 0; $i -lt 6; $i++) { [void]$sb.Append($charset[($pm -shr (5 * (5 - $i))) -band 31]) }
    return $sb.ToString()
}

$OraclePath      = "gno.land/r/$OracleNamespace/astrooracle/oracle_v2"
$PorPath         = "gno.land/r/$OracleNamespace/astrooracle/por_v2"
$AusdPath        = "gno.land/r/$AusdNamespace/$AusdPrefix/ausd"
$MockWethPath    = "gno.land/r/$AusdNamespace/$AusdPrefix/mock_bridged/mock_weth"
$MockUsdcPath    = "gno.land/r/$AusdNamespace/$AusdPrefix/mock_bridged/mock_ibcusdc"
$PerpLpVaultPath = "gno.land/r/$PerpNamespace/$PerpPrefix/lp_vault"
$PerpEnginePath  = "gno.land/r/$PerpNamespace/$PerpPrefix/engine"
$AstroLockPath   = "gno.land/r/$LockNamespace/astrolock"
$AstroSwapPath   = "gno.land/r/$LockNamespace/astroswap"

foreach ($dep in @($OraclePath, $PorPath, $AusdPath, $MockWethPath, $PerpLpVaultPath, $PerpEnginePath, $AstroLockPath, $AstroSwapPath)) {
    if (-not (Test-PkgDeployed -PkgPath $dep)) {
        if ($AllowInert) {
            Write-Host "[INERT] Upstream dependency $dep not active yet (-AllowInert)." -ForegroundColor DarkYellow
        } else {
            throw "Required upstream realm not active on ${ChainID}: $dep"
        }
    }
}

$simFlag = if ($SimulateOnly) { "only" } else { "test" }
Write-Host "=== [5/5] Deploying AstroLend Levels 1-4 to $ChainID ($Remote) [simulate=$simFlag] ===" -ForegroundColor Cyan

$DeploymentRecords = New-Object System.Collections.Generic.List[object]
$AllActive = $true

foreach ($item in $AstroLendDag) {
    $pkgPath = "gno.land/$($item.Kind)/$Namespace/$Prefix/$($item.Rel)"
    $pkgDir  = Join-Path $StageRoot ("$($item.Kind)\$Namespace\$Prefix\" + $item.Rel.Replace("/", "\"))

    if (-not $SimulateOnly -and (Test-PkgDeployed -PkgPath $pkgPath)) {
        Write-Host "[SKIP] L$($item.Level) already active: $pkgPath" -ForegroundColor Yellow
        $DeploymentRecords.Add([ordered]@{
            pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "active"; height = 0; txHash = ""; gasUsed = 0
        })
        continue
    }

    $addArgs = @(
        "maketx", "addpkg",
        "-pkgpath=$pkgPath",
        "-pkgdir=$pkgDir",
        "-chainid=$ChainID",
        "-remote=$Remote",
        "-gas-fee=$GasFee",
        "-gas-wanted=$GasWanted",
        "-simulate=$simFlag",
        "-broadcast"
    )
    if ($MaxDeposit) { $addArgs += "-max-deposit=$MaxDeposit" }
    $addArgs += @("--", $KeyName)

    Write-Host "[ADD]  L$($item.Level) $pkgPath" -ForegroundColor Green
    $txOut = Invoke-GnoKeyTx -TxArgs $addArgs
    $txHeight = if ($txOut -match 'HEIGHT:\s*(\d+)') { [int64]$Matches[1] } else { 0 }
    $txHash   = if ($txOut -match 'TX HASH:\s*([^\r\n]+)') { $Matches[1].Trim() } else { "" }
    $txGas    = if ($txOut -match 'GAS USED:\s*(\d+)') { [int64]$Matches[1] } else { 0 }

    if (-not $SimulateOnly) {
        $waitSec = if ($AllowInert) { 15 } else { $EnableWaitSec }
        $deadline = (Get-Date).AddSeconds($waitSec)
        $activated = $false
        while ((Get-Date) -lt $deadline) {
            if (Test-PkgDeployed -PkgPath $pkgPath) {
                Write-Host "[ACTIVE] L$($item.Level) $pkgPath" -ForegroundColor Green
                $activated = $true
                break
            }
            Start-Sleep -Seconds 5
        }
        if ($activated) {
            $DeploymentRecords.Add([ordered]@{
                pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "active"; height = $txHeight; txHash = $txHash; gasUsed = $txGas
            })
        } elseif ($AllowInert) {
            $AllActive = $false
            $DeploymentRecords.Add([ordered]@{
                pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "inert"; height = $txHeight; txHash = $txHash; gasUsed = $txGas
            })
        } else {
            throw "Timed out waiting for activation of $pkgPath"
        }
    }
}

if ($SimulateOnly) {
    Write-Host "SimulateOnly complete (no on-chain state mutated)." -ForegroundColor Green
    exit 0
}

$CorePath            = "gno.land/r/$Namespace/$Prefix/core_v1"
$IrmPath             = "gno.land/r/$Namespace/$Prefix/irm_adaptive"
$AdapterPath         = "gno.land/r/$Namespace/$Prefix/oracle_adapter"
$AdpPerpLpPath       = "gno.land/r/$Namespace/$Prefix/adp_perp_lp"
$AdpLockPath         = "gno.land/r/$Namespace/$Prefix/adp_astrolock_v2"
$StoragePoolPath     = "gno.land/r/$Namespace/$Prefix/storage_pool_v2"
$DeskPath            = "gno.land/r/$Namespace/$Prefix/swap_desk_v2"
$RegistryPath        = "gno.land/r/$Namespace/$Prefix/registry"
$VaultPath           = "gno.land/r/$Namespace/$Prefix/vault_v2"
$RouterPath          = "gno.land/r/$Namespace/$Prefix/router_v3"
$TTLDemoPath         = "gno.land/r/$Namespace/$Prefix/ttl_demo_v2"
$BountyDutchPath     = "gno.land/r/$Namespace/$Prefix/bounty_dutch_v2"
$StorageVaultPath    = "gno.land/r/$Namespace/$Prefix/storage_vault_v2"
$AdpStgnotPath       = "gno.land/r/$Namespace/$Prefix/adp_stgnot_v2"
$StorageGrantsPath   = "gno.land/r/$Namespace/$Prefix/storage_grants_v2"
$StorageRegistryPath = "gno.land/r/$Namespace/$Prefix/storage_registry"
$TTLShowcasePath     = "gno.land/r/$Namespace/$Prefix/ttl_showcase_v2"

$CoreAddr            = Derive-GnoPkgAddress $CorePath
$IrmAddr             = Derive-GnoPkgAddress $IrmPath
$AdapterAddr         = Derive-GnoPkgAddress $AdapterPath
$AdpPerpLpAddr       = Derive-GnoPkgAddress $AdpPerpLpPath
$AdpLockAddr         = Derive-GnoPkgAddress $AdpLockPath
$StoragePoolAddr     = Derive-GnoPkgAddress $StoragePoolPath
$DeskAddr            = Derive-GnoPkgAddress $DeskPath
$RegistryAddr        = Derive-GnoPkgAddress $RegistryPath
$VaultAddr           = Derive-GnoPkgAddress $VaultPath
$RouterAddr          = Derive-GnoPkgAddress $RouterPath
$TTLDemoAddr         = Derive-GnoPkgAddress $TTLDemoPath
$BountyDutchAddr     = Derive-GnoPkgAddress $BountyDutchPath
$StorageVaultAddr    = Derive-GnoPkgAddress $StorageVaultPath
$AdpStgnotAddr       = Derive-GnoPkgAddress $AdpStgnotPath
$StorageGrantsAddr   = Derive-GnoPkgAddress $StorageGrantsPath
$StorageRegistryAddr = Derive-GnoPkgAddress $StorageRegistryPath
$TTLShowcaseAddr     = Derive-GnoPkgAddress $TTLShowcasePath

$AusdRegKey = Extract-QuotedString (Query-RealmEval "$AusdPath.GetRegistryKey()")
$WethRegKey = Extract-QuotedString (Query-RealmEval "$MockWethPath.GetRegistryKey()")
$UsdcRegKey = if (Test-PkgDeployed -PkgPath $MockUsdcPath) { Extract-QuotedString (Query-RealmEval "$MockUsdcPath.GetRegistryKey()") } else { "" }

# Emit .env.onyx
$EnvPath = Join-Path $RepoRoot ".env.onyx"
$EnvContent = @"
# Generated by scripts/deploy-onyx.ps1
ASTROLEND_CHAIN_ID=$ChainID
ASTROLEND_GNO_RPC=$Remote
ASTROLEND_NAMESPACE=$Namespace
ASTROLEND_PREFIX=$Prefix
ASTROORACLE_NAMESPACE=$OracleNamespace
ASTROLEND_AUSD_PREFIX=$AusdPrefix
ASTROLEND_PERP_NAMESPACE=$PerpNamespace
ASTROLEND_PERP_PREFIX=$PerpPrefix
ASTROLEND_CORE_REALM=$CorePath
ASTROLEND_IRM_REALM=$IrmPath
ASTROLEND_ADAPTER_REALM=$AdapterPath
ASTROLEND_ADP_PERP_LP_REALM=$AdpPerpLpPath
ASTROLEND_ADP_ASTROLOCK_REALM=$AdpLockPath
ASTROLEND_STORAGE_POOL_REALM=$StoragePoolPath
ASTROLEND_TTL_DEMO_REALM=$TTLDemoPath
ASTROLEND_BOUNTY_DUTCH_REALM=$BountyDutchPath
ASTROLEND_STORAGE_VAULT_REALM=$StorageVaultPath
ASTROLEND_ADP_STGNOT_REALM=$AdpStgnotPath
ASTROLEND_STORAGE_GRANTS_REALM=$StorageGrantsPath
ASTROLEND_STORAGE_REGISTRY_REALM=$StorageRegistryPath
ASTROLEND_TTL_SHOWCASE_REALM=$TTLShowcasePath
ASTROLEND_SWAP_DESK_REALM=$DeskPath
ASTROLEND_REGISTRY_REALM=$RegistryPath
ASTROLEND_VAULT_REALM=$VaultPath
ASTROLEND_ROUTER_REALM=$RouterPath
ASTROLEND_ORACLE_REALM=$OraclePath
ASTROLEND_POR_REALM=$PorPath
ASTROLEND_PERP_LP_VAULT_REALM=$PerpLpVaultPath
ASTROLEND_PERP_ENGINE_REALM=$PerpEnginePath
ASTROLEND_POR_RESERVES=WETH_BRIDGE,IBCUSDC_BRIDGE
ASTROLEND_ORACLE_PULL=http://127.0.0.1:8791/api/pull,https://www.astroteam.site/api/pull
ASTROLEND_CORE_ADDR=$CoreAddr
ASTROLEND_VAULT_ADDR=$VaultAddr
ASTROLEND_DESK_ADDR=$DeskAddr
ASTROLEND_ROUTER_ADDR=$RouterAddr
ASTROLEND_ADP_ASTROLOCK_ADDR=$AdpLockAddr
ASTROLEND_STORAGE_POOL_ADDR=$StoragePoolAddr
ASTROLEND_STORAGE_VAULT_ADDR=$StorageVaultAddr
ASTROLEND_ADP_STGNOT_ADDR=$AdpStgnotAddr
ASTROLEND_STORAGE_GRANTS_ADDR=$StorageGrantsAddr
"@
Write-Utf8NoBom -Path $EnvPath -Content $EnvContent
Write-Host "Wrote $EnvPath" -ForegroundColor Green

# Emit web/public/deployment-onyx.json
$DeployJsonPath = Join-Path $RepoRoot "web\public\deployment-onyx.json"
$DeployManifest = [ordered]@{
    chainId          = $ChainID
    rpcUrl           = $Remote
    gnowebUrl        = $GnoWebUrl
    namespace        = $Namespace
    prefix           = $Prefix
    ausdPrefix       = $AusdPrefix
    perpPrefix       = $PerpPrefix
    oracleNamespace  = $OracleNamespace
    perpNamespace    = $PerpNamespace
    lockNamespace    = $LockNamespace
    submissionStatus = if ($AllActive) { "active" } else { "inert" }
    deployedAtUtc    = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    realms           = [ordered]@{
        coreV1           = $CorePath
        irmAdaptive      = $IrmPath
        oracleAdapter    = $AdapterPath
        adpPerpLp        = $AdpPerpLpPath
        adpAstroLock     = $AdpLockPath
        adpAstroLockV2   = $AdpLockPath
        storagePool      = $StoragePoolPath
        storagePoolV2    = $StoragePoolPath
        swapDesk         = $DeskPath
        swapDeskV2       = $DeskPath
        registry         = $RegistryPath
        vault            = $VaultPath
        vaultV2          = $VaultPath
        router           = $RouterPath
        routerV3         = $RouterPath
        ttlDemo          = $TTLDemoPath
        ttlDemoV2        = $TTLDemoPath
        bountyDutch      = $BountyDutchPath
        bountyDutchV2    = $BountyDutchPath
        storageVault     = $StorageVaultPath
        storageVaultV2   = $StorageVaultPath
        adpStgnot        = $AdpStgnotPath
        adpStgnotV2      = $AdpStgnotPath
        storageGrants    = $StorageGrantsPath
        storageGrantsV2  = $StorageGrantsPath
        storageRegistry  = $StorageRegistryPath
        ttlShowcase      = $TTLShowcasePath
        ttlShowcaseV2    = $TTLShowcasePath
        oracleV2         = $OraclePath
        porV2            = $PorPath
        ausd             = $AusdPath
        mockWeth         = $MockWethPath
        mockIbcUsdc      = $MockUsdcPath
        perpLpVault      = $PerpLpVaultPath
        perpEngine       = $PerpEnginePath
        astrolock        = $AstroLockPath
        astroswap        = $AstroSwapPath
    }
    addresses        = [ordered]@{
        coreV1           = $CoreAddr
        irmAdaptive      = $IrmAddr
        oracleAdapter    = $AdapterAddr
        adpPerpLp        = $AdpPerpLpAddr
        adpAstroLock     = $AdpLockAddr
        adpAstroLockV2   = $AdpLockAddr
        storagePool      = $StoragePoolAddr
        storagePoolV2    = $StoragePoolAddr
        swapDesk         = $DeskAddr
        swapDeskV2       = $DeskAddr
        registry         = $RegistryAddr
        vault            = $VaultAddr
        vaultV2          = $VaultAddr
        router           = $RouterAddr
        routerV3         = $RouterAddr
        ttlDemo          = $TTLDemoAddr
        ttlDemoV2        = $TTLDemoAddr
        bountyDutch      = $BountyDutchAddr
        bountyDutchV2    = $BountyDutchAddr
        storageVault     = $StorageVaultAddr
        storageVaultV2   = $StorageVaultAddr
        adpStgnot        = $AdpStgnotAddr
        adpStgnotV2      = $AdpStgnotAddr
        storageGrants    = $StorageGrantsAddr
        storageGrantsV2  = $StorageGrantsAddr
        storageRegistry  = $StorageRegistryAddr
        ttlShowcase      = $TTLShowcaseAddr
        ttlShowcaseV2    = $TTLShowcaseAddr
    }
    registryKeys     = [ordered]@{
        ausd    = $AusdRegKey
        weth    = $WethRegKey
        ibcUsdc = $UsdcRegKey
    }
    packages         = $DeploymentRecords
}
Write-Utf8NoBom -Path $DeployJsonPath -Content (($DeployManifest | ConvertTo-Json -Depth 6) + "`n")
Write-Host "Wrote $DeployJsonPath" -ForegroundColor Green

if ($Bootstrap) {
    if (-not $AllActive) {
        Write-Host "[SKIP BOOTSTRAP] Some packages are still inert." -ForegroundColor DarkYellow
        exit 0
    }
    Write-Host "=== Bootstrapping AstroLend Modules, Markets, Registry & Prime Vault ===" -ForegroundColor Cyan

    function Invoke-RealmCall {
        param([string]$PkgPath, [string]$Func, [string[]]$CallArgs)
        $callCmd = @("maketx", "call", "-pkgpath=$PkgPath", "-func=$Func")
        foreach ($ca in $CallArgs) { $callCmd += "-args=$ca" }
        $callCmd += @(
            "-chainid=$ChainID", "-remote=$Remote",
            "-gas-fee=$CallGasFee", "-gas-wanted=$CallGasWanted",
            "-simulate=test", "-broadcast"
        )
        if ($MaxDeposit) { $callCmd += "-max-deposit=$MaxDeposit" }
        $callCmd += @("--", $KeyName)
        Write-Host "[CALL] $PkgPath.$Func($($CallArgs -join ', '))" -ForegroundColor Green
        $null = Invoke-GnoKeyTx -TxArgs $callCmd
    }

    # 1. Authorize IRM, Oracle Adapter, Perp LP Adapter, AstroLock Adapter, stGNOT Adapter & Router modules in core_v1
    foreach ($modAddr in @($IrmAddr, $AdapterAddr, $AdpPerpLpAddr, $AdpLockAddr, $AdpStgnotAddr, $RouterAddr)) {
        $isMod = Query-RealmEval "$CorePath.IsModuleAuthorized(`"$modAddr`")"
        if ($isMod -notmatch '\(true\s+bool\)') {
            Invoke-RealmCall -PkgPath $CorePath -Func "AuthorizeModule" -CallArgs @($modAddr, "true")
        }
    }
    if ((Query-RealmEval "$CorePath.IsUgnotForwarder(`"$RouterAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $CorePath -Func "AuthorizeUgnotForwarder" -CallArgs @($RouterAddr, "true")
    }

    # 2. Enable LLTVs (8200 = 82%, 7500 = 75%, 7000 = 70%, 6000 = 60%, 4000 = 40%)
    foreach ($lltv in @("8200", "7500", "7000", "6000", "4000")) {
        $enOut = Query-RealmEval "$CorePath.IsLLTVEnabled($lltv)"
        if ($enOut -notmatch '\(true\s+bool\)') {
            Invoke-RealmCall -PkgPath $CorePath -Func "EnableLLTV" -CallArgs @($lltv, "true")
        }
    }

    # 3. Register Adaptive IRM, Oracle Adapter & Perp LP Adapter/NAV Oracle
    if ((Query-RealmEval "$CorePath.HasIRM(`"adaptive_v1`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $IrmPath -Func "RegisterInCore" -CallArgs @("adaptive_v1")
    }
    foreach ($feed in @("ETH/USD", "GNOT/USD")) {
        Invoke-RealmCall -PkgPath $AdapterPath -Func "ConfigureFeed" -CallArgs @($feed, "300", "3600", "0")
    }
    Invoke-RealmCall -PkgPath $AdapterPath -Func "ConfigureFeed" -CallArgs @("USDC/USD", "3600", "3600", "0")
    Invoke-RealmCall -PkgPath $AdapterPath -Func "ConfigureFixedPegFeed" -CallArgs @("AUSD/USD", "100000000", "USDC/USD", "98500000")
    if ((Query-RealmEval "$CorePath.HasOracle(`"astro_oracle_v2`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $AdapterPath -Func "RegisterInCore" -CallArgs @("astro_oracle_v2")
    }
    if ((Query-RealmEval "$CorePath.HasOracle(`"perp_nav_v1`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $AdpPerpLpPath -Func "RegisterInCore" -CallArgs @()
    }
    if ((Query-RealmEval "$CorePath.HasOracle(`"astrolock_nav_v2`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $AdpLockPath -Func "RegisterInCore" -CallArgs @()
    }
    if ((Query-RealmEval "$CorePath.HasOracle(`"stgnot_nav_v1`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $AdpStgnotPath -Func "RegisterInCore" -CallArgs @()
    }

    # 3b. Wire swap_desk_v2 assets + risk params + authorize router_v3 & adp_astrolock_v2 + configure adp_astrolock_v2 pool + whitelist ttl_demo_v2 & sponsor
    foreach ($deskCaller in @($RouterAddr, $AdpLockAddr)) {
        if ((Query-RealmEval "$DeskPath.IsCallerAuthorized(`"$deskCaller`")") -notmatch '\(true\s+bool\)') {
            Invoke-RealmCall -PkgPath $DeskPath -Func "AuthorizeCaller" -CallArgs @($deskCaller, "true")
        }
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "SetDeskRiskParams" -CallArgs @("45", "300", "IBCUSDC_BRIDGE")
    if ((Query-RealmEval "$StoragePoolPath.IsPrunableApproved(`"$TTLDemoPath`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StoragePoolPath -Func "ApprovePrunableRealm" -CallArgs @($TTLDemoPath, "true")
    }
    if ((Query-RealmEval "$StoragePoolPath.IsSponsorApproved(`"$Namespace`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StoragePoolPath -Func "ApproveSponsor" -CallArgs @($Namespace, "true")
    }
    # 3c. Wire modular Storage Suite (storage_vault_v2, storage_grants_v2, adp_stgnot_v2, ttl_showcase_v2, storage_registry)
    Invoke-RealmCall -PkgPath $StorageVaultPath -Func "UseDefaultDutchBounty" -CallArgs @()
    if ((Query-RealmEval "$StorageVaultPath.IsPaymasterAuthorized(`"$StorageGrantsAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StorageVaultPath -Func "AuthorizePaymaster" -CallArgs @($StorageGrantsAddr, "true")
    }
    if ((Query-RealmEval "$StorageVaultPath.IsShareOperatorAuthorized(`"$AdpStgnotAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StorageVaultPath -Func "AuthorizeShareOperator" -CallArgs @($AdpStgnotAddr, "true")
    }
    foreach ($prPath in @($TTLShowcasePath, $TTLDemoPath)) {
        if ((Query-RealmEval "$StorageVaultPath.IsPrunableApproved(`"$prPath`")") -notmatch '\(true\s+bool\)') {
            Invoke-RealmCall -PkgPath $StorageVaultPath -Func "ApprovePrunableRealm" -CallArgs @($prPath, "true")
        }
    }
    if ((Query-RealmEval "$StorageVaultPath.IsSponsorApproved(`"$Namespace`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StorageVaultPath -Func "ApproveSponsor" -CallArgs @($Namespace, "true")
    }
    $sRegJson = Extract-QuotedString (Query-RealmEval "$StorageRegistryPath.ExportStorageRegistryJSON()")
    if ($sRegJson -notmatch [regex]::Escape($StorageVaultPath) -or $sRegJson -notmatch [regex]::Escape($StorageGrantsPath)) {
        Invoke-RealmCall -PkgPath $StorageRegistryPath -Func "SetModules" -CallArgs @(
            $StorageVaultPath, $BountyDutchPath, $AdpStgnotPath, $StorageGrantsPath, "", $TTLShowcasePath, $StoragePoolPath
        )
    }
    $deskJSON = Extract-QuotedString (Query-RealmEval "$DeskPath.ExportSwapDeskJSON()")
    if ($deskJSON -notmatch '"asset_id":"ugnot"') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAsset" -CallArgs @("ugnot", "0", "", "6", "GNOT/USD", "adapter", "20", "100000000000", "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAssetRisk" -CallArgs @("ugnot", "", "50000000000")
    if ($deskJSON -notmatch '"asset_id":"weth"') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAsset" -CallArgs @("weth", "1", $WethRegKey, "8", "ETH/USD", "adapter", "20", "200000000000", "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAssetRisk" -CallArgs @("weth", "WETH_BRIDGE", "50000000000")
    if ($deskJSON -notmatch '"asset_id":"salp"') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAsset" -CallArgs @("salp", "2", "salp", "6", "SALP/USD", "perp_nav", "20", "100000000000", "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAssetRisk" -CallArgs @("salp", "", "50000000000")
    if ($deskJSON -notmatch '"asset_id":"alp"') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAsset" -CallArgs @("alp", "2", "alp", "6", "ALP/USD", "perp_nav", "30", "50000000000", "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAssetRisk" -CallArgs @("alp", "", "25000000000")
    $lockPoolKey = "${AusdRegKey}:${WethRegKey}:30"
    if ((Extract-QuotedString (Query-RealmEval "$AdpLockPath.PrimaryPoolKey()")) -ne $lockPoolKey) {
        Invoke-RealmCall -PkgPath $AdpLockPath -Func "ConfigurePool" -CallArgs @(
            $lockPoolKey,
            $AusdRegKey, "6", "AUSD/USD", "",
            $WethRegKey, "8", "ETH/USD", "weth",
            "1500", "100000000000", "true"
        )
    }

    # 4. Create Isolated Launch Markets (wETH/aUSD, GNOT/aUSD, aUSD/GNOT, sALP/aUSD, ALP/aUSD, ALLP_V2/aUSD)
    $mktsJSON = Extract-QuotedString (Query-RealmEval "$CorePath.ExportMarketsJSON()")
    if ($mktsJSON -notmatch '"coll_asset":"weth"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "1", "weth", $WethRegKey, "8",
            "astro_oracle_v2", "ETH/USD", "AUSD/USD", "WETH_BRIDGE", "", "adaptive_v1",
            "8200", "500000000000", "450000000000", "1000"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"ugnot"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "0", "ugnot", "", "6",
            "astro_oracle_v2", "GNOT/USD", "AUSD/USD", "", "", "adaptive_v1",
            "7500", "350000000000", "300000000000", "1000"
        )
    }
    if ($mktsJSON -notmatch '"loan_asset":"ugnot"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "0", "ugnot", "", "6",
            "1", "ausd", $AusdRegKey, "6",
            "astro_oracle_v2", "AUSD/USD", "GNOT/USD", "", "", "adaptive_v1",
            "7500", "200000000000", "180000000000", "1000"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"salp"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "2", "salp", "salp", "6",
            "perp_nav_v1", "SALP/USD", "AUSD/USD", "", "", "adaptive_v1",
            "7000", "300000000000", "250000000000", "1200"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"alp"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "2", "alp", "alp", "6",
            "perp_nav_v1", "ALP/USD", "AUSD/USD", "", "", "adaptive_v1",
            "6000", "150000000000", "100000000000", "1500"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"allp_v2"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "2", "allp_v2", "allp_v2", "6",
            "astrolock_nav_v2", "ALLP/USD", "AUSD/USD", "", "", "adaptive_v1",
            "4000", "100000000000", "80000000000", "1000"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"stgnot"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "2", "stgnot", "stgnot", "9",
            "stgnot_nav_v1", "STGNOT/USD", "AUSD/USD", "", "", "adaptive_v1",
            "6000", "200000000000", "150000000000", "1000"
        )
    }

    # 5. Parse live MarketIDs, register in Registry & set zero-supply Prime Vault caps
    $mktsParsed = (Extract-QuotedString (Query-RealmEval "$CorePath.ExportMarketsJSON()") | ConvertFrom-Json).markets
    $allpMkt = $mktsParsed | Where-Object { $_.coll_asset -eq "allp_v2" } | Select-Object -First 1
    if ($allpMkt) {
        $boundOut = Extract-QuotedString (Query-RealmEval "$AdpLockPath.BoundMarketID()")
        if ($boundOut -ne $allpMkt.market_id) {
            Invoke-RealmCall -PkgPath $AdpLockPath -Func "SetBoundMarket" -CallArgs @($allpMkt.market_id)
        }
    }
    $stgnotMkt = $mktsParsed | Where-Object { $_.coll_asset -eq "stgnot" } | Select-Object -First 1
    if ($stgnotMkt) {
        Invoke-RealmCall -PkgPath $AdpStgnotPath -Func "TrackMarket" -CallArgs @($stgnotMkt.market_id)
    }
    $regParsed = (Extract-QuotedString (Query-RealmEval "$RegistryPath.ExportRegistryJSON()") | ConvertFrom-Json)
    $regById = @{}
    foreach ($rm in $regParsed.markets) { $regById[$rm.market_id] = $rm }
    $vaultSupplyOut = Query-RealmEval "$VaultPath.TotalSupply()"
    $isZeroSupply = ($vaultSupplyOut -match '\(0\s+int64\)')

    if ($regParsed.active_core -ne $CorePath) {
        Invoke-RealmCall -PkgPath $RegistryPath -Func "SetActiveCore" -CallArgs @($CorePath)
    }
    if ($regParsed.active_vault -ne $VaultPath) {
        Invoke-RealmCall -PkgPath $RegistryPath -Func "SetActiveVault" -CallArgs @($VaultPath)
    }

    if ($isZeroSupply) {
        Invoke-RealmCall -PkgPath $VaultPath -Func "BootstrapFees" -CallArgs @("50", "1000")
    }

    foreach ($m in $mktsParsed) {
        if ($m.coll_asset -eq "allp") {
            # Deprecated v1 market: unverify in registry if still listed as verified
            $existing = $regById[$m.market_id]
            if ($existing -and $existing.verified) {
                Invoke-RealmCall -PkgPath $RegistryPath -Func "RegisterMarket" -CallArgs @($m.market_id, "ALLP (Legacy v1) / AUSD", $CorePath, $VaultPath, "PERP_LP", "false")
            }
            continue
        }
        $label = "$($m.coll_asset.ToUpper()) / $($m.loan_asset.ToUpper())"
        $tier = if ($m.lltv_bps -ge 8000) { "BLUECHIP" } elseif ($m.coll_kind -eq 2) { "PERP_LP" } else { "PRIME" }
        $existing = $regById[$m.market_id]
        if (-not $existing -or $existing.vault_path -ne $VaultPath -or -not $existing.verified) {
            Invoke-RealmCall -PkgPath $RegistryPath -Func "RegisterMarket" -CallArgs @($m.market_id, $label, $CorePath, $VaultPath, $tier, "true")
        }
        if ($isZeroSupply -and $m.loan_asset -eq "ausd" -and $m.coll_asset -ne "allp_v2") {
            $vCap = switch ($m.coll_asset) {
                "weth" { "250000000000" }
                "alp"  { "75000000000" }
                default { "150000000000" }
            }
            Invoke-RealmCall -PkgPath $VaultPath -Func "BootstrapMarketCap" -CallArgs @("core_v1", $m.market_id, $vCap)
        }
    }

    # 6. Verify CheckInvariants() on core_v1, vault_v2, swap_desk_v2, adp_astrolock_v2, storage_pool_v2, storage_vault_v1, adp_stgnot_v1 & storage_grants_v1
    foreach ($invRealm in @($CorePath, $VaultPath, $DeskPath, $AdpLockPath, $StoragePoolPath, $StorageVaultPath, $AdpStgnotPath, $StorageGrantsPath)) {
        $invOut = Query-RealmEval "$invRealm.CheckInvariants()"
        if ($invOut -notmatch '(\(nil|\(undefined\))') {
            throw "CheckInvariants() failed on ${invRealm}: $invOut"
        }
        Write-Host "[OK]   $invRealm.CheckInvariants() == nil" -ForegroundColor Green
    }
    Write-Host "Bootstrap completed successfully." -ForegroundColor Green
}
