Franchise Manager — Rigged 3D Human Athlete Models (GLB)
========================================================

The Three.js 3D Stadium Engine (`src/components/match/Match3DScene.tsx`) natively
supports rigged skeletal 3D human models with Mixamo / Ready Player Me animations!

How to activate real 3D motion-captured athletes in 60 seconds:
1. Go to https://www.mixamo.com (free Adobe account) or Ready Player Me / Sketchfab (CC0).
2. Download any humanoid athlete rigged with a "Running" or "Jogging" animation as `.glb`
   (or convert FBX -> GLB via Blender: File -> Export -> glTF 2.0 .glb).
3. Save the file right here as:
      public/models/athlete.glb

The 3D Stadium Engine automatically detects `/models/athlete.glb`, clones the rigged
skeleton for every player on the pitch/court, tints each club's kit colors, and plays
the skeletal running animations live in sync with movement speed!
