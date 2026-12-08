param(
  [string]$SigningKey = "local-data/updater/signing.key",
  [string]$Config = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
. (Join-Path $PSScriptRoot "setup-naming.ps1")
$keyPath = (Resolve-Path (Join-Path $repoRoot $SigningKey) -ErrorAction Stop).Path
if (-not (Test-Path -LiteralPath $keyPath -PathType Leaf)) { throw "Updater signing key is missing." }
$recoveryConfig = Join-Path $repoRoot ".env.local"
$recoveryConfigured = [bool]$env:VITE_CASE_RECOVERY_PASSWORD
if (-not $recoveryConfigured -and (Test-Path -LiteralPath $recoveryConfig -PathType Leaf)) {
  $recoveryConfigured = [bool](Select-String -LiteralPath $recoveryConfig -Pattern '^VITE_CASE_RECOVERY_PASSWORD=.+$' -Quiet)
}
if (-not $recoveryConfigured) { throw "Case recovery password is missing; do not publish an incomplete closure build." }

$oldKey = $env:TAURI_SIGNING_PRIVATE_KEY
$oldEnabled = $env:VITE_UPDATES_ENABLED
try {
  $env:TAURI_SIGNING_PRIVATE_KEY = $keyPath
  $env:VITE_UPDATES_ENABLED = "true"
  Push-Location $repoRoot
  try {
    $tauriArgs = @("tauri", "build", "--bundles", "nsis")
    if ($Config) { $tauriArgs += @("--config", $Config) }
    & npx @tauriArgs
    if ($LASTEXITCODE -ne 0) { throw "Tauri signed build failed (exit $LASTEXITCODE)." }

    if (-not $Config) {
      $tauriConfig = Get-Content -LiteralPath "src-tauri/tauri.conf.json" -Raw | ConvertFrom-Json
      $version = [string]$tauriConfig.version
      $bundleDir = Join-Path $repoRoot "src-tauri/target/release/bundle/nsis"
      $generatedName = "{0}_{1}_x64-setup.exe" -f $tauriConfig.productName, $version
      $generatedSetup = Join-Path $bundleDir $generatedName
      $releaseSetup = Copy-SignedSetupToRelease -GeneratedSetup $generatedSetup -Version $version
      Write-Output "Release Setup: $releaseSetup"
      Write-Output "Updater signature: $releaseSetup.sig"
      try {
        & (Join-Path $PSScriptRoot "cleanup-nsis-artifacts.ps1") `
          -BundleDir $bundleDir `
          -BuiltVersion $version `
          -UpdateManifest (Join-Path $repoRoot "local-data/updater/latest.json")
      } catch {
        Write-Warning "NSIS cleanup incomplete: $($_.Exception.Message)"
      }
    }
  } finally { Pop-Location }
} finally {
  $env:TAURI_SIGNING_PRIVATE_KEY = $oldKey
  $env:VITE_UPDATES_ENABLED = $oldEnabled
}
