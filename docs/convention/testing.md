# Quy ước viết Test (Testing)

Với quỹ thời gian 2 tuần và trọng tâm đặt ở **Backend & tính toàn vẹn dữ liệu kho**, nhóm không chạy theo độ phủ (coverage) hình thức mà tập trung viết test tự động bằng **Jest + Supertest** trong `server/tests/` cho các logic nghiệp vụ dễ sai sót nhất, kết hợp kịch bản kiểm thử luồng Demo 7 bước.

## 1. Cấu trúc & Công cụ Test

- **Thư mục đặt test:** `server/tests/`
- **Công cụ:** `jest` (chế độ ESM của Node.js) + `supertest` (gọi trực tiếp Express `app` từ `server/src/app.js` mà không cần mở cổng mạng thật).
- **Ngôn ngữ mô tả ca test:** Viết `describe` và `it` / `test` bằng tiếng Anh mô tả rõ hành vi kỳ vọng (ví dụ: `it('rejects OUT movement with 400 INSUFFICIENT_STOCK when quantity exceeds current stock', ...)`).

## 2. Hai nhóm Test trọng tâm cần ưu tiên

### A. Unit Tests (`server/tests/unit/*.unit.test.js`) — Không cần PostgreSQL
Chạy tức thì, kiểm tra các hàm thuần (pure functions) và Joi validation schemas:
1. **Tính trạng thái tồn kho (`src/utils/stockStatus.js`):**
   - `currentStock === 0` -> `'OUT'` (kể cả khi `reorderLevel === 0`).
   - `0 < currentStock <= reorderLevel` -> `'LOW'` (kiểm tra cả số thập phân `NUMERIC(12,3)` như `2.500 <= 2.500`).
   - `currentStock > reorderLevel` -> `'OK'`.
2. **Công thức giá vốn bình quân gia quyền (WAC):**
   - Nhập hàng khi `currentStock === 0` hoặc `oldUnitCost === 0` -> nhận giá nhập mới.
   - Nhập hàng nối tiếp nhiều lô -> làm tròn đúng 2 chữ số thập phân `NUMERIC(12,2)`.
3. **Joi Validation Schemas:**
   - Từ chối số lượng âm hoặc bằng `0`, sai `movementType` (`IN | OUT | ADJUST`), sai `reason`, sai định dạng UUID.
   - Gán đúng giá trị mặc định (`initialStock = 0`, `reorderLevel = 0`, `unitCost = 0`).

### B. API & Database Integration Tests (`server/tests/integration/*.int.test.js`) — Chạy với PostgreSQL local
Kiểm tra trọn luồng `routes -> controller -> service -> PostgreSQL` (bao gồm constraints, partial unique index và transaction):
1. **Tạo & Xóa mềm nguyên liệu (`/api/v1/items`):**
   - Tạo item với `initialStock > 0` sinh đồng thời bản ghi `stock_movements` (`movement_type = 'IN'`, `reason = 'INITIAL_STOCK'`).
   - Tạo trùng `sku` đang active trả `409 Conflict` (`DUPLICATE_SKU`), nhưng cho phép tái sử dụng `sku` của item đã bị soft-delete (`deleted_at IS NOT NULL`).
   - Sau khi `DELETE /api/v1/items/:id`, item biến mất khỏi `GET /api/v1/items` và trả `404` khi `GET /api/v1/items/:id`, nhưng dữ liệu lịch sử trong `stock_movements` vẫn còn nguyên.
2. **Biến động tồn kho & Concurrency (`/api/v1/movements`):**
   - Xuất kho (`OUT`) lớn hơn tồn hiện tại bị rollback, trả `400 Bad Request` (`INSUFFICIENT_STOCK`).
   - Kiểm kho (`ADJUST`) có `actualCounted === currentStock` trả `400 Bad Request` (`NO_STOCK_CHANGE`).
   - Khi tồn sau giao dịch `stock_after <= reorder_level`, response trả `alertTriggered: true` và `stockStatus: 'LOW' | 'OUT'`.
   - **Concurrency test:** Gửi đồng thời 2 request `OUT` (bằng `Promise.all`) vượt tổng tồn kho trên cùng 1 item -> nhờ `SELECT ... FOR UPDATE`, chỉ đúng 1 request thành công (`201`) và request còn lại bị chặn (`400`), tồn kho không bao giờ bị âm.
3. **Chính sách xóa danh mục (`categories`):**
   - Xóa cứng category chưa có item -> thành công (`200`).
   - Xóa cứng category đang được tham chiếu bởi item -> trả `409 Conflict` (`RESOURCE_IN_USE`).

## 3. Quy ước chạy Test

| Loại file | Lệnh chạy (tại `server/`) | Yêu cầu môi trường |
| --- | --- | --- |
| `*.unit.test.js` | `npm run test:unit` | Không cần Docker / PostgreSQL |
| `*.int.test.js` | `npm run test:int` | Cần PostgreSQL local đang chạy (dùng DB test riêng như `freshbrew_test` để không ghi đè dữ liệu demo) |
| Toàn bộ test | `npm test` | Chạy tất cả các bộ test được cấu hình |

> **Lưu ý an toàn dữ liệu:** Trong `*.int.test.js`, luôn trỏ biến môi trường sang database riêng dành cho test (ví dụ `TEST_DATABASE_URL=.../freshbrew_test`), tuyệt đối không chạy `TRUNCATE` trên database dev chính nếu chưa tách DB.

> **Vì sao test tích hợp chạy lần lượt:** `npm test` và `npm run test:int` có cờ `--runInBand`. Các file `*.int.test.js` dùng chung DB `freshbrew_test` và có file xoá schema ở đầu test, nên nếu Jest chạy song song thì file này sẽ xoá bảng trong lúc file kia đang dùng. `npm run test:unit` vẫn chạy song song vì unit test không dùng DB.

## 4. Checklist kiểm thử thủ công trước buổi Demo (Primary Demo Flow)

Ngoài test API tự động ở Backend, trước khi chốt nhánh `main` cuối tuần 2, nhóm chạy kiểm tra trọn luồng Demo 7 bước trên trình duyệt Chrome:
1. Mở trang Dashboard, các thẻ tổng quan hiển thị đúng số liệu khớp DB.
2. Tạo mới nguyên liệu (ví dụ `"Arabica Beans"`, danh mục `Coffee`, đơn vị `kg`, tồn đầu `10`, mức cảnh báo `3`).
3. Ghi nhận `Stock Out` `8 kg` (`DAILY_USAGE`) -> tồn còn `2 kg`.
4. Nguyên liệu chuyển sang badge `LOW` và xuất hiện ngay ở bảng **Low-Stock Alerts** trên Dashboard; thử xuất tiếp `5 kg` -> hệ thống chặn và báo lỗi rõ ràng.
5. Ghi nhận `Stock In` `20 kg` (`DELIVERY`) -> tồn lên `22 kg`, trạng thái về `OK`.
6. Tìm kiếm `"beans"` + lọc theo danh mục/trạng thái ở trang Inventory, mở chi tiết để xem đủ lịch sử biến động.
7. Dữ liệu vẫn giữ nguyên sau khi restart backend server.

## 4. Chạy Test tự động trên GitHub (CI)

Workflow [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) chạy trên mọi PR vào `main` và mỗi lần `main` có commit mới:

| Job | Làm gì | Môi trường |
| --- | --- | --- |
| `Backend tests` | `npm ci` rồi `npm test` trong `server/` (toàn bộ unit + integration test) | Service `postgres:16`; `DATABASE_URL` trỏ tới DB `freshbrew` của container. Mỗi file integration tự tạo DB `freshbrew_test_*` riêng |
| `Frontend build` | `npm ci` rồi `npm run build` trong `client/` | Node 22 |

- PR chỉ nên được approve khi cả 2 check xanh. Nếu đỏ, mở tab **Checks** của PR → job bị lỗi → xem log của bước `npm test` / `npm run build`.
- CI dùng `JWT_SECRET` riêng chỉ để chạy test, không dùng secret thật nào của repo.
- Muốn chạy giống CI ở máy mình: bật PostgreSQL local, điền `DATABASE_URL` trong `server/.env`, rồi chạy `npm test` trong `server/`.
