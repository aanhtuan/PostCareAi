# F41 – Ảnh chụp camera lúc cảnh báo

| Thuộc tính | Giá trị |
|---|---|
| Mã | F41 |
| Trạng thái | In review |
| Ưu tiên | Sau MVP |
| Milestone | Sau MVP |
| Ước lượng | 1 phiên |
| Phụ thuộc | F06, F07, F17, F20, F28 |
| Nhánh code | B (backend) + C (frontend) |
| Nguồn | Yêu cầu người dùng (2026-12-17); QA#40 (thay một phần QA#29) |

## 1. Mục tiêu

Khi có cảnh báo, điều dưỡng mở chi tiết cảnh báo và xem được khung hình camera ngay lúc cảnh báo được tạo. Nhờ đó điều dưỡng kiểm tra nhanh tình huống mà không cần mở xem trực tiếp. *(Yêu cầu người dùng 2026-12-17)*

## 2. Phạm vi

**Trong phạm vi**
- API chụp khung hiển thị mới nhất của camera khi tạo cảnh báo, rồi lưu kèm cảnh báo.
- Ảnh tự hết hạn và bị xóa sau 1 giờ.
- Endpoint đọc ảnh, chỉ cho vai trò nhân viên.
- Hiện ảnh trong hộp thoại chi tiết cảnh báo.

**Ngoài phạm vi**
- Lưu video hay chuỗi nhiều khung.
- Ảnh cho sự kiện mức LOG (không tạo cảnh báo).
- Người nhà xem ảnh: vai trò `FAMILY` không có quyền đọc cảnh báo.
- Tải ảnh xuống hoặc xuất ảnh.

## 3. Yêu cầu chi tiết

- **R1.** Khi `POST /internal/v1/events` tạo cảnh báo mới (mức MEDIUM hoặc HIGH), API lấy khung `display` mới nhất của camera trong `LatestFrameStore` rồi lưu vào bảng `alert_snapshots`, cùng transaction với cảnh báo. *(yêu cầu người dùng)*
- **R2.** Ảnh lưu đúng khung đang hiển thị, tức là đã được worker render theo `display_mode` của camera (RAW, BLUR hoặc SKELETON, F28). API không giải mã hay sửa ảnh. Bảng lưu kèm `display_mode` tại thời điểm chụp. *(QA#40)*
- **R3.** Không có khung, hoặc khung cũ hơn `stream_stale_frame_s`, thì không lưu ảnh. Cảnh báo vẫn được tạo bình thường. Gửi lại cùng `event_uid` không tạo ảnh mới. Sự kiện do API sinh (`CAMERA_OFFLINE`) không có ảnh. *(giả định: ảnh cũ có thể không đúng tình huống)*
- **R4.** Ảnh hết hạn sau `alert_snapshot_ttl_s` (mặc định 3600 s), tính từ lúc tạo cảnh báo. API xóa ảnh hết hạn theo chu kỳ `alert_snapshot_purge_interval_s`. Ảnh đã hết hạn mà chưa bị xóa vẫn không được trả ra. *(QA#40: 1 giờ)*
- **R5.** `AlertOut` có thêm `snapshot_expires_at`: thời điểm ảnh hết hạn, hoặc `null` khi không có ảnh hay ảnh đã hết hạn.
- **R6.** `GET /api/v1/alerts/{id}/snapshot` trả `image/jpeg` với `Cache-Control: no-store`. Chỉ vai trò nhân viên được gọi (`require_staff`). Không có ảnh hoặc ảnh đã hết hạn thì trả 404 `NOT_FOUND`. Đọc ảnh không ghi audit, giống cách xem MJPEG. *(giả định)*
- **R7.** Hộp thoại chi tiết cảnh báo hiện ảnh khi `snapshot_expires_at` khác `null`. Web tải ảnh qua `fetch` có header `Authorization` (token không nằm trong URL), rồi hiện bằng object URL. Ảnh có chú thích "Khung hình lúc cảnh báo" và giờ ảnh hết hạn. Không có ảnh thì ghi "Không có khung hình lúc cảnh báo". Mọi text nằm trong `vi.ts`.
- **R8.** Không ghi ảnh ra đĩa hay log. Ảnh chỉ nằm trong cột `bytea` của PostgreSQL.

## 4. Thiết kế liên quan

- **Module:**
  - `server/src/postcare/domain/events.py`: thêm tham số `capture` cho `ingest_event`, kiểu `Callable[[Camera], CapturedFrame | None]`. Domain không import `api`.
  - `domain/snapshots.py`: hàm `get_snapshot` và `purge_expired`.
  - `api/internal/cameras.py`: tạo hàm `capture` từ `LatestFrameStore`.
  - `api/v1/alerts.py`: endpoint đọc ảnh.
  - `api/main.py`: vòng lặp xóa ảnh hết hạn.
  - `web/src/components/AlertSnapshot.tsx`, `AlertDetailModal.tsx`, `api/client.ts` (`apiBlob`).
- **Dữ liệu:** bảng `alert_snapshots` gồm `alert_id` (PK, FK `alerts.id`, `ON DELETE CASCADE`), `image` (bytea, nạp trễ), `display_mode`, `captured_at`, `expires_at` (có index). Migration 0008.
- **API:** xem R5 và R6. Chạy `make gen-api-types`.
- **Cấu hình:** `Settings.alert_snapshot_ttl_s = 3600`, `alert_snapshot_purge_interval_s = 60`. Đây là cấu hình vận hành của API, không phải ngưỡng engine.

## 5. Acceptance criteria

- [x] **AC1.** Cảnh báo mới có ảnh bằng đúng bytes khung `display` mới nhất, lưu kèm `display_mode`. — *Kiểm chứng:* `tests/api/test_alert_snapshot.py`
- [x] **AC2.** Không có ảnh trong các trường hợp: không có khung, khung cũ, sự kiện LOG, gửi lại cùng `event_uid`. — *Kiểm chứng:* cùng file test, các ca âm tính
- [x] **AC3.** Ảnh quá 1 giờ: endpoint trả 404, `snapshot_expires_at = null`, và `purge_expired` xóa dòng. — *Kiểm chứng:* test
- [x] **AC4.** Endpoint chỉ cho nhân viên: không có token trả 401, vai trò `FAMILY` trả 403. — *Kiểm chứng:* test
- [x] **AC5.** Hộp thoại chi tiết hiện ảnh khi có, và hiện câu "không có" khi không. — *Kiểm chứng:* `AlertSnapshot.test.tsx`
- [x] **AC6.** `make check` xanh.

## 6. Kế hoạch test

| AC | Loại test | Tên / mô tả | Ca âm tính |
|---|---|---|---|
| AC1–AC4 | API | `test_alert_snapshot.py` | Không có khung, khung cũ, LOG, gửi lại, hết hạn, FAMILY, không token |
| AC5 | component | `AlertSnapshot.test.tsx` | Không có ảnh, tải ảnh lỗi |

## 7. Giả định

- *(giả định)* Khung dùng để chụp là khung mới nhất lúc API nhận sự kiện. Worker gửi khung 5 lần/giây, nên khung này lệch với thời điểm phát hiện không quá vài trăm ms, trừ khi sự kiện được gửi lại sau khi mất kết nối. Trường hợp đó bị chặn bởi R3.
- *(giả định)* Xóa dữ liệu cảnh báo thì ảnh bị xóa theo (`ON DELETE CASCADE`).

## 8. Câu hỏi mở

- (Không.) Người dùng đã chốt ngày 2026-12-17: ảnh theo chế độ hiển thị, giữ 1 giờ.

## 9. Kế hoạch triển khai

1. Thêm model `AlertSnapshot`, migration 0008, và `Settings`.
2. Thêm `ingest_event(capture=...)`, `domain/snapshots.py`, `AlertOut.snapshot_expires_at` (kèm `selectinload`).
3. Thêm endpoint, nối `capture` ở API nội bộ, thêm vòng lặp xóa ảnh hết hạn.
4. Viết test API cho AC1–AC4.
5. Web: `apiBlob`, `AlertSnapshot`, text `vi.ts`, test component. Chạy `make gen-api-types`.
6. Cập nhật doc: QA#40, `data-model.md`, `api-conventions.md`, F20 (ngoài phạm vi → trỏ sang F41), README, ROADMAP. Chạy `make check`.

## 10. Ghi chú bàn giao

- 2026-12-17:
  - `make check` xanh: 1420 test backend, 285 test web, 12 contract import, build OK.
  - Test F41: `tests/api/test_alert_snapshot.py` (8 ca, AC1–AC4) và `web/src/components/AlertSnapshot.test.tsx` (3 ca, AC5).
- Kiểm tra tay:
  - Chạy `make db-upgrade` (0007 → 0008), khởi động lại API, rồi `postcare worker --camera 2 --video data/demo/fall-a.mp4`.
  - Cảnh báo ABNORMAL_MOVEMENT có ảnh BLUR khoảng 40 KB, `expires_at` bằng tạo + 1 giờ. `CAMERA_OFFLINE` không có ảnh.
  - Hộp thoại chi tiết hiện ảnh và dòng "Khung hình tự xóa lúc …".
- Lưu ý:
  - Cảnh báo tạo trước F41 không có ảnh.
  - Ảnh là khung `display`. Camera đặt RAW thì ảnh là ảnh gốc, nên trình bày rõ khi demo.
- Chưa review.

## 11. Definition of Done

- [ ] Mọi AC đã tick, kèm bằng chứng.
- [ ] `make check` xanh.
- [ ] Doc liên quan đã cập nhật.
- [ ] Review: Đạt.
- [ ] `docs/progress/` đã cập nhật.
