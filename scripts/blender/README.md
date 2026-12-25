# Franchise Manager — Local Blender CLI Baking Pipeline

Run these headless Blender 4.x Python (`bpy`) scripts locally on your PC to generate Cycles-baked architectural `.glb` sets into `public/models/baked/` and 720p scale-mannequin verification renders into `blender_previews/`.

> Note: `public/models/` stays untracked/local-only in git. The app automatically detects and loads any baked `.glb` files present in `public/models/baked/` and falls back cleanly if they haven't been generated yet.

## Quick Run (Windows PowerShell)
```powershell
.\scripts\blender\run_all.ps1
```

## Individual Scripts
```powershell
blender --background --python scripts/blender/build_press_studio.py
blender --background --python scripts/blender/build_trophy_podium.py
blender --background --python scripts/blender/build_match_venues.py
```

## Exported Assets & Runtime Contracts
| Baked Output | Used By | Dynamic Unbaked Meshes |
|---|---|---|
| `public/models/baked/press-studio-baked.glb` | `StarSigning3DStage.tsx` | `SponsorWall`, `HeaderLED`, `DeskAccentStrip` |
| `public/models/baked/trophy-podium-baked.glb` | `TrophyCeremony3DStage.tsx` | `RingClub`, `RingGoldUpper`, `RingGoldPedestal` |
| `public/models/baked/match-stadium-outdoor.glb` | `Match3DScene.tsx` (Football, Women's Football, Tennis) | Nearside roof cutaway for broadcast camera |
| `public/models/baked/match-arena-indoor.glb` | `Match3DScene.tsx` (Basketball, Handball, Volleyball, Ice Hockey) | `ArenaRibbon` |
| `public/models/baked/match-aquatic-hall.glb` | `Match3DScene.tsx` (Water Polo) | Wet tile surround & gallery |
