function Get-SetupAssetName {
  param([Parameter(Mandatory = $true)][string]$Version)

  if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Invalid Setup version: $Version" }
  return "IEC 62368-1 rawdatat-Setup-v$Version.exe"
}

function Get-SetupSha256 {
  param([Parameter(Mandatory = $true)][string]$Path)

  $stream = [IO.File]::OpenRead($Path)
  $algorithm = [Security.Cryptography.SHA256]::Create()
  try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace("-", "") }
  finally { $stream.Dispose(); $algorithm.Dispose() }
}

function Copy-SignedSetupToRelease {
  param(
    [Parameter(Mandatory = $true)][string]$GeneratedSetup,
    [Parameter(Mandatory = $true)][string]$Version
  )

  $source = (Resolve-Path -LiteralPath $GeneratedSetup -ErrorAction Stop).Path
  $sourceSignature = "$source.sig"
  if (-not (Test-Path -LiteralPath $sourceSignature -PathType Leaf)) { throw "Updater signature is missing: $sourceSignature" }
  $releaseSetup = Join-Path (Split-Path $source -Parent) (Get-SetupAssetName -Version $Version)
  Copy-Item -LiteralPath $source -Destination $releaseSetup -Force
  Copy-Item -LiteralPath $sourceSignature -Destination "$releaseSetup.sig" -Force
  if ((Get-SetupSha256 -Path $source) -ne (Get-SetupSha256 -Path $releaseSetup)) {
    throw "Release Setup copy does not match the signed build."
  }
  if ((Get-Content -LiteralPath $sourceSignature -Raw) -ne (Get-Content -LiteralPath "$releaseSetup.sig" -Raw)) {
    throw "Release Setup signature copy does not match the signed build."
  }
  Remove-Item -LiteralPath $sourceSignature -Force
  Remove-Item -LiteralPath $source -Force
  return $releaseSetup
}
