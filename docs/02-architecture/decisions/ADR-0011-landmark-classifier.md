# ADR-0011: Bộ phân loại học máy trên điểm mốc cho chuyển động bất thường

- **Trạng thái:** Chấp nhận
- **Ngày:** 2026-12-17
- **Nguồn liên quan:** QA#39; F40; bổ sung ADR-0003; ADR-0008

## Bối cảnh

ADR-0003 và hai nguồn (HS §5.5; PDF §4.2, §11) chọn model pretrained và không train. Toàn bộ phát hiện sự kiện hiện dựa trên luật theo thời gian. Với `ABNORMAL_MOVEMENT`, luật C1–C5 (F23) cho precision 0,95 nhưng recall 0,27 trên tập dev ([calibration-2026-11-18.md](../../04-guides/calibration-2026-11-18.md)). Ngày 2026-12-17, người dùng yêu cầu thêm phần huấn luyện model để đề tài có nội dung học máy đo được (QA#39).

Ràng buộc giữ nguyên: engine thuần và xác định (AGENTS.md quy tắc 5), không tin một khung hình (quy tắc 6), mất điểm mốc không được thành rời giường, tập test chỉ chạy một lần với cấu hình đã đóng băng (ADR-0008), không commit model.

## Quyết định

- **Giữ model pose/face pretrained.** Không train hay fine-tune model trích điểm mốc.
- **Chỉ huấn luyện một bộ phân loại nhẹ** (scikit-learn) trên cửa sổ đặc trưng tính từ chuỗi điểm mốc, cho riêng `ABNORMAL_MOVEMENT`.
- **Vị trí trong kiến trúc:** module mới `postcare.ml` (đặc trưng, dựng dữ liệu, huấn luyện, scorer). Worker/replay gọi scorer rồi ghi `movement_score` vào `FrameObservation`. Engine chỉ đọc số này như một quan sát, áp `min_duration` và debounce như mọi luật khác; engine không import `postcare.ml` hay scikit-learn.
- **Bật/tắt bằng cấu hình** `abnormal_movement.ml.mode` (`off` | `ml` | `rule_or_ml`). Mặc định chỉ đổi khỏi `off` khi đánh giá out-of-fold trên dev thỏa tiêu chí trong F40 R8.
- **Dữ liệu:** chỉ tập dev, nguồn có giấy phép phù hợp; kiểm định chéo theo nhóm người/lượt quay. Tập test không dùng cho huấn luyện, chọn model hay chọn ngưỡng.
- **Tái lập:** model và metadata (thứ tự đặc trưng, hash dữ liệu, phiên bản thư viện, `random_state`) sinh lại được bằng `make ml-train`; không commit file model.

## Phương án đã cân nhắc

| Phương án | Ưu | Nhược |
|---|---|---|
| **Phân loại cổ điển trên đặc trưng điểm mốc (chọn)** | Huấn luyện vài phút trên CPU, giải thích được, dữ liệu sẵn có, engine vẫn thuần | Phụ thuộc chất lượng điểm mốc; không cứu được ca pose mất người hoàn toàn |
| Mạng tuần tự (LSTM/1D-CNN) trên điểm mốc | Học được động học tốt hơn | Thêm PyTorch, dữ liệu dương ít dễ quá khớp |
| Fine-tune model pose (RTMPose/YOLO-pose) | Có thể cải thiện ca người nằm | Cần ảnh gán nhãn điểm mốc, GPU 4 GB không đủ, trái ADR-0003 |
| Model hành động từ video | Không cần điểm mốc | Rất nặng, dữ liệu và phần cứng không đáp ứng |
| Giữ nguyên chỉ luật | Không đổi gì | Không đáp ứng yêu cầu có phần học máy; recall thấp |

## Hệ quả

- AGENTS.md quy tắc 2 và PRD §5.3 đổi thành: không train/fine-tune model pose/face; bộ phân loại theo F40 là ngoại lệ có kiểm soát.
- Thêm phụ thuộc `scikit-learn`; import-linter thêm ranh giới cho `postcare.ml`.
- Nội dung thuyết trình ("không train") phải sửa thành "pose pretrained, bộ phân loại chuyển động tự huấn luyện trên điểm mốc".
- F29 phải chạy tập test với model đã đóng băng (ghi hash model cùng `config_hash`).
- *(giả định)* Nếu đánh giá out-of-fold không cải thiện, giữ `mode: off` và báo cáo kết quả âm; quyết định này vẫn giữ để có thể thử lại khi có dữ liệu tự quay.
