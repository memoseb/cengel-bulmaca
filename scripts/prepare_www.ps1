$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$www = Join-Path $root "www"
$res = Join-Path $root "resources"

if (Test-Path $www) { Remove-Item $www -Recurse -Force }
New-Item -ItemType Directory -Path $www | Out-Null
if (-not (Test-Path $res)) { New-Item -ItemType Directory -Path $res | Out-Null }

$files = @(
  "index.html",
  "privacy.html",
  "styles.css",
  "app.js",
  "puzzles.js",
  "manifest.json",
  "sw.js",
  "icon.svg",
  "icon-192.png",
  "icon-512.png"
)

foreach ($f in $files) {
  $src = Join-Path $root $f
  if (Test-Path $src) {
    Copy-Item $src (Join-Path $www $f) -Force
  }
}

# Prepare @capacitor/assets source images (1024x1024 icon + 2732x2732 splash)
Add-Type -AssemblyName System.Drawing
$srcIcon = [System.Drawing.Image]::FromFile((Join-Path $root "icon-512.png"))

# 1024x1024 icon.png
$bmpIcon = New-Object System.Drawing.Bitmap(1024, 1024)
$g1 = [System.Drawing.Graphics]::FromImage($bmpIcon)
$g1.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g1.DrawImage($srcIcon, 0, 0, 1024, 1024)
$bmpIcon.Save((Join-Path $res "icon.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$g1.Dispose(); $bmpIcon.Dispose()

# 2732x2732 splash.png (terracotta background + centered icon + title)
$bmpSplash = New-Object System.Drawing.Bitmap(2732, 2732)
$g2 = [System.Drawing.Graphics]::FromImage($bmpSplash)
$g2.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g2.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g2.Clear([System.Drawing.Color]::FromArgb(184, 74, 39))
$g2.DrawImage($srcIcon, 1046, 980, 640, 640)
$font = New-Object System.Drawing.Font("Georgia", 110, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 253, 249))
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center
$g2.DrawString("ÇENGEL USTA", $font, $brush, 1366, 1680, $sf)
$bmpSplash.Save((Join-Path $res "splash.png"), [System.Drawing.Imaging.ImageFormat]::Png)
$g2.Dispose(); $bmpSplash.Dispose(); $srcIcon.Dispose()

Write-Output "OK: www/ ($(($files).Count) dosya) ve resources/ (icon.png, splash.png) hazirlandi."
