<#
.SYNOPSIS
    Builds AstroLend static Linux/amd64 Go binaries + React web bundle ready for VPS upload (lend.astroteam.site).
#>
[CmdletBinding()]
param(
    [switch]$SkipWeb
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$OffchainRoot = Join-Path $RepoRoot "offchain"
$WebRoot = Join-Path $RepoRoot "web"
$OutRoot = Join-Path $RepoRoot "build\vps"
$BinOut = Join-Path $OutRoot "bin"
$WebOut = Join-Path $OutRoot "web"
$DeployOut = Join-Path $OutRoot "deploy"

if (Test-Path $OutRoot) {
    Remove-Item -Recurse -Force $OutRoot
}
New-Item -ItemType Directory -Force -Path $BinOut, $WebOut, $DeployOut | Out-Null

Write-Host "=== [1/3] Building static linux/amd64 Go binaries (CGO_ENABLED=0) ===" -ForegroundColor Cyan
Push-Location $OffchainRoot
$prevCgo = $env:CGO_ENABLED
$prevOs = $env:GOOS
$prevArch = $env:GOARCH
try {
    $env:CGO_ENABLED = "0"
    $env:GOOS = "linux"
    $env:GOARCH = "amd64"
    foreach ($cmd in @("astrolend-indexer", "astrolend-keeper", "astrolend-solvency")) {
        $target = Join-Path $BinOut $cmd
        & go build -trimpath -ldflags="-s -w" -o $target "./cmd/$cmd"
        if ($LASTEXITCODE -ne 0) {
            throw "go build failed for $cmd"
        }
        $hash = (Get-FileHash -Algorithm SHA256 $target).Hash.ToLower()
        Write-Host ("  [BIN] {0}  sha256={1}" -f $cmd, $hash) -ForegroundColor Green
    }
} finally {
    $env:CGO_ENABLED = $prevCgo
    $env:GOOS = $prevOs
    $env:GOARCH = $prevArch
    Pop-Location
}

Write-Host "=== [2/3] Copying systemd & Nginx templates ===" -ForegroundColor Cyan
Copy-Item -Path (Join-Path $OffchainRoot "deploy\*") -Destination $DeployOut -Force

if (-not $SkipWeb) {
    Write-Host "=== [3/3] Building production Web dApp bundle ===" -ForegroundColor Cyan
    Push-Location $WebRoot
    try {
        & npm run build
        if ($LASTEXITCODE -ne 0) {
            throw "npm run build failed in $WebRoot"
        }
        Copy-Item -Path (Join-Path $WebRoot "dist\*") -Destination $WebOut -Recurse -Force
    } finally {
        Pop-Location
    }
} else {
    Write-Host "=== [3/3] Skipping Web build (-SkipWeb) ===" -ForegroundColor Yellow
}

Write-Host "VPS build package ready at: $OutRoot" -ForegroundColor Green
