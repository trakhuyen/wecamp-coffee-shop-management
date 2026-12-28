# GitHub Rulesets

Ruleset trên GitHub dùng để bảo vệ nhánh `main` và thực thi [quy ước nhánh](branching.md) cho nhóm 7 thành viên trong suốt sprint 2 tuần. Kiểm tra cấu hình tại **Settings > Rules > Rulesets**.

## 1. Cài đặt chung của Repository (Settings > General)

| Cài đặt | Giá trị khuyến nghị | Lý do |
| --- | --- | --- |
| Default branch | `main` | Dùng 1 nhánh chính duy nhất, phù hợp dự án 2 tuần không chia môi trường deploy |
| Allow squash merging | **Bật** (Default to PR title) | Gom mỗi issue/PR thành 1 commit gọn, chuẩn Conventional Commits trên `main` |
| Allow merge commits | **Tắt** | Giữ lịch sử commit trên `main` thẳng và sạch |
| Allow rebase merging | **Tắt** | Tránh sai lệch lịch sử khi nhiều thành viên chưa quen rebase |
| Automatically delete head branches | **Bật** | Tự dọn các nhánh `<type>/<issue>-<slug>` sau khi đã merge PR |

## 2. Ruleset bảo vệ nhánh `main`

| Cài đặt | Giá trị | Ghi chú |
| --- | --- | --- |
| Target branch | `main` (Default branch) | Áp dụng cho mọi thành viên |
| Restrict deletions | **Bật** | Chặn xóa nhầm nhánh `main` |
| Block force pushes | **Bật** | Cấm `git push --force` ghi đè lịch sử chung |
| Require a pull request before merging | **Bật** | Cấm push trực tiếp lên `main` (đáp ứng tiêu chí chấm điểm PR của từng thành viên) |
| Required approvals | **1** | Cần tối thiểu 1 thành viên khác review & approve |
| Dismiss stale pull request approvals when new commits are pushed | **Bật** | Push thêm code sau khi đã được approve thì cần xác nhận lại |
| Require conversation resolution before merging | **Bật** | Bắt buộc xử lý và `Resolve` hết các comment góp ý trước khi merge |
| Allowed merge methods | **Squash** | Đồng bộ với quy ước tiêu đề PR |
| Require status checks to pass | **Bật** sau khi workflow CI chạy lần đầu | Thêm 2 check `Backend tests` và `Frontend build` từ [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) |
| Require branches to be up to date before merging | **Tắt** | Giảm việc 7 thành viên phải bấm update branch liên tục khi sửa các module khác nhau |

## 3. Lưu ý cho Demo & Chấm điểm Capstone (AC10)

Theo Acceptance Criteria `AC10` của PRD (*"Code is on GitHub with visible commits and pull requests from all team members"*):
- Mỗi thành viên trong nhóm 7 người đều tự tạo nhánh, commit và mở PR từ tài khoản GitHub cá nhân của mình vào `main`.
- Quản trị viên repo **không** dùng quyền bypass để push thẳng lên `main`, trừ trường hợp khẩn cấp sát giờ demo và phải được cả nhóm thống nhất.
