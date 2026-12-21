Franchise Manager — Multi-Animation 3D Human Athlete Models (GLB)
=================================================================

The 3D Stadium Engine (`src/components/match/Match3DScene.tsx`) natively supports:
  • Multi-clip skeletal animations (`idle`, `run`, `kick`, `celebrate`) with smooth crossfades
  • Vibrant automatic Home vs Away club jerseys & distinct Goalkeeper kits
  • Per-player height/build & hair color variation

OPTION A — Single Merged GLB (Recommended, 1 file):
1. On https://www.mixamo.com, pick your character (e.g. Remy) and download:
   - Character + Running (In Place, FBX Binary, With Skin)
   - Soccer Pass / Kick (FBX Binary, Without Skin)
   - Idle (FBX Binary, Without Skin)
   - Victory / Cheering (FBX Binary, Without Skin)
2. Drop ALL of those .fbx files together into:
      https://almighty.you/mixamo-to-glb
3. Download the merged .glb and save it right here as:
      public/models/athlete.glb

OPTION B — Separate Animation Files (No merging needed!):
Keep your running character as `public/models/athlete.glb`, and optionally drop
extra Mixamo animations (converted to .glb via https://almighty.you/fbx-to-glb)
right alongside it using these exact names:
  • public/models/athlete_idle.glb       (Standing / Ready stance)
  • public/models/athlete_kick.glb       (Pass / Shot / Dunk motion)
  • public/models/athlete_celebrate.glb  (Goal / Score celebration)
  • public/models/athlete_women.glb      (Optional female model for Women's divisions)
