$ErrorActionPreference = "Stop"

Write-Host "=== Cengel Usta Google Play Keystore Olusturucu ===" -ForegroundColor Cyan

if (-not (Get-Command keytool -ErrorAction SilentlyContinue)) {
  Write-Host "keytool (Java JDK 17) bulunamadi." -ForegroundColor Yellow
  Write-Host "Kurmak icin: winget install EclipseAdoptium.Temurin.17.JDK" -ForegroundColor White
  Write-Host "Not: Keystore dosyasini guvenli bir yerde yedekleyin, asla GitHub reposuna commit etmeyin!" -ForegroundColor Yellow
  exit 1
}

$outDir = Join-Path (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)) "dist"
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }
$ksPath = Join-Path $outDir "cengel-usta-release.jks"
$b64Path = Join-Path $outDir "ANDROID_KEYSTORE_BASE64.txt"

if (Test-Path $ksPath) {
  Write-Host "Keystore zaten mevcut: $ksPath" -ForegroundColor Yellow
  exit 0
}

Write-Host "Asagidaki adimlarda guclu bir sifre belirleyin ve not edin:" -ForegroundColor Green
keytool -genkey -v -keystore $ksPath -alias cengelusta -keyalg RSA -keysize 2048 -validity 10000

if (Test-Path $ksPath) {
  $bytes = [System.IO.File]::ReadAllBytes($ksPath)
  $b64 = [Convert]::ToBase64String($bytes)
  Set-Content -Path $b64Path -Value $b64 -Encoding ASCII
  Write-Host "`nBASARILI!" -ForegroundColor Green
  Write-Host "1) Keystore yedeginiz : $ksPath (BU DOSYAYI GUVENLI YEDEKLEYIN!)"
  Write-Host "2) GitHub Secret metni: $b64Path (icini ANDROID_KEYSTORE_BASE64 olarak ekleyin)"
}
