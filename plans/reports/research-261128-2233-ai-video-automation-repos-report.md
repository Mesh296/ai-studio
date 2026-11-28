# AI Faceless Video Automation: Repo Survey + Claude Headless Integration

Date: 2026-11-28. Scope: research only, no code changed.

## 1. Verdict (ranked)

1. **Build thin own pipeline: Python orchestrator + direct `ffmpeg` subprocess, per-segment encode + concat demuxer.** No surveyed repo matches our flow (Korean, timestamped prompts, manual Flow step, GoVoice). Copy patterns, not repos.
2. **Claude: `claude -p "/skill-name args"` with `--output-format json --json-schema` for steps, `stream-json` for progress.** Official docs confirm user skills expand in `-p`. Do NOT add `--bare` (drops skills, requires API key).
3. **Do not use Agent SDK with subscription login.** Official policy forbids it for third-party products. Personal use of the unmodified `claude` CLI with own login is explicitly allowed (see §4).
4. **Subtitles: our own SRT/ASS + ffmpeg `subtitles` filter.** Timings come from our script, so Whisper (MoneyPrinterTurbo) is unnecessary.
5. **Reject as base:** MoviePy stacks (slow, API churn), Remotion (short-video-maker, Node + Chromium, English-only TTS), ShortGPT (stale signals), unlicensed repos (collij22, vidgen) for copying.

## 2. Repo survey

| Repo | License | Stack | Useful to us | Adoption risk | Verdict |
|---|---|---|---|---|---|
| harry0703/MoneyPrinterTurbo | MIT | Python 3.11+, MoviePy 2.x, ffmpeg, edge-tts, faster-whisper | Ken Burns affine zoom, BT.709 filter, concat demuxer, BGM mix pattern (§3) | Medium. Active-looking; I did not verify last commit date | Pattern source. Copy with attribution if code reused |
| RayVentura/ShortGPT | MIT | MoviePy, OpenAI, ElevenLabs, TinyDB | Stage split (ContentVideoEngine / EditingEngine) | High. No releases, 74 open issues, README "documentation incoming" | Reference only |
| gyoridavid/short-video-maker | MIT | Remotion (React/Chromium), Kokoro TTS (English only), whisper.cpp, Node 22 | Async POST-create / poll-status API shape (matches GoVoice pattern) | Medium. Last-commit date not visible | Reject for rendering. Heavy stack |
| collij22/yt-faceless-automation | **None stated** | Python 3.12, FFmpeg, Claude Code subagents, MCP | "Ken Burns + still-frame holds (fps + tpad)"; ffprobe audio-duration sync | High. No license, 10 commits, fix-report clutter | Read-only for ideas. Do not copy code |
| JetSimon/vidgen | **None stated** | Python, OpenAI, Google TTS | Nothing specific found | High. 11 commits, no releases | Skip |
| SamurAIGPT/AI-Faceless-Video-Generator | MIT | Jupyter, SadTalker | Talking-head, not slideshow | High | Skip |
| Mosaico (PyPI) | Not verified | Python lib, pan/zoom effects, ElevenLabs, AssemblyAI | Pan/zoom API idea | Unknown. No GitHub repo found | Skip |

Not reached: no 2025-2026 repo found that does Korean narration + stills + ffmpeg at 200-image scale. Search results were mostly 2024-2025 tutorials, low credibility.

### Source credibility

- Official ffmpeg docs (ffmpeg.org / ayosec 6.1 mirror): high. Used for filter options.
- Official Claude Code docs (code.claude.com): highest. Used for CLI and policy.
- MoneyPrinterTurbo code (raw GitHub): high for what is in code; I read only `video.py` and `subtitle.py`.
- ShortGPT, short-video-maker, collij22, vidgen: README-level only. Medium-low.
- ffmpeg-cookbook / dev.to / Creatomate tutorials: low-medium. Used only where confirmed against ffmpeg docs.

## 3. Assembly: what to copy

### Trade-off matrix (assembly approach)

| Approach | Speed (13 min, ~200 img) | Complexity | Maintenance | Deps / cost | Fit |
|---|---|---|---|---|---|
| Raw ffmpeg per-segment + concat demuxer | Best. Segments encode in parallel | Low (one script) | Low | ffmpeg only | **Best** |
| MoviePy (MPT style) | Slower, per-clip Python render | Medium | MoviePy 2.x API churn | Python + ffmpeg | Ok, not needed |
| Remotion (short-video-maker) | Heavy (headless Chromium frames) | High | Medium | Node + Chromium | Reject |
| ShortGPT | MoviePy-based | High | Stale | Many API keys | Reject |

### Ken Burns (zoompan)

Confirmed ffmpeg 6.1 `zoompan` options: `z` (zoom, default 1), `x`, `y` (default 0), `d` (frames per input, default 90), `s` (output size, default `hd720`), `fps` (default 25). `on` is the output frame counter.

Known caveat: zoompan jitter (FFmpeg trac #4298, open for ~10 years). Workaround cited: pre-scale input, then zoompan. Costs memory at 4K+. Source: [ffmpeg trac #4298](https://trac.ffmpeg.org/ticket/4298) via search summary, not read directly.

Candidate per-image segment (UNTESTED, verify locally):

```
ffmpeg -y -i img_0001.png \
  -vf "scale=3840:-2,zoompan=z='1+0.08*on/105':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=105:s=1920x1080:fps=30,format=yuv420p" \
  -c:v libx264 -preset veryfast -crf 20 seg_0001.mp4
```

- `d` = round(duration_s * 30). Compute per image from script timestamps. Keep zoom speed constant by making `z` depend on `d`.
- Single still input, no `-loop 1`. zoompan emits `d` frames per input frame.

Source for `zoompan` options: [ayosec ffmpeg 6.1 docs, zoompan](https://ayosec.github.io/ffmpeg-filters-docs/6.1/Filters/Video/zoompan.html). Ken Burns zoom-in example: [mko.re](https://mko.re/blog/ken-burns-ffmpeg/).

### Image zoom without per-frame resize (MPT)

From `app/services/video.py` (MIT), MPT replaced `clip.resized(lambda t: ...)` with an affine transform:

- `scale = 1.0 + zoom_amount * progress`, `progress = min(max(t, 0.0), duration) / duration`
- `zoom_amount = clip_duration * 0.03` (about 3%/s)
- Coefficients `(1/scale, 0, cx - cx/scale, 0, 1/scale, cy - cy/scale)`, `BICUBIC` for frames

Use only if we stay on MoviePy. For raw ffmpeg, zoompan above replaces it.

### Segment assembly and speed

- Segments encoded independently, so run in parallel (`xargs -P` or `ThreadPoolExecutor`). Cache each `seg_NNNN.mp4` keyed by hash(image, duration, params). Gives per-step resume for free.
- Join with concat demuxer. MPT's exact call, from `video.py`:
  ```
  ffmpeg -f concat -safe 0 -i list.txt -c:v libx264 -threads N -pix_fmt yuv420p out.mp4
  ```
  If all segments share identical params, `-c copy` skips re-encode. Prefer this when no subtitle pass follows.
- Encoding: MPT uses libx264 defaults (no preset, no bitrate) plus `-pix_fmt yuv420p`. MPT also adds `scale=out_color_matrix=bt709:out_range=tv` for BT.709 color. Copy that if colors shift.
- Transitions: **skip.** `xfade` needs a chained filter graph over ~200 inputs and forces full re-encode. Hard cuts or one fade per segment (YAGNI). Full xfade list in [ffmpeg 6.1 xfade](https://ayosec.github.io/ffmpeg-filters-docs/6.1/Filters/Video/xfade.html) if needed later.
- Still-image x264 tuning: `-tune stillimage` helps static slides, hurts motion. Ken Burns is motion, so skip it. Source: [Creatomate tutorial](https://creatomate.com/blog/how-to-create-a-slideshow-from-images-using-ffmpeg) (not an official doc).

### Subtitles

- ffmpeg `subtitles` filter options (6.1 docs): `filename` (required), `fontsdir` (supplements system fonts), `force_style` (ASS `KEY=VALUE,...`), `charenc` (only if not UTF-8), `original_size` (set to video size so fonts scale). Source: [ayosec 6.1 subtitles](https://ayosec.github.io/ffmpeg-filters-docs/6.1/Filters/Video/subtitles.html).
- Candidate burn-in (UNTESTED):
  ```
  subtitles=sub.srt:fontsdir=/path/to/fonts:original_size=1920x1080:force_style='FontName=Pretendard,FontSize=20,Outline=2,Shadow=0,Alignment=2,MarginV=50'
  ```
  `Alignment=2` is bottom-center (ASS numpad layout).
- Korean risks: (a) libass may ignore `fontsdir` and fall back to fontconfig. Render community thread reports this. Check logs; install the font system-wide if so. (b) `FontName` must match the font's internal family name. (c) Save SRT as UTF-8.
- Korean font candidate: **Pretendard**, SIL OFL 1.1 per [upstream repo](https://github.com/orioncactus/pretendard) (search summary; LICENSE file not read). Noto Sans KR is the other OFL option (unverified here).
- Karaoke/word-level: not needed. MPT's karaoke-like word spring-pop uses Whisper word timestamps, which we lack unless GoVoice returns them.
- Our own ASS file is the ceiling if styling outgrows `force_style`.

### Audio ducking and mix

Confirmed sidechaincompress input order (6.1 docs): **first input is compressed, second input is the sidechain (controls gain reduction).**

Candidate (UNTESTED):

```
ffmpeg -i vo.mp3 -stream_loop -1 -i bgm.mp3 -filter_complex \
"[1:a]volume=0.15[bgm];[0:a]asplit=2[vo][sc];[bgm][sc]sidechaincompress=threshold=0.02:ratio=6:attack=300:release=1500[duck];[vo][duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]" \
-map "[a]" -c:a aac -b:a 192k mix.m4a
```

- Ducking values `threshold=0.02:ratio=6:attack=300:release=1500` are from [ffmpeg-cookbook audio ducking](https://ffmpeg-cookbook.pages.dev/en/articles/audio-ducking/) (secondary source). Sidechain options confirmed in [ayosec 6.1 sidechaincompress](https://ayosec.github.io/ffmpeg-filters-docs/6.1/Filters/Audio/sidechaincompress.html).
- `amix normalize=0` and `loudnorm` targets (-16 LUFS) not verified against official docs in this session. Verify on the installed ffmpeg.
- MPT's mix pattern (MIT): `afx.MultiplyVolume(bgm_volume)`, `AudioLoop(duration=...)`, `AudioFadeOut(3)`, `CompositeAudioClip`. Same logic as the filter graph.

### Splitting long scripts for TTS

No surveyed repo documented splitting limits or clean audio joins. Not researched further (gap, §6). Suggest split at sentence boundaries, then ffmpeg `concat` the mp3s with `-c copy` after normalizing format (sample rate, channels).

### Orchestration and resume

- No surveyed repo documents resumable per-step caching clearly. ShortGPT uses TinyDB. MPT is async-task oriented (per-task id, status endpoint). collij22 has a fallback cache, not per-step.
- Recommend our own: each step writes `out/<step>/` plus `manifest.json` with status and input hash. Skip step if output exists and hash matches. This is ~40 lines, no framework.

## 4. Claude Code headless

### Official facts (code.claude.com/docs/en/headless, skills, legal-and-compliance)

- `claude -p "<prompt>"` non-interactive. Exit 0 on success; non-zero on failure.
- **User skills work in print mode.** Quote: "User-invoked skills and custom commands work. Include `/skill-name` in the prompt string and Claude Code expands it before running." Only the first skill loads when stacking (`/a /b` loads only `/a` with `b` as args). Source: [headless](https://code.claude.com/docs/en/headless).
- Skills frontmatter: `disable-model-invocation: true` blocks Claude auto-call but still lets you invoke with `/name` at start of message. Source: [skills](https://code.claude.com/docs/en/skills).
- Output: `--output-format json` (includes `result`, `session_id`, `total_cost_usd`, `structured_output` with `--json-schema`). `stream-json` requires `--verbose --include-partial-messages` for token deltas.
- Progress parsing: find `result` by `type` (a task notification can follow it). `system/init` first; `system/api_retry` events show retries.
- Flags for unattended runs: `--permission-mode auto|acceptEdits|dontAsk`, `--allowedTools "Read,Edit,Bash(...)"`, `--permission-prompts none` (v2.1.259+; denies would-be prompts instead of hanging).
- Sessions: `--continue`, `--resume <session_id>`. Useful for "fix the script" follow-ups.
- `--bare` (recommended for scripts in docs) skips skill discovery and CLAUDE.md, and "bare mode doesn't use your subscription login" (needs `ANTHROPIC_API_KEY`). **Incompatible with our design**, since we need user skills and subscription auth.

### Structured output for our steps

```
claude -p "/write-script-th 'Topic: ...'" \
  --output-format json \
  --json-schema '{"type":"object","required":["title","thumbnail_text","description","segments"],"properties":{...}}' \
  --permission-prompts none --allowedTools "Read"
```

Parse `.structured_output`; check it exists first (docs: absent when Claude declines). Skill name above is a placeholder for the user's existing skill.

Stream progress from the local app: `--output-format stream-json --verbose --include-partial-messages`, pipe line-by-line, forward `api_retry` and `assistant` text deltas to the UI.

### Policy (code.claude.com/docs/en/legal-and-compliance)

- Quote: "Anthropic does not permit third-party developers to offer Claude.ai login into their own applications, or to route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users."
- Quote: "Nor does it prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription."
- Agent SDK overview: "Unless previously approved, Anthropic does not allow third party developers to offer claude.ai login or rate limits for their products, including agents built on the Claude Agent SDK." Use API key for SDK.
- Our case: a personal tool, user signs in to the unmodified binary, spawns `claude -p`. Within the permitted end-user path. **Caveat:** if the tool is ever shared or sold, this breaks. Keep it personal. Also, press coverage (Feb 2026) reports enforcement against third-party harnesses using subscriptions. Treat as a risk.

## 5. Recommended architecture (minimal)

- Python orchestrator (or Node, match existing stack) with one module per step, each writing `out/<step>/` + `manifest.json`.
- Step 1 `claude -p` skill call, `--output-format json --json-schema`. Save `script.json`.
- Step 2 GoVoice create → poll → download, chunk long scripts at sentence boundaries, save `vo.mp3`.
- Step 3 manual Flow: tool lists prompts, user drops images into `images/` by index. Tool checks files exist.
- Step 4 ffmpeg: per-image segments (parallel, cached) → concat → mix audio (ducking, only if BGM) → burn subtitles in one final pass.
- Skipped: transitions, Remotion, MoviePy, Whisper, Agent SDK, worker queues, DB. Add when needed.

## 6. Limitations and gaps

- Did not benchmark any ffmpeg command. Encode times for 13 min are unmeasured.
- Read only `video.py` and `subtitle.py` of MPT. Its subtitle rendering module (TextClip/font handling) was not located.
- Zoompan jitter fix was not verified against a running build. Pre-scale factor (3840) is a guess.
- `amix normalize`, `loudnorm` targets, and `-tune stillimage` were not confirmed in official docs this session.
- Pretendard license read from search summary, not the LICENSE file.
- No Korean-specific video repo found. Korean TTS/TTS-timestamp behavior of GoVoice unknown.
- Did not test `claude -p "/skill"` against the user's actual skills. Docs say it works; verify locally before building on it.
- Did not check recency (last commit) for MPT or short-video-maker.

## 7. Unresolved questions

1. Does GoVoice return per-word or per-sentence timestamps? If not, subtitle timing needs ASR (Whisper) or script-based estimates.
2. Final video resolution and aspect: assumed 1920x1080 16:9. Confirm Flow output size (affects zoompan `s=` and pre-scale).
3. Is there BGM? If yes, which license covers the tracks (YouTube monetization)?
4. Subtitle style: Korean font choice (Pretendard vs Noto Sans KR) and whether to match the channel's existing look.
5. Does the existing user skill set accept `$ARGUMENTS` via `/name args` in `-p` mode? Verify with a 1-line test.
6. Will the tool ever be shared? If yes, the subscription path becomes a policy problem (§4) and must switch to API key.
7. Max images per Flow session before rate limits or manual fatigue: not researched; affects whether per-image Enter is acceptable.

Status: DONE_WITH_CONCERNS. Survey and ffmpeg/Claude integration answered with official sources, but no command was run and several filter strings and the Korean subtitle path remain untested.
