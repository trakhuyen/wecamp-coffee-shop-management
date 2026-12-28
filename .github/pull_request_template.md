<!--
Tiêu đề PR: <type>(<scope>): <imperative summary> (#issue), ví dụ: feat(movements): block stock out beyond on-hand quantity (#6)
Dùng `Closes #id` cho Feat/Task, `Fixes #id` cho Bug, `Refs #id` nếu chưa đóng issue.
Xóa các mục không liên quan. Không thêm dòng AI co-author / Generated with AI.
-->

## Liên kết Issue

Closes #

## Tóm tắt thay đổi

-

## Chi tiết kỹ thuật (DB / API / UI)

- **Database / SQL:**
- **API Endpoints (`/api/v1/...`):**
- **Nghiệp vụ & edge cases:**
- **Frontend:**

## Cách kiểm tra (How to Test)

```bash
# lệnh migration / seed / test hoặc curl mẫu
```

- [ ] Trường hợp hợp lệ (`200` / `201`):
- [ ] Trường hợp lỗi (`400` / `404` / `409`):

## Checklist

- [ ] Đúng phạm vi MVP và thiết kế trong `docs/PROJECT_CONTEXT.md`.
- [ ] Theo kiến trúc phân tầng và quy ước đặt tên trong `docs/convention/code-style.md`.
- [ ] CI xanh (backend tests + frontend build); có thêm test cho logic mới hoặc ghi rõ lý do chưa có.
- [ ] Đã cập nhật `.env.example` / `README.md` / `docs/` nếu đổi cấu hình hoặc cách chạy.
- [ ] Không chứa `.env`, secret, file nháp hay dòng ghi nhận AI.
