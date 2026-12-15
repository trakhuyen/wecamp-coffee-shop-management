# Quy ước commit (Commits)

Sử dụng chuẩn **Conventional Commits**, viết bằng **tiếng Anh**, ngắn gọn ở dạng mệnh lệnh (*imperative mood* — ví dụ `add`, `implement`, `fix`, không dùng `added`, `fixed`), không viết hoa chữ cái đầu phần mô tả và không đặt dấu chấm ở cuối dòng.

## Định dạng

```text
<type>(<scope>): <imperative-subject> (#<issue-id>)
```

*(Nếu commit thuộc công việc khởi tạo/chỉnh sửa chung chưa có mã issue, có thể lược bỏ `(#<issue-id>)`; tuyệt đối không tự bịa số issue).*

**Ví dụ chuẩn:**
```text
feat(db): add 6 core tables migration and indexes (#2)
feat(items): implement soft delete and dynamic stock status (#4)
fix(movements): prevent negative stock on concurrent OUT requests (#6)
test(movements): add row-level locking concurrency tests (#15)
docs(convention): update workflow rules for FreshBrew
chore(scaffold): initialize project folder structure and conventions
```

## Type được phép dùng

| Type | Dùng khi |
| --- | --- |
| `feat` | Thêm tính năng mới (schema, API endpoint, màn hình UI, logic nghiệp vụ) |
| `fix` | Sửa lỗi logic, SQL, validation hoặc UI |
| `refactor` | Tái cấu trúc code mà không làm thay đổi hành vi/API bên ngoài |
| `test` | Thêm hoặc chỉnh sửa unit test / integration test |
| `docs` | Chỉ cập nhật tài liệu (`README.md`, `docs/`, ERD, comment) |
| `chore` | Cấu hình dự án, Docker Compose, cài đặt/cập nhật dependencies, scripts |

## Scope gợi ý theo dự án FreshBrew

| Scope | Phạm vi tương ứng |
| --- | --- |
| `db` | `server/database/` (migrations, seeds), `docker-compose.yml`, `server/src/config/db.js` |
| `items` | Module nguyên liệu `server/src/modules/items/` |
| `movements` | Module nhập/xuất/kiểm kho `server/src/modules/movements/` |
| `dashboard` | Module thống kê & cảnh báo `server/src/modules/dashboard/` |
| `master-data` | Danh mục `categories`, `suppliers`, `units` (`server/src/modules/master-data/`) |
| `api` | Cấu hình chung backend (`app.js`, `middlewares/`, `utils/`) |
| `client` | Giao diện React trong `client/` |
| `docs` | Tài liệu trong `docs/` hoặc `README.md` |
| `scaffold` | Cấu trúc thư mục, boilerplate khởi tạo repo |

*(Có thể bỏ `(<scope>)` nếu commit thay đổi đồng thời nhiều phần không thuộc riêng một module).*

## Quy tắc bắt buộc (Strict Rules)

1. **Tuyệt đối KHÔNG gắn thông tin AI (No AI Cooperation / Attribution):**
   - Cấm mọi dòng trailer hoặc chữ ký liên quan đến công cụ AI trong commit message lẫn PR, bao gồm nhưng không giới hạn ở:
     - `Co-authored-by: Claude ...` / `Co-authored-by: GitHub Copilot ...` / `Co-authored-by: Gemini ...`
     - `Generated with ...` / `AI-assisted` / `Assisted by AI`
   - Không chèn emoji trang trí vào commit message.
2. **Mỗi commit có mục đích rõ ràng:** Không gộp các thay đổi không liên quan hoặc commit kèm file rác (`.env`, `node_modules`, file nháp cá nhân).
3. **Khi Squash Merge trên GitHub:** GitHub lấy trực tiếp [tiêu đề PR](pull-requests.md#tiêu-đề) làm commit message trên nhánh `main`, vì vậy tiêu đề PR bắt buộc tuân thủ đúng định dạng Conventional Commits ở trên.
