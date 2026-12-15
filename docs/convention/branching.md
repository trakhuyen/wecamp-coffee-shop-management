# Quy ước nhánh (Branching)

Dự án FreshBrew kéo dài 2 tuần (7 thành viên, chạy demo local, không chia môi trường deploy staging/production), do đó sử dụng mô hình **Trunk-based đơn giản trên một nhánh chính duy nhất là `main`** để giảm overhead đồng bộ nhánh.

| Nhánh | Vai trò | Tạo từ | Merge vào |
| --- | --- | --- | --- |
| `main` | Nhánh mặc định, luôn ở trạng thái ổn định & chạy được demo | — | — |
| `<type>/<issue-id>-<short-kebab-slug>` | Nhánh làm việc cho từng issue | `main` | `main` (Squash merge) |
| `<type>/<short-kebab-slug>` | Nhánh cho việc khởi tạo / tài liệu chung chưa gắn issue ID | `main` | `main` (Squash merge) |

Chọn `<type>` theo [quy ước commit](commits.md): `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.

**Ví dụ tên nhánh hợp lệ:**
- `feat/2-postgres-schema`
- `feat/4-items-crud-api`
- `feat/6-stock-movements-transaction`
- `feat/13-dashboard-summary`
- `feat/20-restock-alert`
- `fix/24-concurrent-stock-out`
- `chore/project-scaffold`

Mọi thay đổi vào `main` **bắt buộc** đi qua Pull Request theo [ruleset](rulesets.md), tuyệt đối không push thẳng lên `main`.

## Quy trình làm việc

```text
main <--- (PR + >= 1 Peer Approval + Squash Merge) --- <type>/<issue-id>-<short-kebab-slug>
```

1. Đồng bộ nhánh `main` mới nhất về máy:
   ```bash
   git checkout main
   git pull origin main
   ```
2. Tạo nhánh làm việc mới từ `main`:
   ```bash
   git checkout -b feat/4-items-crud-api
   ```
3. Code, tự kiểm tra và commit theo đúng [quy ước commit](commits.md).
4. Push nhánh lên `origin` và mở Pull Request nhắm vào `main` theo mẫu [pr.xx.md](pr.xx.md).
5. Sau khi có ít nhất **1 thành viên khác review & approve** và xử lý xong toàn bộ comment, thực hiện **Squash merge** vào `main`.
   - Tiêu đề PR sẽ trở thành commit duy nhất của issue đó trên `main`.
   - Nhờ từ khóa `Closes #<issue-id>` trong mô tả PR, GitHub sẽ tự động đóng issue khi PR được merge vào `main`.

## Xử lý lỗi phát sinh (Bugfix)

Khi phát hiện lỗi sau khi PR của issue cũ đã merge vào `main`:
1. Mở issue `Bug` mới (hoặc sub-issue dưới issue gốc) theo [quy ước issue](issues.md).
2. Tạo nhánh `fix/<new-issue-id>-<short-kebab-slug>` mới từ `main` (không dùng lại nhánh cũ đã merge).
3. Mở PR vào `main` kèm `Fixes #<new-issue-id>`, xin 1 review và Squash merge.
