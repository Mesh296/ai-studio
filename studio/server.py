"""server.py — AI Studio: local web UI + API on http://127.0.0.1:8787 (this Mac only).

Run:  python3 studio/server.py
Needs: the `claude` CLI logged in, ffmpeg, uv, and BASE_URL / XI_API_KEY in the repo's .env.
"""
import json
import re
import subprocess
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote, urlparse

from govoice import GoVoice, load_env
from jobs import Jobs
from steps import IMAGE_NAME, prompt_count, image_files, gaps_marker

HOST, PORT = "127.0.0.1", 8787
HERE = Path(__file__).parent
SETTINGS_FILE = HERE / "data" / "settings.json"
ENV = load_env(HERE.parent / ".env")
SETTINGS = json.loads(SETTINGS_FILE.read_text(encoding="utf-8")) if SETTINGS_FILE.exists() else {}
JOBS = Jobs(HERE / "jobs", ENV, SETTINGS)
FILE_TYPES = {".mp4": "video/mp4", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8",
              ".md": "text/plain; charset=utf-8", ".srt": "text/plain; charset=utf-8", ".log": "text/plain; charset=utf-8",
              ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg"}


def save_settings(new):
    SETTINGS.clear()
    SETTINGS.update(new)
    SETTINGS_FILE.parent.mkdir(exist_ok=True)
    SETTINGS_FILE.write_text(json.dumps(SETTINGS, ensure_ascii=False, indent=2), encoding="utf-8")


def ensure_voice_defaults():
    """First run: copy the voice setup of the user's latest GoVoice job."""
    if not SETTINGS.get("voice"):
        voice = GoVoice(ENV.get("BASE_URL"), ENV.get("XI_API_KEY")).last_voice_settings()
        if voice:
            save_settings({**SETTINGS, "voice": voice})


def job_detail(job):
    files = sorted(f.name for f in job.dir.iterdir() if f.is_file() and f.name != "job.json")
    logs = {}
    for f in (job.dir / "logs").glob("*.log"):
        logs[f.stem] = f.read_text(encoding="utf-8", errors="replace").splitlines()[-40:]
    return {**job.summary(), "files": files, "logs": logs, "prompts": prompt_count(job),
            "images": sorted(image_files(job)), "folder": str(job.dir)}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # keep the terminal quiet
        pass

    def send(self, code, body, ctype="application/json; charset=utf-8", headers=None):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def body(self):
        return self.rfile.read(int(self.headers.get("Content-Length") or 0))

    def job_or_404(self, job_id):
        job = JOBS.get(job_id)
        if not job:
            self.send(404, {"error": "không có job này"})
        return job

    def send_file(self, path):
        """Serves a job file; supports Range so the browser can seek in audio and video."""
        size = path.stat().st_size
        ctype = FILE_TYPES.get(path.suffix.lower(), "application/octet-stream")
        m = re.match(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if not m:
            return self.send(200, path.read_bytes(), ctype, {"Accept-Ranges": "bytes"})
        start = int(m.group(1) or 0)
        end = min(int(m.group(2) or size - 1), size - 1, start + 8 * 1024 * 1024)
        with path.open("rb") as f:
            f.seek(start)
            chunk = f.read(end - start + 1)
        self.send_response(206)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(len(chunk)))
        self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        self.wfile.write(chunk)

    def do_GET(self):
        parts = [unquote(p) for p in urlparse(self.path).path.strip("/").split("/") if p]
        try:
            if not parts:
                return self.send(200, (HERE / "index.html").read_bytes(), "text/html; charset=utf-8")
            if parts == ["api", "settings"]:
                ensure_voice_defaults()
                return self.send(200, SETTINGS)
            if parts == ["api", "credits"]:
                return self.send(200, GoVoice(ENV.get("BASE_URL"), ENV.get("XI_API_KEY")).me())
            if parts == ["api", "jobs"]:
                return self.send(200, [j.summary() for j in JOBS.latest()])
            if parts == ["api", "flow-prompts"]:  # used by the Flow Batch extension
                for job in JOBS.latest():
                    if job.state["steps"]["images"]["status"] in ("waiting", "pending") and prompt_count(job):
                        lines = (job.dir / "scene_prompts.txt").read_text(encoding="utf-8").splitlines()
                        have = image_files(job)
                        nxt = next((n for n in range(1, len(lines) + 1) if n not in have), len(lines) + 1)
                        return self.send(200, {"job": job.id, "topic": job.topic, "next": nxt,
                                               "prompts": [ln for ln in lines if ln.strip()]})
                return self.send(404, {"error": "Chưa có video nào đang chờ ảnh"})
            if len(parts) == 3 and parts[:2] == ["api", "jobs"]:
                job = self.job_or_404(parts[2])
                return job and self.send(200, job_detail(job))
            if len(parts) >= 5 and parts[:2] == ["api", "jobs"] and parts[3] == "file":
                job = self.job_or_404(parts[2])
                path = (job.dir / "/".join(parts[4:])).resolve() if job else None
                if job and path.is_file() and job.dir.resolve() in path.parents:
                    return self.send_file(path)
                return job and self.send(404, {"error": "không có file"})
            self.send(404, {"error": "not found"})
        except Exception as e:  # noqa: BLE001
            self.send(500, {"error": str(e)})

    def do_POST(self):
        parts = [unquote(p) for p in urlparse(self.path).path.strip("/").split("/") if p]
        # Any web page can fire a blind POST at localhost; it cannot add a custom header, so this stops
        # other sites from starting jobs that spend voice credits. The UI and the extension send it.
        if self.headers.get("X-Studio") != "1":
            return self.send(403, {"error": "thiếu header X-Studio"})
        try:
            if parts == ["api", "settings"]:
                save_settings(json.loads(self.body()))
                return self.send(200, SETTINGS)
            if parts == ["api", "jobs"]:
                topic = (json.loads(self.body()).get("topic") or "").strip()
                if not topic:
                    return self.send(400, {"error": "Nhập chủ đề hoặc title"})
                return self.send(200, JOBS.create(topic).summary())
            if len(parts) < 4 or parts[:2] != ["api", "jobs"]:
                return self.send(404, {"error": "not found"})
            job = self.job_or_404(parts[2])
            if not job:
                return
            action = parts[3]
            if action == "resume":
                job.start()
            elif action == "redo" and len(parts) == 5:
                job.redo(parts[4])
            elif action == "trash":
                JOBS.trash(job)
            elif action == "open":
                subprocess.run(["open", str(job.dir)], check=False)
            elif action == "images" and len(parts) == 5 and IMAGE_NAME.match(parts[4]):
                (job.dir / "images" / parts[4]).write_bytes(self.body())  # one image from the extension
            elif action == "images-zip":
                with zipfile.ZipFile(BytesIO(self.body())) as z:
                    names = [n for n in z.namelist() if IMAGE_NAME.match(Path(n).name)]
                    for n in names:
                        (job.dir / "images" / Path(n).name).write_bytes(z.read(n))
                return self.send(200, {"saved": len(names)})
            elif action == "allow-gaps":
                gaps_marker(job).touch()  # the waiting images step sees it and the video starts
            else:
                return self.send(404, {"error": "not found"})
            self.send(200, {"ok": True})
        except Exception as e:  # noqa: BLE001
            self.send(500, {"error": str(e)})


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"AI Studio: http://{HOST}:{PORT}  (Ctrl+C để tắt)")
    subprocess.Popen(["open", f"http://{HOST}:{PORT}"])
    server.serve_forever()
