# F39 – Làm lại giao diện web

| Thuộc tính | Giá trị |
|---|---|
| Mã | F39 |
| Trạng thái | In review |
| Ưu tiên | Sau MVP |
| Milestone | Sau MVP |
| Ước lượng | 2–3 phiên |
| Phụ thuộc | F20, F21, F22, F23, F35, F37 (trang Bàn giao ca của F24 chỉ đổi giao diện, không đổi hành vi) |
| Nhánh code | C (frontend/test) |
| Nguồn | Yêu cầu người dùng (2026-12-17) |

## 1. Mục tiêu

Làm giao diện web chuyên nghiệp, sáng, dễ quét mắt cho điều dưỡng trực ca: thấy ngay giường nào cần chú ý, tiếp nhận và ghi kết quả cảnh báo nhanh, tra lại lịch sử. Giữ nguyên chức năng, API, route và hành vi. *(Yêu cầu người dùng 2026-12-17)*

## 2. Phạm vi

**Trong phạm vi**
- Theme Mantine (màu, font, bo góc, bóng, khoảng cách) và token CSS tập trung.
- Bộ icon cho menu, thẻ số liệu, trạng thái, nút hành động; trạng thái rỗng / lỗi / đang tải có icon.
- AppLayout (sidebar thu gọn được, header) và mọi trang: Tổng quan, Theo dõi trực tiếp, Cảnh báo, Lịch sử, Bàn giao ca, Quản lý, Người dùng, Cấu hình camera, Người nhà, Đăng nhập.
- Responsive tablet và điện thoại.
- Màn hình Giám sát camera (R8) và chuyển động giao diện (R9), thêm theo yêu cầu người dùng 2026-12-17.

**Ngoài phạm vi**
- Đổi API, kiểu dữ liệu, logic cảnh báo, quyền.
- Chế độ tối.

## 3. Yêu cầu chi tiết

- **R1.** Tông "xanh bầu trời trong": nền trắng ánh xanh #F7FBFF có vài vệt xanh rất nhạt cố định; thẻ là nền trắng bán trong suốt (74%) nhìn xuyên thấy nền; chỉ header, sidebar, dải số liệu, hộp thoại, menu thả xuống có `backdrop-filter` blur 16px (không blur thẻ trong danh sách: mỗi phần tử blur là một lớp đồ hoạ, 100 thẻ cảnh báo làm Chrome vẽ chớp); màu chính xanh bầu trời #0369A1, hover và quầng sáng dùng #38BDF8. Màu trạng thái tươi, nền phớt trong suốt, chữ dùng sắc đậm (đỏ #B91C1C, cam #9A4A00, xanh lá #047857, xám #475569); chỉ dùng khi có nghĩa. Tương phản chữ đạt WCAG AA. *(Yêu cầu người dùng; đổi từ teal sang xanh bầu trời theo yêu cầu 2026-12-17)*
  - Viền mềm (`.pc-soft-edge`): khung gradient mảnh vẽ bằng mask, bo 16px, bóng cùng tông; hover đổi viền sang xanh bầu trời sáng kèm quầng xanh, 200ms. Thẻ giường dùng nền xanh trong suốt, không tô đỏ khung (mức ưu tiên đọc qua badge). Thẻ cảnh báo: nền phớt màu tông, viền gradient cùng tông (đậm hơn khi ưu tiên cao), vạch nhấn bo tròn phát sáng nhẹ thay cho dải cứng; đã xử lý thì nền xám trong. *(Yêu cầu người dùng, 2026-12-17)*
- **R2.** Font Be Vietnam Pro tự host; badge chữ thường; giờ và số đếm dùng chữ số đều cột. *(Yêu cầu người dùng; giả định: tự host để demo trong LAN không cần internet)*
- **R3.** Icon `@tabler/icons-react` stroke 1.75, cỡ 18–20. *(Yêu cầu người dùng)*
- **R4.** Hiệu ứng 150–200ms ease-out, chỉ opacity / màu / bóng / transform nhỏ; cảnh báo mới nhấn mạnh một lần ~200ms; tôn trọng `prefers-reduced-motion`; focus ring rõ. *(Yêu cầu người dùng)*
- **R5.** Tổng quan: dải số liệu (giường đang theo dõi, cảnh báo chờ, đã tiếp nhận, mất kết nối) tính từ dữ liệu `/overview` sẵn có; thẻ giường xếp theo mức cần chú ý (cảnh báo mới ưu tiên cao → cảnh báo mới → cần kiểm tra → đang theo dõi → tạm dừng → chưa theo dõi; cùng nhóm theo mã giường). *(Yêu cầu người dùng; người dùng duyệt 2026-12-17)*
- **R6.** Cảnh báo: chia nhóm theo trạng thái (thứ tự API trả về), trong nhóm ưu tiên cao trước rồi mới nhất trước; chỉ sắp lại phía client trong trang đã tải. *(Yêu cầu người dùng; người dùng duyệt 2026-12-17)*
- **R7.** Text UI vẫn chỉ nằm trong `web/src/i18n/vi.ts`, không từ cấm, không hiện mã nội bộ. *(AGENTS.md)*
- **R8.** Màn hình "Giám sát camera" (`/monitor`, mục menu riêng): lưới hình ảnh trực tiếp của mọi camera đang gắn với giường, xếp theo mức cần chú ý như R5; mỗi khung có mã giường, tên camera, chip "Trực tiếp" hoặc mất kết nối, trạng thái cơ thể (hoặc không theo dõi / tạm dừng thu hình), số cảnh báo chờ; khung có cảnh báo ưu tiên cao có quầng đỏ. Lọc Tất cả / Đang kết nối / Mất kết nối; dải số liệu (đang kết nối, mất kết nối, giường có cảnh báo chờ). Bấm khung mở Theo dõi trực tiếp. Chỉ dùng `/overview` và stream MJPEG sẵn có, không thêm API. Mỗi trang tối đa 4 luồng *(giả định: trình duyệt chỉ mở ~6 kết nối HTTP/1.1 tới một máy chủ, quá số này yêu cầu API khác bị chặn)*; tạm dừng thu hình hoặc mất kết nối thì không mở luồng, hiện khung báo. *(Yêu cầu người dùng, 2026-12-17)*
- **R9.** Chuyển động: khung chờ (skeleton) đúng bố cục khi tải trang Tổng quan, Theo dõi trực tiếp, Giám sát camera, Cấu hình camera và danh sách Cảnh báo / Lịch sử / Bàn giao (có nhãn ẩn "Đang tải…"); chuyển trang mờ dần + trượt 8px 320ms; thẻ trong lưới hiện lần lượt cách 60ms (tối đa 8 bậc); hộp thoại mở kiểu "pop" 220ms. Chỉ CSS, không thêm thư viện; tắt khi `prefers-reduced-motion` và khi in. *(Yêu cầu người dùng, 2026-12-17)*

## 4. Thiết kế liên quan

- **Module / file:** `web/src/theme.ts`, `web/src/styles.css`, `web/src/components/*` (thêm `EmptyState`, `StatStrip`, `PageHeader`, `icons.ts`), mọi file trong `web/src/pages/`.
- **Dữ liệu / API:** không đổi.
- **UI:** thêm khóa text mới vào `vi.ts` (nhãn số liệu, câu hướng dẫn trạng thái rỗng, thu gọn menu).

### Thư viện mới

| Thư viện | Lý do | Đã cân nhắc |
|---|---|---|
| `@tabler/icons-react` | Bộ icon MIT, tree-shake theo từng icon, chỉnh được stroke, có icon giường/camera/y tế | Phosphor, lucide-react |
| `@fontsource/be-vietnam-pro` | Font OFL thiết kế cho tiếng Việt, tự host nên chạy offline trong LAN demo | Google Fonts (cần internet), font hệ thống (không đồng nhất giữa máy) |

## 5. Acceptance criteria

- [x] **AC1.** Mọi trang dùng theme/token chung, có icon, trạng thái rỗng/lỗi có icon + câu hướng dẫn. — *Kiểm chứng:* ảnh chụp desktop 1440 và mobile 375 (ghi chú bàn giao).
- [x] **AC2.** Tổng quan có dải số liệu và thẻ giường xếp theo R5. — *Kiểm chứng:* test `bedCardStatus.test.ts` (`sortBedsByAttention`, `bedCardTone`), `OverviewPage.test.tsx`.
- [x] **AC3.** Cảnh báo xếp theo R6. — *Kiểm chứng:* test `sortAlerts.test.ts`, `AlertsPage.test.tsx` (ưu tiên cao trước trong cùng nhóm).
- [x] **AC4.** Hiệu ứng tắt khi `prefers-reduced-motion`; focus ring hiện khi dùng bàn phím. — *Kiểm chứng:* `styles.css` (khối `prefers-reduced-motion`, `:focus-visible`).
- [x] **AC6.** Giám sát camera theo R8. — *Kiểm chứng:* `CameraWallPage.test.tsx` (khung chờ, chỉ giường có camera, ưu tiên cao trước và có đánh dấu, tạm dừng không mở luồng, lọc, tối đa 4 luồng mỗi trang, trạng thái rỗng); ảnh chụp `ui-screens/after-v2/` (ghi chú bàn giao).
- [x] **AC7.** Chuyển động theo R9, tắt khi giảm chuyển động. — *Kiểm chứng:* `Skeletons.tsx`, `styles.css` (`.pc-page`, `.pc-stagger`, `.pc-skel`, khối `prefers-reduced-motion`).
- [ ] **AC5.** `make check` xanh, test hành vi cũ vẫn qua. — *Kiểm chứng:* `make check`.

## 6. Kế hoạch test

| AC | Loại test | Tên / mô tả | Ca âm tính |
|---|---|---|---|
| AC2 | component | Thứ tự thẻ giường, số liệu dải trên | Giường không phiên không tính vào "đang theo dõi" |
| AC3 | component | Ưu tiên cao lên trước trong cùng trạng thái | Cảnh báo đã xử lý không vượt lên trước cảnh báo chờ |
| AC1, AC4 | thủ công | Ảnh chụp trước/sau, bàn phím | — |

## 7. Giả định

- *(giả định)* Thứ tự sắp lại phía client chỉ áp dụng trong trang đã tải (tối đa 100 cảnh báo), không đổi thứ tự API.

## 8. Câu hỏi mở

- (Không)

## 9. Kế hoạch triển khai

1. Cài thư viện, ghi lý do (spec này, `tech-stack.md`).
2. `theme.ts` + token trong `styles.css`; component dùng chung (`EmptyState`, `StatStrip`, `PageHeader`, bản đồ icon).
3. AppLayout: sidebar icon + nhãn, thu gọn (localStorage), header với ca trực, trạng thái realtime, menu người dùng.
4. Tổng quan, Cảnh báo (kèm test R5, R6).
5. Theo dõi trực tiếp, Lịch sử, Bàn giao ca.
6. Quản lý, Người dùng, Cấu hình camera, Người nhà, Đăng nhập.
7. Chụp ảnh desktop + mobile từng trang, `make check`, cập nhật tiến độ.

## 10. Ghi chú bàn giao

- 2026-12-17: làm lại toàn bộ giao diện trên nhánh `feat/F39-ui-redesign`.
  - Token: `web/src/theme.ts` (palette `brand` shade 7 = #0B7285, font Be Vietnam Pro, bo góc 6/10/12, bóng 3 bậc) và biến `--pc-*` trong `web/src/styles.css`.
  - Component dùng chung: `components/tone.ts` (màu + icon theo trạng thái), `ToneBadge`, `EmptyState`/`ErrorState`/`LoadingState`, `PageHeader`/`SectionTitle`, `StatStrip`.
  - AppLayout: sidebar icon + nhãn, thu gọn còn 72px (lưu `localStorage` khóa `postcare.navCollapsed`), header có khu vực (khi chỉ có một), ca trực hiện tại, trạng thái cập nhật trực tiếp, người dùng, nút đăng xuất dạng icon.
  - Cảnh báo mới: thẻ giường nhấn mạnh một lần khi số cảnh báo chờ tăng so với lúc mở trang; thẻ cảnh báo nhấn mạnh một lần khi đến sau lúc tải danh sách.
  - Test đổi selector: `AlertsPage.test.tsx` (viền đỏ kiểm bằng `data-highlight`), `ManagementPage.test.tsx` (tên camera và trạng thái camera nằm ở hai dòng).
  - Trang Người nhà chỉ chụp được khi đăng nhập tài khoản người nhà; đã kiểm qua test, chưa chụp ảnh.

## 11. Definition of Done

- [ ] Mọi AC đã tick, kèm bằng chứng (test hoặc ghi chú kiểm chứng).
- [ ] `make check` xanh.
- [ ] Doc liên quan đã cập nhật cùng PR.
- [ ] Review theo [review.md](../ai/workflows/review.md): Đạt.
- [ ] `docs/progress/` đã cập nhật ([update-progress.md](../ai/workflows/update-progress.md)).
