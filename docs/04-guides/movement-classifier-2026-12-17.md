# Bộ phân loại chuyển động trên điểm mốc: kết quả dev (2026-12-17)

Báo cáo cho F40 AC3, AC6 ([spec](../03-features/F40-landmark-movement-classifier.md), [ADR-0011](../02-architecture/decisions/ADR-0011-landmark-classifier.md)). Mọi số liệu dưới đây là **tập dev**, chấm **out-of-fold**: không video nào được chấm bằng model đã thấy nhóm (người/phiên quay) của nó. Tập test chưa chạy (để dành cho F29).

## 1. Dữ liệu và cách tái lập

| Mục | Giá trị |
|---|---|
| Observations | `postcare eval --split dev --runs-dir runs/eval-dev-pose` (MediaPipe Pose `full`, 15 FPS), 189 video |
| Dữ liệu huấn luyện | `make ml-dataset`: 180 video URFD + GMDCSA24 (clip stock không dùng), 3 237 cửa sổ, 460 dương, 72 nhóm |
| Cửa sổ | 1,5 s, bước 0,25 s; nhãn dương tới `end_s + 1,0 s`; bỏ vùng mập mờ 1,0 s quanh nhãn |
| Đặc trưng | 23 đặc trưng (`postcare/ml/features.py`): vận tốc/gia tốc dọc hông và vai, góc thân, tỷ lệ khung bao, dịch chuyển, vị trí đầu so với hông, tỷ lệ thấy điểm mốc, "hạ nhanh rồi mất người" |
| Huấn luyện | `make ml-train`: `GroupKFold` 5 fold, `random_state = 0`; model `models/movement_clf.joblib`, sha256 `69354a52e83d…` (không commit) |
| Đánh giá | `postcare ml cv-eval` (theo [evaluation.md §6.1](evaluation.md)); kết quả thô `runs/ml/cv-eval/cv-eval.json` |
| Phần mềm | scikit-learn 1.10.0, numpy 2.5.5, Python 3.12, Windows 11, i5-10300H |

## 2. So sánh thuật toán (mức cửa sổ, out-of-fold)

Tỷ lệ cửa sổ dương: 460 / 3 237 = 0,14 (PR-AUC của bộ đoán ngẫu nhiên).

| Thuật toán | PR-AUC | ROC-AUC |
|---|---|---|
| Logistic Regression | 0,583 | 0,832 |
| Random Forest | 0,682 | 0,886 |
| **HistGradientBoosting** (chọn) | **0,710** | **0,887** |

## 3. Mức sự kiện theo cách chấm F16 (out-of-fold, 189 video dev)

101 nhãn `ABNORMAL_MOVEMENT`. Clip sinh hoạt (ADL, không có nhãn này): 88 video, tổng 0,234 giờ, nên **1 cảnh báo sai = 4,27/giờ**.

| Cấu hình | TP | FP | FN | Precision | Recall | F1 | Độ trễ trung vị (s) | FP `ABNORMAL_MOVEMENT`/giờ ADL |
|---|---|---|---|---|---|---|---|---|
| `off` (luật C1–C5) | 19 | 1 | 82 | 0,95 | 0,19 | 0,31 | 2,81 | 4,27 |
| `ml`, ngưỡng 0,5, giữ 0,5 s | 69 | 18 | 32 | 0,79 | 0,68 | 0,73 | 1,19 | 72,7 |
| `ml`, 0,8 / 0,25 s | 72 | 12 | 29 | 0,86 | 0,71 | 0,78 | 1,00 | 51,3 |
| `ml`, 0,9 / 0,25 s | 62 | 3 | 39 | 0,95 | 0,61 | 0,75 | 1,02 | 12,8 |
| `ml`, 0,95 / 0,1 s | 55 | 2 | 46 | 0,97 | 0,55 | 0,70 | 0,97 | 8,55 |
| **`ml`, 0,97 / 0,25 s** | 33 | 1 | 68 | 0,97 | 0,33 | 0,49 | 1,14 | 4,27 |
| `rule_or_ml`, 0,9 / 0,25 s | 62 | 4 | 39 | 0,94 | 0,61 | 0,74 | 1,02 | 17,1 |
| `rule_or_ml`, 0,97 / 0,25 s | 40 | 2 | 61 | 0,95 | 0,40 | 0,56 | 1,27 | 8,55 |

Đã thử ngưỡng 0,5–0,97 và thời gian giữ 0,1 / 0,25 / 0,5 s cho cả `ml` và `rule_or_ml` (33 cấu hình). Bảng chỉ giữ các dòng tiêu biểu.

## 4. Hiệu năng (R9)

`postcare replay --max-fps 0` trên GMDCSA24 Subject 1 Fall/12 (1280×720, pose `full`, face bật):

| Chế độ | FPS xử lý | CPU | RAM đỉnh |
|---|---|---|---|
| `off` | 24,9 (trung bình 3 lần) | ~125 % | 302 MB |
| `ml` | 23,6 (trung bình 2 lần) | ~120 % | 378 MB |

FPS giảm khoảng 5 %, trong giới hạn 10 %. Scorer phải chạy dự đoán với **1 luồng OpenMP** (`threadpoolctl`). Để mặc định đa luồng thì CPU lên 330 % và FPS giảm 17 %, vì mỗi khung chỉ dự đoán một dòng.

## 5. Quyết định

- **Cập nhật 17/12/2026: người dùng chọn mặc định `mode: "ml"`** (ngưỡng 0,97 / 0,25 s), lệch khỏi tiêu chí R8 đã đặt trước (R8 chỉ xét đổi sang `rule_or_ml`). Ở cấu hình này `ml` không thêm cảnh báo sai so với luật trên dev, nhưng **bỏ luật C1–C5**: lần ngã luật bắt được mà model không bắt sẽ không cảnh báo. F29 vẫn báo cáo cả `off` và `ml`.
- *(Đánh giá ban đầu, trước quyết định trên)* Đề xuất giữ `mode: "off"`. Tiêu chí R8 chỉ cho đổi sang `rule_or_ml` khi recall tăng mà cảnh báo sai trên ADL không vượt 4,27 + 1,0 = 5,27/giờ, tức tối đa 1 cảnh báo sai trên 88 clip. Không cấu hình `rule_or_ml` nào đạt: ít nhất 2 cảnh báo sai (8,55/giờ).
- **Ngưỡng khi bật: `threshold: 0.97`, `min_duration_s: 0.25`.** Đây là cấu hình duy nhất giữ FP/giờ ADL bằng luật (1 cảnh báo sai) mà recall vẫn tăng từ 0,19 lên 0,33, precision 0,97, độ trễ trung vị giảm từ 2,8 s xuống 1,1 s. Dùng khi demo bằng `--ml-mode ml`.
- Nếu chấp nhận thêm 2 cảnh báo sai trên 14 phút clip sinh hoạt, `ml` 0,9 / 0,25 s cho recall 0,61 (gấp 3 lần luật). Đây là lựa chọn của người dùng, không đổi mặc định.

## 6. Giới hạn

- **Chọn ngưỡng trên chính số liệu out-of-fold**, sau khi thử 33 cấu hình. Số liệu ở mục 3 vì vậy hơi lạc quan. Con số khách quan phải lấy từ tập test ở F29, chạy một lần với model và ngưỡng đã đóng băng.
- **ADL chỉ có 0,234 giờ**, nên mỗi cảnh báo sai làm FP/giờ nhảy 4,27. Khoảng tin cậy rất rộng.
- **Lệch miền:** URFD 320×240 và GMDCSA24 webcam phòng ở, chưa có camera giường bệnh thật.
- **Học dấu hiệu mất người:** model học cả "hạ nhanh rồi mất người". Người đi nhanh ra khỏi khung theo hướng xuống (ví dụ cúi qua mép khung) có thể gây cảnh báo sai. Chưa có dữ liệu ADL loại này.
- Model và dữ liệu không commit. Tái tạo: `postcare eval --split dev --runs-dir runs/eval-dev-pose`, rồi `make ml-dataset`, `make ml-train`, `postcare ml cv-eval`.
