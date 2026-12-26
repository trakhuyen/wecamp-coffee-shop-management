<!--
HƯỚNG DẪN SỬ DỤNG TEMPLATE NÀY:
1. Tiêu đề PR (trên GitHub): <type>(<scope>): <imperative-summary> (#xx)
   Ví dụ: feat(movements): implement atomic stock IN/OUT/ADJUST with row locking (#6)
2. Thay `#xx` bên dưới bằng mã số Issue thực tế trên GitHub (dùng `Closes #xx` cho Feat/Task, `Fixes #xx` cho Bug, hoặc `Refs #xx` nếu chưa đóng issue).
3. Xóa khối comment hướng dẫn này trước khi đăng PR. Tuyệt đối KHÔNG thêm dòng AI co-author / Generated with AI.
-->

## Liên kết Issue

Closes #xx

## Tóm tắt thay đổi

- 
- 

## Chi tiết kỹ thuật (DB / API / UI)

<!-- Xóa các mục con không liên quan nếu PR không đụng tới -->
- **Database / SQL:** 
- **API Endpoints (`/api/v1/...`):** 
- **Nghiệp vụ & Edge Cases xử lý:** (ví dụ: Transaction `FOR UPDATE`, Soft Delete `deleted_at IS NULL`, kiểm tra âm kho `400`, trùng SKU `409`...)
- **Frontend (nếu có):** 

## Cách kiểm tra (How to Test)

1. Khởi động DB & Server local:
   ```bash
   # Điền lệnh migration / seed / test hoặc curl mẫu để reviewer kiểm tra nhanh
   ```
2. Kịch bản kiểm tra & kết quả kỳ vọng:
   - [ ] Trường hợp hợp lệ (`200` / `201`): ...
   - [ ] Trường hợp lỗi biên (`400` / `404` / `409`): ...

## Checklist

- [ ] Bám sát phạm vi MVP Phase 1 (6 bảng cốt lõi) và thiết kế trong `docs/PROJECT_CONTEXT.md`.
- [ ] Tuân thủ kiến trúc phân tầng (`routes` -> `controller` -> `service` -> `repository`, SQL chỉ nằm trong repository), DB `snake_case`, JSON `camelCase` và chuẩn response envelope `{ success, data/error }`.
- [ ] Đã tự chạy kiểm tra ở local (kèm unit/integration test hoặc ghi rõ lý do chưa có test tự động).
- [ ] Đã cập nhật `.env.example` / `README.md` / `docs/` (nếu có thay đổi cấu hình hoặc cách chạy).
- [ ] Không chứa file `.env`, secret, file nháp hay dòng ghi nhận AI (No AI attribution).
