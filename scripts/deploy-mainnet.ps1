<#
.SYNOPSIS
    Stages, validates, inspects GPAS status, deploys (Levels 1-5 DAG), and bootstraps AstroLend Mainnet Beta on Gno.land (gnoland-1).
.DESCRIPTION
    Mainnet Beta 1 Scope (21 packages; excludes deprecated *_v1, legacy storage_pool_v2, and adp_astrolock_v2):
      - Level 1 (p/): fp, types, interfaces, math, ttl_v2, storage_if
      - Level 2 (r/): core_v1
      - Level 3 (r/): irm_adaptive, oracle_adapter, adp_perp_lp, swap_desk_v2, registry, bounty_dutch_v2, storage_vault_v2
      - Level 4 (r/): vault_v2, router_v3, ttl_demo_v2, adp_stgnot_v2, storage_grants_v2
      - Level 5 (r/): storage_registry, ttl_showcase_v2

    Modes:
      -CheckGPAS : Read-only RPC pre-flight checking live GPAS status of upstream deps & AstroLend Beta packages (0 GNOT spent).
      -StageOnly : Runs pre-flight gno test (unless -SkipTests), rewrites imports into build/gnoland-1-$Prefix/gno, checks zero leaks, runs `gno list ./...`.
      Broadcast  : Submits Level 1 -> Level 5 with `AllowInert=$true` parking support, writes `.env.mainnet`, `web/public/deployment-mainnet.json`, and `web/public/deployment.json`.
      -Bootstrap : Once all 21 packages are live on-chain, wires Core, Oracle, Perp LP, Swap Desk, Storage Suite v2, Registry, and conservative Beta caps.
#>
[CmdletBinding()]
param(
    [string]$Namespace = "nym-astro000",
    [string]$Prefix = "astrolend_beta",
    [string]$OracleNamespace = "nym-astro000",
    [string]$AusdNamespace = "nym-astro000",
    [string]$AusdPrefix = "astrousd_beta",
    [string]$AusdSymbol = "aUSDb",
    [string]$PerpNamespace = "nym-astro000",
    [string]$PerpPrefix = "astroperp_v2",

    [string]$KeyName = "",
    [SecureString]$Password,
    [string]$PasswordFile = "",
    [switch]$InsecurePasswordStdin,
    [string]$HomeDir = "",

    [string]$ChainID = "gnoland-1",
    [string]$Remote = "https://rpc.gno.land:443",
    [string]$GnoWebUrl = "https://gno.land",
    [string]$CallGasFee = "300000ugnot",
    [string]$CallGasWanted = "60000000",
    [string]$MaxDeposit = "100000000ugnot",
    [string]$GnokeyBin = "gnokey",
    [string]$GnoBin = "gno",

    [bool]$AllowInert = $true,
    [string[]]$Only = @(),
    [string]$GovernanceAdmin = "",

    [switch]$SkipTests,
    [switch]$StageOnly,
    [switch]$SimulateOnly,
    [switch]$CheckGPAS,
    [switch]$Bootstrap,
    [switch]$UpgradeV3
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$Namespace = $Namespace.Trim().Trim('/')
$Prefix = $Prefix.Trim().Trim('/')
$OracleNamespace = $OracleNamespace.Trim().Trim('/')
$AusdNamespace = $AusdNamespace.Trim().Trim('/')
$AusdPrefix = $AusdPrefix.Trim().Trim('/')
$AusdSymbol = $AusdSymbol.Trim()
$PerpNamespace = $PerpNamespace.Trim().Trim('/')
$PerpPrefix = $PerpPrefix.Trim().Trim('/')

if ($Namespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -Namespace '$Namespace'" }
if ($Prefix -notmatch '^[a-z][a-z0-9_]{0,31}$') { throw "Invalid -Prefix '$Prefix'" }
if ($OracleNamespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -OracleNamespace '$OracleNamespace'" }
if ($AusdNamespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -AusdNamespace '$AusdNamespace'" }
if ($AusdPrefix -notmatch '^[a-z][a-z0-9_]{0,31}$') { throw "Invalid -AusdPrefix '$AusdPrefix'" }
if ($AusdSymbol -notmatch '^[A-Za-z0-9_-]{1,11}$') { throw "Invalid -AusdSymbol '$AusdSymbol'" }
if ($PerpNamespace -notmatch '^[a-z0-9][a-z0-9_-]{1,63}$') { throw "Invalid -PerpNamespace '$PerpNamespace'" }
if ($PerpPrefix -notmatch '^[a-z][a-z0-9_]{0,31}$') { throw "Invalid -PerpPrefix '$PerpPrefix'" }
if ($GovernanceAdmin -and $GovernanceAdmin -notmatch '^g1[a-z0-9]{38}$') {
    throw "Invalid -GovernanceAdmin bech32 address '$GovernanceAdmin'"
}

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$GnoRoot = Join-Path $RepoRoot "gno"
$StageRoot = Join-Path $RepoRoot "build\gnoland-1-$Prefix\gno"
$Utf8NoBom = [System.Text.UTF8Encoding]::new($false)

$OnlySet = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::Ordinal)
foreach ($entry in $Only) {
    foreach ($part in ($entry -split ',')) {
        $clean = $part.Trim()
        if ($clean) { [void]$OnlySet.Add($clean) }
    }
}

$AstroLendDag = @(
    # Level 1: Pure stateless packages
    @{ Level = 1; Kind = "p"; Rel = "fp";               GasWanted = "120000000"; GasFee = "200000ugnot" },
    @{ Level = 1; Kind = "p"; Rel = "types";            GasWanted = "120000000"; GasFee = "200000ugnot" },
    @{ Level = 1; Kind = "p"; Rel = "interfaces";       GasWanted = "120000000"; GasFee = "200000ugnot" },
    @{ Level = 1; Kind = "p"; Rel = "math";             GasWanted = "150000000"; GasFee = "250000ugnot" },
    @{ Level = 1; Kind = "p"; Rel = "ttl_v2";           GasWanted = "150000000"; GasFee = "250000ugnot" },
    @{ Level = 1; Kind = "p"; Rel = "storage_if";       GasWanted = "120000000"; GasFee = "200000ugnot" },
    # Level 2: Immutable Core
    @{ Level = 2; Kind = "r"; Rel = "core_v1";          GasWanted = "350000000"; GasFee = "500000ugnot" },
    # Level 3: Pluggable Adapters, Swap Desk, Registry & Storage Vault v2
    @{ Level = 3; Kind = "r"; Rel = "irm_adaptive";     GasWanted = "150000000"; GasFee = "250000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "oracle_adapter";   GasWanted = "180000000"; GasFee = "300000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "adp_perp_lp";      GasWanted = "220000000"; GasFee = "350000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "swap_desk_v2";     GasWanted = "240000000"; GasFee = "350000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "registry";         GasWanted = "180000000"; GasFee = "300000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "bounty_dutch_v2";  GasWanted = "150000000"; GasFee = "250000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "storage_vault_v2"; GasWanted = "400000000"; GasFee = "600000ugnot" },
    # Level 4: Curated Vault, Flash-Loop Router, TTL Demo/Showcase, stGNOT Adapter & Grants
    @{ Level = 4; Kind = "r"; Rel = "vault_v2";         GasWanted = "260000000"; GasFee = "400000ugnot" },
    @{ Level = 4; Kind = "r"; Rel = "router_v3";        GasWanted = "220000000"; GasFee = "350000ugnot" },
    @{ Level = 4; Kind = "r"; Rel = "ttl_demo_v2";      GasWanted = "180000000"; GasFee = "300000ugnot" },
    @{ Level = 4; Kind = "r"; Rel = "adp_stgnot_v2";    GasWanted = "260000000"; GasFee = "400000ugnot" },
    @{ Level = 4; Kind = "r"; Rel = "storage_grants_v2"; GasWanted = "260000000"; GasFee = "400000ugnot" },
    # Level 5: Storage Module Discovery Registry & Multi-Vertical Showcase
    @{ Level = 5; Kind = "r"; Rel = "storage_registry"; GasWanted = "180000000"; GasFee = "300000ugnot" },
    @{ Level = 5; Kind = "r"; Rel = "ttl_showcase_v2";  GasWanted = "200000000"; GasFee = "300000ugnot" }
)

$AstroLendV3UpgradeDag = @(
    # Level 3: Oracle V3 Adapters, Swap Desk V3 & Storage Vault V3
    @{ Level = 3; Kind = "r"; Rel = "oracle_adapter_v3"; GasWanted = "220000000"; GasFee = "350000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "adp_perp_lp_v2";    GasWanted = "240000000"; GasFee = "350000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "swap_desk_v3";      GasWanted = "260000000"; GasFee = "400000ugnot" },
    @{ Level = 3; Kind = "r"; Rel = "storage_vault_v3";  GasWanted = "420000000"; GasFee = "650000ugnot" },
    # Level 4: Router V4, stGNOT Adapter V3 & Storage Grants V3
    @{ Level = 4; Kind = "r"; Rel = "router_v4";         GasWanted = "240000000"; GasFee = "350000ugnot" },
    @{ Level = 4; Kind = "r"; Rel = "adp_stgnot_v3";     GasWanted = "280000000"; GasFee = "450000ugnot" },
    @{ Level = 4; Kind = "r"; Rel = "storage_grants_v3"; GasWanted = "280000000"; GasFee = "450000ugnot" },
    # Level 5: TTL Showcase V3
    @{ Level = 5; Kind = "r"; Rel = "ttl_showcase_v3";   GasWanted = "220000000"; GasFee = "350000ugnot" }
)

$missingPkgs = @()
foreach ($item in ($AstroLendDag + $(if ($UpgradeV3) { $AstroLendV3UpgradeDag } else { @() }))) {
    $srcPath = Join-Path $GnoRoot ("$($item.Kind)\astrolend\" + $item.Rel.Replace("/", "\"))
    if (-not (Test-Path (Join-Path $srcPath "gnomod.toml"))) {
        $missingPkgs += "gno.land/$($item.Kind)/astrolend/$($item.Rel) (missing $srcPath\gnomod.toml)"
    }
}
if ($missingPkgs.Count -gt 0) {
    throw ("Required AstroLend Mainnet Beta DAG packages are missing:`n" + ($missingPkgs -join "`n"))
}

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

function Invoke-GnoQuery {
    param(
        [Parameter(Mandatory = $true)][string]$QueryPath,
        [string]$Data = ""
    )
    $qArgs = @("query", $QueryPath, "-remote=$Remote")
    if ($HomeDir) { $qArgs += "-home=$HomeDir" }
    if ($Data) { $qArgs += "-data=$Data" }

    $maxAttempts = 5
    $transientRegex = 'unexpected node|GetBlockNode|timeout|deadline exceeded|unable to send request|dial tcp|EOF|502|503|504|connection reset|i/o timeout|429'
    for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        try {
            $out = & $GnokeyBin @qArgs 2>&1
            $code = $LASTEXITCODE
        } finally {
            $ErrorActionPreference = $prevPref
        }
        $joined = ($out | Out-String)
        if ($code -eq 0) {
            return [PSCustomObject]@{ ExitCode = 0; Output = $joined }
        }
        if ($joined -match $transientRegex -and $attempt -lt $maxAttempts) {
            Start-Sleep -Seconds 3
            continue
        }
        return [PSCustomObject]@{ ExitCode = $code; Output = $joined }
    }
}

function Get-PackageMeta {
    param([Parameter(Mandatory = $true)][string]$PkgPath)
    $metaRes = Invoke-GnoQuery -QueryPath "vm/qpkgmeta_json" -Data $PkgPath
    if ($metaRes.ExitCode -eq 0 -and $metaRes.Output -match 'data:\s*(\{.*\})') {
        try {
            $parsed = ($Matches[1] | ConvertFrom-Json)
            $st = if ($parsed.PSObject.Properties["status"] -and $parsed.status) { [string]$parsed.status } else { "absent" }
            $ht = if ($parsed.PSObject.Properties["height"] -and $null -ne $parsed.height) { [int64]$parsed.height } else { 0 }
            $rsn = if ($parsed.PSObject.Properties["reason"] -and $parsed.reason) { [string]$parsed.reason } else { "" }
            return [PSCustomObject]@{ path = $PkgPath; status = $st; height = $ht; reason = $rsn }
        } catch {
            # fall through to vm/qfile check
        }
    }
    $qRes = Invoke-GnoQuery -QueryPath "vm/qfile" -Data "$PkgPath/gnomod.toml"
    if ($qRes.ExitCode -eq 0 -and $qRes.Output -match 'module\s*=') {
        return [PSCustomObject]@{ path = $PkgPath; status = "live"; height = 0; reason = "" }
    }
    return [PSCustomObject]@{ path = $PkgPath; status = "absent"; height = 0; reason = "" }
}

if ($CheckGPAS) {
    Write-Host "=== AstroLend Mainnet Beta GPAS Status ($ChainID / $Remote) ===" -ForegroundColor Cyan
    $upstreamSpecs = @(
        @{ Group = "Oracle"; RequiredForSubmit = $true;  Path = "gno.land/p/$OracleNamespace/astrooracle/types_v2" },
        @{ Group = "Oracle"; RequiredForSubmit = $true;  Path = "gno.land/r/$OracleNamespace/astrooracle/oracle_v2" },
        @{ Group = "Oracle"; RequiredForSubmit = $false; Path = "gno.land/r/$OracleNamespace/astrooracle/oracle_v3" },
        @{ Group = "Oracle"; RequiredForSubmit = $false; Path = "gno.land/r/$OracleNamespace/astrooracle/committee" },
        @{ Group = "Oracle"; RequiredForSubmit = $false; Path = "gno.land/r/$OracleNamespace/astrooracle/fee_escrow" },
        @{ Group = "Oracle"; RequiredForSubmit = $true;  Path = "gno.land/r/$OracleNamespace/astrooracle/por_v2" },
        @{ Group = "aUSD";   RequiredForSubmit = $true;  Path = "gno.land/p/$AusdNamespace/$AusdPrefix/fp" },
        @{ Group = "aUSD";   RequiredForSubmit = $true;  Path = "gno.land/p/$AusdNamespace/$AusdPrefix/types" },
        @{ Group = "aUSD";   RequiredForSubmit = $true;  Path = "gno.land/r/$AusdNamespace/$AusdPrefix/ausd" },
        @{ Group = "aUSD";   RequiredForSubmit = $false; Path = "gno.land/r/$AusdNamespace/$AusdPrefix/cdp_engine" },
        @{ Group = "Perp";   RequiredForSubmit = $true;  Path = "gno.land/p/$PerpNamespace/$PerpPrefix/math" },
        @{ Group = "Perp";   RequiredForSubmit = $true;  Path = "gno.land/p/$PerpNamespace/$PerpPrefix/types" },
        @{ Group = "Perp";   RequiredForSubmit = $true;  Path = "gno.land/r/$PerpNamespace/$PerpPrefix/lp_vault" },
        @{ Group = "Perp";   RequiredForSubmit = $true;  Path = "gno.land/r/$PerpNamespace/$PerpPrefix/engine" }
    )

    Write-Host "`n--- Upstream Dependencies ---" -ForegroundColor Yellow
    $ausdTypesLive = $false
    $ausdTokenLive = $false
    $ausdCdpLive = $false
    $allRequiredLive = $true

    foreach ($dep in $upstreamSpecs) {
        $meta = Get-PackageMeta -PkgPath $dep.Path
        $color = switch ($meta.status) { "live" { "Green" } "inert" { "Yellow" } default { "Red" } }
        $extra = @()
        if ($meta.height -gt 0) { $extra += "height=$($meta.height)" }
        if ($meta.reason) { $extra += $meta.reason }
        $extraStr = if ($extra.Count -gt 0) { " ($($extra -join '; '))" } else { "" }
        Write-Host ("  [{0,-6}] {1,-6} {2}{3}" -f $dep.Group, $meta.status.ToUpperInvariant(), $dep.Path, $extraStr) -ForegroundColor $color

        if ($dep.RequiredForSubmit -and $meta.status -ne "live") { $allRequiredLive = $false }
        if ($dep.Path.EndsWith("/$AusdPrefix/types") -and $meta.status -eq "live") { $ausdTypesLive = $true }
        if ($dep.Path.EndsWith("/$AusdPrefix/ausd") -and $meta.status -eq "live") { $ausdTokenLive = $true }
        if ($dep.Path.EndsWith("/$AusdPrefix/cdp_engine") -and $meta.status -eq "live") { $ausdCdpLive = $true }
    }

    Write-Host "`n--- AstroLend Beta Packages ($Namespace/$Prefix, 21 packages) ---" -ForegroundColor Yellow
    $liveCount = 0; $inertCount = 0; $absentCount = 0
    foreach ($item in $AstroLendDag) {
        $pkgPath = "gno.land/$($item.Kind)/$Namespace/$Prefix/$($item.Rel)"
        $meta = Get-PackageMeta -PkgPath $pkgPath
        $color = switch ($meta.status) {
            "live"  { $liveCount++; "Green" }
            "inert" { $inertCount++; "Yellow" }
            default { $absentCount++; "DarkGray" }
        }
        $extra = @()
        if ($meta.height -gt 0) { $extra += "height=$($meta.height)" }
        if ($meta.reason) { $extra += $meta.reason }
        $extraStr = if ($extra.Count -gt 0) { " ($($extra -join '; '))" } else { "" }
        Write-Host ("  [L{0}] {1,-6} {2}{3}" -f $item.Level, $meta.status.ToUpperInvariant(), $pkgPath, $extraStr) -ForegroundColor $color
    }

    Write-Host "`n--- AstroLend Beta V3 Upgrade Realms ($Namespace/$Prefix, 8 realms) ---" -ForegroundColor Yellow
    $v3Live = 0; $v3Inert = 0; $v3Absent = 0
    foreach ($item in $AstroLendV3UpgradeDag) {
        $pkgPath = "gno.land/$($item.Kind)/$Namespace/$Prefix/$($item.Rel)"
        $meta = Get-PackageMeta -PkgPath $pkgPath
        $color = switch ($meta.status) {
            "live"  { $v3Live++; "Green" }
            "inert" { $v3Inert++; "Yellow" }
            default { $v3Absent++; "DarkGray" }
        }
        $extra = @()
        if ($meta.height -gt 0) { $extra += "height=$($meta.height)" }
        if ($meta.reason) { $extra += $meta.reason }
        $extraStr = if ($extra.Count -gt 0) { " ($($extra -join '; '))" } else { "" }
        Write-Host ("  [L{0}] {1,-6} {2}{3}" -f $item.Level, $meta.status.ToUpperInvariant(), $pkgPath, $extraStr) -ForegroundColor $color
    }

    Write-Host "`n--- GPAS Verdict ---" -ForegroundColor Cyan
    Write-Host "  AstroLend Beta V2 base : $liveCount live, $inertCount inert, $absentCount absent (total $($AstroLendDag.Count))"
    Write-Host "  AstroLend Beta V3 add  : $v3Live live, $v3Inert inert, $v3Absent absent (total $($AstroLendV3UpgradeDag.Count))"
    if ($ausdTypesLive -and $ausdTokenLive -and $allRequiredLive) {
        Write-Host "  READY: Upstream minimum dependencies (including $AusdPrefix/types & $AusdPrefix/ausd) are LIVE." -ForegroundColor Green
        if (-not $ausdCdpLive) {
            Write-Host "  NOTE : $AusdPrefix/cdp_engine is not live yet; users cannot mint $AusdSymbol via CDP until CDP chain passes GPAS." -ForegroundColor Yellow
        }
    } else {
        Write-Host "  BLOCKED FOR ACTIVE EXECUTION: Waiting on upstream GPAS (minimum required: $AusdPrefix/types + $AusdPrefix/ausd live)." -ForegroundColor Yellow
        Write-Host "  NOTE : You may still stage (-StageOnly) locally or verify compilation." -ForegroundColor DarkGray
    }
    exit 0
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
    return $t
}

if (-not $SkipTests) {
    Write-Host "=== [1/5] Pre-flight gno test across 18 Mainnet Beta tested packages ===" -ForegroundColor Cyan
    Push-Location $GnoRoot
    try {
        $testPkgs = @(
            "./p/astrolend/fp", "./p/astrolend/math", "./p/astrolend/ttl_v2",
            "./r/astrolend/core_v1", "./r/astrolend/irm_adaptive",
            "./r/astrolend/oracle_adapter", "./r/astrolend/adp_perp_lp",
            "./r/astrolend/swap_desk_v2", "./r/astrolend/registry",
            "./r/astrolend/bounty_dutch_v2", "./r/astrolend/storage_vault_v2",
            "./r/astrolend/vault_v2", "./r/astrolend/router_v3",
            "./r/astrolend/ttl_demo_v2", "./r/astrolend/adp_stgnot_v2",
            "./r/astrolend/storage_grants_v2", "./r/astrolend/storage_registry",
            "./r/astrolend/ttl_showcase_v2"
        )
        if ($UpgradeV3) {
            $testPkgs += @(
                "./p/astrooracle/codec_v3", "./p/astrooracle/verifier_v3",
                "./r/astrooracle/committee", "./r/astrooracle/fee_escrow", "./r/astrooracle/oracle_v3",
                "./r/astrolend/oracle_adapter_v3", "./r/astrolend/adp_perp_lp_v2",
                "./r/astrolend/swap_desk_v3", "./r/astrolend/router_v4",
                "./r/astrolend/storage_vault_v3", "./r/astrolend/adp_stgnot_v3",
                "./r/astrolend/storage_grants_v3", "./r/astrolend/ttl_showcase_v3"
            )
        }
        Invoke-Native -FilePath $GnoBin -Arguments (@("test", "-v", "-p", "1") + $testPkgs)
    } finally {
        Pop-Location
    }
} else {
    Write-Host "=== [1/5] Skipping pre-flight gno test (-SkipTests) ===" -ForegroundColor Yellow
}

Write-Host "=== [2/5] Staging Mainnet Beta workspace in $StageRoot ===" -ForegroundColor Cyan
if (Test-Path $StageRoot) {
    Remove-Item -Recurse -Force $StageRoot
}
New-Item -ItemType Directory -Force -Path $StageRoot | Out-Null
Write-Utf8NoBom -Path (Join-Path $StageRoot "gnowork.toml") -Content "# Staged gnoland-1 Mainnet Beta deployment workspace for AstroLend ($Namespace/$Prefix)`n"

# 2a. Verbatim stdlib & community mirrors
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

# 2b. Live AstroOracle v2 + v3 + por_v2 mirrors
foreach ($oracleRel in @(
    "p\astrooracle\types_v2",
    "p\astrooracle\verifier_v2",
    "p\astrooracle\ringbuf_v2",
    "p\astrooracle\gnoswap_twap",
    "p\astrooracle\codec_v3",
    "p\astrooracle\verifier_v3",
    "r\astrooracle\committee",
    "r\astrooracle\fee_escrow",
    "r\astrooracle\oracle_v2",
    "r\astrooracle\oracle_v3",
    "r\astrooracle\por_v2"
)) {
    $src = Join-Path $GnoRoot $oracleRel
    if (Test-Path $src) {
        $kind = $oracleRel.Substring(0, 1)
        $leaf = Split-Path -Leaf $oracleRel
        Copy-StageDir -SourceDir $src -DestDir (Join-Path $StageRoot "$kind\$OracleNamespace\astrooracle\$leaf") -Transform $RewriteAstroOracle
    }
}

# 2c. Minimal aUSD mirrors (fp, types, ausd only — NO mock_weth or mock_ibcusdc)
foreach ($ausdRel in @(
    "p\ausd\fp",
    "p\ausd\types",
    "r\ausd\ausd"
)) {
    $src = Join-Path $GnoRoot $ausdRel
    if (Test-Path $src) {
        $kind = $ausdRel.Substring(0, 1)
        $sub = $ausdRel.Substring(7)
        Copy-StageDir -SourceDir $src -DestDir (Join-Path $StageRoot "$kind\$AusdNamespace\$AusdPrefix\$sub") -Transform $RewriteAUSD
    }
}

# 2c-bis. Live AstroPerpetual v2 mirrors (NO astrolock or astroswap)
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
        $sub = $perpRel.Substring(12)
        Copy-StageDir -SourceDir $src -DestDir (Join-Path $StageRoot "$kind\$PerpNamespace\$PerpPrefix\$sub") -Transform $RewriteAstroPerp
    }
}

# 2d. Stage 21 AstroLend Mainnet Beta packages (+ 8 V3 upgrade realms when -UpgradeV3)
foreach ($item in $AstroLendDag) {
    $relWin = $item.Rel.Replace("/", "\")
    $src = Join-Path $GnoRoot "$($item.Kind)\astrolend\$relWin"
    $dst = Join-Path $StageRoot "$($item.Kind)\$Namespace\$Prefix\$relWin"
    Copy-StageDir -SourceDir $src -DestDir $dst -Transform $RewriteAstroLend
}
if ($UpgradeV3) {
    foreach ($item in $AstroLendV3UpgradeDag) {
        $relWin = $item.Rel.Replace("/", "\")
        $src = Join-Path $GnoRoot "$($item.Kind)\astrolend\$relWin"
        $dst = Join-Path $StageRoot "$($item.Kind)\$Namespace\$Prefix\$relWin"
        Copy-StageDir -SourceDir $src -DestDir $dst -Transform $RewriteAstroLend
    }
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
    Write-Host "StageOnly complete. Staged Mainnet Beta workspace (21 packages) verified at: $StageRoot" -ForegroundColor Green
    exit 0
}

if ([string]::IsNullOrWhiteSpace($KeyName)) {
    throw "-KeyName is required when broadcasting or simulating."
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
    $transientRegex = 'unexpected node|GetBlockNode|invalid sequence|timeout|deadline exceeded|unable to send request|dial tcp|EOF|502|503|504|connection reset|i/o timeout|429'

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

function Query-RealmEval {
    param([string]$Expr)
    $cliExpr = $Expr.Replace('"', '\"')
    $res = Invoke-GnoQuery -QueryPath "vm/qeval" -Data $cliExpr
    if ($res.ExitCode -ne 0) {
        throw "vm/qeval failed for ${Expr}: $($res.Output)"
    }
    return $res.Output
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
$PerpLpVaultPath = "gno.land/r/$PerpNamespace/$PerpPrefix/lp_vault"
$PerpEnginePath  = "gno.land/r/$PerpNamespace/$PerpPrefix/engine"

foreach ($dep in @($OraclePath, $PorPath, $AusdPath, $PerpLpVaultPath, $PerpEnginePath)) {
    $depMeta = Get-PackageMeta -PkgPath $dep
    if ($depMeta.status -ne "live") {
        if ($AllowInert) {
            Write-Host "[INERT/PENDING] Upstream dependency $dep has status=$($depMeta.status) (-AllowInert)." -ForegroundColor DarkYellow
        } else {
            throw "Required upstream realm is not live on ${ChainID}: $dep (status=$($depMeta.status))"
        }
    }
}

$ExistingManifestPath = Join-Path $RepoRoot "web\public\deployment-mainnet.json"
$ExistingRecords = @{}
if (Test-Path $ExistingManifestPath) {
    $prevManifest = ([System.IO.File]::ReadAllText($ExistingManifestPath, $Utf8NoBom)) | ConvertFrom-Json
    if ($prevManifest -and $prevManifest.packages) {
        foreach ($rec in $prevManifest.packages) {
            if ($rec.pkgPath) { $ExistingRecords[$rec.pkgPath] = $rec }
        }
    }
}

$simFlag = if ($SimulateOnly) { "only" } else { "test" }

if ($UpgradeV3) {
    $OracleV3Path       = "gno.land/r/$OracleNamespace/astrooracle/oracle_v3"
    $CorePath           = "gno.land/r/$Namespace/$Prefix/core_v1"
    $VaultPath          = "gno.land/r/$Namespace/$Prefix/vault_v2"
    $RegistryPath       = "gno.land/r/$Namespace/$Prefix/registry"
    $BountyDutchPath    = "gno.land/r/$Namespace/$Prefix/bounty_dutch_v2"
    $StorageRegPath     = "gno.land/r/$Namespace/$Prefix/storage_registry"

    $AdapterV3Path      = "gno.land/r/$Namespace/$Prefix/oracle_adapter_v3"
    $AdpPerpV2Path      = "gno.land/r/$Namespace/$Prefix/adp_perp_lp_v2"
    $DeskV3Path         = "gno.land/r/$Namespace/$Prefix/swap_desk_v3"
    $StorageVaultV3Path = "gno.land/r/$Namespace/$Prefix/storage_vault_v3"
    $RouterV4Path       = "gno.land/r/$Namespace/$Prefix/router_v4"
    $AdpStgnotV3Path    = "gno.land/r/$Namespace/$Prefix/adp_stgnot_v3"
    $GrantsV3Path       = "gno.land/r/$Namespace/$Prefix/storage_grants_v3"
    $ShowcaseV3Path     = "gno.land/r/$Namespace/$Prefix/ttl_showcase_v3"

    $AdapterV3Addr      = Derive-GnoPkgAddress $AdapterV3Path
    $AdpPerpV2Addr      = Derive-GnoPkgAddress $AdpPerpV2Path
    $DeskV3Addr         = Derive-GnoPkgAddress $DeskV3Path
    $StorageVaultV3Addr = Derive-GnoPkgAddress $StorageVaultV3Path
    $RouterV4Addr       = Derive-GnoPkgAddress $RouterV4Path
    $AdpStgnotV3Addr    = Derive-GnoPkgAddress $AdpStgnotV3Path
    $GrantsV3Addr       = Derive-GnoPkgAddress $GrantsV3Path
    $ShowcaseV3Addr     = Derive-GnoPkgAddress $ShowcaseV3Path

    $oracleV3Meta = Get-PackageMeta -PkgPath $OracleV3Path
    if ($oracleV3Meta.status -ne "live") {
        throw "Required upstream oracle_v3 is not live on ${ChainID}: $OracleV3Path (status=$($oracleV3Meta.status))"
    }

    Write-Host "=== [5/5] Submitting 8 AstroLend Oracle V3 upgrade realms to $ChainID ($Remote) [simulate=$simFlag, allowInert=$AllowInert] ===" -ForegroundColor Cyan
    $V3Records = New-Object System.Collections.Generic.List[object]
    $AllV3Live = $true

    $PrevV3Map = @{}
    if (Test-Path $ExistingManifestPath) {
        $pm = ([System.IO.File]::ReadAllText($ExistingManifestPath, $Utf8NoBom)) | ConvertFrom-Json
        if ($pm -and $pm.PSObject.Properties["v3Upgrade"] -and $pm.v3Upgrade -and $pm.v3Upgrade.packages) {
            foreach ($rec in $pm.v3Upgrade.packages) {
                if ($rec.pkgPath) { $PrevV3Map[$rec.pkgPath] = $rec }
            }
        }
    }

    foreach ($item in $AstroLendV3UpgradeDag) {
        $pkgPath = "gno.land/$($item.Kind)/$Namespace/$Prefix/$($item.Rel)"
        $pkgDir  = Join-Path $StageRoot ("$($item.Kind)\$Namespace\$Prefix\" + $item.Rel.Replace("/", "\"))
        $derived = Derive-GnoPkgAddress $pkgPath

        if (-not $SimulateOnly) {
            $curMeta = Get-PackageMeta -PkgPath $pkgPath
            if ($curMeta.status -eq "live") {
                Write-Host "[ACTIVE] L$($item.Level) already live: $pkgPath" -ForegroundColor Green
                $prevTx = if ($PrevV3Map.ContainsKey($pkgPath)) { $PrevV3Map[$pkgPath].txHash } else { "" }
                $prevGas = if ($PrevV3Map.ContainsKey($pkgPath)) { $PrevV3Map[$pkgPath].gasUsed } else { 0 }
                $ht = if ($curMeta.height -gt 0) { $curMeta.height } elseif ($PrevV3Map.ContainsKey($pkgPath)) { $PrevV3Map[$pkgPath].height } else { 0 }
                $V3Records.Add([ordered]@{ pkgPath = $pkgPath; address = $derived; level = $item.Level; status = "active"; height = $ht; txHash = $prevTx; gasUsed = $prevGas; gasFee = $item.GasFee })
                continue
            }
            if ($curMeta.status -eq "inert") {
                Write-Host "[INERT] L$($item.Level) already parked inert (height=$($curMeta.height)): $pkgPath" -ForegroundColor Cyan
                $AllV3Live = $false
                $prevTx = if ($PrevV3Map.ContainsKey($pkgPath)) { $PrevV3Map[$pkgPath].txHash } else { "" }
                $prevGas = if ($PrevV3Map.ContainsKey($pkgPath)) { $PrevV3Map[$pkgPath].gasUsed } else { 0 }
                $V3Records.Add([ordered]@{ pkgPath = $pkgPath; address = $derived; level = $item.Level; status = "inert"; height = $curMeta.height; txHash = $prevTx; gasUsed = $prevGas; gasFee = $item.GasFee })
                continue
            }
        }

        $addArgs = @(
            "maketx", "addpkg",
            "-pkgpath=$pkgPath",
            "-pkgdir=$pkgDir",
            "-chainid=$ChainID",
            "-remote=$Remote",
            "-gas-fee=$($item.GasFee)",
            "-gas-wanted=$($item.GasWanted)",
            "-simulate=$simFlag"
        )
        if (-not $SimulateOnly) { $addArgs += "-broadcast" }
        if ($MaxDeposit) { $addArgs += "-max-deposit=$MaxDeposit" }
        $addArgs += @("--", $KeyName)

        Write-Host "[ADD]  L$($item.Level) $pkgPath (gas-wanted=$($item.GasWanted), gas-fee=$($item.GasFee))" -ForegroundColor Green
        $txOut = Invoke-GnoKeyTx -TxArgs $addArgs
        if ($SimulateOnly) {
            $AllV3Live = $false
            $V3Records.Add([ordered]@{ pkgPath = $pkgPath; address = $derived; level = $item.Level; status = "simulated"; height = 0; txHash = ""; gasUsed = 0; gasFee = $item.GasFee })
            continue
        }
        $txHeight = if ($txOut -match 'HEIGHT:\s*(\d+)') { [int64]$Matches[1] } else { 0 }
        $txHash   = if ($txOut -match 'TX HASH:\s*([^\r\n]+)') { $Matches[1].Trim() } else { "" }
        $txGas    = if ($txOut -match 'GAS USED:\s*(\d+)') { [int64]$Matches[1] } else { 0 }
        Start-Sleep -Seconds 5
        $postMeta = Get-PackageMeta -PkgPath $pkgPath
        if ($postMeta.status -eq "live") {
            Write-Host "[ACTIVE] L$($item.Level) $pkgPath (Height=$txHeight TX=$txHash Gas=$txGas)" -ForegroundColor Green
            $V3Records.Add([ordered]@{ pkgPath = $pkgPath; address = $derived; level = $item.Level; status = "active"; height = $txHeight; txHash = $txHash; gasUsed = $txGas; gasFee = $item.GasFee })
        } elseif ($AllowInert) {
            Write-Host "[PARKED (inert)] L$($item.Level) $pkgPath (Height=$txHeight TX=$txHash Gas=$txGas)" -ForegroundColor Cyan
            $AllV3Live = $false
            $V3Records.Add([ordered]@{ pkgPath = $pkgPath; address = $derived; level = $item.Level; status = "inert"; height = $txHeight; txHash = $txHash; gasUsed = $txGas; gasFee = $item.GasFee })
        } else {
            throw "V3 realm $pkgPath remained $($postMeta.status) and -AllowInert is false."
        }
    }

    if ($SimulateOnly) {
        Write-Host "UpgradeV3 -SimulateOnly complete." -ForegroundColor Green
        exit 0
    }

    # Update manifest preserving active v2 pointers until ALL 8 V3 realms are LIVE and bootstrapped
    $manifestObj = ([System.IO.File]::ReadAllText($ExistingManifestPath, $Utf8NoBom)) | ConvertFrom-Json
    $v3Section = [ordered]@{
        oracleVersion   = "v3"
        oracleV3        = $OracleV3Path
        status          = if ($AllV3Live) { "active" } else { "inert" }
        submittedAtUtc  = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        packages        = $V3Records
    }
    if (-not $manifestObj.realms.PSObject.Properties["oracleV3"]) {
        $manifestObj.realms | Add-Member -NotePropertyName "oracleV3" -NotePropertyValue $OracleV3Path
    } else {
        $manifestObj.realms.oracleV3 = $OracleV3Path
    }
    if ($manifestObj.PSObject.Properties["v3Upgrade"]) {
        $manifestObj.v3Upgrade = $v3Section
    } else {
        $manifestObj | Add-Member -NotePropertyName "v3Upgrade" -NotePropertyValue $v3Section
    }

    $PrimaryDeployJsonPath = Join-Path $RepoRoot "web\public\deployment.json"

    if ($Bootstrap -and $AllV3Live) {
        Write-Host "=== Bootstrapping AstroLend Oracle V3 Realms & Migrating Zero-TVL Markets ===" -ForegroundColor Cyan
        function Invoke-V3Call {
            param([string]$PkgPath, [string]$Func, [string[]]$CallArgs)
            $callCmd = @("maketx", "call", "-pkgpath=$PkgPath", "-func=$Func")
            foreach ($ca in $CallArgs) { $callCmd += "-args=$ca" }
            $callCmd += @("-chainid=$ChainID", "-remote=$Remote", "-gas-fee=$CallGasFee", "-gas-wanted=$CallGasWanted", "-simulate=test", "-broadcast")
            if ($MaxDeposit) { $callCmd += "-max-deposit=$MaxDeposit" }
            $callCmd += @("--", $KeyName)
            Write-Host "[CALL] $PkgPath.$Func($($CallArgs -join ', '))" -ForegroundColor Green
            $null = Invoke-GnoKeyTx -TxArgs $callCmd
        }

        $AusdRegKey = Extract-QuotedString (Query-RealmEval "$AusdPath.GetRegistryKey()")

        # 1. Authorize V3 modules in core_v1
        foreach ($modAddr in @($AdapterV3Addr, $AdpPerpV2Addr, $AdpStgnotV3Addr, $RouterV4Addr)) {
            if ((Query-RealmEval "$CorePath.IsModuleAuthorized(`"$modAddr`")") -notmatch '\(true\s+bool\)') {
                Invoke-V3Call -PkgPath $CorePath -Func "AuthorizeModule" -CallArgs @($modAddr, "true")
            }
        }
        if ((Query-RealmEval "$CorePath.IsUgnotForwarder(`"$RouterV4Addr`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $CorePath -Func "AuthorizeUgnotForwarder" -CallArgs @($RouterV4Addr, "true")
        }

        # 2. Configure oracle_adapter_v3 + register astro_oracle_v3
        foreach ($feed in @("ETH/USD", "GNOT/USD")) {
            Invoke-V3Call -PkgPath $AdapterV3Path -Func "ConfigureFeed" -CallArgs @($feed, "300", "3600", "0")
        }
        Invoke-V3Call -PkgPath $AdapterV3Path -Func "ConfigureFeed" -CallArgs @("USDC/USD", "3600", "3600", "0")
        Invoke-V3Call -PkgPath $AdapterV3Path -Func "ConfigureFixedPegFeed" -CallArgs @("AUSD/USD", "100000000", "USDC/USD", "98500000")
        if ((Query-RealmEval "$CorePath.HasOracle(`"astro_oracle_v3`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $AdapterV3Path -Func "RegisterInCore" -CallArgs @("astro_oracle_v3")
        }

        # 3. Configure adp_perp_lp_v2 & adp_stgnot_v3
        $perpMktsObj = Extract-QuotedString (Query-RealmEval "$PerpEnginePath.ExportMarketsJSON()") | ConvertFrom-Json
        $perpIds = @($perpMktsObj.markets | ForEach-Object { $_.market_id } | Where-Object { $_ })
        if ($perpIds.Count -gt 0) {
            Invoke-V3Call -PkgPath $AdpPerpV2Path -Func "SetTrackedMarketsCSV" -CallArgs @(($perpIds -join ","))
        }
        if ((Query-RealmEval "$CorePath.HasOracle(`"perp_nav_v2`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $AdpPerpV2Path -Func "RegisterInCore" -CallArgs @()
        }
        if ((Query-RealmEval "$CorePath.HasOracle(`"stgnot_nav_v3`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $AdpStgnotV3Path -Func "RegisterInCore" -CallArgs @()
        }

        # 4. Wire swap_desk_v3
        if ((Query-RealmEval "$DeskV3Path.IsCallerAuthorized(`"$RouterV4Addr`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $DeskV3Path -Func "AuthorizeCaller" -CallArgs @($RouterV4Addr, "true")
        }
        Invoke-V3Call -PkgPath $DeskV3Path -Func "SetDeskRiskParams" -CallArgs @("45", "300", "")
        $deskJSON = Extract-QuotedString (Query-RealmEval "$DeskV3Path.ExportSwapDeskJSON()")
        if ($deskJSON -notmatch '"asset_id":"ugnot"') {
            Invoke-V3Call -PkgPath $DeskV3Path -Func "ConfigureAsset" -CallArgs @("ugnot", "0", "", "6", "GNOT/USD", "adapter", "20", "100000000000", "true")
            Invoke-V3Call -PkgPath $DeskV3Path -Func "ConfigureAssetRisk" -CallArgs @("ugnot", "", "20000000000")
        }
        if ($deskJSON -notmatch '"asset_id":"salp"') {
            Invoke-V3Call -PkgPath $DeskV3Path -Func "ConfigureAsset" -CallArgs @("salp", "2", "salp_v2", "6", "SALP/USD", "perp_nav", "20", "100000000000", "true")
            Invoke-V3Call -PkgPath $DeskV3Path -Func "ConfigureAssetRisk" -CallArgs @("salp", "", "20000000000")
        }
        if ($deskJSON -notmatch '"asset_id":"alp"') {
            Invoke-V3Call -PkgPath $DeskV3Path -Func "ConfigureAsset" -CallArgs @("alp", "2", "alp_v2", "6", "ALP/USD", "perp_nav", "30", "50000000000", "true")
            Invoke-V3Call -PkgPath $DeskV3Path -Func "ConfigureAssetRisk" -CallArgs @("alp", "", "10000000000")
        }

        # 5. Wire storage_vault_v3 & storage_registry
        Invoke-V3Call -PkgPath $StorageVaultV3Path -Func "UseDefaultDutchBounty" -CallArgs @()
        if ((Query-RealmEval "$StorageVaultV3Path.IsPaymasterAuthorized(`"$GrantsV3Addr`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $StorageVaultV3Path -Func "AuthorizePaymaster" -CallArgs @($GrantsV3Addr, "true")
        }
        if ((Query-RealmEval "$StorageVaultV3Path.IsShareOperatorAuthorized(`"$AdpStgnotV3Addr`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $StorageVaultV3Path -Func "AuthorizeShareOperator" -CallArgs @($AdpStgnotV3Addr, "true")
        }
        if ((Query-RealmEval "$StorageVaultV3Path.IsPrunableApproved(`"$ShowcaseV3Path`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $StorageVaultV3Path -Func "ApprovePrunableRealm" -CallArgs @($ShowcaseV3Path, "true")
        }
        $adminOut = Query-RealmEval "$StorageVaultV3Path.Admin()"
        $SponsorAdminAddr = if ($adminOut -match '(g1[a-z0-9]{38})') { $Matches[1] } else { "" }
        if ($SponsorAdminAddr -and (Query-RealmEval "$StorageVaultV3Path.IsSponsorApproved(`"$SponsorAdminAddr`")") -notmatch '\(true\s+bool\)') {
            Invoke-V3Call -PkgPath $StorageVaultV3Path -Func "ApproveSponsor" -CallArgs @($SponsorAdminAddr, "true")
        }
        $srOut = Extract-QuotedString (Query-RealmEval "$StorageRegPath.ExportStorageRegistryJSON()")
        $srObj = $srOut | ConvertFrom-Json
        if ($srObj.active_vault -eq $StorageVaultV3Path -and $srObj.active_stgnot_adapter -eq $AdpStgnotV3Path -and $srObj.active_grants -eq $GrantsV3Path -and $srObj.active_showcase -eq $ShowcaseV3Path) {
            Write-Host "[SKIP] storage_registry already points to V3 storage suite." -ForegroundColor Yellow
        } elseif ($srObj.active_vault) {
            Invoke-V3Call -PkgPath $StorageRegPath -Func "ProposeModules" -CallArgs @($StorageVaultV3Path, $BountyDutchPath, $AdpStgnotV3Path, $GrantsV3Path, "", $ShowcaseV3Path, "")
            Write-Host "[TIMELOCK] storage_registry.ProposeModules submitted (call AcceptModules() after 24h timelock)." -ForegroundColor Yellow
        } else {
            Invoke-V3Call -PkgPath $StorageRegPath -Func "SetModules" -CallArgs @($StorageVaultV3Path, $BountyDutchPath, $AdpStgnotV3Path, $GrantsV3Path, "", $ShowcaseV3Path, "")
        }

        # 6. Check old v2 markets are zero-TVL & vault_v2 has zero supply before retiring
        $oldMkts = (Extract-QuotedString (Query-RealmEval "$CorePath.ExportMarketsJSON()") | ConvertFrom-Json).markets
        $v2Mkts = @($oldMkts | Where-Object { $_.oracle_id -in @("astro_oracle_v2","perp_nav_v1","stgnot_nav_v2") })
        $vaultSupplyOut = Query-RealmEval "$VaultPath.TotalSupply()"
        $isZeroSupply = ($vaultSupplyOut -match '\(0\s+int64\)')
        if (-not $isZeroSupply) {
            throw "vault_v2 TotalSupply is non-zero ($vaultSupplyOut); refusing automatic queue rotation."
        }
        foreach ($om in $v2Mkts) {
            if ([uint64]$om.total_supply_assets -gt 0 -or [uint64]$om.total_borrow_assets -gt 0) {
                throw "Old v2 market $($om.market_id) has non-zero TVL/debt; refusing automatic pause."
            }
        }

        # 7. Create 5 V3 markets
        $hasV3Gnot = @($oldMkts | Where-Object { $_.oracle_id -eq "astro_oracle_v3" -and $_.coll_asset -eq "ugnot" }).Count -gt 0
        if (-not $hasV3Gnot) {
            Invoke-V3Call -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @("1","ausd",$AusdRegKey,"6","0","ugnot","","6","astro_oracle_v3","GNOT/USD","AUSD/USD","","","adaptive_v1","7500","50000000000","40000000000","1000")
        }
        $hasV3Ausd = @($oldMkts | Where-Object { $_.oracle_id -eq "astro_oracle_v3" -and $_.loan_asset -eq "ugnot" }).Count -gt 0
        if (-not $hasV3Ausd) {
            Invoke-V3Call -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @("0","ugnot","","6","1","ausd",$AusdRegKey,"6","astro_oracle_v3","AUSD/USD","GNOT/USD","","","adaptive_v1","7500","25000000000","20000000000","1000")
        }
        $hasV3Salp = @($oldMkts | Where-Object { $_.oracle_id -eq "perp_nav_v2" -and $_.coll_asset -eq "salp" }).Count -gt 0
        if (-not $hasV3Salp) {
            Invoke-V3Call -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @("1","ausd",$AusdRegKey,"6","2","salp","salp_v2","6","perp_nav_v2","SALP/USD","AUSD/USD","","","adaptive_v1","7000","50000000000","40000000000","1200")
        }
        $hasV3Alp = @($oldMkts | Where-Object { $_.oracle_id -eq "perp_nav_v2" -and $_.coll_asset -eq "alp" }).Count -gt 0
        if (-not $hasV3Alp) {
            Invoke-V3Call -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @("1","ausd",$AusdRegKey,"6","2","alp","alp_v2","6","perp_nav_v2","ALP/USD","AUSD/USD","","","adaptive_v1","6000","25000000000","20000000000","1500")
        }
        $hasV3Stg = @($oldMkts | Where-Object { $_.oracle_id -eq "stgnot_nav_v3" -and $_.coll_asset -eq "stgnot" }).Count -gt 0
        if (-not $hasV3Stg) {
            Invoke-V3Call -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @("1","ausd",$AusdRegKey,"6","2","stgnot","stgnot_v3","9","stgnot_nav_v3","STGNOT/USD","AUSD/USD","","","adaptive_v1","6000","50000000000","40000000000","1000")
        }

        $allMkts = (Extract-QuotedString (Query-RealmEval "$CorePath.ExportMarketsJSON()") | ConvertFrom-Json).markets
        $newV3Mkts = @($allMkts | Where-Object { $_.oracle_id -in @("astro_oracle_v3","perp_nav_v2","stgnot_nav_v3") })
        $newStg = $newV3Mkts | Where-Object { $_.coll_asset -eq "stgnot" } | Select-Object -First 1
        if ($newStg) {
            Invoke-V3Call -PkgPath $AdpStgnotV3Path -Func "TrackMarket" -CallArgs @($newStg.market_id)
        }

        # 8. Pause old 0-TVL v2 markets & zero their vault_v2 caps before purging queue (idempotent)
        $vaultObj = Extract-QuotedString (Query-RealmEval "$VaultPath.ExportVaultJSON()") | ConvertFrom-Json
        $activeCaps = @{}
        if ($vaultObj.allocations) {
            foreach ($al in $vaultObj.allocations) {
                $activeCaps[$al.market_id] = [uint64]$al.cap_assets
            }
        }
        foreach ($om in $v2Mkts) {
            if (-not ($om.supply_paused -and $om.borrow_paused)) {
                Invoke-V3Call -PkgPath $CorePath -Func "SetMarketPause" -CallArgs @($om.market_id, "true", "true")
            }
            Invoke-V3Call -PkgPath $RegistryPath -Func "RegisterMarket" -CallArgs @($om.market_id, "$($om.coll_asset.ToUpper()) / $($om.loan_asset.ToUpper()) (v2)", $CorePath, $VaultPath, "DEPRECATED", "false")
            if ($om.loan_asset -eq "ausd" -and $activeCaps.ContainsKey($om.market_id) -and $activeCaps[$om.market_id] -gt 0) {
                Invoke-V3Call -PkgPath $VaultPath -Func "SubmitCap" -CallArgs @("core_v1", $om.market_id, "0")
            }
        }
        if ($vaultObj.withdraw_queue -and @($vaultObj.withdraw_queue).Count -gt 0) {
            $hasOnlyV2 = $true
            foreach ($wq in @($vaultObj.withdraw_queue)) {
                $wqMktId = ($wq -split ':')[-1]
                if (@($v2Mkts | Where-Object { $_.market_id -eq $wqMktId }).Count -eq 0) { $hasOnlyV2 = $false }
            }
            if ($hasOnlyV2) {
                Invoke-V3Call -PkgPath $VaultPath -Func "SetQueuesCSV" -CallArgs @("", "")
            }
        }

        # 9. Register V3 markets & bootstrap vault_v2 caps
        foreach ($nm in $newV3Mkts) {
            $label = "$($nm.coll_asset.ToUpper()) / $($nm.loan_asset.ToUpper())"
            $tier = if ($nm.coll_kind -eq 2) { "PERP_LP" } else { "PRIME" }
            Invoke-V3Call -PkgPath $RegistryPath -Func "RegisterMarket" -CallArgs @($nm.market_id, $label, $CorePath, $VaultPath, $tier, "true")
            if ($nm.loan_asset -eq "ausd") {
                $vCap = if ($nm.coll_asset -eq "alp") { "15000000000" } else { "25000000000" }
                Invoke-V3Call -PkgPath $VaultPath -Func "BootstrapMarketCap" -CallArgs @("core_v1", $nm.market_id, $vCap)
            }
        }

        # 10. CheckInvariants across all active realms
        foreach ($invRealm in @($CorePath, $VaultPath, $DeskV3Path, $AdpPerpV2Path, $StorageVaultV3Path, $AdpStgnotV3Path, $GrantsV3Path)) {
            $invOut = Query-RealmEval "$invRealm.CheckInvariants()"
            if ($invOut -notmatch '(\(nil|\(undefined\))') {
                throw "CheckInvariants() failed on ${invRealm}: $invOut"
            }
            Write-Host "[OK]   $invRealm.CheckInvariants() == nil" -ForegroundColor Green
        }

        # 11. Flip top-level manifest pointers, addresses & .env.mainnet to V3!
        if ($manifestObj.PSObject.Properties["oracleVersion"]) { $manifestObj.oracleVersion = "v3" } else { $manifestObj | Add-Member -NotePropertyName "oracleVersion" -NotePropertyValue "v3" }
        $manifestObj.realms.oracleAdapter   = $AdapterV3Path
        $manifestObj.realms.adpPerpLp       = $AdpPerpV2Path
        $manifestObj.realms.swapDesk        = $DeskV3Path
        $manifestObj.realms.swapDeskV2      = $DeskV3Path
        $manifestObj.realms.router          = $RouterV4Path
        $manifestObj.realms.routerV3        = $RouterV4Path
        $manifestObj.realms.storageVault    = $StorageVaultV3Path
        $manifestObj.realms.storageVaultV2  = $StorageVaultV3Path
        $manifestObj.realms.adpStgnot       = $AdpStgnotV3Path
        $manifestObj.realms.adpStgnotV2     = $AdpStgnotV3Path
        $manifestObj.realms.storageGrants   = $GrantsV3Path
        $manifestObj.realms.storageGrantsV2 = $GrantsV3Path
        $manifestObj.realms.ttlShowcase     = $ShowcaseV3Path
        $manifestObj.realms.ttlShowcaseV2   = $ShowcaseV3Path
        $manifestObj.addresses.oracleAdapter   = $AdapterV3Addr
        $manifestObj.addresses.adpPerpLp       = $AdpPerpV2Addr
        $manifestObj.addresses.swapDesk        = $DeskV3Addr
        $manifestObj.addresses.swapDeskV2      = $DeskV3Addr
        $manifestObj.addresses.router          = $RouterV4Addr
        $manifestObj.addresses.routerV3        = $RouterV4Addr
        $manifestObj.addresses.storageVault    = $StorageVaultV3Addr
        $manifestObj.addresses.storageVaultV2  = $StorageVaultV3Addr
        $manifestObj.addresses.adpStgnot       = $AdpStgnotV3Addr
        $manifestObj.addresses.adpStgnotV2     = $AdpStgnotV3Addr
        $manifestObj.addresses.storageGrants   = $GrantsV3Addr
        $manifestObj.addresses.storageGrantsV2 = $GrantsV3Addr
        $manifestObj.addresses.ttlShowcase     = $ShowcaseV3Addr
        $manifestObj.addresses.ttlShowcaseV2   = $ShowcaseV3Addr
        $v3Section.bootstrappedAtUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

        $EnvPathV3 = Join-Path $RepoRoot ".env.mainnet"
        if (Test-Path $EnvPathV3) {
            $envTxt = [System.IO.File]::ReadAllText($EnvPathV3, $Utf8NoBom)
            $envUpdates = [ordered]@{
                ASTROLEND_ORACLE_VERSION         = "v3"
                ASTROLEND_ORACLE_V3_REALM        = $OracleV3Path
                ASTROLEND_ADAPTER_REALM          = $AdapterV3Path
                ASTROLEND_ADP_PERP_LP_REALM      = $AdpPerpV2Path
                ASTROLEND_SWAP_DESK_REALM        = $DeskV3Path
                ASTROLEND_ROUTER_REALM           = $RouterV4Path
                ASTROLEND_STORAGE_VAULT_REALM    = $StorageVaultV3Path
                ASTROLEND_ADP_STGNOT_REALM       = $AdpStgnotV3Path
                ASTROLEND_STORAGE_GRANTS_REALM   = $GrantsV3Path
                ASTROLEND_TTL_SHOWCASE_REALM     = $ShowcaseV3Path
                ASTROLEND_DESK_ADDR              = $DeskV3Addr
                ASTROLEND_ROUTER_ADDR            = $RouterV4Addr
                ASTROLEND_STORAGE_VAULT_ADDR     = $StorageVaultV3Addr
                ASTROLEND_ADP_STGNOT_ADDR        = $AdpStgnotV3Addr
                ASTROLEND_STORAGE_GRANTS_ADDR    = $GrantsV3Addr
            }
            foreach ($k in $envUpdates.Keys) {
                $val = $envUpdates[$k]
                if ($envTxt -match "(?m)^$k=") {
                    $envTxt = [regex]::Replace($envTxt, "(?m)^$k=.*$", "$k=$val")
                } else {
                    $envTxt = $envTxt.TrimEnd() + "`n$k=$val`n"
                }
            }
            Write-Utf8NoBom -Path $EnvPathV3 -Content $envTxt
            Write-Host "Updated $EnvPathV3 to Oracle V3" -ForegroundColor Green
        }
        Write-Host "AstroLend Oracle V3 bootstrap & migration completed!" -ForegroundColor Green
    } elseif ($Bootstrap -and -not $AllV3Live) {
        Write-Host "[SKIP BOOTSTRAP] Some V3 upgrade realms are still inert on GPAS. Active v2 pointers preserved in manifest." -ForegroundColor Yellow
    }

    $manifestJson = ($manifestObj | ConvertTo-Json -Depth 6) + "`n"
    Write-Utf8NoBom -Path $ExistingManifestPath -Content $manifestJson
    Write-Utf8NoBom -Path $PrimaryDeployJsonPath -Content $manifestJson
    Write-Host "Updated $ExistingManifestPath and $PrimaryDeployJsonPath (AllV3Live=$AllV3Live)" -ForegroundColor Green
    exit 0
}

Write-Host "=== [5/5] Deploying 21 AstroLend Beta packages (L1 -> L5) to $ChainID ($Remote) [simulate=$simFlag, allowInert=$AllowInert] ===" -ForegroundColor Cyan

$DeploymentRecords = New-Object System.Collections.Generic.List[object]
$AllActive = $true
$ProductionActive = $true
$TTLDemoLive = $false

foreach ($item in $AstroLendDag) {
    $pkgPath = "gno.land/$($item.Kind)/$Namespace/$Prefix/$($item.Rel)"
    $pkgDir  = Join-Path $StageRoot ("$($item.Kind)\$Namespace\$Prefix\" + $item.Rel.Replace("/", "\"))

    if ($OnlySet.Count -gt 0 -and -not $OnlySet.Contains($item.Rel)) {
        if ($ExistingRecords.ContainsKey($pkgPath)) {
            $prevRec = $ExistingRecords[$pkgPath]
            if ($prevRec.status -ne "active" -and $prevRec.status -ne "live") {
                $AllActive = $false
                if ($item.Rel -ne "ttl_demo_v2") { $ProductionActive = $false }
            } elseif ($item.Rel -eq "ttl_demo_v2") {
                $TTLDemoLive = $true
            }
            $DeploymentRecords.Add([ordered]@{
                pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = $prevRec.status; height = $prevRec.height; txHash = $prevRec.txHash; gasUsed = $prevRec.gasUsed; gasFee = $prevRec.gasFee
            })
            Write-Host "[KEEP] L$($item.Level) preserved existing record: $pkgPath (status=$($prevRec.status))" -ForegroundColor DarkGray
        } else {
            $AllActive = $false
            if ($item.Rel -ne "ttl_demo_v2") { $ProductionActive = $false }
            Write-Host "[SKIP] L$($item.Level) excluded by -Only: $pkgPath" -ForegroundColor DarkGray
        }
        continue
    }

    if (-not $SimulateOnly) {
        $curMeta = Get-PackageMeta -PkgPath $pkgPath
        if ($curMeta.status -eq "live") {
            Write-Host "[SKIP] L$($item.Level) already live: $pkgPath" -ForegroundColor Yellow
            if ($item.Rel -eq "ttl_demo_v2") { $TTLDemoLive = $true }
            $prevTxHash = if ($ExistingRecords.ContainsKey($pkgPath)) { $ExistingRecords[$pkgPath].txHash } else { "" }
            $prevGas = if ($ExistingRecords.ContainsKey($pkgPath)) { $ExistingRecords[$pkgPath].gasUsed } else { 0 }
            $recHeight = if ($curMeta.height -gt 0) { $curMeta.height } elseif ($ExistingRecords.ContainsKey($pkgPath)) { $ExistingRecords[$pkgPath].height } else { 0 }
            $DeploymentRecords.Add([ordered]@{
                pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "active"; height = $recHeight; txHash = $prevTxHash; gasUsed = $prevGas; gasFee = $item.GasFee
            })
            continue
        }
        if ($curMeta.status -eq "inert") {
            Write-Host "[INERT] L$($item.Level) already parked inert on-chain (height=$($curMeta.height)): $pkgPath" -ForegroundColor Cyan
            $AllActive = $false
            if ($item.Rel -ne "ttl_demo_v2") { $ProductionActive = $false }
            $prevTxHash = if ($ExistingRecords.ContainsKey($pkgPath)) { $ExistingRecords[$pkgPath].txHash } else { "" }
            $prevGas = if ($ExistingRecords.ContainsKey($pkgPath)) { $ExistingRecords[$pkgPath].gasUsed } else { 0 }
            $DeploymentRecords.Add([ordered]@{
                pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "inert"; height = $curMeta.height; txHash = $prevTxHash; gasUsed = $prevGas; gasFee = $item.GasFee
            })
            continue
        }
    }

    $addArgs = @(
        "maketx", "addpkg",
        "-pkgpath=$pkgPath",
        "-pkgdir=$pkgDir",
        "-chainid=$ChainID",
        "-remote=$Remote",
        "-gas-fee=$($item.GasFee)",
        "-gas-wanted=$($item.GasWanted)",
        "-simulate=$simFlag"
    )
    if (-not $SimulateOnly) {
        $addArgs += "-broadcast"
    }
    if ($MaxDeposit) { $addArgs += "-max-deposit=$MaxDeposit" }
    $addArgs += @("--", $KeyName)

    Write-Host "[ADD]  L$($item.Level) $pkgPath (gas-wanted=$($item.GasWanted), gas-fee=$($item.GasFee))" -ForegroundColor Green
    $txOut = Invoke-GnoKeyTx -TxArgs $addArgs

    if ($SimulateOnly) {
        $AllActive = $false
        if ($item.Rel -ne "ttl_demo_v2") { $ProductionActive = $false }
        $DeploymentRecords.Add([ordered]@{
            pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "simulated"; height = 0; txHash = ""; gasUsed = 0; gasFee = $item.GasFee
        })
        continue
    }

    $txHeight = if ($txOut -match 'HEIGHT:\s*(\d+)') { [int64]$Matches[1] } else { 0 }
    $txHash   = if ($txOut -match 'TX HASH:\s*([^\r\n]+)') { $Matches[1].Trim() } else { "" }
    $txGas    = if ($txOut -match 'GAS USED:\s*(\d+)') { [int64]$Matches[1] } else { 0 }

    Start-Sleep -Seconds 5
    $postMeta = Get-PackageMeta -PkgPath $pkgPath
    if ($postMeta.status -eq "live") {
        Write-Host "[ACTIVE] L$($item.Level) $pkgPath (Height=$txHeight TX=$txHash Gas=$txGas)" -ForegroundColor Green
        if ($item.Rel -eq "ttl_demo_v2") { $TTLDemoLive = $true }
        $DeploymentRecords.Add([ordered]@{
            pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "active"; height = $txHeight; txHash = $txHash; gasUsed = $txGas; gasFee = $item.GasFee
        })
    } elseif ($AllowInert) {
        Write-Host "[PARKED (inert)] L$($item.Level) $pkgPath (Height=$txHeight TX=$txHash Gas=$txGas)" -ForegroundColor Cyan
        $AllActive = $false
        if ($item.Rel -ne "ttl_demo_v2") { $ProductionActive = $false }
        $DeploymentRecords.Add([ordered]@{
            pkgPath = $pkgPath; level = $item.Level; kind = $item.Kind; status = "inert"; height = $txHeight; txHash = $txHash; gasUsed = $txGas; gasFee = $item.GasFee
        })
    } else {
        throw "Package $pkgPath remained $($postMeta.status) after submission and -AllowInert is false."
    }
}

$CorePath            = "gno.land/r/$Namespace/$Prefix/core_v1"
$IrmPath             = "gno.land/r/$Namespace/$Prefix/irm_adaptive"
$AdapterPath         = "gno.land/r/$Namespace/$Prefix/oracle_adapter"
$AdpPerpLpPath       = "gno.land/r/$Namespace/$Prefix/adp_perp_lp"
$DeskPath            = "gno.land/r/$Namespace/$Prefix/swap_desk_v2"
$RegistryPath        = "gno.land/r/$Namespace/$Prefix/registry"
$BountyDutchPath     = "gno.land/r/$Namespace/$Prefix/bounty_dutch_v2"
$StorageVaultPath    = "gno.land/r/$Namespace/$Prefix/storage_vault_v2"
$VaultPath           = "gno.land/r/$Namespace/$Prefix/vault_v2"
$RouterPath          = "gno.land/r/$Namespace/$Prefix/router_v3"
$TTLDemoPath         = "gno.land/r/$Namespace/$Prefix/ttl_demo_v2"
$AdpStgnotPath       = "gno.land/r/$Namespace/$Prefix/adp_stgnot_v2"
$StorageGrantsPath   = "gno.land/r/$Namespace/$Prefix/storage_grants_v2"
$StorageRegistryPath = "gno.land/r/$Namespace/$Prefix/storage_registry"
$TTLShowcasePath     = "gno.land/r/$Namespace/$Prefix/ttl_showcase_v2"

$CoreAddr            = Derive-GnoPkgAddress $CorePath
$IrmAddr             = Derive-GnoPkgAddress $IrmPath
$AdapterAddr         = Derive-GnoPkgAddress $AdapterPath
$AdpPerpLpAddr       = Derive-GnoPkgAddress $AdpPerpLpPath
$DeskAddr            = Derive-GnoPkgAddress $DeskPath
$RegistryAddr        = Derive-GnoPkgAddress $RegistryPath
$BountyDutchAddr     = Derive-GnoPkgAddress $BountyDutchPath
$StorageVaultAddr    = Derive-GnoPkgAddress $StorageVaultPath
$VaultAddr           = Derive-GnoPkgAddress $VaultPath
$RouterAddr          = Derive-GnoPkgAddress $RouterPath
$TTLDemoAddr         = Derive-GnoPkgAddress $TTLDemoPath
$AdpStgnotAddr       = Derive-GnoPkgAddress $AdpStgnotPath
$StorageGrantsAddr   = Derive-GnoPkgAddress $StorageGrantsPath
$StorageRegistryAddr = Derive-GnoPkgAddress $StorageRegistryPath
$TTLShowcaseAddr     = Derive-GnoPkgAddress $TTLShowcasePath

$AusdMeta = Get-PackageMeta -PkgPath $AusdPath
$AusdRegKey = if ($AusdMeta.status -eq "live") {
    Extract-QuotedString (Query-RealmEval "$AusdPath.GetRegistryKey()")
} else {
    "$AusdPath.$AusdSymbol"
}

if (-not $SimulateOnly) {
    $EnvPath = Join-Path $RepoRoot ".env.mainnet"
    $EnvContent = @"
# Generated by scripts/deploy-mainnet.ps1
ASTROLEND_CHAIN_ID=$ChainID
ASTROLEND_GNO_RPC=$Remote
ASTROLEND_NAMESPACE=$Namespace
ASTROLEND_PREFIX=$Prefix
ASTROORACLE_NAMESPACE=$OracleNamespace
ASTROLEND_AUSD_PREFIX=$AusdPrefix
ASTROLEND_AUSD_SYMBOL=$AusdSymbol
ASTROLEND_PERP_NAMESPACE=$PerpNamespace
ASTROLEND_PERP_PREFIX=$PerpPrefix
ASTROLEND_CORE_REALM=$CorePath
ASTROLEND_IRM_REALM=$IrmPath
ASTROLEND_ADAPTER_REALM=$AdapterPath
ASTROLEND_ADP_PERP_LP_REALM=$AdpPerpLpPath
ASTROLEND_ADP_ASTROLOCK_REALM=
ASTROLEND_STORAGE_POOL_REALM=
ASTROLEND_TTL_DEMO_REALM=$(if ($TTLDemoLive) { $TTLDemoPath } else { "" })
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
ASTROLEND_POR_RESERVES=
ASTROLEND_ORACLE_PULL=http://127.0.0.1:18080,https://lend.astroteam.site/api/mainnet-pull
ASTROLEND_CORE_ADDR=$CoreAddr
ASTROLEND_VAULT_ADDR=$VaultAddr
ASTROLEND_DESK_ADDR=$DeskAddr
ASTROLEND_ROUTER_ADDR=$RouterAddr
ASTROLEND_STORAGE_VAULT_ADDR=$StorageVaultAddr
ASTROLEND_ADP_STGNOT_ADDR=$AdpStgnotAddr
ASTROLEND_STORAGE_GRANTS_ADDR=$StorageGrantsAddr
"@
    Write-Utf8NoBom -Path $EnvPath -Content $EnvContent
    Write-Host "Wrote $EnvPath" -ForegroundColor Green

    $DeployManifest = [ordered]@{
        chainId          = $ChainID
        rpcUrl           = $Remote
        gnowebUrl        = $GnoWebUrl
        namespace        = $Namespace
        prefix           = $Prefix
        ausdPrefix       = $AusdPrefix
        ausdSymbol       = $AusdSymbol
        ausdName         = "Astro USD Beta"
        perpPrefix       = $PerpPrefix
        oracleNamespace  = $OracleNamespace
        perpNamespace    = $PerpNamespace
        submissionStatus = if ($ProductionActive) { "active" } else { "inert" }
        deployedAtUtc    = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        realms           = [ordered]@{
            coreV1           = $CorePath
            irmAdaptive      = $IrmPath
            oracleAdapter    = $AdapterPath
            adpPerpLp        = $AdpPerpLpPath
            adpAstroLock     = ""
            adpAstroLockV2   = ""
            storagePool      = ""
            storagePoolV2    = ""
            storagePoolV1    = ""
            swapDesk         = $DeskPath
            swapDeskV2       = $DeskPath
            registry         = $RegistryPath
            vault            = $VaultPath
            vaultV2          = $VaultPath
            router           = $RouterPath
            routerV3         = $RouterPath
            ttlDemo          = if ($TTLDemoLive) { $TTLDemoPath } else { "" }
            ttlDemoV2        = if ($TTLDemoLive) { $TTLDemoPath } else { "" }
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
            mockWeth         = ""
            mockIbcUsdc      = ""
            perpLpVault      = $PerpLpVaultPath
            perpEngine       = $PerpEnginePath
            astroswap        = ""
        }
        addresses        = [ordered]@{
            coreV1           = $CoreAddr
            irmAdaptive      = $IrmAddr
            oracleAdapter    = $AdapterAddr
            adpPerpLp        = $AdpPerpLpAddr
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
            ausd = $AusdRegKey
        }
        packages         = $DeploymentRecords
    }

    $manifestJson = ($DeployManifest | ConvertTo-Json -Depth 6) + "`n"
    Write-Utf8NoBom -Path $ExistingManifestPath -Content $manifestJson
    Write-Host "Wrote $ExistingManifestPath" -ForegroundColor Green

    $PrimaryDeployJsonPath = Join-Path $RepoRoot "web\public\deployment.json"
    Write-Utf8NoBom -Path $PrimaryDeployJsonPath -Content $manifestJson
    Write-Host "Wrote $PrimaryDeployJsonPath" -ForegroundColor Green
}

if ($Bootstrap) {
    if ($SimulateOnly) {
        Write-Host "[SKIP BOOTSTRAP] -SimulateOnly is enabled." -ForegroundColor Yellow
        exit 0
    }
    if (-not $ProductionActive) {
        Write-Host "[SKIP BOOTSTRAP] Production packages are still inert on GPAS. Re-run with -Bootstrap after all 19 production packages become live." -ForegroundColor Yellow
        exit 0
    }

    Write-Host "=== Bootstrapping Mainnet Beta Modules, Conservative Caps, Swap Desk & Storage Suite v2 ===" -ForegroundColor Cyan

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

    # 1. Authorize Beta 1 modules in core_v1 (no adp_astrolock_v2)
    foreach ($modAddr in @($IrmAddr, $AdapterAddr, $AdpPerpLpAddr, $AdpStgnotAddr, $RouterAddr)) {
        $isMod = Query-RealmEval "$CorePath.IsModuleAuthorized(`"$modAddr`")"
        if ($isMod -notmatch '\(true\s+bool\)') {
            Invoke-RealmCall -PkgPath $CorePath -Func "AuthorizeModule" -CallArgs @($modAddr, "true")
        }
    }
    if ((Query-RealmEval "$CorePath.IsUgnotForwarder(`"$RouterAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $CorePath -Func "AuthorizeUgnotForwarder" -CallArgs @($RouterAddr, "true")
    }

    # 2. Enable LLTVs (8200, 7500, 7000, 6000)
    foreach ($lltv in @("8200", "7500", "7000", "6000")) {
        $enOut = Query-RealmEval "$CorePath.IsLLTVEnabled($lltv)"
        if ($enOut -notmatch '\(true\s+bool\)') {
            Invoke-RealmCall -PkgPath $CorePath -Func "EnableLLTV" -CallArgs @($lltv, "true")
        }
    }

    # 3. Register Adaptive IRM, Oracle Adapter, Perp LP Adapter & stGNOT Adapter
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

    # Populate adp_perp_lp tracked markets from live astroperp_v2 engine before invariant check
    $perpMktsObj = Extract-QuotedString (Query-RealmEval "$PerpEnginePath.ExportMarketsJSON()") | ConvertFrom-Json
    $perpIds = @($perpMktsObj.markets | ForEach-Object { $_.market_id } | Where-Object { $_ })
    if ($perpIds.Count -gt 0) {
        Invoke-RealmCall -PkgPath $AdpPerpLpPath -Func "SetTrackedMarketsCSV" -CallArgs @(($perpIds -join ","))
    }
    if ((Query-RealmEval "$CorePath.HasOracle(`"perp_nav_v1`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $AdpPerpLpPath -Func "RegisterInCore" -CallArgs @()
    }
    if ((Query-RealmEval "$CorePath.HasOracle(`"stgnot_nav_v2`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $AdpStgnotPath -Func "RegisterInCore" -CallArgs @()
    }

    # 3b. Wire swap_desk_v2 (router_v3 caller only, ausdPorID="", no weth)
    if ((Query-RealmEval "$DeskPath.IsCallerAuthorized(`"$RouterAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "AuthorizeCaller" -CallArgs @($RouterAddr, "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "SetDeskRiskParams" -CallArgs @("45", "300", "")
    $deskJSON = Extract-QuotedString (Query-RealmEval "$DeskPath.ExportSwapDeskJSON()")
    if ($deskJSON -notmatch '"asset_id":"ugnot"') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAsset" -CallArgs @("ugnot", "0", "", "6", "GNOT/USD", "adapter", "20", "100000000000", "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAssetRisk" -CallArgs @("ugnot", "", "20000000000")
    if ($deskJSON -notmatch '"asset_id":"salp"') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAsset" -CallArgs @("salp", "2", "salp", "6", "SALP/USD", "perp_nav", "20", "100000000000", "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAssetRisk" -CallArgs @("salp", "", "20000000000")
    if ($deskJSON -notmatch '"asset_id":"alp"') {
        Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAsset" -CallArgs @("alp", "2", "alp", "6", "ALP/USD", "perp_nav", "30", "50000000000", "true")
    }
    Invoke-RealmCall -PkgPath $DeskPath -Func "ConfigureAssetRisk" -CallArgs @("alp", "", "10000000000")

    # 3c. Wire modular Storage Suite v2 (legacyPoolPath="")
    Invoke-RealmCall -PkgPath $StorageVaultPath -Func "UseDefaultDutchBounty" -CallArgs @()
    if ((Query-RealmEval "$StorageVaultPath.IsPaymasterAuthorized(`"$StorageGrantsAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StorageVaultPath -Func "AuthorizePaymaster" -CallArgs @($StorageGrantsAddr, "true")
    }
    if ((Query-RealmEval "$StorageVaultPath.IsShareOperatorAuthorized(`"$AdpStgnotAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StorageVaultPath -Func "AuthorizeShareOperator" -CallArgs @($AdpStgnotAddr, "true")
    }
    $prunablePaths = New-Object System.Collections.Generic.List[string]
    $prunablePaths.Add($TTLShowcasePath)
    if ($TTLDemoLive) { $prunablePaths.Add($TTLDemoPath) }
    foreach ($prPath in $prunablePaths) {
        if ((Query-RealmEval "$StorageVaultPath.IsPrunableApproved(`"$prPath`")") -notmatch '\(true\s+bool\)') {
            Invoke-RealmCall -PkgPath $StorageVaultPath -Func "ApprovePrunableRealm" -CallArgs @($prPath, "true")
        }
    }
    $adminOut = Query-RealmEval "$StorageVaultPath.Admin()"
    $SponsorAdminAddr = if ($adminOut -match '(g1[a-z0-9]{38})') { $Matches[1] } else { "" }
    if ($SponsorAdminAddr -and (Query-RealmEval "$StorageVaultPath.IsSponsorApproved(`"$SponsorAdminAddr`")") -notmatch '\(true\s+bool\)') {
        Invoke-RealmCall -PkgPath $StorageVaultPath -Func "ApproveSponsor" -CallArgs @($SponsorAdminAddr, "true")
    }
    $sRegJson = Extract-QuotedString (Query-RealmEval "$StorageRegistryPath.ExportStorageRegistryJSON()")
    if ($sRegJson -notmatch [regex]::Escape($StorageVaultPath) -or $sRegJson -notmatch [regex]::Escape($StorageGrantsPath)) {
        Invoke-RealmCall -PkgPath $StorageRegistryPath -Func "SetModules" -CallArgs @(
            $StorageVaultPath, $BountyDutchPath, $AdpStgnotPath, $StorageGrantsPath, "", $TTLShowcasePath, ""
        )
    }

    # 4. Create 5 conservative Mainnet Beta Markets (NO weth, NO allp_v2)
    $mktsJSON = Extract-QuotedString (Query-RealmEval "$CorePath.ExportMarketsJSON()")
    if ($mktsJSON -notmatch '"coll_asset":"ugnot"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "0", "ugnot", "", "6",
            "astro_oracle_v2", "GNOT/USD", "AUSD/USD", "", "", "adaptive_v1",
            "7500", "50000000000", "40000000000", "1000"
        )
    }
    if ($mktsJSON -notmatch '"loan_asset":"ugnot"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "0", "ugnot", "", "6",
            "1", "ausd", $AusdRegKey, "6",
            "astro_oracle_v2", "AUSD/USD", "GNOT/USD", "", "", "adaptive_v1",
            "7500", "25000000000", "20000000000", "1000"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"salp"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "2", "salp", "salp", "6",
            "perp_nav_v1", "SALP/USD", "AUSD/USD", "", "", "adaptive_v1",
            "7000", "50000000000", "40000000000", "1200"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"alp"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "2", "alp", "alp", "6",
            "perp_nav_v1", "ALP/USD", "AUSD/USD", "", "", "adaptive_v1",
            "6000", "25000000000", "20000000000", "1500"
        )
    }
    if ($mktsJSON -notmatch '"coll_asset":"stgnot"') {
        Invoke-RealmCall -PkgPath $CorePath -Func "CreateMarketParams" -CallArgs @(
            "1", "ausd", $AusdRegKey, "6",
            "2", "stgnot", "stgnot_v2", "9",
            "stgnot_nav_v2", "STGNOT/USD", "AUSD/USD", "", "", "adaptive_v1",
            "6000", "50000000000", "40000000000", "1000"
        )
    }

    # 5. Track stGNOT market, register all markets, bootstrap Prime Vault fees & conservative Beta caps
    $mktsParsed = (Extract-QuotedString (Query-RealmEval "$CorePath.ExportMarketsJSON()") | ConvertFrom-Json).markets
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
        $label = "$($m.coll_asset.ToUpper()) / $($m.loan_asset.ToUpper())"
        $tier = if ($m.coll_kind -eq 2) { "PERP_LP" } else { "PRIME" }
        $existing = $regById[$m.market_id]
        if (-not $existing -or $existing.vault_path -ne $VaultPath -or -not $existing.verified) {
            Invoke-RealmCall -PkgPath $RegistryPath -Func "RegisterMarket" -CallArgs @($m.market_id, $label, $CorePath, $VaultPath, $tier, "true")
        }
        if ($isZeroSupply -and $m.loan_asset -eq "ausd") {
            $vCap = if ($m.coll_asset -eq "alp") { "15000000000" } else { "25000000000" }
            Invoke-RealmCall -PkgPath $VaultPath -Func "BootstrapMarketCap" -CallArgs @("core_v1", $m.market_id, $vCap)
        }
    }

    # 6. Verify CheckInvariants() across Mainnet Beta realms
    foreach ($invRealm in @($CorePath, $VaultPath, $DeskPath, $AdpPerpLpPath, $StorageVaultPath, $AdpStgnotPath, $StorageGrantsPath)) {
        $invOut = Query-RealmEval "$invRealm.CheckInvariants()"
        if ($invOut -notmatch '(\(nil|\(undefined\))') {
            throw "CheckInvariants() failed on ${invRealm}: $invOut"
        }
        Write-Host "[OK]   $invRealm.CheckInvariants() == nil" -ForegroundColor Green
    }

    Write-Host "`n=== SECURITY HANDOVER REMINDER (MAINNET BETA) ===" -ForegroundColor Yellow
    if ($GovernanceAdmin) {
        Write-Host "Transfer admin/guardian/curator immediately to offline governance address '$GovernanceAdmin':" -ForegroundColor Yellow
        foreach ($p in @($CorePath, $VaultPath, $DeskPath, $RegistryPath, $AdapterPath, $IrmPath, $AdpPerpLpPath, $AdpStgnotPath, $BountyDutchPath, $StorageVaultPath, $TTLDemoPath, $RouterPath)) {
            Write-Host "  gnokey maketx call -pkgpath=$p -func=ProposeAdmin -args=$GovernanceAdmin -chainid=$ChainID -remote=$Remote -- $KeyName"
        }
        foreach ($p in @($StorageGrantsPath, $StorageRegistryPath, $TTLShowcasePath)) {
            Write-Host "  gnokey maketx call -pkgpath=$p -func=TransferAdmin -args=$GovernanceAdmin -chainid=$ChainID -remote=$Remote -- $KeyName"
        }
        foreach ($p in @($CorePath, $VaultPath, $DeskPath, $AdapterPath, $AdpPerpLpPath, $AdpStgnotPath)) {
            Write-Host "  gnokey maketx call -pkgpath=$p -func=SetGuardian -args=$GovernanceAdmin -chainid=$ChainID -remote=$Remote -- $KeyName"
        }
        Write-Host "Then execute AcceptAdmin from '$GovernanceAdmin' and run SetCurator / SetAllocator on $VaultPath." -ForegroundColor Yellow
    } else {
        Write-Host "Re-run with -GovernanceAdmin <offline-g1-addr> (or manually call ProposeAdmin/AcceptAdmin, TransferAdmin, SetGuardian, SetCurator) to rotate privileges off the deployer EOA." -ForegroundColor Yellow
    }

    $DeployManifest.bootstrappedAtUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
    $manifestJson = ($DeployManifest | ConvertTo-Json -Depth 6) + "`n"
    Write-Utf8NoBom -Path $ExistingManifestPath -Content $manifestJson
    Write-Host "Updated $ExistingManifestPath (bootstrappedAtUtc=$($DeployManifest.bootstrappedAtUtc))" -ForegroundColor Green
    Write-Utf8NoBom -Path $PrimaryDeployJsonPath -Content $manifestJson
    Write-Host "Updated $PrimaryDeployJsonPath" -ForegroundColor Green

    Write-Host "Mainnet Beta bootstrap completed successfully." -ForegroundColor Green
}
