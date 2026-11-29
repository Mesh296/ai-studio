# Flow Batch Image (Chrome extension)

Tạo hàng loạt ảnh trên [Google Flow](https://flow.google.com) từ một danh sách prompt, dùng chính tài khoản đang đăng nhập trong Chrome. Ảnh được đánh số theo thứ tự prompt (dòng 1 → `1.webp`, dòng 2 → `2.webp`…) và tải về thành một file zip.

## Cài đặt và cập nhật

1. Mở `chrome://extensions`, bật **Developer mode**.
2. Bấm **Load unpacked**, chọn thư mục `flow-extension/` này.
3. Khi code đổi (sau `git pull`), bấm nút ↻ trên thẻ extension rồi tải lại tab Flow.

## Dùng với AI Studio

Khi `python3 studio/server.py` đang chạy và một video đã tới bước "Ảnh từ Flow": mở dự án Flow có nhân vật Nyo, bấm **Lấy từ Studio** trên bảng Flow Batch. Danh sách prompt, số bắt đầu và tên zip được điền sẵn. Mỗi ảnh xong được gửi ngay về Studio; đủ ảnh thì Studio tự ghép video. Sửa tay ô prompt thì extension ngừng gửi về Studio.

## Cách dùng

1. Mở một dự án trên Flow. Bảng **Flow Batch** hiện ở góc phải.
2. Dán prompt, mỗi dòng một prompt (hoặc **Mở .txt**). Dòng trống bị bỏ qua.
3. **Ảnh tham chiếu → Chọn từ dự án**: bấm vào các ảnh hoặc nhân vật trong dự án để gắn vào *mọi* prompt. Mỗi dự án nhớ lựa chọn riêng.
4. Muốn tham chiếu riêng cho từng prompt thì viết `@tên` trong prompt, ví dụ `@nyo, ngồi tưới cây…`. Extension chọn thành phần có tên bắt đầu bằng `nyo`.
5. Chọn **Model**, **Tỉ lệ**, **Ảnh/prompt** (để trống là giữ như Flow đang đặt), rồi bấm **Bắt đầu**.
6. Mỗi prompt được nạp sẵn vào ô của Flow. **Bạn nhấn Enter** để tạo, extension tự nạp prompt kế tiếp. Không cần chờ ảnh xong.
7. Khi mọi ảnh xong, zip tự tải về. Nút **Tải zip** tải lại những ảnh đã có bất cứ lúc nào.

**Gom ảnh đã tạo**: lấy ảnh đã có sẵn trong dự án (vd do tool tạo ảnh hàng loạt dựng trong Flow tạo ra). Với mỗi ảnh, extension bấm nút "Sử dụng lại câu lệnh" để đọc prompt đầy đủ, khớp với dòng trong ô prompt (bỏ qua `@`, hoa thường, khoảng trắng) và đặt tên theo số dòng. Một dòng có nhiều ảnh thì lấy ảnh mới nhất. Đã **Lấy từ Studio** thì từng ảnh gửi thẳng về Studio; không thì tải về zip, mỗi file tối đa 100 ảnh (Chrome có thể hỏi cho phép tải nhiều file, bấm Cho phép). Cuối cùng báo các dòng chưa có ảnh, và liệt kê bên dưới những prompt trong dự án không khớp dòng nào. Lưới ảnh được quét lại nếu lượt trước còn sót. Prompt đã đọc được nhớ theo dự án, nên bấm lại (list prompt giữ nguyên) chỉ tìm và tải các dòng còn thiếu; tải lại trang để gom lại từ đầu.

Nếu Flow tạo nhiều ảnh cho một prompt, tên file là `n-1`, `n-2`… Ô **Từ prompt #** tự tăng sau mỗi prompt đã gửi. Nếu trang bị tải lại giữa chừng, chỉ cần bấm Bắt đầu để chạy tiếp; zip lần đó chỉ chứa phần chạy tiếp.

## Vì sao phải tự nhấn Enter

Flow chỉ nhận lệnh tạo ảnh từ thao tác thật của người dùng. Click hay phím giả lập bằng script đều bị bỏ qua, và trang có chạy reCAPTCHA. Extension không giả mạo thao tác để vượt qua lớp kiểm tra này: việc đó trái điều khoản của Google và có thể làm tài khoản bị khoá. Mọi việc còn lại (nạp prompt, gắn tham chiếu, chỉnh model/tỉ lệ, theo dõi, đánh số, nén zip) đều tự động.

## Giới hạn

- Ảnh tải về là bản Flow hiển thị trong lưới (định dạng webp), chưa phải bản upscale 2K/4K.
- Đừng cuộn lưới ảnh hay tự tạo ảnh khác khi đang chạy. Extension nhận ảnh của từng prompt qua ô đang tạo hiển thị đúng prompt đó.
- Giao diện Flow thay đổi thì selector trong `flow-dom.js` có thể phải sửa.

## Cấu trúc

| File | Vai trò |
|---|---|
| `manifest.json` | Khai báo extension (MV3), chỉ chạy trên `flow.google.com` |
| `content.js` | Bảng điều khiển + vòng chạy batch |
| `flow-dom.js` | Mọi thao tác với trang Flow (ô prompt, picker tham chiếu, cài đặt, lưới ảnh) |
| `zip-store.js` | Tạo file zip không cần thư viện. Tự kiểm tra: `node flow-extension/zip-store.js` |
| `panel-style.js` | CSS của bảng |
| `background.js` | Chuyển request của bảng tới AI Studio trên `127.0.0.1:8787` |
| `popup.html`, `popup.js` | Popup khi bấm icon extension |

Fork từ [Shivanshu85/Google-Flow-Automation](https://github.com/Shivanshu85/Google-Flow-Automation) (MIT), viết lại cho `flow.google.com`. Có tham khảo [MuazAshraf/flow_automation_tool](https://github.com/MuazAshraf/flow_automation_tool).
