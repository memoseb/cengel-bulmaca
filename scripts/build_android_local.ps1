$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

Write-Host "=== Cengel Usta Android APK Derleyici ===" -ForegroundColor Cyan

# 1. Check Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "Node.js bulunamadi. Kurmak icin:" -ForegroundColor Yellow
  Write-Host "  winget install OpenJS.NodeJS.LTS" -ForegroundColor White
  exit 1
}

# 2. Check Java (JDK 17+)
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
  Write-Host "Java JDK 17 bulunamadi. Kurmak icin:" -ForegroundColor Yellow
  Write-Host "  winget install EclipseAdoptium.Temurin.17.JDK" -ForegroundColor White
  exit 1
}

# 3. Check Android SDK
$sdkPath = $env:ANDROID_HOME
if (-not $sdkPath) { $sdkPath = $env:ANDROID_SDK_ROOT }
if (-not $sdkPath -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) { $sdkPath = "$env:LOCALAPPDATA\Android\Sdk" }
if (-not $sdkPath) {
  Write-Host "Android SDK bulunamadi. Android Studio veya Android Command-Line Tools kurun ve ANDROID_HOME ayarlayin." -ForegroundColor Yellow
  Write-Host "  winget install Google.AndroidStudio" -ForegroundColor White
  exit 1
}
$env:ANDROID_HOME = $sdkPath
Write-Host "Node, Java ve Android SDK ($sdkPath) hazir." -ForegroundColor Green

# 4. Prepare www/ & resources/
powershell -ExecutionPolicy Bypass -File "$root\scripts\prepare_www.ps1"

# 5. Install dependencies & add Android platform
if (-not (Test-Path "$root\node_modules")) {
  npm install
}
if (-not (Test-Path "$root\android")) {
  npx cap add android
}

# 6. Generate Android launcher icons & splash screen
npx @capacitor/assets generate --android

# 7. Sync web assets into Android project
npx cap sync android

# 8. Build Debug APK with Gradle
Push-Location "$root\android"
.\gradlew.bat assembleDebug
Pop-Location

$apkSrc = "$root\android\app\build\outputs\apk\debug\app-debug.apk"
$distDir = "$root\dist"
if (-not (Test-Path $distDir)) { New-Item -ItemType Directory -Path $distDir | Out-Null }
$apkDst = "$distDir\CengelUsta-debug.apk"
Copy-Item $apkSrc $apkDst -Force

Write-Host "`nBASARILI! APK hazir: $apkDst" -ForegroundColor Green
