param(
  [Parameter(Mandatory = $true)][string]$Version,
  [string]$Installer = "",
  [string]$Repository = "jaytwn6210/iec-62368-1-raw-data",
  [string]$Output = "local-data/updater/latest.json"
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "setup-naming.ps1")
if (-not $Installer) { $Installer = Join-Path (Join-Path $PSScriptRoot "../src-tauri/target/release/bundle/nsis") (Get-SetupAssetName -Version $Version) }
$installerPath = (Resolve-Path -LiteralPath $Installer).Path
$signaturePath = "$installerPath.sig"
if (-not (Test-Path -LiteralPath $signaturePath -PathType Leaf)) { throw "Missing installer signature: $signaturePath" }
$signature = (Get-Content -LiteralPath $signaturePath -Raw).Trim()
if (-not $signature) { throw "Installer signature is empty." }
$githubAssetName = [IO.Path]::GetFileName($installerPath) -replace ' ', '.'
$assetName = [Uri]::EscapeDataString($githubAssetName)
$assetUrl = "https://github.com/$Repository/releases/download/v$Version/$assetName"
$manifest = [ordered]@{
  version = $Version
  notes = "IEC 62368-1 Test Data $Version"
  pub_date = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
  platforms = [ordered]@{
    "windows-x86_64" = [ordered]@{ url = $assetUrl; signature = $signature }
  }
}
$outputPath = if ([IO.Path]::IsPathRooted($Output)) { $Output } else { Join-Path (Get-Location).Path $Output }
New-Item -ItemType Directory -Force -Path (Split-Path $outputPath -Parent) | Out-Null
[IO.File]::WriteAllText($outputPath, ($manifest | ConvertTo-Json -Depth 8), (New-Object System.Text.UTF8Encoding($false)))
Write-Output $outputPath
