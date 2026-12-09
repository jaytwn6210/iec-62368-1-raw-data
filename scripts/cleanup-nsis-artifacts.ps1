param(
  [Parameter(Mandatory = $true)][string]$BundleDir,
  [Parameter(Mandatory = $true)][string]$BuiltVersion,
  [Parameter(Mandatory = $true)][string]$UpdateManifest
)

$ErrorActionPreference = "Stop"

if ($BuiltVersion -notmatch '^\d+\.\d+\.\d+$') { throw "Invalid built version: $BuiltVersion" }
$bundlePath = (Resolve-Path -LiteralPath $BundleDir -ErrorAction Stop).Path
if (-not (Test-Path -LiteralPath $UpdateManifest -PathType Leaf)) {
  throw "Updater manifest is missing; cleanup skipped: $UpdateManifest"
}
$manifest = Get-Content -LiteralPath $UpdateManifest -Raw | ConvertFrom-Json
if ([string]$manifest.version -notmatch '^\d+\.\d+\.\d+$') {
  throw "Updater manifest has no valid version; cleanup skipped."
}
$protectedVersion = [string]$manifest.version
$updateUrl = [string]$manifest.platforms.'windows-x86_64'.url
if (-not $updateUrl.Contains("/releases/download/v$protectedVersion/") -or
    -not [string]$manifest.platforms.'windows-x86_64'.signature) {
  throw "Updater manifest URL or signature is invalid; cleanup skipped."
}

$installers = @(Get-ChildItem -LiteralPath $bundlePath -File | Where-Object {
  -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint)
} | ForEach-Object {
  $version = $null
  if ($_.Name -match '^IEC 62368-1 Test Data_(\d+\.\d+\.\d+)_x64-setup\.exe$') {
    $version = $Matches[1]
  } elseif ($_.Name -match '^IEC 62368-1 rawdatat-Setup-v(\d+\.\d+\.\d+)\.exe$') {
    $version = $Matches[1]
  }
  if ($version) { [pscustomobject]@{ File = $_; Version = $version } }
})

$built = @($installers | Where-Object {
  $_.Version -eq $BuiltVersion -and
  $_.File.Name -eq "IEC 62368-1 rawdatat-Setup-v$BuiltVersion.exe" -and
  (Test-Path -LiteralPath "$($_.File.FullName).sig" -PathType Leaf)
})
if ($built.Count -ne 1) {
  throw "Built installer or signature is missing; cleanup skipped: $BuiltVersion"
}

$versions = @($installers | Select-Object -ExpandProperty Version -Unique | Sort-Object { [version]$_ } -Descending)
$retained = @($versions | Select-Object -First 2)
$retained += $protectedVersion

foreach ($entry in $installers) {
  if ($retained -contains $entry.Version) { continue }
  $signature = "$($entry.File.FullName).sig"
  if (Test-Path -LiteralPath $signature -PathType Leaf) {
    $signatureFile = Get-Item -LiteralPath $signature
    if (-not ($signatureFile.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
      Remove-Item -LiteralPath $signature -Force
      Write-Output "Removed signature: $signature"
    }
  }
  Remove-Item -LiteralPath $entry.File.FullName -Force
  Write-Output "Removed installer: $($entry.File.FullName)"
}

$retainedText = (@($retained | Select-Object -Unique | Sort-Object { [version]$_ } -Descending) -join ', ')
Write-Output "Retained installer versions: $retainedText"
