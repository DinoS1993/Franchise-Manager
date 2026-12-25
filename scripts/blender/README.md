# Franchise Manager — Local Blender 4.x Baking Pipeline

Run these headless Blender 4.x Python (`bpy`) scripts locally on your PC to generate 2K Cycles-baked full-3D architectural `.glb` sets into `public/models/baked/` and 720p verification renders into `blender_previews/`.

> Note: `public/models/` stays untracked/local-only in git. The app automatically detects and loads any baked `.glb` files in `public/models/baked/` for **Live 3D Matches**, **Star Signing (Press Studio + Act 3 Arena Debut)**, and **Championship Trophy Lift**, with full-3D procedural PBR fallbacks if not baked yet.

## Quick Run (Windows PowerShell)
```powershell
.\scripts\blender\run_all.ps1
```
*(Automatically enables Cycles GPU rendering — OPTIX / CUDA / HIP / METAL — if available, or falls back to CPU + OpenImageDenoise.)*

## Individual Scripts
```powershell
blender --background --python scripts/blender/build_press_studio.py
blender --background --python scripts/blender/build_trophy_podium.py
blender --background --python scripts/blender/build_match_venues.py
```

## Exported Assets & Runtime Contracts
| Baked Output | Used By | Dynamic Unbaked Meshes |
|---|---|---|
| `public/models/baked/press-studio-baked.glb` | `StarSigning3DStage.tsx` (Acts 1 & 2) | `SponsorWall`, `HeaderLED`, `DeskAccentStrip` |
| `public/models/baked/trophy-podium-baked.glb` | `TrophyCeremony3DStage.tsx` | `RingClub`, `RingGoldUpper`, `RingGoldPedestal`, `StageLED` |
| `public/models/baked/match-stadium-outdoor.glb` | `Match3DScene.tsx`, `TrophyCeremony3DStage.tsx`, `StarSigning3DStage.tsx` (Football, Women's Football, Tennis) | `ArenaRibbon_*` |
| `public/models/baked/match-arena-indoor.glb` | `Match3DScene.tsx`, `TrophyCeremony3DStage.tsx`, `StarSigning3DStage.tsx` (Basketball, Handball, Volleyball, Hockey) | `ArenaRibbon_*` |
| `public/models/baked/match-aquatic-hall.glb` | `Match3DScene.tsx`, `TrophyCeremony3DStage.tsx`, `StarSigning3DStage.tsx` (Water Polo) | `ArenaRibbon_Aquatic` |
