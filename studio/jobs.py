"""jobs.py — one folder per video under studio/jobs/, its step state in job.json, and the runner that
starts every step as soon as the steps it needs are done (so title runs beside voice, seo beside broll).
"""
import json
import re
import shutil
import threading
import time
import traceback
from datetime import datetime
from pathlib import Path

import steps

STEPS = ["script", "title", "voice", "srt", "broll", "seo", "images", "video"]
NEEDS = {"script": [], "title": ["script"], "voice": ["script"], "srt": ["voice"], "broll": ["srt"],
         "seo": ["srt", "title"], "images": ["broll"], "video": ["images"]}
LABELS = {"script": "Kịch bản", "title": "Title + thumbnail", "voice": "Voice (GoVoice)", "srt": "Phụ đề .srt",
          "broll": "Prompt ảnh + mốc", "seo": "Description + tags", "images": "Ảnh từ Flow", "video": "Ghép video"}
CLAUDE_STEPS = {"script", "title", "broll", "seo"}


class Job:
    def __init__(self, folder, env, settings):
        self.dir, self.env, self.settings = Path(folder), env, settings
        self.lock = threading.Lock()
        self.state = json.loads((self.dir / "job.json").read_text(encoding="utf-8"))
        self.thread = None

    @property
    def id(self):
        return self.dir.name

    @property
    def topic(self):
        return self.state["topic"]

    def save(self):
        (self.dir / "job.json").write_text(json.dumps(self.state, ensure_ascii=False, indent=2), encoding="utf-8")

    def set(self, step, **fields):
        with self.lock:
            self.state["steps"][step].update(fields)
            self.save()

    def progress(self, step, note):
        if self.state["steps"][step].get("note") != note:
            self.set(step, note=note)

    def logger(self, step):
        path = self.dir / "logs" / f"{step}.log"

        def log(line):
            with path.open("a", encoding="utf-8") as f:
                f.write(f"[{datetime.now():%H:%M:%S}] {line}\n")
        return log

    # ── running ──
    def start(self):
        """Runs every step that can run, in a background thread; safe to call again to resume."""
        if self.thread and self.thread.is_alive():
            return
        for name, st in self.state["steps"].items():
            if st["status"] in ("failed", "running", "waiting"):
                self.set(name, status="pending", error="")
        self.thread = threading.Thread(target=self._run_all, daemon=True)
        self.thread.start()

    def _run_all(self):
        workers = {}
        while True:
            status = {s: self.state["steps"][s]["status"] for s in STEPS}
            for name in STEPS:
                if status[name] == "pending" and all(status[n] == "done" for n in NEEDS[name]):
                    self.set(name, status="running", started=time.time(), error="")
                    workers[name] = threading.Thread(target=self._run_step, args=(name,), daemon=True)
                    workers[name].start()
            if not any(w.is_alive() for w in workers.values()):
                status = {s: self.state["steps"][s]["status"] for s in STEPS}
                if not any(status[n] == "pending" and all(status[d] == "done" for d in NEEDS[n]) for n in STEPS):
                    return
            time.sleep(1)

    def _run_step(self, name):
        log = self.logger(name)
        try:
            if name == "images":
                self.set(name, status="waiting")
                while not steps.step_images(self, log):
                    time.sleep(3)
            else:
                for f in steps.OUTPUTS.get(name, []):  # stale output would pass the "file exists" check
                    (self.dir / f).unlink(missing_ok=True)
                if name in CLAUDE_STEPS:
                    steps.run_claude(self, name, log)
                else:
                    getattr(steps, f"step_{name}")(self, log)
            self.set(name, status="done", ended=time.time())
        except Exception as e:  # noqa: BLE001 — any failure is shown on the step and in its log
            log(traceback.format_exc())
            self.set(name, status="failed", error=str(e), ended=time.time())

    def redo(self, step):
        """Marks a step and everything after it as pending, then resumes."""
        todo, changed = {step}, True
        while changed:
            changed = False
            for name, needs in NEEDS.items():
                if name not in todo and todo & set(needs):
                    todo.add(name)
                    changed = True
        images = self.dir / "images"
        if "images" in todo and step != "images" and any(images.glob("*")):
            images.rename(self.dir / f"images-old-{datetime.now():%H%M%S}")  # prompts changed; keep old ones aside
            images.mkdir()
        for name in todo:
            self.set(name, status="pending", error="", note="")
        self.start()

    def summary(self):
        return {"id": self.id, "topic": self.topic, "created": self.state["created"],
                "steps": {s: self.state["steps"][s] for s in STEPS}}


class Jobs:
    def __init__(self, root, env, settings):
        self.root, self.env, self.settings = Path(root), env, settings
        self.root.mkdir(parents=True, exist_ok=True)
        self.items = {}
        for folder in sorted(self.root.iterdir()):
            if (folder / "job.json").exists():
                job = Job(folder, env, settings)
                for name, st in job.state["steps"].items():  # threads died with the previous server
                    if st["status"] in ("running", "waiting"):
                        job.set(name, status="failed", error="Server đã khởi động lại, bấm Chạy tiếp")
                self.items[job.id] = job

    def create(self, topic):
        slug = re.sub(r"[^\w가-힣]+", "-", topic.lower()).strip("-")[:40] or "video"
        folder = self.root / f"{datetime.now():%y%m%d-%H%M%S}-{slug}"
        for sub in ("logs", "images"):
            (folder / sub).mkdir(parents=True)
        state = {"topic": topic, "created": time.time(),
                 "steps": {s: {"status": "pending", "label": LABELS[s]} for s in STEPS}}
        (folder / "job.json").write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
        job = Job(folder, self.env, self.settings)
        self.items[job.id] = job
        job.start()
        return job

    def get(self, job_id):
        return self.items.get(job_id)

    def trash(self, job):
        """Moves the job folder to the macOS Trash (restorable from there), unless a step is still working."""
        if any(st["status"] == "running" for st in job.state["steps"].values()):
            raise RuntimeError("Video đang chạy một bước, chờ xong rồi xoá")
        dest = Path.home() / ".Trash" / job.id
        if dest.exists():
            dest = dest.with_name(f"{job.id}-{datetime.now():%H%M%S}")
        shutil.move(job.dir, dest)
        self.items.pop(job.id, None)  # a thread still waiting for images dies on its next save

    def latest(self):
        return sorted(self.items.values(), key=lambda j: j.state["created"], reverse=True)
