"""govoice.py — GoVoice text-to-speech: create task → poll history → download mp3.

API docs: https://govoice.io/docs. Auth is the `xi-api-key` header; BASE_URL and XI_API_KEY come from
the repo's .env file.
"""
import json
import re
import ssl
import time
import urllib.error
import urllib.request
from pathlib import Path

POLL_SECONDS = 3
# python.org's Python ships without CA certificates until "Install Certificates.command" is run;
# macOS's own bundle works for every Python.
SSL = ssl.create_default_context(
    cafile="/etc/ssl/cert.pem" if not Path(ssl.get_default_verify_paths().openssl_cafile).exists() else None)
TASK_TIMEOUT_SECONDS = 20 * 60


def load_env(path):
    """Minimal KEY=VALUE reader for the repo's .env (no export, no interpolation)."""
    env = {}
    if Path(path).exists():
        for line in Path(path).read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                env[key.strip()] = value.strip().strip("\"'")
    return env


class GoVoice:
    def __init__(self, base_url, api_key):
        if not base_url or not api_key:
            raise RuntimeError("Thiếu BASE_URL hoặc XI_API_KEY trong file .env của repo")
        self.base = base_url.rstrip("/")
        self.key = api_key

    def _request(self, method, path, body=None, raw=False):
        url = path if path.startswith("http") else self.base + path
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(url, data=data, method=method,
                                     headers={"xi-api-key": self.key, "Content-Type": "application/json",
                                              # Cloudflare in front of GoVoice rejects urllib's default agent
                                              "User-Agent": "ai-studio/1.0"})
        try:
            with urllib.request.urlopen(req, timeout=120, context=SSL) as res:
                return res.read() if raw else json.load(res)
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"GoVoice {method} {path} → HTTP {e.code}: {e.read()[:300].decode(errors='replace')}")

    def me(self):
        return self._request("GET", "/v1/auth/me")

    def last_voice_settings(self):
        """Voice setup of the most recent real TTS job, used as the default for new videos."""
        for task in self._request("GET", "/v1/history?page_size=30&page=0").get("tasks", []):
            if task.get("status") == "completed" and task.get("characters_used", 0) >= 500:
                meta = task.get("metadata") or {}
                return {
                    "provider": task.get("provider") or "elevenlabs",
                    "model_id": task.get("model_id") or "",
                    "voice_id": task.get("voice_id") or "",
                    "language_code": meta.get("language_code") or "",
                    "voice_settings": meta.get("voice_settings") or {},
                }
        return None

    def tts(self, text, voice, log):
        """Generates one chunk and returns its audio URL. `voice` is the dict from last_voice_settings()."""
        body = {k: voice[k] for k in ("provider", "model_id", "language_code", "voice_settings") if voice.get(k)}
        body["text"] = text
        task = self._request("POST", f"/v1/text-to-speech/{voice['voice_id']}", body)
        task_id = task.get("id") or task.get("task_id")
        log(f"GoVoice task {task_id} ({len(text)} ký tự)")
        deadline = time.time() + TASK_TIMEOUT_SECONDS
        while time.time() < deadline:
            time.sleep(POLL_SECONDS)
            info = self._request("GET", f"/v1/history/{task_id}")
            if info.get("status") == "completed":
                log(f"xong, trừ {info.get('credits_deducted')} credit")
                return info["result"]["audio_url"]
            if info.get("status") == "failed":
                raise RuntimeError(f"GoVoice báo lỗi: {info.get('error')}")
        raise RuntimeError(f"GoVoice task {task_id} quá {TASK_TIMEOUT_SECONDS // 60} phút chưa xong")

    def download(self, url, dest):
        Path(dest).write_bytes(self._request("GET", url, raw=True))


def split_script(text, limit):
    """Splits narration into TTS requests of at most `limit` characters, at paragraph
    boundaries when possible, else at sentence ends, so no request cuts a sentence."""
    pieces = []
    for para in re.split(r"\n\s*\n", text.strip()):
        para = para.strip()
        if len(para) <= limit:
            pieces.append(para)
        else:
            pieces.extend(s for s in re.split(r"(?<=[.!?。])\s+", para) if s)
    chunks, current = [], ""
    for piece in pieces:
        joined = f"{current}\n\n{piece}" if current else piece
        if len(joined) <= limit:
            current = joined
        else:
            if current:
                chunks.append(current)
            current = piece  # ponytail: a single sentence longer than `limit` is sent as is
    if current:
        chunks.append(current)
    return chunks


if __name__ == "__main__":
    # Self-check for split_script: paragraphs packed up to the limit, nothing lost, order kept.
    text = "\n\n".join(f"문단 {i}. " + "가" * 40 for i in range(10))
    chunks = split_script(text, 120)
    assert all(len(c) <= 120 for c in chunks), chunks
    assert re.sub(r"\s", "", "".join(chunks)) == re.sub(r"\s", "", text)
    long_para = " ".join(f"문장 {i}입니다." for i in range(30))
    assert all(len(c) <= 60 for c in split_script(long_para, 60))
    print("split_script OK:", len(chunks), "chunks")
