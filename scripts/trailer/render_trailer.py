#!/usr/bin/env python3
"""
Franchise Manager — 39s 1920x1080 @ 60fps Trailer Renderer (Google Play & YouTube)

Pipeline:
1. Runs automated IP/trademark/copy compliance verification first.
2. Scans `trailer_assets/clips/` & `trailer_assets/audio/` and prints a clear slot checklist.
3. Uses Playwright + Chromium (`trailer_engine.html`) to:
   - Render studio 48kHz stereo PCM audio (custom `bgm.mp3` + `sfx/*.wav` or dynamic multi-movement fallback)
   - Deterministically step 2,340 frames at exact 60.000 fps (ZERO dropped frames!)
   - Share frames 0..1979 (0:00–0:33) across dual exports and render custom outros for 0:33–0:39
4. Masters audio through FFmpeg `loudnorm=I=-14:TP=-1.5:LRA=11` via PyAV -> AAC 192kbps
   and encodes video via PyAV `libx264` (`yuv420p`, CRF 18, 60fps, `+faststart`).

Usage:
  python scripts/trailer/render_trailer.py --cta-mode BOTH
  python scripts/trailer/render_trailer.py --cta-mode PLAY_STORE
  python scripts/trailer/render_trailer.py --cta-mode YOUTUBE
"""

import argparse
import base64
import http.server
import io
import json
import os
import shutil
import socketserver
import sys
import threading
import time
from pathlib import Path
from urllib.parse import unquote

import av
from av.filter import Graph
from PIL import Image
from playwright.sync_api import sync_playwright

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parents[1]
ASSETS_DIR = REPO_ROOT / "trailer_assets"
CLIPS_DIR = ASSETS_DIR / "clips"
AUDIO_DIR = ASSETS_DIR / "audio"
SFX_DIR = AUDIO_DIR / "sfx"
OUTPUT_DIR = ASSETS_DIR / "output"

# Top-level default CTA export mode: "BOTH" | "PLAY_STORE" | "YOUTUBE"
CTA_MODE = "BOTH"

FPS = 60
TOTAL_DURATION = 39.0
TOTAL_FRAMES = int(round(TOTAL_DURATION * FPS))  # 2,340 exact frames
OUTRO_START_FRAME = int(round(33.0 * FPS))       # 1,980 (shared 0:00-0:33, split 0:33-0:39)

EXPECTED_CLIPS = {
    "cold_open": "01_cold_open_goal.mp4",
    "montage_0": "02_multisport_montage_01_football.mp4",
    "montage_1": "02_multisport_montage_02_basketball.mp4",
    "montage_2": "02_multisport_montage_03_volleyball.mp4",
    "montage_3": "02_multisport_montage_04_waterpolo.mp4",
    "montage_4": "02_multisport_montage_05_tennis.mp4",
    "montage_5": "02_multisport_montage_06_hockey_handball.mp4",
    "ui_showcase": "03_ui_showcase.mp4",
    "signing_reveal": "04_signing_reveal.mp4",
    "trophy_lift": "05_trophy_lift.mp4",
}

EXPECTED_AUDIO = {
    "bgm": AUDIO_DIR / "bgm.mp3",
    "sfx_whistle": SFX_DIR / "whistle_hit.wav",
    "sfx_whoosh": SFX_DIR / "whoosh.wav",
    "sfx_crowd": SFX_DIR / "crowd_fireworks.wav",
    "sfx_impact": SFX_DIR / "logo_impact.wav",
}


def scan_media_manifest() -> dict:
    clips_status = {}
    missing_clips = []
    for key, fname in EXPECTED_CLIPS.items():
        present = (CLIPS_DIR / fname).is_file()
        clips_status[key] = present
        if not present:
            missing_clips.append(fname)

    audio_status = {}
    missing_audio = []
    for key, fpath in EXPECTED_AUDIO.items():
        present = fpath.is_file()
        audio_status[key] = present
        if not present:
            missing_audio.append(str(fpath.relative_to(ASSETS_DIR)))

    print("\n=== TRAILER ASSET CHECKLIST ===", flush=True)
    loaded_c = len(EXPECTED_CLIPS) - len(missing_clips)
    print(f"[clips] {loaded_c}/{len(EXPECTED_CLIPS)} real gameplay clips found in trailer_assets/clips/", flush=True)
    if missing_clips:
        print("  Slots using smooth animated 60fps fallback (drop MP4s here to override):", flush=True)
        for fname in missing_clips:
            print(f"    - trailer_assets/clips/{fname}", flush=True)

    loaded_a = len(EXPECTED_AUDIO) - len(missing_audio)
    print(f"[audio] {loaded_a}/{len(EXPECTED_AUDIO)} custom audio files found in trailer_assets/audio/", flush=True)
    if missing_audio:
        print("  Optional audio slots using synthesized cinematic score/SFX fallback:", flush=True)
        for rel in missing_audio:
            print(f"    - trailer_assets/{rel}", flush=True)
    print("===============================\n", flush=True)

    return {"clips": clips_status, "audio": audio_status}


def make_handler(manifest_json: bytes):
    class TrailerHTTPHandler(http.server.SimpleHTTPRequestHandler):
        def do_GET(self):
            clean = unquote(self.path.split("?", 1)[0])
            if clean == "/manifest.json":
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(manifest_json)))
                self.end_headers()
                self.wfile.write(manifest_json)
                return
            super().do_GET()

        def translate_path(self, path):
            clean = unquote(path.split("?", 1)[0])
            if clean in ("/", "/trailer_engine.html"):
                return str(SCRIPT_DIR / "trailer_engine.html")
            if clean.startswith("/repo/"):
                rel = clean[len("/repo/") :].lstrip("/")
                return str(REPO_ROOT / rel)
            if clean.startswith("/trailer_assets/"):
                rel = clean[len("/trailer_assets/") :].lstrip("/")
                return str(ASSETS_DIR / rel)
            return str(SCRIPT_DIR / clean.lstrip("/"))

        def log_message(self, format, *args):
            pass

    return TrailerHTTPHandler


class ThreadedTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True


def normalize_audio_to_frames(pcm_bytes: bytes, sample_rate: int = 48000) -> list[av.AudioFrame]:
    """
    Runs 48kHz stereo S16 PCM through FFmpeg's EBU R128 loudnorm filter
    (I=-14 LUFS, TP=-1.5 dBTP, LRA=11) + resample to fltp for AAC 192kbps encoding.
    """
    graph = Graph()
    abuffer = graph.add("abuffer", f"time_base=1/{sample_rate}:sample_rate={sample_rate}:sample_fmt=s16:channel_layout=stereo")
    loudnorm = graph.add("loudnorm", "I=-14:TP=-1.5:LRA=11")
    aformat = graph.add("aformat", f"sample_fmts=fltp:sample_rates={sample_rate}:channel_layouts=stereo")
    abuffersink = graph.add("abuffersink")
    abuffer.link_to(loudnorm)
    loudnorm.link_to(aformat)
    aformat.link_to(abuffersink)
    graph.configure()

    bytes_per_sample_pair = 4  # 2 channels * 2 bytes (s16)
    chunk_samples = 4096
    total_samples = len(pcm_bytes) // bytes_per_sample_pair
    out_frames: list[av.AudioFrame] = []

    pts = 0
    for offset in range(0, total_samples, chunk_samples):
        n = min(chunk_samples, total_samples - offset)
        sl = pcm_bytes[offset * bytes_per_sample_pair : (offset + n) * bytes_per_sample_pair]
        af = av.AudioFrame(format="s16", layout="stereo", samples=n)
        af.sample_rate = sample_rate
        af.pts = pts
        af.planes[0].update(sl)
        pts += n
        abuffer.push(af)
        while True:
            try:
                out_frames.append(abuffersink.pull())
            except (av.BlockingIOError, av.EOFError):
                break

    abuffer.push(None)
    while True:
        try:
            out_frames.append(abuffersink.pull())
        except (av.BlockingIOError, av.EOFError):
            break

    return out_frames


def open_mp4_writer(out_path: Path):
    out_path.parent.mkdir(parents=True, exist_ok=True)
    container = av.open(str(out_path), mode="w", options={"movflags": "+faststart"})
    vstream = container.add_stream("libx264", rate=FPS)
    vstream.width = 1920
    vstream.height = 1080
    vstream.pix_fmt = "yuv420p"
    vstream.options = {
        "crf": "18",
        "preset": "fast",
        "profile": "high",
        "level": "4.2",
        "g": str(FPS * 2),
    }

    astream = container.add_stream("aac", rate=48000)
    astream.layout = "stereo"
    astream.bit_rate = 192_000
    return container, vstream, astream


def decode_jpeg_b64_to_video_frame(b64_str: str, pts: int) -> av.VideoFrame:
    raw = base64.b64decode(b64_str)
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    vf = av.VideoFrame.from_image(img).reformat(format="yuv420p")
    vf.pts = pts
    return vf


def find_chromium_executable() -> str | None:
    for candidate in ("/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"):
        if os.path.isfile(candidate):
            return candidate
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Render 39s 1920x1080 @ 60fps Franchise Manager trailer")
    parser.add_argument(
        "--cta-mode",
        choices=["BOTH", "PLAY_STORE", "YOUTUBE"],
        default=CTA_MODE,
        help="CTA outro mode to export (default: BOTH)",
    )
    parser.add_argument(
        "--copy-to",
        default="",
        help="Optional extra directory to copy rendered MP4s into (e.g. artifact dir)",
    )
    args = parser.parse_args()

    # 1. Automated IP/Trademark/Copy Compliance Gate
    sys.path.insert(0, str(SCRIPT_DIR))
    import verify_compliance

    if verify_compliance.main() != 0:
        print("[trailer] Aborting render due to compliance violation.")
        return 1

    manifest = scan_media_manifest()
    manifest_bytes = json.dumps(manifest).encode("utf-8")

    targets = ["PLAY_STORE", "YOUTUBE"] if args.cta_mode == "BOTH" else [args.cta_mode]
    out_paths = {
        "PLAY_STORE": OUTPUT_DIR / "franchise_manager_trailer_playstore.mp4",
        "YOUTUBE": OUTPUT_DIR / "franchise_manager_trailer_youtube.mp4",
    }

    httpd = ThreadedTCPServer(("127.0.0.1", 0), make_handler(manifest_bytes))
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    print(f"[trailer] Local asset server listening on http://127.0.0.1:{port}", flush=True)

    t0 = time.time()
    writers = {mode: open_mp4_writer(out_paths[mode]) for mode in targets}

    try:
        with sync_playwright() as p:
            launch_kwargs = {
                "headless": True,
                "args": [
                    "--autoplay-policy=no-user-gesture-required",
                    "--window-size=1920,1080",
                    "--no-sandbox",
                ],
            }
            exe = find_chromium_executable()
            if exe:
                launch_kwargs["executable_path"] = exe

            browser = p.chromium.launch(**launch_kwargs)
            context = browser.new_context(viewport={"width": 1920, "height": 1080})
            page = context.new_page()
            page.set_default_timeout(180_000)
            page.on("pageerror", lambda err: print(f"[pageerror] {err}", flush=True))

            page.goto(f"http://127.0.0.1:{port}/trailer_engine.html", wait_until="load")
            init_info = page.evaluate("() => window.__initTrailerEngine()")
            print(
                f"[trailer] Engine ready: {len(init_info['loadedImages'])} clean repo images, "
                f"{len(init_info['loadedVideos'])} real MP4 clips",
                flush=True,
            )

            # 2. Render studio 48kHz stereo audio PCM (loudness-normalized to -14 LUFS during muxing)
            print("[trailer] Rendering 39.0s 48kHz stereo soundtrack + SFX mix...", flush=True)
            audio_res = page.evaluate("() => window.__renderAudioPcm()")
            pcm_bytes = base64.b64decode(audio_res["pcmBase64"])
            print(f"[trailer] Raw audio rendered ({len(pcm_bytes) / (1024 * 1024):.2f} MB stereo PCM).", flush=True)

            # 3. Deterministic 60.000 fps Video Frame Rendering (shared 0:00–0:33, split 0:33–0:39)
            print(f"[trailer] Rendering {TOTAL_FRAMES} frames @ {FPS}fps (1920x1080 H.264 yuv420p)...", flush=True)
            primary_mode = targets[0]
            for frame_idx in range(OUTRO_START_FRAME):
                t_sec = frame_idx / FPS
                b64_jpeg = page.evaluate("([t, m]) => window.__renderFrameJpeg(t, m)", [t_sec, primary_mode])
                vf = decode_jpeg_b64_to_video_frame(b64_jpeg, frame_idx)
                for mode in targets:
                    container, vstream, _ = writers[mode]
                    for pkt in vstream.encode(vf):
                        container.mux(pkt)
                if (frame_idx + 1) % 300 == 0:
                    pct = ((frame_idx + 1) / TOTAL_FRAMES) * 100
                    print(
                        f"[trailer] Shared body {frame_idx + 1}/{OUTRO_START_FRAME} "
                        f"({pct:.0f}%, elapsed {time.time() - t0:.1f}s)",
                        flush=True,
                    )

            for mode in targets:
                container, vstream, _ = writers[mode]
                print(f"[trailer] Rendering {mode} outro (0:33–0:39)...", flush=True)
                for frame_idx in range(OUTRO_START_FRAME, TOTAL_FRAMES):
                    t_sec = frame_idx / FPS
                    b64_jpeg = page.evaluate("([t, m]) => window.__renderFrameJpeg(t, m)", [t_sec, mode])
                    vf = decode_jpeg_b64_to_video_frame(b64_jpeg, frame_idx)
                    for pkt in vstream.encode(vf):
                        container.mux(pkt)

            browser.close()

        # 4. Normalize audio to -14 LUFS & mux AAC 192kbps + flush encoders for each target
        for mode in targets:
            container, vstream, astream = writers[mode]
            for pkt in vstream.encode():
                container.mux(pkt)

            print(f"[trailer] Mastering -14 LUFS AAC 192kbps audio for {mode}...", flush=True)
            norm_audio_frames = normalize_audio_to_frames(pcm_bytes, sample_rate=48000)
            audio_pts = 0
            for af in norm_audio_frames:
                af.pts = audio_pts
                audio_pts += af.samples
                for pkt in astream.encode(af):
                    container.mux(pkt)
            for pkt in astream.encode():
                container.mux(pkt)
            container.close()

            out_path = out_paths[mode]
            size_mb = out_path.stat().st_size / (1024 * 1024)
            print(f"[trailer] Exported {mode}: {out_path} ({size_mb:.2f} MB)", flush=True)
            if args.copy_to:
                dest = Path(args.copy_to) / out_path.name
                shutil.copy2(out_path, dest)
                print(f"[trailer] Copied to artifact: {dest}", flush=True)
    finally:
        httpd.shutdown()

    # 5. Probe rendered files via PyAV to confirm 1920x1080 @ 60fps H.264 yuv420p + AAC 192k
    for mode in targets:
        p_out = out_paths[mode]
        with av.open(str(p_out)) as probe:
            vs = probe.streams.video[0]
            as_ = probe.streams.audio[0]
            dur = float(probe.duration) / av.time_base if probe.duration else 0.0
            print(
                f"[verify] {p_out.name}: {vs.width}x{vs.height} @ {float(vs.average_rate):.2f}fps "
                f"{vs.codec_context.name} ({vs.codec_context.pix_fmt}), "
                f"audio={as_.codec_context.name} {as_.sample_rate}Hz {as_.bit_rate // 1000}kbps, "
                f"duration={dur:.2f}s",
                flush=True,
            )

    print(f"[trailer] Total pipeline time: {time.time() - t0:.1f}s", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
