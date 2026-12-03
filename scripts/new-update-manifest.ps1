param(
  [Parameter(Mandatory = $true)][string]$Version,
  [Parameter(Mandatory = $true)][string]$Installer,
  [string]$Repository = "jaytwn6210/iec-62368-1-raw-data",
  [string]$Output = "local-data/updater/latest.json"
)

$ErrorActionPreference = "Stop"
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
$outputPath = Join-Path (Get-Location).Path $Output
New-Item -ItemType Directory -Force -Path (Split-Path $outputPath -Parent) | Out-Null
[IO.File]::WriteAllText($outputPath, ($manifest | ConvertTo-Json -Depth 8), (New-Object System.Text.UTF8Encoding($false)))
Write-Output $outputPath
