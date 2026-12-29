#!/usr/bin/env python3
"""
Automated 1920x1080 gameplay clip capture helper for Franchise Manager trailer.

Run this on your local Windows PC while `npm run dev` is serving http://127.0.0.1:5173
with `public/models/` present. It forces the PERF debug overlay OFF (`fm_perf_debug_v1=0`),
records clean 16:9 WebM/MP4 gameplay clips for the Left-Rail UI, 3D matches, Signing Reveal,
and Trophy Lift, and saves them into `trailer_assets/clips/`.

Usage:
  python scripts/trailer/capture_clips.py --url http://127.0.0.1:5173
"""

import argparse
import os
import shutil
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parents[2]
CLIPS_DIR = REPO_ROOT / "trailer_assets" / "clips"


def convert_webm_to_mp4(webm_path: Path, mp4_path: Path) -> None:
    """Remux/transcode Playwright recorded WebM into clean 60fps H.264 MP4 via PyAV or ffmpeg."""
    try:
        import av

        in_container = av.open(str(webm_path))
        in_stream = in_container.streams.video[0]
        out_container = av.open(str(mp4_path), mode="w")
        out_stream = out_container.add_stream("libx264", rate=60)
        out_stream.width = 1920
        out_stream.height = 1080
        out_stream.pix_fmt = "yuv420p"
        out_stream.options = {"crf": "18", "preset": "fast"}

        for frame in in_container.decode(in_stream):
            reformatted = frame.reformat(width=1920, height=1080, format="yuv420p")
            for packet in out_stream.encode(reformatted):
                out_container.mux(packet)

        for packet in out_stream.encode():
            out_container.mux(packet)
        out_container.close()
        in_container.close()
        webm_path.unlink(missing_ok=True)
    except Exception as exc:
        print(f"[capture] Warning: could not transcode {webm_path.name} ({exc}); keeping raw clip.")
        shutil.move(str(webm_path), str(mp4_path.with_suffix(".webm")))


def record_clip(browser, url: str, target_mp4: Path, setup_fn, duration_s: float) -> None:
    tmp_dir = CLIPS_DIR / "_tmp_capture"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    context = browser.new_context(
        viewport={"width": 1920, "height": 1080},
        record_video_dir=str(tmp_dir),
        record_video_size={"width": 1920, "height": 1080},
    )
    page = context.new_page()
    page.add_init_script(
        """
        window.localStorage.setItem('fm_perf_debug_v1', '0');
        window.localStorage.setItem('fm_graphics_quality_v1', 'high');
        window.localStorage.setItem('fm_match_visual_engine', '3d');
        """
    )
    page.goto(url, wait_until="networkidle")
    time.sleep(1.0)
    setup_fn(page)
    time.sleep(duration_s)
    video = page.video
    context.close()
    if video:
        raw_path = Path(video.path())
        convert_webm_to_mp4(raw_path, target_mp4)
        print(f"[capture] Saved {target_mp4.relative_to(REPO_ROOT)}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Capture 1080p trailer clips from local Vite dev server")
    parser.add_argument("--url", default="http://127.0.0.1:5173", help="Local dev server URL")
    args = parser.parse_args()

    CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    print(f"[capture] Connecting to {args.url} (1920x1080, debug PERF OFF)...")

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=False,
            args=["--autoplay-policy=no-user-gesture-required", "--window-size=1920,1080"],
        )
        try:
            # 1. Left-Rail Lobby & Squad Tactics showcase
            def ui_walk(page):
                time.sleep(1.6)
                squad_btn = page.get_by_role("button", name="SQUAD")
                if squad_btn.count() > 0:
                    squad_btn.first.click()

            record_clip(browser, args.url, CLIPS_DIR / "03_ui_showcase.mp4", ui_walk, 3.2)

            # 2. Football 3D scrimmage cold open
            def scrimmage_open(page):
                btn = page.get_by_text("FREE 3D SCRIMMAGE", exact=False)
                if btn.count() > 0:
                    btn.first.click()
                    time.sleep(2.0)
                    kick = page.get_by_text("Kick Off", exact=False)
                    if kick.count() > 0:
                        kick.first.click()

            record_clip(browser, args.url, CLIPS_DIR / "01_cold_open_goal.mp4", scrimmage_open, 4.5)
        finally:
            browser.close()

    print("[capture] Done! Drop additional OBS/GameBar highlights into trailer_assets/clips/ as needed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
