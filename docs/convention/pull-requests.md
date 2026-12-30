# Quy ước Pull Request

## 1. Loại PR & Cách Merge

| Loại PR | Nhánh đích (Base) | Cách merge | Liên kết Issue | Ghi chú |
| --- | --- | --- | --- | --- |
| Tính năng / Công việc (`feat`, `chore`, `test`, `docs`, `refactor`) | `main` | **Squash merge** | `Closes #<issue-id>` | Mỗi issue gọn thành 1 commit sạch trên `main` |
| Sửa lỗi (`fix`) | `main` | **Squash merge** | `Fixes #<issue-id>` | Đóng issue bug tương ứng sau khi merge |
| PR phụ / cập nhật một phần | `main` | **Squash merge** | `Refs #<issue-id>` | Liên kết với issue nhưng vẫn giữ issue mở |

## 2. Tiêu đề PR

Viết tiêu đề bằng **tiếng Anh** tuân thủ đúng [quy ước commit](commits.md) vì GitHub sẽ lấy nguyên tiêu đề PR làm dòng đầu tiên của commit khi Squash merge vào `main`:

```text
<type>(<scope>): <imperative-summary> (#<issue-id>)
```

**Ví dụ:**
```text
feat(db): add 6 core tables migration and dev seed (#2)
feat(movements): implement atomic stock IN/OUT/ADJUST with WAC (#6)
fix(items): exclude soft-deleted items from list and detail queries (#18)
```

## 3. Mô tả PR với Template `pr.xx.md` & GitHub CLI (`gh`)

- Sử dụng mẫu **[pr.xx.md](pr.xx.md)** để viết nội dung mô tả PR bằng tiếng Việt rõ ràng (tóm tắt thay đổi, chi tiết API/DB nếu có, hướng dẫn test nhanh cho reviewer và checklist).
- **Quy trình tạo PR bằng `gh` CLI (khuyên dùng cho cả team):**
  1. Push nhánh hiện tại lên `origin`:
     ```bash
     git push -u origin HEAD
     ```
  2. Tạo file nháp local từ template (ví dụ cho issue `#4` -> `pr.04.md`). Nếu mở PR trên giao diện web, GitHub tự điền sẵn template [`.github/pull_request_template.md`](../../.github/pull_request_template.md):
     ```bash
     cp docs/convention/pr.xx.md pr.04.md
     ```
     *(Điền nội dung vào `pr.04.md` và xóa khối comment hướng dẫn ở đầu file. File `pr.[0-9]*.md` đã có trong `.gitignore` nên không lo bị commit nhầm).*
  3. Mở PR bằng `gh`:
     ```bash
     gh pr create --base main --title "feat(items): implement items CRUD API (#4)" --body-file pr.04.md
     ```
     *(Hoặc mở nhanh dạng tương tác nếu không dùng file nháp: `gh pr create --base main`)*
  4. Xóa file nháp local sau khi tạo PR xong (`rm pr.04.md` hoặc `del pr.04.md` trên Windows).
- **Tuyệt đối không thêm dòng ghi nhận AI** (`Co-authored-by`, `Generated with ...`, `AI-assisted`) trong tiêu đề, mô tả PR hay bất kỳ commit nào.

## 4. Quy tắc Review

- Yêu cầu tối thiểu **1 thành viên khác trong nhóm review và Approve** trước khi merge; không tự merge PR của chính mình khi chưa có approval.
- Reviewer kiểm tra trọng tâm:
  1. Đúng phạm vi MVP 6 bảng (không sinh thừa code ngoài scope).
  2. Tuân thủ kiến trúc phân tầng (`routes` -> `controller` -> `service` -> `repository`, SQL chỉ nằm trong repository), response JSON chuẩn `{ success, data/error }` với keys `camelCase`.
  3. Các thao tác biến động tồn kho có bọc transaction `BEGIN ... COMMIT` + `FOR UPDATE` và xử lý đúng mã lỗi HTTP (`400`, `404`, `409`).
  4. Người review có thể chạy thử theo mục **Cách kiểm tra** trong PR mà không lỗi.
- Phản hồi và `Resolve` toàn bộ hội thoại góp ý trước khi bấm **Squash and merge**.

## 5. Checklist trước khi mở PR

- [ ] Chỉ chứa các file thay đổi liên quan trực tiếp tới issue đang làm.
- [ ] Code chạy ổn định ở local, đã pass các test liên quan; CI trên PR (`Backend tests`, `Frontend build`) xanh.
- [ ] Không commit `.env`, thông tin nhạy cảm, `node_modules` hay file nháp cá nhân.
- [ ] Đã cập nhật tài liệu/`README.md`/`.env.example` nếu có thay đổi biến môi trường hoặc cách chạy dự án.
- [ ] Tiêu đề PR, commit message và nội dung PR hoàn toàn sạch, không có dòng AI attribution.
