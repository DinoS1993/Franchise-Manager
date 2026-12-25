# Franchise Manager — One-Click Local Blender Baking Pipeline (Windows PowerShell)
# Run from the repository root:
#   .\scripts\blender\run_all.ps1

$ErrorActionPreference = "Stop"

$blender = Get-Command blender -ErrorAction SilentlyContinue
if (-not $blender) {
    Write-Host "ERROR: 'blender' not found on PATH. Install Blender 4.x/5.x or add its folder to PATH." -ForegroundColor Red
    exit 1
}

Write-Host "Using Blender:" (& blender --version | Select-Object -First 1) -ForegroundColor Cyan

Write-Host "`n[1/4] Building & baking Press Studio (Star Signing)..." -ForegroundColor Yellow
blender --background --python scripts/blender/build_press_studio.py

Write-Host "`n[2/4] Building & baking Championship Trophy Podium..." -ForegroundColor Yellow
blender --background --python scripts/blender/build_trophy_podium.py

Write-Host "`n[3/4] Building & baking Outdoor / Indoor / Aquatic Match Venues..." -ForegroundColor Yellow
blender --background --python scripts/blender/build_match_venues.py

Write-Host "`n[4/4] Rendering 4x2 Transparent Spectator Atlas from real player GLBs..." -ForegroundColor Yellow
blender --background --python scripts/blender/render_crowd_atlas.py

Write-Host "`nDONE! Inspect verification PNGs in blender_previews\ and baked assets in public\models\baked\ + public\assets\venues\crowd_atlas.png" -ForegroundColor Green
