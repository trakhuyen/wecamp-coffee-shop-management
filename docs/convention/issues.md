# Quy ước Issue & Quản lý công việc

## 1. Tiêu đề Issue

Dùng mẫu `[<Component>] <Type>: <summary>` (tiêu đề viết tiếng Anh ngắn gọn, nội dung mô tả bên trong có thể viết bằng tiếng Việt).

**Ví dụ:**
- `[DB] Feat: create 6 core tables migration and dev seed`
- `[Items] Feat: implement inventory items CRUD and soft delete`
- `[Movements] Feat: atomic stock IN/OUT/ADJUST with row locking`
- `[Dashboard] Feat: summary cards and low-stock alerts endpoint`
- `[Movements] Bug: handle zero delta on physical stock adjustment`

### `<Type>` hợp lệ
- `Feat`: Tính năng mới (Database, API hoặc UI).
- `Bug`: Sửa lỗi sai lệch nghiệp vụ, SQL, response hoặc giao diện.
- `Task`: Đầu việc kỹ thuật, cấu hình Docker, refactor hoặc chuẩn bị tài liệu/slide demo.
- `Test`: Viết bổ sung unit test / integration test.

### `<Component>` của dự án FreshBrew

| Nhóm | Component | Phạm vi |
| --- | --- | --- |
| **Nền tảng** | `Infra` | Docker Compose (PostgreSQL 16), biến môi trường `.env.example`, scripts khởi chạy |
| | `DB` | ERD, SQL migrations (`001_init_core_schema.sql`), seed data (`001_dev_seed.sql`) |
| | `API` | Cấu hình Express 5 chung (`app.js`), `errorHandler`, `validate`, `apiError` |
| | `Client` | Khung React SPA, Router, Axios client, layout chung |
| | `Docs` | `README.md`, tài liệu kiến trúc, kịch bản demo |
| **Nghiệp vụ kho (MVP Phase 1)** | `MasterData` | Danh mục `categories`, `suppliers` (soft delete), `units` |
| | `Items` | CRUD nguyên liệu thô, tìm kiếm/lọc theo danh mục & trạng thái (`OK/LOW/OUT`), soft delete |
| | `Movements` | Nhập kho (`IN` + WAC), xuất kho (`OUT`), kiểm kho (`ADJUST`), cảnh báo chạm `reorder_level` |
| | `Dashboard` | Thẻ tổng quan (`totalItems`, `lowStock`, `outOfStock`, `stockValue`), danh sách cảnh báo, lịch sử gần đây, biểu đồ xu hướng sử dụng *(nice-to-have)* |

> **Lưu ý kiểm soát phạm vi (Scope Guardrail):** Không mở issue code cho các bảng ngoài phạm vi Phase 1 (`products`, `product_variants`, `recipe_versions`, `recipe_lines`, tích hợp POS hoặc Cloud Deployment).

## 2. Tổ chức công việc (Sprint 2 tuần — 7 thành viên)

- **1 Issue = 1 Nhánh = 1 PR:** Chia nhỏ đầu việc vừa sức để hoàn thành và review nhanh trong 0.5 – 1.5 ngày, tránh PR quá lớn gây conflict.
- **Thứ tự phụ thuộc rõ ràng:** Ghi `Blocked by #<id>` trong mô tả nếu task phụ thuộc vào task nền tảng (ví dụ các API modules phụ thuộc vào issue khởi tạo DB schema & `db.js`).
- **Không mở lại nhánh đã merge:** Nếu PR của một issue đã merge vào `main` mà phát sinh lỗi hoặc thiếu sót, tạo issue/sub-issue mới và mở nhánh mới từ `main`.
- **Checklist nghiệm thu (Acceptance Criteria):** Mỗi issue cần có 2–5 gạch đầu dòng điều kiện hoàn thành rõ ràng (endpoint trả mã HTTP nào, validate lỗi gì, test case nào phải pass).

## 3. Labels, Milestones & Trạng thái trên Board

- **Labels:** `backend`, `frontend`, `database`, `docs`, `test`, `bug`, `nice-to-have`.
- **Milestones (2 tuần):**
  - `Week 1 - Core DB & Backend APIs`: Hoàn thiện Docker Postgres, Migration/Seed 6 bảng, toàn bộ REST API cốt lõi và test nghiệp vụ tồn kho.
  - `Week 2 - UI Integration, Testing & Demo`: Ghép nối giao diện React tối giản theo luồng Demo 7 bước, viết test tự động, hoàn thiện `README.md` (chạy local < 10 phút) và slide thuyết trình.

| Priority | Ý nghĩa |
| --- | --- |
| `P0` | Xương sống chặn các thành viên khác hoặc chặn luồng Demo chính (Must-Have) |
| `P1` | Tính năng Must-Have trong PRD, cần hoàn thành đúng hạn trong tuần |
| `P2` | Tính năng Nice-to-Have (ví dụ biểu đồ `usage-stats` 7/30 ngày), chỉ làm khi `P0/P1` đã ổn định |
| `P3` | Đề xuất cải tiến để đưa vào phần *Future Improvements / Lessons Learned* khi báo cáo |

| Status | Ý nghĩa |
| --- | --- |
| `Todo` | Đã chốt phạm vi để làm trong tuần, chưa có người nhận |
| `In Progress` | Thành viên đã tự assign và tạo nhánh đang code |
| `In Review` | Đã mở PR vào `main`, đang chờ đồng đội review |
| `Done` | PR đã Squash merge vào `main` |
| `Blocked` | Đang chờ một issue nền tảng khác hoàn thành |
