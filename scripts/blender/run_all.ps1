# Franchise Manager — One-Click Local Blender 4.x/5.x Pipeline (Windows PowerShell)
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

Write-Host "`n[2/4] Building & baking Championship Trophy Stage..." -ForegroundColor Yellow
blender --background --python scripts/blender/build_trophy_podium.py

Write-Host "`n[3/4] Generating 3 real decimated 3D human spectator GLBs from your player models..." -ForegroundColor Yellow
blender --background --python scripts/blender/build_3d_crowd_fans.py

Write-Host "`n[4/4] Inspecting existing stadiums/*.glb & preparing any custom venues in venues/raw/..." -ForegroundColor Yellow
blender --background --python scripts/blender/prepare_venue_glb.py

Write-Host "`nDONE! Check blender_previews\ (including inspect_*.png & crowd_fans_preview.png) and start npm run dev:phone!" -ForegroundColor Green
