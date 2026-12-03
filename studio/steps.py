"""steps.py — the work behind each pipeline step. Every step reads and writes files in the job folder,
so a finished step is simply its output files and any step can be re-run on its own.

  script  → transcript.txt, chapters.txt   (Claude: skill transcript-create)
  title   → title.md                       (Claude: skill thumbnail-title-create)
  voice   → voice.mp3                      (GoVoice text-to-speech)
  srt     → voice.srt                      (WhisperX word timings + audio_to_srt.py of the b-roll skill)
  broll   → scene_prompts.txt, image_timestamps.txt   (Claude: skill transcript-broll-pipeline)
  seo     → seo.md                         (Claude: skill youtube-seo-description)
  images  → images/1..N                    (you, with the Flow Batch extension)
  video   → final.mp4                      (build_slideshow.py of skill img2vid)
"""
import json
import math
import re
import shutil
import subprocess
import unicodedata
from pathlib import Path

from govoice import GoVoice, split_script

SKILLS = Path.home() / ".claude" / "skills"
WHISPER_LANG = "ko"  # the channel is Korean
CLAUDE_TIMEOUT = 45 * 60
VIDEO_SECONDS = 13 * 60  # target length; the channel's best video runs 13:13
SYLLABLES_PER_SEC_AT_1X = 5.2  # the channel's MiniMax voice: 5.18/s at speed 0.99, 6.09/s at 1.18 (measured
# 2026-12-03). Another voice reads at its own pace: the voice step shows the measured rate, re-measure from it.
CLAUDE_TOOLS = ["Skill", "Read", "Write", "Edit", "Glob", "Grep", "WebSearch", "WebFetch",
                "Bash(python3:*)", "Bash(uv run:*)", "Bash(ls:*)", "Bash(wc:*)", "Bash(mkdir:*)"]
IMAGE_NAME = re.compile(r"^(\d+)(?:-(\d+))?\.(webp|png|jpe?g)$", re.I)

AUTO = ("Đây là lượt chạy tự động, không có ai trả lời câu hỏi: đừng hỏi lại, tự quyết theo mặc định "
        "của skill. Gọi script bằng đường dẫn tuyệt đối, không dùng cd. Chỉ dùng skill không có tiền tố "
        "`anthropic-skills:`.")
PROMPTS = {
    "script": "Dùng Skill tool gọi skill `transcript-create` để viết kịch bản cho chủ đề/title: {topic}\n\n"
              "{auto}\n{length}Xong thì ghi vào thư mục hiện tại:\n"
              "- transcript.txt: CHỈ lời đọc tiếng Hàn, các đoạn cách nhau một dòng trống, sẵn dán vào TTS.\n"
              "- chapters.txt: danh sách chương tiếng Hàn, mỗi dòng một chương.\n"
              "- notes.md: phần tóm tắt tiếng Việt của skill.",
    "title": "Dùng Skill tool gọi skill `thumbnail-title-create` cho kịch bản trong transcript.txt "
             "(chủ đề gốc: {topic}).\n\n{auto}\nGhi toàn bộ kết quả của skill (title, chữ thumbnail, prompt "
             "ảnh thumbnail, gợi ý A/B) vào title.md.",
    "broll": "Dùng Skill tool gọi skill `transcript-broll-pipeline`, style mặc định `nyo`, với phụ đề "
             "voice.srt trong thư mục hiện tại. voice.srt đã được dựng từ voice.mp3 và transcript.txt, "
             "không chạy lại bước audio→srt.\n\n{auto}\nGhi data.json rồi chạy build_files.py của skill với "
             "--srt voice.srt --input data.json --outdir . để có scene_prompts.txt và image_timestamps.txt "
             "trong thư mục hiện tại. Script báo lỗi coverage thì sửa data.json và chạy lại.",
    "seo": "Dùng Skill tool gọi skill `youtube-seo-description` cho video có kịch bản transcript.txt, "
           "danh sách chương chapters.txt và phụ đề voice.srt (lấy mốc thời gian chapters từ đây). Title "
           "dùng title #1 trong title.md.\n\n{auto}\nGhi description, block TAGS và hashtag vào seo.md.",
}
OUTPUTS = {
    "script": ["transcript.txt", "chapters.txt"], "title": ["title.md"], "voice": ["voice.mp3"],
    "srt": ["voice.srt"], "broll": ["scene_prompts.txt", "image_timestamps.txt"], "seo": ["seo.md"],
    "video": ["final.mp4"],
}


def run(cmd, cwd, log, timeout=None):
    """Runs a command, streaming its output into the step log; raises on a non-zero exit."""
    log("$ " + " ".join(str(c) for c in cmd))
    proc = subprocess.Popen([str(c) for c in cmd], cwd=cwd, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, errors="replace")
    for line in proc.stdout:
        if line.strip():
            log(line.rstrip()[:300])
    if proc.wait(timeout=timeout) != 0:
        raise RuntimeError(f"Lệnh lỗi (exit {proc.returncode}): {cmd[0]}")


def reading_rate(settings):
    """Korean syllables per second of the MiniMax voice at its speed setting (the rate scales with it).
    None for other providers, whose speed means something else, or for an unreadable setting."""
    voice = settings.get("voice") or {}
    voice_settings = voice.get("voice_settings")
    if voice.get("provider") != "minimax" or not isinstance(voice_settings, dict):
        return None
    try:
        speed = float(voice_settings.get("speed", 1))
    except (TypeError, ValueError):
        return None
    return SYLLABLES_PER_SEC_AT_1X * speed if math.isfinite(speed) and speed > 0 else None


def script_length(settings):
    """The length line of the script prompt, so a 13-minute script fits the current voice speed."""
    rate = reading_rate(settings)
    if not rate:
        return ""
    return (f"Giọng TTS đang đọc khoảng {rate:.1f} âm tiết/giây, nên kịch bản {VIDEO_SECONDS // 60} phút cần "
            f"khoảng {int(round(rate * VIDEO_SECONDS, -1))} âm tiết Hàn (lệch tối đa 5%).\n")


def syllables(path):
    """Hangul syllables only; the script skill writes numbers out in words, so this is the spoken length."""
    return len(re.findall("[가-힣]", unicodedata.normalize("NFC", Path(path).read_text(encoding="utf-8"))))


def minutes(seconds):
    return f"{int(seconds // 60)}:{int(seconds % 60):02d}"


def run_claude(job, step, log):
    """Runs one skill headless with the logged-in Claude subscription and checks its output files."""
    prompt = PROMPTS[step].format(topic=job.topic, auto=AUTO, length=script_length(job.settings))
    cmd = ["claude", "-p", prompt,
           "--output-format", "stream-json", "--verbose",
           "--permission-mode", "dontAsk", "--permission-prompts", "none",
           "--add-dir", SKILLS]
    if job.settings.get("claude_model"):
        cmd += ["--model", job.settings["claude_model"]]
    cmd += ["--allowedTools", *CLAUDE_TOOLS]  # variadic flag, so it goes last
    log("claude -p … (skill " + step + ")")
    proc = subprocess.Popen([str(c) for c in cmd], cwd=job.dir, stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT, text=True, errors="replace")
    result = None
    for line in proc.stdout:
        try:
            event = json.loads(line)
        except ValueError:
            log(line.rstrip()[:300])
            continue
        if event.get("type") == "assistant":
            for part in event["message"].get("content", []):
                if part.get("type") == "text" and part["text"].strip():
                    log("💬 " + part["text"].strip().replace("\n", " ")[:240])
                elif part.get("type") == "tool_use":
                    arg = part["input"].get("skill") or part["input"].get("command") or part["input"].get("file_path") or ""
                    log(f"🔧 {part['name']} {str(arg)[:160]}")
        elif event.get("type") == "result":
            result = event
    proc.wait(timeout=CLAUDE_TIMEOUT)
    if result:
        (job.dir / "logs" / f"{step}-claude-result.md").write_text(result.get("result") or "", encoding="utf-8")
        log(f"Claude xong: {result.get('num_turns')} lượt, {round(result.get('duration_ms', 0) / 60000, 1)} phút")
    missing = [f for f in OUTPUTS[step] if not (job.dir / f).exists() or not (job.dir / f).stat().st_size]
    if proc.returncode or not result or result.get("is_error") or missing:
        raise RuntimeError(f"Claude chưa tạo đủ file {missing or ''}. Xem logs/{step}-claude-result.md")
    if step == "script":  # informational: voice starts right after, so check this note against the target
        n, rate = syllables(job.dir / "transcript.txt"), reading_rate(job.settings)
        job.progress("script", f"{n} âm tiết" + (f" ≈ {minutes(n / rate)}" if rate else ""))


def step_voice(job, log):
    voice = job.settings.get("voice") or {}
    if not voice.get("voice_id"):
        raise RuntimeError("Chưa có voice_id trong Cài đặt")
    api = GoVoice(job.env.get("BASE_URL"), job.env.get("XI_API_KEY"))
    text = (job.dir / "transcript.txt").read_text(encoding="utf-8")
    limit = int(job.settings.get("chunk_limit") or (4500 if voice.get("model_id", "").startswith("eleven_v3") else 9000))
    chunks = split_script(text, limit)
    log(f"{len(text)} ký tự → {len(chunks)} lần gọi TTS ({voice.get('provider')} {voice.get('model_id')})")
    parts = []
    for i, chunk in enumerate(chunks, 1):
        part = job.dir / f"voice-part{i}.mp3"
        api.download(api.tts(chunk, voice, log), part)
        parts.append(part)
    if len(parts) == 1:
        parts[0].replace(job.dir / "voice.mp3")
    else:
        (job.dir / "voice-parts.txt").write_text("".join(f"file '{p.name}'\n" for p in parts), encoding="utf-8")
        run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", "voice-parts.txt",
             "-c:a", "libmp3lame", "-q:a", "2", "voice.mp3"], job.dir, log)
    try:  # only a readout: voice.mp3 is paid for and saved, so a probe error must not fail (and re-bill) the step
        seconds = audio_seconds(job.dir / "voice.mp3")
        job.progress("voice", f"{minutes(seconds)} · {syllables(job.dir / 'transcript.txt') / seconds:.1f} âm tiết/giây")
    except Exception as e:  # noqa: BLE001
        log(f"Không đo được độ dài voice.mp3: {e}")


def audio_seconds(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def step_srt(job, log):
    run(["uv", "run", SKILLS / "audio-transcribe" / "transcribe.py", "voice.mp3",
         "-l", WHISPER_LANG, "-m", "base", "-f", "json", "-o", "words.json"], job.dir, log)
    run(["python3", SKILLS / "transcript-broll-pipeline" / "scripts" / "audio_to_srt.py",
         "--words", "words.json", "--transcript", "transcript.txt", "--out", "voice.srt",
         "--duration", f"{audio_seconds(job.dir / 'voice.mp3'):.2f}"], job.dir, log)


def prompt_count(job):
    path = job.dir / "scene_prompts.txt"
    return sum(1 for ln in path.read_text(encoding="utf-8").splitlines() if ln.strip()) if path.exists() else 0


def image_files(job):
    """Image n for the video: n.ext, or n-1.ext when Flow made several images per prompt."""
    found = {}
    for f in sorted((job.dir / "images").glob("*")):
        m = IMAGE_NAME.match(f.name)
        if m and (not m.group(2) or m.group(2) == "1"):
            found.setdefault(int(m.group(1)), f)
    return found


def missing_images(job):
    have = image_files(job)
    return [n for n in range(1, prompt_count(job) + 1) if n not in have]


def gaps_marker(job):
    """Present once you chose to build the video with black frames for the missing images. It lives in
    images/, so redoing the b-roll step (new prompts, images moved aside) clears it too."""
    return job.dir / "images" / ".gaps-black"


def step_images(job, log):
    """Done once every prompt has its image, or gaps were allowed; the runner calls this while it returns False."""
    need, missing = prompt_count(job), missing_images(job)
    note = f"{need - len(missing)}/{need} ảnh"
    if 0 < len(missing) < need:
        note += ", thiếu " + ", ".join(f"#{n}" for n in missing[:15]) + ("…" if len(missing) > 15 else "")
    gaps_ok = gaps_marker(job).exists()
    job.progress("images", note + (" (để màn đen)" if missing and gaps_ok else ""))
    return need > 0 and (not missing or gaps_ok)


def step_video(job, log):
    frames = job.dir / "frames"
    shutil.rmtree(frames, ignore_errors=True)
    frames.mkdir()
    for n, f in image_files(job).items():
        (frames / f"{n}{f.suffix.lower()}").symlink_to(f.resolve())
    missing = missing_images(job)
    if missing:  # a black frame for each image that never came back from Flow
        black = job.dir / "tmp" / "black.png"
        black.parent.mkdir(exist_ok=True)
        run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "color=black:s=1920x1080",
             "-frames:v", "1", black], job.dir, log)
        for n in missing:
            (frames / f"{n}.png").symlink_to(black)
        log("Màn đen cho ảnh thiếu: " + ", ".join(f"#{n}" for n in missing))
    run(["python3", SKILLS / "img2vid" / "scripts" / "build_slideshow.py",
         "--images", frames, "--timing", "image_timestamps.txt", "--audio", "voice.mp3",
         "--out", "final.mp4", "--workdir", job.dir / "tmp", *job.settings.get("video_args", "").split()],
        job.dir, log)
