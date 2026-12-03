param(
  [string]$SigningKey = "local-data/updater/signing.key",
  [string]$Config = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$keyPath = (Resolve-Path (Join-Path $repoRoot $SigningKey) -ErrorAction Stop).Path
if (-not (Test-Path -LiteralPath $keyPath -PathType Leaf)) { throw "Updater signing key is missing." }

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
  } finally { Pop-Location }
} finally {
  $env:TAURI_SIGNING_PRIVATE_KEY = $oldKey
  $env:VITE_UPDATES_ENABLED = $oldEnabled
}
