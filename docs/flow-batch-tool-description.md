# Flow Batch Tool: tạo ảnh hàng loạt bằng tính năng "Tạo công cụ" của Google Flow

Flow cho phép tự dựng một tool chạy bên trong Flow bằng cách mô tả nó. Tool này được Flow cho phép gọi lệnh tạo ảnh, nên bấm **Start** một lần là nó tự tạo lần lượt từng ảnh, không cần nhấn Enter từng prompt. Đã thử ngày 28/11/2026: 3 prompt, 1 ảnh tham chiếu, Nano Banana 2.1, chạy hết tự động.

## Dựng tool (một lần, không tốn credit)

1. Trong một dự án Flow, bấm **Tạo công cụ** ở thanh bên trái.
2. Dán nguyên đoạn mô tả bên dưới vào ô rồi gửi. Chờ khoảng 1–2 phút.
3. Bấm **Công cụ** (góc trên) để dùng. Tool nằm trong **Công cụ của tôi**, ghim lại để mở nhanh.

```text
Batch image generator for a storyboard. Inputs: (1) a large textarea "Prompts", one prompt per line, blank lines ignored, up to 400 lines; line N is image N. Before sending a prompt, remove the "@" in front of any word (for example "@nyo" becomes "nyo"). (2) Optional reference images picked from this project's images and characters (multi-select, with thumbnails); every generation uses all selected references. (3) Image model selector with the models Flow offers (Nano Banana 2.1, Nano Banana 2 Lite, Nano Banana Pro). (4) Aspect ratio selector 16:9, 4:3, 1:1, 3:4, 9:16, default 16:9. (5) Concurrency: 1 at a time (default) or 2 at a time. A Start button generates exactly one image per line, strictly in line order, and keeps going until every line is done without any further clicks. Show a progress list: line number, short prompt, status (waiting, generating, done, failed) and a small thumbnail. If a generation fails, retry it up to 2 times, then mark it failed with the error text and continue with the next line. A Stop button stops after the images in progress. A Retry failed button reruns only failed lines. Save every result to the project. A Download ZIP button downloads all finished images named only by their line number: 1.png, 2.png, 3.png and so on. The batch must survive 300+ lines unattended: never keep full-size images in memory or React state (keep only small thumbnails and fetch full images again when building the ZIP), catch every error per row instead of crashing the tool. Pacing, to stay within Flow's rate limits: a "Pause between images (seconds)" setting, default 5, applied after every generation. If an error says the requests are too fast, too many, rate limited, quota, or unusual activity, do not retry right away: pause the whole batch for 2 minutes, show a countdown, then continue; if that happens 3 times in a row, stop the batch and show the error so the user can resume later with Start (already finished lines are skipped).
```

## Dùng với AI Studio

1. Studio chạy tới bước **Ảnh từ Flow** → bấm **Copy** ở khung "Prompt ảnh".
2. Mở tool trong dự án Flow có Nyo → dán vào ô Prompts → chọn ảnh Nyo làm tham chiếu → chọn model, tỉ lệ → **Start**. Để đó chờ.
3. Xong thì **Download ZIP** → trong Studio, mục "Ảnh", chọn file zip vừa tải. Đủ ảnh thì Studio tự ghép video.

Tool sai hoặc lỗi thì bấm **Chỉnh sửa** trong tool và mô tả lỗi cho trình dựng; nó tự sửa code.

## Đã dựng tool từ bản mô tả cũ?

Bấm **Chỉnh sửa** trong tool, gửi cho trình dựng đoạn này để thêm phần nghỉ giữa các lần tạo:

```text
Add pacing to stay within Flow's rate limits: a "Pause between images (seconds)" setting, default 5, applied after every generation; keep concurrency at 1 by default. If an error says the requests are too fast, too many, rate limited, quota, or unusual activity, do not retry right away: pause the whole batch for 2 minutes with a visible countdown, then continue. If that happens 3 times in a row, stop the batch and show the error; pressing Start again must skip lines that are already finished.
```

Nên giữ **1 ảnh mỗi lần** cho lô dài. Nếu vẫn bị báo "quá nhanh", tăng thời gian nghỉ lên 10–15 giây.
