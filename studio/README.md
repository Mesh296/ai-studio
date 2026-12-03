# AI Studio

Tool chạy trên máy này: nhập **chủ đề hoặc title**, bấm **Generate**. Tool lần lượt gọi các skill của bạn bằng Claude (đăng nhập sẵn trên máy), tạo voice qua GoVoice, chờ bạn tạo ảnh trên Google Flow bằng extension `flow-extension/`, rồi tự ghép thành video.

## Chạy

```sh
python3 studio/server.py
```

Trình duyệt tự mở `http://127.0.0.1:8787`. Không cần cài thêm gì ngoài những thứ máy đã có: `claude` CLI đã đăng nhập, `ffmpeg`, `uv`, và `BASE_URL` + `XI_API_KEY` trong file `.env` ở gốc repo (file này không được commit).

## Các bước của một video

| Bước | Làm gì | Ra file |
|---|---|---|
| Kịch bản | Claude + skill `transcript-create` | `transcript.txt`, `chapters.txt` |
| Title + thumbnail | Claude + skill `thumbnail-title-create` (chạy song song với voice) | `title.md` |
| Voice | GoVoice, tự chia đoạn nếu kịch bản dài hơn giới hạn của model | `voice.mp3` |
| Phụ đề | WhisperX (skill `audio-transcribe`) + `audio_to_srt.py`, chạy trên máy, không tốn credit | `voice.srt` |
| Prompt ảnh + mốc | Claude + skill `transcript-broll-pipeline` (style `nyo`) | `scene_prompts.txt`, `image_timestamps.txt` |
| Description + tags | Claude + skill `youtube-seo-description` (song song với prompt ảnh) | `seo.md` |
| Ảnh | **Bạn**: Copy prompt → tool Storyboard Batch trong Flow ([cách dựng](../docs/flow-batch-tool-description.md)) → Start, chờ → trong cùng dự án Flow, panel extension `flow-extension/`: **Lấy từ Studio** → **Gom ảnh đã tạo**, ảnh tự về Studio theo đúng số dòng. Vẫn thiếu ảnh: bước Ảnh ghi số ảnh thiếu; tạo lại rồi gửi thêm, hoặc bấm **Ghép luôn, ảnh thiếu để màn đen**. | `images/1.webp…` |
| Ghép video | `build_slideshow.py` của skill `img2vid` (transition dịu, giữ màu ảnh gốc), tự chạy khi đủ ảnh | `final.mp4` |

Mỗi video là một thư mục trong `studio/jobs/` (không commit). Bước nào lỗi thì xem **Log**, sửa xong bấm **Chạy tiếp**. **Làm lại** chạy lại một bước và mọi bước sau nó. Khi làm lại prompt ảnh, ảnh cũ được chuyển sang `images-old-…`, không bị xoá. **Xoá** đưa cả thư mục video vào Thùng rác của máy (khôi phục được từ đó); bước nào đang chạy thì chờ xong mới xoá được.

## Cài đặt

- **Voice**: lần đầu tự lấy theo lần tạo voice gần nhất trên GoVoice (provider, model, voice_id, ngôn ngữ, speed/pitch). Sửa trong mục Cài đặt.
- **Model Claude**: để trống thì dùng model mặc định của `claude` trên máy.
- **Tham số ghép video**: truyền thẳng cho `build_slideshow.py`, ví dụ `--crf 26` (file nhẹ hơn).

Claude chạy không người trực (`claude -p`, `--permission-mode dontAsk`). Nó chỉ được dùng skill, đọc/ghi file, tìm kiếm web và chạy `python3`/`uv`. Mọi việc khác bị từ chối thay vì treo chờ hỏi.

## Giới hạn

- Server chỉ nghe ở `127.0.0.1`. Các trang web khác không gọi được API vì mỗi request POST phải có header `X-Studio`.
- Tắt server khi đang chạy thì bước dở dang báo lỗi; mở lại rồi bấm **Chạy tiếp**.
