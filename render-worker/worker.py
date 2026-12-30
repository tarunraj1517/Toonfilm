import asyncio
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Dict, List

import boto3
import edge_tts
from fastapi import FastAPI, Header, HTTPException
from playwright.async_api import async_playwright
from pydantic import BaseModel

app = FastAPI(title="ToonFilm AI Render Worker")
STAGE_HTML = Path(__file__).parent / "stage" / "renderer.html"


class RenderRequest(BaseModel):
    projectId: str
    format: str = "16:9"
    scenes: List[Dict[str, Any]]


async def synthesize_hindi_voice(text: str, voice: str, out_mp3: Path):
    communicate = edge_tts.Communicate(text or "Namaste", voice=voice or "hi-IN-MadhurNeural")
    await communicate.save(str(out_mp3))


def upload_to_r2(local_file: Path, key: str) -> str:
    endpoint = os.getenv("R2_ENDPOINT")
    if not endpoint:
        return f"file://{local_file}"
    s3 = boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=os.getenv("R2_ACCESS_KEY_ID"),
        aws_secret_access_key=os.getenv("R2_SECRET_ACCESS_KEY"),
    )
    bucket = os.getenv("R2_BUCKET", "toonfilm-temp")
    s3.upload_file(str(local_file), bucket, key, ExtraArgs={"ContentType": "video/mp4"})
    public_base = os.getenv("R2_PUBLIC_URL", endpoint).rstrip("/")
    return f"{public_base}/{key}"


@app.get("/health")
def health():
    return {"status": "ok", "worker": "toonfilm-render-worker"}


@app.post("/render")
async def render_video(req: RenderRequest, x_worker_secret: str = Header(default="")):
    expected = os.getenv("WORKER_SECRET", "")
    if expected and x_worker_secret != expected:
        raise HTTPException(status_code=401, detail="Invalid worker secret")

    width, height = (720, 1280) if req.format == "9:16" else (1280, 720)
    fps = 12  # Prototype speed; raise to 24fps on GPU worker
    work_dir = Path(tempfile.mkdtemp(prefix="toonfilm_"))

    try:
        scene_mp4s = []
        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page(viewport={"width": width, "height": height})
            await page.goto(STAGE_HTML.resolve().as_uri())

            for idx, sc in enumerate(req.scenes, start=1):
                sc_dir = work_dir / f"scene_{idx}"
                sc_dir.mkdir(parents=True, exist_ok=True)
                ch = (sc.get("characters") or [{}])[0]
                audio_path = sc_dir / "voice.mp3"
                await synthesize_hindi_voice(
                    ch.get("dialogue", "Scene ready"),
                    ch.get("voice", "hi-IN-MadhurNeural"),
                    audio_path,
                )

                duration = max(3, min(15, int(sc.get("duration", 6))))
                total_frames = duration * fps
                for f_idx in range(total_frames):
                    progress = f_idx / max(1, total_frames - 1)
                    await page.evaluate("([cfg, prog]) => window.renderFrameAt(cfg, prog)", [sc, progress])
                    await page.screenshot(path=str(sc_dir / f"frame_{f_idx:04d}.jpg"), type="jpeg", quality=85)

                out_scene = work_dir / f"scene_{idx}.mp4"
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-framerate", str(fps),
                        "-i", str(sc_dir / "frame_%04d.jpg"),
                        "-i", str(audio_path),
                        "-c:v", "libx264", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-shortest", str(out_scene),
                    ],
                    check=True,
                )
                scene_mp4s.append(out_scene)
            await browser.close()

        concat_txt = work_dir / "concat.txt"
        concat_txt.write_text("\n".join([f"file '{m}'" for m in scene_mp4s]))
        final_mp4 = work_dir / f"{req.projectId}.mp4"
        subprocess.run(
            ["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", str(concat_txt), "-c", "copy", str(final_mp4)],
            check=True,
        )

        object_key = f"renders/{req.projectId}.mp4"
        mp4_url = upload_to_r2(final_mp4, object_key)
        return {"ok": True, "mp4Url": mp4_url, "objectKey": object_key}
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)
