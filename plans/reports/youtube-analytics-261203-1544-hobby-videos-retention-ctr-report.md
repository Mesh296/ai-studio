# Phân tích 3 video sở thích + đối thủ — retention, CTR (뇌와 심리, 03/12/2026)

Nguồn:
- YouTube Studio của kênh, qua profile Chrome minh296destroyer.
- Vào trực tiếp 3 kênh đối thủ (심리두컷, K진심, 오늘은 심리학), xem danh sách video và thumbnail.
- Đo phụ đề của 4 video thắng: tốc độ đọc và mốc xuất hiện từng nhịp.
- Code-review (Claude) và review độc lập (Codex qua Orca).

vidIQ hết credit, không dùng. Bản này thay bản đầu cùng ngày: một số kết luận ở bản đầu sai khi đối chiếu với đối thủ (xem mục 6).

## 1. Số liệu kênh

| | 정원 (03/07) | 꽃 (30/11) | 텃밭 (02/12) |
|---|---|---|---|
| View | 19.5K | 4.7K (3 ngày) | 69 (24 giờ) |
| Impression · CTR | 72.9K · 7.6% | 10K · 9.2% | 808 · 3.2% (≈26 click) |
| Nguồn view | trang chủ 96% | trang chủ 99.4% | trang chủ 54%, đề xuất 39% |
| Dài · xem TB | 13:13 · 4:27 (33%) | 15:28 · 3:47 (24%) | 15:26 · 4:56 (mẫu quá nhỏ) |
| Còn xem 0:30 → lúc vào đặc điểm 1 | 65% → 42% (3:28) | 58% → 32% (3:55) | đặc điểm 1 ở 3:48 |
| Tốc độ đọc | 6,18 âm tiết/giây | 5,18 | 5,22 |

## 2. Đối thủ — vào từng kênh xem

**Chủ đề thắng và thua** (view sau 1–3 tuần):

- **심리두컷** (1.9K sub, tệp nam 50+):
  - Thắng: sở thích có cộng đồng tự gọi tên mình, ví dụ:
    - 차박 7가지 공통점: 149K
    - 낚시 13가지: 109K
    - 등산 숨겨진 심리 10가지: 102K
    - 혼산러: 95K
    - 캠핑: 67K
    - 새벽 3시에 깨는 사람: 180K
  - Thua: tâm lý trừu tượng (호감 격차, 심리 트릭, IQ) và 산책, chỉ 282–775 view.
- **K진심** (120 sub, đăng mỗi ngày):
  - Thắng: chuỗi 카톡 프사, gồm 프사 hoa 145K, ảnh mặt mình 51K, ảnh chó/gia đình 6.3K. Ngoài ra bỏ nhuộm tóc 11K.
  - Thua: cảm xúc bên trong như hay khóc, và chủ đề TV, chỉ 60–420 view.
- **오늘은 심리학** (41K sub):
  - Thắng: hành vi của người quanh mình, như người chỉ kể chuyện mình (179K), người hay cho đi (14K), người nói xấu chồng/vợ (13K).
  - Thua: triết lý và chuyện nội tâm, 1–3K.

Quy luật lặp lại ở cả 3 kênh: video thắng nói về một việc cụ thể, nhìn thấy được, có tên gọi. Video thua nói về trạng thái bên trong.

**Thumbnail thắng và thua** (K진심 8 ảnh, 심리두컷 8 ảnh):
- Ảnh thắng:
  - Cảnh của chính sở thích hoặc thói quen, nhìn là biết.
  - Vật của thói quen đặt chính giữa (điện thoại hiện ảnh 프사 hoa).
  - Có nhân vật thứ hai nhìn vào với bong bóng thoại kiểu người ngoài ("?", "여기서 잤다고?").
  - Chữ 2 dòng, trắng và vàng.
- Ảnh thua: cảnh chung chung (quán cà phê, văn phòng, ghép ô), nhân vật khóc, cảnh đêm khi chủ đề không phải ban đêm.

**Phụ đề 4 video thắng:**

| Video | View | Dài | Âm tiết/giây | Câu người ngoài | Con số | Đặc điểm 1 |
|---|---|---|---|---|---|---|
| 차박 | 149K | 15:55 | 5,39 | (câu hỏi 0:26) | 0:55 | ~1:30 |
| 낚시 | 109K | 13:46 | 5,52 | 0:12 | 0:55 | 1:10 |
| 등산 | 102K | 17:12 | 5,59 | 0:07 | 1:05 | 1:20 |
| 카톡 프사 꽃 | 145K | 11:42 | 5,56 | 0:06 | 0:16 | 0:29 |
| *정원 (mình)* | 19.5K | 13:13 | 6,18 | 0:31 | ~1:10 | **3:28** |
| *꽃 (mình)* | 4.7K | 15:28 | 5,18 | 0:40 | 1:01 | **3:55** |

Video thắng còn có 2 thủ pháp kênh mình chưa dùng:
- Úp mở đặc điểm cuối từ sớm: "đặc điểm 7 bất ngờ nhất", ở 1:10.
- Mời người nghe tự đếm: "giơ ngón tay đếm xem mình có mấy điểm".

## 3. Retention — kết luận đã chỉnh

- **Khác biệt rõ nhất là đặc điểm 1 bắt đầu muộn.** Video thắng vào ý 1 trong 0:29–1:30. Kênh mình mất 3:30–4:00, vì có 2 khối khoa học đứng riêng.
  - Ở 2 video của kênh, phần trước đặc điểm 1 mất 35–45% số người còn xem, tức 13–16% mỗi phút.
  - Thân bài chỉ mất 7–8% mỗi phút.
  - Mới có 2 đường cong, nên đây là tín hiệu mạnh nhất, chưa phải bằng chứng.
- **Độ dài video không phải nguyên nhân.** Video thắng dài từ 11:42 đến 17:12.
- **Tốc độ đọc không tách được video thắng với video thua.** Video thắng đọc 5,4–5,6 âm tiết/giây, 정원 6,18, 꽃 5,18. Kết luận "꽃 đọc chậm hơn 19%" ở bản đầu vừa sai số (đúng là chậm hơn 16%) vừa không liên quan.
- **Chỗ nảy lên ở đầu chương của 꽃** có thể do người xem bấm chương để nhảy tới. YouTube chỉ nói chỗ nảy là xem, xem lại hoặc chia sẻ, nên đây là cách giải thích có khả năng, chưa chắc chắn.

## 4. CTR của 텃밭 — kết luận đã chỉnh

3.2% trên 808 impression, tức khoảng 26 click trong 24 giờ, đây là phân phối ban đầu còn hạn chế. Các nguyên nhân có thể có, chưa tách riêng được:
- @nyo bị vẽ lệch: thành người trọc mặc áo nâu, nhỏ trong khung, cảnh đất tối.
- Sở thích hẹp hơn và đang mùa đông.
- Cùng nhóm vườn – cây với 정원 và 꽃.
- Nguồn impression khác: 꽃 gần như toàn trang chủ.
- Video mới chỉ 24 giờ, so với 3 ngày của 꽃.

Cách kiểm đúng: chạy "Test & compare" ngay trên video 텃밭, title giữ nguyên, so ảnh @nyo đúng với ảnh hiện tại. Công cụ chọn theo tỉ lệ thời gian xem.

## 5. Đã đổi gì

**Tool (`studio/`):**
- **Speed:** GoVoice speed 1.07, giữ nguyên giọng và pitch -2. Tốc độ đọc khoảng 5,2 × speed: đo được 0.99 → 5,18 và 1.18 → 6,09, nên 1.07 ≈ 5,56, ngang 4 video thắng. Hướng này cũng hợp với nghiên cứu: người lớn tuổi nghe hiểu giọng chậm tốt hơn. Đây là lựa chọn, chưa phải phát hiện.
- **Prompt viết kịch bản:** ghi số âm tiết đích theo speed hiện tại, chỉ áp cho giọng MiniMax. Hiện tại là khoảng 4.340 âm tiết cho 13 phút.
- **Bước Kịch bản:** hiện số âm tiết và thời lượng ước tính. Ghi chú này chỉ để tham khảo, vì bước voice chạy ngay sau.
- **Bước Voice:** hiện thời lượng và tốc độ đo thật. Nếu đo lỗi thì chỉ ghi log, không làm hỏng bước voice; trước đây chạy lại sẽ trả tiền TTS lần nữa.
- **Speed nhập sai** (0, âm, chữ, NaN): không còn làm hỏng các bước khác.

**`transcript-create` v1.2:**
- Hook ≤ 30 giây, có câu người ngoài hay nói trước 0:15.
- Con số, úp mở đặc điểm cuối và lời mời tự đếm đặt ở 0:30–1:10.
- Đặc điểm 1 bắt đầu muộn nhất 1:30. Khoa học chỉ nằm trong đặc điểm 1 và 2.
- Có câu cầu nối giữa các đặc điểm. Đích khoảng 4.360 âm tiết.
- Đã viết lại mẫu ① ② cho 꽃 và 텃밭: mỗi khối khoảng 14–17 giây, vào đặc điểm 1 khoảng 0:31–0:34.

**`thumbnail-title-create` v3.2:**
- Thêm bảng chủ đề thắng/thua của 3 kênh đối thủ.
- Bài học 텃밭 viết lại đúng mức bằng chứng.
- Giãn chủ đề thành thử nghiệm.
- Title V5 cho thói quen đời thường, có chữ thumbnail riêng.
- Concept 3 là biến thể "người quan sát + bong bóng thoại".
- Bước soát ảnh @nyo trước khi upload.
- `CHARACTER_LOCK`: mô tả hình dáng @nyo bằng chữ.

## 6. Bản đầu sai ở đâu

- "Hook ≤ 25 giây, ý 1 trước 0:40": chặt hơn mức bằng chứng. Video thắng dùng 0:29–1:30.
- "Tăng speed lên 1.18 cho bằng 정원": không có cơ sở, vì video thắng đều đọc 5,4–5,6.
- "Video 15 phút là quá dài": sai, video thắng dài tới 17 phút.
- "텃밭 chỉ khác ảnh nên CTR thấp vì ảnh": khẳng định quá mức. Ảnh chỉ là một ứng viên trong nhiều nguyên nhân.

## 7. Cho video tiếp theo

1. **Chủ đề:** một việc cụ thể, nhìn thấy được, có tên gọi, và không thuộc nhóm vườn. Gợi ý:
   - 뜨개질 (sở thích);
   - một thói quen người lớn tuổi hay bị bình phẩm (kiểu K진심, nhưng đừng chép chuỗi 카톡 프사).
2. **Kịch bản:** theo khung v1.2. Nhìn ghi chú ở bước Kịch bản: khoảng 4.340 âm tiết là khoảng 13 phút.
3. **Thumbnail:** soát theo PHẦN 3B. Upload xong thì bật Test & compare: concept 1 (@nyo một mình) so với concept 3 (có người quan sát).
4. **Video 텃밭:** chạy Test & compare với ảnh @nyo đúng, title giữ nguyên.

## Câu hỏi chưa giải quyết

- Ảnh 텃밭 do người chọn hay do Banana Pro tự đổi cảnh? Prompt gốc là "hái xà lách".
- Chưa so CTR cùng độ tuổi video, và chưa so impression theo nguồn của 꽃 và 텃밭.
- Speed 1.07 chưa có số đo retention. Cần so 30 giây đầu của 2–3 video tới.
- 18% view của 정원 đến từ Mỹ. Chưa xem nhóm này giữ chân khác thế nào.
