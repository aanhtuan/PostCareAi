# F40 – Bộ phân loại chuyển động bất thường học từ điểm mốc

| Thuộc tính | Giá trị |
|---|---|
| Mã | F40 |
| Trạng thái | Done (chưa review, theo yêu cầu người dùng) |
| Ưu tiên | Sau MVP |
| Milestone | Sau MVP (phải xong và đóng băng model **trước** khi F29 chạy tập test) |
| Ước lượng | 2–4 phiên |
| Phụ thuộc | F12, F16, F23 (đều Done) |
| Nhánh code | A (vision/engine) |
| Nguồn | Yêu cầu người dùng (2026-12-17); QA#39; ADR-0011 |

## 1. Mục tiêu

Huấn luyện một bộ phân loại nhẹ trên **chuỗi điểm mốc cơ thể** do MediaPipe Pose trích ra, để nhận biết chuyển động bất thường (ngã hoặc chuyển động giống ngã, mã `ABNORMAL_MOVEMENT`). Mục đích:

- Bổ sung cho luật C1–C5 của F23. Trên tập dev, luật này có precision 0,95 nhưng recall chỉ 0,27 ([calibration-2026-11-18.md](../04-guides/calibration-2026-11-18.md)).
- Có phần học máy thật, đo được: so sánh luật với model học trên cùng dữ liệu và cùng cách chấm. *(Yêu cầu người dùng 2026-12-17)*

Model pose và face **vẫn pretrained, không đổi trọng số** (ADR-0003). Chỉ phần phân loại trên điểm mốc là học từ dữ liệu.

## 2. Phạm vi

**Trong phạm vi**
- Dựng tập dữ liệu dạng cửa sổ thời gian từ `observations.jsonl` của tập **dev**, gán nhãn từ `data/eval/truth.csv`.
- Trích đặc trưng từ điểm mốc (chuẩn hóa theo hông và chiều dài thân).
- Huấn luyện và so sánh ít nhất 3 thuật toán của scikit-learn, kiểm định chéo theo nhóm (người hoặc nguồn).
- Lưu model và metadata để tái lập.
- Tích hợp vào worker, replay và eval như một nguồn phát hiện bổ sung cho `ABNORMAL_MOVEMENT`, bật/tắt bằng cấu hình.
- Báo cáo so sánh luật, model và luật kết hợp model trên tập dev (out-of-fold).

**Ngoài phạm vi**
- Train hoặc fine-tune model pose/face, model nhận dạng từ ảnh hay video (ADR-0003, AGENTS.md quy tắc 2).
- Phân loại tư thế, rời giường, mép giường bằng học máy. Có thể làm sau nếu F40 cho kết quả tốt.
- Học từ phản hồi của điều dưỡng ("AI tự học", PRD §5.3; FR13).
- Dùng tập **test** để huấn luyện, chọn model hay chọn ngưỡng (ADR-0008). Tập test chỉ được chạy một lần trong F29.
- Deep learning (PyTorch/TensorFlow): không thêm phụ thuộc nặng ở feature này.

## 3. Yêu cầu chi tiết

- **R1. Dữ liệu huấn luyện.** Chỉ dùng video `split=dev` trong `data/eval/manifest.csv` có nguồn được phép dùng (URFD: CC BY-NC-SA 4.0; GMDCSA24: MIT). Không dùng Le2i, clip Pexels/Mixkit, hay bất kỳ video `split=test` nào. Lệnh dựng dữ liệu từ chối `split=test`. *(QA#39; datasets.md)*
- **R2. Cửa sổ và nhãn.** Mỗi mẫu là một cửa sổ dài `window_s` (mặc định 1,5 giây), bước `stride_s` (0,25 giây). Cửa sổ là **dương** nếu mốc cuối cửa sổ rơi trong `[start_s, end_s + label_tail_s]` của một nhãn `ABNORMAL_MOVEMENT` trong `truth.csv`; là **âm** nếu cách mọi nhãn dương ít nhất `label_gap_s`; phần ở giữa bị bỏ, không dùng để huấn luyện. *(giả định: tránh nhãn mập mờ ở rìa sự kiện)*
- **R3. Nhóm chống rò rỉ.** Mỗi mẫu mang `group` = `participant_id` (nếu biết) hoặc `session_id`. Kiểm định chéo dùng `GroupKFold` (hoặc `StratifiedGroupKFold`), hai camera cùng một lượt (URFD cam0/cam1) luôn nằm cùng nhóm. *(giả định)*
- **R4. Đặc trưng.** Chỉ tính từ điểm mốc của người được chọn trong khung (người có khung bao lớn nhất, giống cách chọn khi hồ sơ không có vùng giường; F38). Tọa độ chuẩn hóa theo tâm hông và chiều dài thân. Gồm: vận tốc và gia tốc dọc của hông và vai, thay đổi góc thân, thay đổi tỷ lệ khung bao, độ dịch chuyển tâm, vị trí thấp cuối cửa sổ, tỷ lệ điểm mốc nhìn thấy và **dấu hiệu mất người ngay sau khi hạ nhanh** (MediaPipe hay mất người nằm sàn: 38/71 ca). Thiếu điểm mốc không gây lỗi; đặc trưng thiếu được mã hóa rõ ràng. Hàm đặc trưng thuần numpy, xác định (cùng đầu vào → cùng đầu ra). *(giả định)*
- **R5. Huấn luyện và chọn model.** So sánh tối thiểu: Logistic Regression, Random Forest, HistGradientBoosting (`random_state` cố định). Chọn model theo PR-AUC out-of-fold ở mức cửa sổ, rồi chọn ngưỡng xác suất theo tiêu chí ở R8. Lưu `models/movement_clf.joblib` và `models/movement_clf.json` (tên đặc trưng, thứ tự, tham số cửa sổ, phiên bản scikit-learn, hash danh sách video và hash `truth.csv`, kết quả kiểm định chéo, ngưỡng, `random_state`). Model không commit (AGENTS.md quy tắc 8); tái tạo được bằng một lệnh. *(QA#39)*
- **R6. Nguồn phát hiện trong engine.** Engine vẫn thuần (quy tắc 5): không import scikit-learn hay `postcare.ml`. Worker/replay tính điểm `movement_score ∈ [0, 1]` cho mỗi khung rồi đưa vào `FrameObservation` (trường tùy chọn, mặc định không có). Luật mới trong `MovementRules`: khi `abnormal_movement.ml.enabled` bật, điểm ≥ `ml.threshold` giữ đủ `ml.min_duration_s` thì phát `ABNORMAL_MOVEMENT` (HIGH), dùng chung debounce với luật C1–C5, giải thích có `detector: "ml"` và điểm. Mất quan sát hay chất lượng `NO_PERSON` không được tự sinh sự kiện từ điểm cũ. *(QA#39; AGENTS.md quy tắc 5, 6)*
- **R7. Chế độ kết hợp.** Cấu hình `abnormal_movement.ml.mode`: `off` (chỉ luật, mặc định), `ml` (chỉ model) hoặc `rule_or_ml`. Ngưỡng nằm trong `config/engine.default.yaml`, không viết cứng. *(AGENTS.md quy tắc 4)*
- **R8. Đánh giá công bằng trên dev.** Số liệu dev của chế độ có model phải là **out-of-fold**: mỗi video được chấm bằng model chưa từng thấy nhóm của nó. Báo cáo theo cách chấm của F16 (P, R, độ trễ, cảnh báo sai mỗi giờ trên clip sinh hoạt) cho `off`, `ml`, `rule_or_ml`. Chỉ đổi mặc định sang `rule_or_ml` nếu recall tăng mà cảnh báo sai mỗi giờ trên clip sinh hoạt không vượt mức của luật cộng 1,0/giờ. *(giả định)*
- **R9. Hiệu năng.** Tính điểm không làm FPS của worker giảm quá 10 % so với khi tắt (đo bằng `postcare probe` hoặc `run.json`). *(giả định; NFR04)*
- **R10. Tài liệu.** Cập nhật event-engine.md (luật mới), evaluation.md, datasets.md, tech-stack.md, pitch-and-evidence.md, DEMO-SCRIPT.md (câu hỏi "có train không?") và thêm báo cáo kết quả `docs/04-guides/movement-classifier-<ngày>.md`. *(AGENTS.md quy tắc 11)*

## 4. Thiết kế liên quan

- **Module mới:** `server/src/postcare/ml/` gồm `features.py` (thuần numpy), `dataset.py`, `train.py`, `scorer.py` (giữ bộ đệm điểm mốc theo camera, gọi model). Import-linter: `postcare.engine` không import `postcare.ml`; `postcare.ml` không import `fastapi`, `sqlalchemy`, `postcare.api`, `postcare.db`.
- **Schema:** `FrameObservation.movement_score: UnitFloat | None = None` trong `schemas/observation.py`.
- **Engine:** `engine/rules/movement.py` thêm nhánh ML; `schemas/engine_config.py` thêm khóa `abnormal_movement.ml`.
- **Cấu hình:** `config/engine.default.yaml`:
  ```yaml
  abnormal_movement:
    ml:
      mode: off            # off | ml | rule_or_ml
      model_path: models/movement_clf.joblib
      threshold: 0.5       # chọn lại theo R8
      min_duration_s: 0.5
  ```
- **CLI:** `postcare ml dataset`, `postcare ml train`, `postcare ml cv-eval`; `postcare replay` và `postcare eval` nhận `--ml-mode`. Makefile: `make ml-dataset`, `make ml-train`.
- **Dữ liệu ra (không commit):** `data/ml/movement-dev.npz`, `models/movement_clf.joblib`, `models/movement_clf.json`, `runs/ml/…`.
- **Không đổi:** API, DB, web.

### Thư viện mới

| Thư viện | Lý do | Đã cân nhắc |
|---|---|---|
| `scikit-learn` (kéo theo `joblib`, `scipy`) | Thuật toán cổ điển chạy nhanh trên CPU, có `GroupKFold`, PR-AUC, lưu model bằng joblib; giấy phép BSD-3 | XGBoost/LightGBM (thêm phụ thuộc, lợi ích nhỏ với dữ liệu cỡ này), PyTorch (quá nặng cho mục tiêu) |

## 5. Acceptance criteria

- [x] **AC1.** `postcare ml dataset` dựng cửa sổ và nhãn theo R1–R3; từ chối `split=test`; cùng đầu vào cho cùng file đầu ra. — *Kiểm chứng:* test `test_window_labels_from_truth`, `test_ambiguous_windows_dropped`, `test_rejects_test_split`, `test_groups_keep_cameras_of_same_take_together`, `test_dataset_deterministic`.
- [x] **AC2.** Đặc trưng theo R4: thuần numpy, xác định, chịu được thiếu điểm mốc và mất người. — *Kiểm chứng:* test `test_features_scale_invariant`, `test_features_handle_missing_keypoints`, `test_fast_drop_then_lost_feature`, `test_features_deterministic`.
- [x] **AC3.** `postcare ml train` so sánh ≥ 3 thuật toán bằng kiểm định chéo theo nhóm, lưu model + metadata theo R5; chạy lại với cùng dữ liệu cho cùng dự đoán. — *Kiểm chứng:* test `test_train_reproducible_on_synthetic`, `test_metadata_has_feature_order_and_hashes`; chạy thật trên dev, ghi bảng vào báo cáo.
- [x] **AC4.** Engine phát `ABNORMAL_MOVEMENT` từ điểm model theo R6–R7, có ca âm tính. — *Kiểm chứng:* test `test_ml_score_held_emits_event`, `test_ml_score_short_spike_no_event`, `test_ml_mode_off_ignores_score`, `test_no_observation_does_not_use_stale_score`, `test_ml_and_rule_share_debounce`; import-linter xanh.
- [x] **AC5.** Worker, replay và eval dùng được model theo `--ml-mode`; replay từ observations tính lại điểm giống hệt khi chạy video. — *Kiểm chứng:* test `test_scorer_deterministic`, `test_replay_observations_ml_matches_video_path` (fixture GMDCSA24 S1 Fall/12), `test_missing_model_file_clear_error`.
- [x] **AC6.** Báo cáo out-of-fold trên dev cho `off`, `ml`, `rule_or_ml` theo R8, có quyết định giá trị mặc định kèm lý do; đo FPS theo R9. — *Kiểm chứng:* `docs/04-guides/movement-classifier-<ngày>.md`.
- [x] **AC7.** Tài liệu theo R10 đã cập nhật; `make check` xanh. — *Kiểm chứng:* `make check`.

## 6. Kế hoạch test

| AC | Loại test | Tên / mô tả | Ca âm tính |
|---|---|---|---|
| AC1 | unit | Nhãn cửa sổ, bỏ vùng mập mờ, nhóm, từ chối test | Cửa sổ ngay trước nhãn dương không thành dương |
| AC2 | unit | Bất biến tỷ lệ, thiếu điểm mốc, hạ nhanh rồi mất người | Người ngồi xuống ghế chậm không cho đặc trưng hạ nhanh |
| AC3 | unit (dữ liệu tổng hợp) | Tái lập, metadata | — |
| AC4 | unit engine | Giữ đủ thời gian, gai ngắn, tắt chế độ, mất quan sát, debounce chung | Điểm cao 0,2 giây không phát; `mode: off` không phát |
| AC5 | integration | Scorer xác định, replay hai đường giống nhau | Thiếu file model báo lỗi rõ, không chạy âm thầm |
| AC6 | thủ công + báo cáo | Out-of-fold dev, FPS | Clip sinh hoạt (ADL) không tăng cảnh báo sai quá ngưỡng R8 |

## 7. Giả định

- *(giả định)* Cửa sổ 1,5 giây, bước 0,25 giây; `label_tail_s` = 1,0; `label_gap_s` = 1,0. Có thể chỉnh trong lúc làm nhưng phải chốt trước khi chạy tập test.
- *(giả định)* Chọn người có khung bao lớn nhất làm đầu vào cho model.
- *(giả định)* Tiêu chí đổi mặc định ở R8 (cảnh báo sai trên clip sinh hoạt không tăng quá 1,0/giờ).
- *(giả định)* Giấy phép CC BY-NC-SA 4.0 của URFD cho phép dùng trong dự án phi thương mại này; model sinh ra không phát hành công khai.

## 8. Câu hỏi mở

- Đề tài đã đăng ký (HS §5.5) và tài liệu đề tài (PDF §4.2, §11) đều ghi "không train". QA#39 đổi điểm này theo yêu cầu người dùng; nên xin ý kiến giảng viên hướng dẫn. **Không chặn** việc triển khai.

## 9. Kế hoạch triển khai

1. **Tài liệu quyết định (commit riêng).** QA#39, ADR-0011, sửa AGENTS.md quy tắc 2, PRD §1 và §5.3, conflicts.md (C18), datasets.md, evaluation.md, tech-stack.md, ROADMAP, README features, spec này. `docs(F40): allow landmark classifier training`.
2. **Phụ thuộc và ranh giới.** Thêm `scikit-learn` vào `server/pyproject.toml` (`uv add`), khóa phiên bản ở tech-stack.md. Thêm contract import-linter cho `postcare.ml`. Khung `postcare/ml/__init__.py`.
3. **Test trước cho đặc trưng và dữ liệu (AC1, AC2).** `server/tests/ml/test_features.py`, `test_dataset.py` với chuỗi điểm mốc tổng hợp; xác nhận đỏ. Commit `test(F40): …`.
4. **Code đặc trưng và dựng dữ liệu.** `ml/features.py`, `ml/dataset.py`, lệnh `postcare ml dataset` (đọc manifest, truth, `observations.jsonl` từ thư mục eval dev). Tái dùng `eval/manifest.py`, `replay/fixtures.read_observations`.
5. **Sinh observations dev.** Chạy `postcare eval --split dev --out runs/eval-dev-pose` một lần (pose thật, model `full`) để có `observations.jsonl` cho 189 video; dựng `data/ml/movement-dev.npz`.
6. **Test và code huấn luyện (AC3).** `ml/train.py`, lệnh `postcare ml train`: GroupKFold, 3 thuật toán, PR-AUC, chọn ngưỡng, lưu model + metadata; test tái lập trên dữ liệu tổng hợp.
7. **Test trước cho engine (AC4).** `server/tests/engine/test_movement_ml.py` gồm cả ca âm tính; thêm trường `movement_score` vào schema, khóa cấu hình `abnormal_movement.ml`; code nhánh ML trong `engine/rules/movement.py`. Kiểm tra fixture JSONL cũ không đổi khi `movement_score` vắng (không ghi `null`).
8. **Scorer và tích hợp (AC5).** `ml/scorer.py`; gắn vào pipeline dùng chung của worker và replay; tùy chọn `--ml-mode` cho `replay`, `eval`, `worker`; test hai đường replay giống nhau, test thiếu file model.
9. **Đánh giá out-of-fold (AC6).** Lệnh `postcare ml cv-eval`: với mỗi fold, huấn luyện trên các nhóm còn lại, chấm video của fold bằng engine qua `replay_observations`, gộp rồi chấm bằng `eval/metrics.py`. So sánh `off` / `ml` / `rule_or_ml`; đo FPS khi bật/tắt. Viết `docs/04-guides/movement-classifier-<ngày>.md`, chốt `threshold` và `mode` mặc định trong `engine.default.yaml`.
10. **Tài liệu đi kèm (AC7).** event-engine.md (luật ML), evaluation.md (cách chấm out-of-fold), pitch-and-evidence.md và DEMO-SCRIPT.md (câu trả lời "có train không"), tech-stack.md. `make check` xanh.
11. **Bàn giao cho F29.** Ghi vào F29: chạy tập test một lần với model và ngưỡng đã đóng băng (`config_hash` + hash model), báo cáo cả `off` và chế độ mặc định.

**Rủi ro**
- Dữ liệu dương ít (khoảng 100 lượt ngã ở dev) và nhiều ca mất người → model có thể chỉ học "mất người sau khi hạ nhanh". Kiểm chứng bằng ca âm tính sinh hoạt (ngồi xuống, cúi nhặt đồ) và báo cáo cảnh báo sai mỗi giờ.
- Lệch miền: URFD 320×240 khác webcam demo. Ghi rõ trong báo cáo; thử thêm trên clip demo `data/demo/`.
- Rò rỉ dữ liệu giữa hai camera của cùng một lượt URFD: xử lý bằng nhóm ở R3, có test.

## 10. Ghi chú bàn giao

> Ghi kết quả kiểm chứng thủ công, kết quả review, ngày hoàn thành, điều người sau cần biết.

**2026-12-17 (Claude Code), chờ review.**
- Bằng chứng AC:
  - AC1–AC3: `server/tests/ml/test_dataset.py`, `test_features.py`, `test_train.py`.
  - AC4: `server/tests/engine/test_movement_ml.py`; import-linter có thêm `engine-no-ml-libs`, `ml-boundary`.
  - AC5: `server/tests/ml/test_scorer.py`, gồm replay từ video và từ observations ra file giống hệt trên fixture GMDCSA24 S1 Fall/12, và thiếu model báo "make ml-train".
  - AC6: [movement-classifier-2026-12-17.md](../04-guides/movement-classifier-2026-12-17.md).
- Kết quả dev, out-of-fold:
  - HistGradientBoosting được chọn, PR-AUC 0,71.
  - Không cấu hình `rule_or_ml` nào đạt tiêu chí R8, nên đề xuất ban đầu là giữ `mode: "off"`.
  - **Quyết định người dùng (17/12/2026): đổi mặc định sang `mode: "ml"` và merge vào `main` không chờ review.** Lệch khỏi R8 (R8 chỉ cho đổi sang `rule_or_ml`). Hệ quả: luật C1–C5 không phát ở cấu hình mặc định. Thiếu file model thì worker/replay/eval dừng với hướng dẫn; test luật và fixture hồi quy chạy với `ml.mode = off` (fixture không có `movement_score`). Review theo review.md vẫn còn nợ.
  - Ngưỡng khi bật là 0,97 / 0,25 s: recall 0,19 → 0,33, precision 0,97, FP/giờ ADL bằng luật.
- Hiệu năng (R9): FPS giảm khoảng 5 %. Điều kiện là scorer dự đoán 1 luồng OpenMP qua `threadpoolctl`; để mặc định đa luồng thì FPS giảm 17 %.
- Lệch so với kế hoạch:
  - Contract `ml-boundary` chỉ cấm `api`/`db`/`domain`/fastapi/sqlalchemy như mục 4. `postcare.ml` được import engine, vì `cv-eval` chạy engine qua replay.
  - Mức ML bắt đầu đoạn ở khung `GOOD`. Khung mất người vẫn tính nếu có điểm mới của chính khung đó *(giả định, event-engine.md mục 5)*.
- `postcare workers` (nhiều camera) chưa truyền `--ml-mode`. Dùng `postcare worker --ml-mode ml` cho từng camera.
- Cho F29: chạy tập test một lần với model sha256 `69354a52e83d…` và `config_hash` của cả `off` lẫn `ml` (đã ghi trong spec F29 mục 10).

## 11. Definition of Done

- [ ] Mọi AC đã tick, kèm bằng chứng (test hoặc ghi chú kiểm chứng).
- [ ] `make check` xanh; đã chạy replay/eval trên dữ liệu dev thật.
- [ ] Doc liên quan đã cập nhật cùng PR.
- [ ] Review theo [review.md](../ai/workflows/review.md): Đạt.
- [ ] `docs/progress/` đã cập nhật ([update-progress.md](../ai/workflows/update-progress.md)).
