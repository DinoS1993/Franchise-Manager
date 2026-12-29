# Franchise Manager — Trailer Assets Folder

Drop real 1920x1080 @ 60fps gameplay recordings (debug `PERF` strip OFF, clean **AC Valen** branding) into the slots below, then run:

```bash
python scripts/trailer/render_trailer.py --cta-mode BOTH
```

Any empty slot automatically uses a smooth animated 60fps fallback built from trademark-clean repo visuals (zero outdated screenshots), and the renderer prints a missing-slot checklist on every run.

## Video Clip Slots (`trailer_assets/clips/`)
- `01_cold_open_goal.mp4` — 3s+ moving 3D goal / dunk / spike highlight (instant action)
- `02_multisport_montage_01_football.mp4` — 1.5s+ full-screen 3D Football highlight
- `02_multisport_montage_02_basketball.mp4` — 1.5s+ full-screen 3D Basketball highlight
- `02_multisport_montage_03_volleyball.mp4` — 1.5s+ full-screen 3D Volleyball highlight
- `02_multisport_montage_04_waterpolo.mp4` — 1.5s+ full-screen 3D Water Polo highlight
- `02_multisport_montage_05_tennis.mp4` — 1.5s+ full-screen 3D Tennis highlight
- `02_multisport_montage_06_hockey_handball.mp4` — 1.5s+ full-screen 3D Ice Hockey or Handball highlight
- `03_ui_showcase.mp4` — 2.5s–3s smooth Left-Rail Lobby & Squad Tactics clip
- `04_signing_reveal.mp4` — 3.5s+ moving 3D Star Signing Reveal walkout
- `05_trophy_lift.mp4` — 3.5s+ moving 3D Championship Trophy Lift + fireworks

## Audio Slots (`trailer_assets/audio/`)
- `trailer_assets/audio/bgm.mp3` — Optional royalty-free high-energy sports / electronic / orchestral track (auto fade-in, climax swell at 0:26, clean tail-out at 0:39; falls back to a multi-movement cinematic score if omitted)
- `trailer_assets/audio/sfx/whistle_hit.wav` — Optional 0:00 cold-open whistle/impact
- `trailer_assets/audio/sfx/whoosh.wav` — Optional 0:18 Campus timelapse transition riser
- `trailer_assets/audio/sfx/crowd_fireworks.wav` — Optional 0:26–0:32 stadium roar + fireworks
- `trailer_assets/audio/sfx/logo_impact.wav` — Optional 0:33 outro sub-bass impact hit

## Automated Windows Clip Capture (Optional)
On your Windows PC with `public/models/` present and `npm run dev` running on `http://127.0.0.1:5173`, you can auto-capture clips into `trailer_assets/clips/`:

```bash
python scripts/trailer/capture_clips.py --url http://127.0.0.1:5173
```
