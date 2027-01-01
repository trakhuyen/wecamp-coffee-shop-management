# Kiến trúc Backend (server/)

Tài liệu này trả lời 4 câu hỏi: API nằm ở đâu, request được nhận và validate ở đâu, BE nói chuyện với DB bằng gì, và vì sao chọn cấu trúc này.

**Stack:** Node.js 22 (ES Modules) · Express 5 · PostgreSQL 16 · `pg` (node-postgres) · Joi · JWT (`jsonwebtoken`) + `bcryptjs` · Jest + Supertest.

## 1. Cấu trúc thư mục

```text
server/src/
├── server.js              # Entrypoint: app.listen(env.port)
├── app.js                 # cors, express.json, mount /api/v1, 404, errorHandler
├── config/
│   ├── env.js             # Đọc biến môi trường; báo lỗi khi khởi động nếu thiếu DATABASE_URL hoặc JWT_SECRET
│   ├── db.js              # pg Pool + parser NUMERIC → number
│   └── transaction.js     # withTransaction(work): BEGIN / COMMIT / ROLLBACK / release
├── routes/              # Tầng router: method + path, gắn validate / auth
│   ├── index.js           # MỘT chỗ duy nhất mount mọi router dưới /api/v1
│   └── <feature>.routes.js
├── controllers/         # <feature>.controller.js: đọc request, gọi service, trả JSON
├── services/            # <feature>.service.js: quy tắc nghiệp vụ, transaction, ApiError
├── repositories/        # <feature>.repository.js: SQL duy nhất nằm ở đây
├── validations/         # <feature>.validation.js: Joi schema cho params / query / body
├── middlewares/
│   ├── validate.js        # Joi: validate(...) → req.validate; validatePart(...) gom mọi lỗi (items)
│   ├── requireAuth.js     # requireAuth, optionalAuth (Bearer JWT → req.user)
│   └── errorHandler.js    # Mọi lỗi → { success: false, error: { code, message } }
└── utils/
    ├── apiError.js        # ApiError(statusCode, code, message)
    ├── stockStatus.js     # OUT / LOW / OK (tính, không lưu)
    └── weightedAverageCost.js
```

## 2. Các tầng và trách nhiệm

| Tầng | File | Làm gì | Không làm gì |
| --- | --- | --- | --- |
| Router | `routes/index.js`, `routes/*.routes.js` + `validations/*.validation.js` | Khai báo method + path, gắn `validate(...)`, `requireAuth`/`optionalAuth` | Logic, SQL |
| Controller | `controllers/*.controller.js` | Lấy `req.validate`, gọi service, trả `{ success: true, data, meta }` + status | SQL, quy tắc nghiệp vụ |
| Service | `services/*.service.js` | Quy tắc nghiệp vụ, mở transaction, ném `ApiError`, map `snake_case` → `camelCase` | SQL |
| Repository | `repositories/*.repository.js` | SQL parameterized qua `config/db.js`, trả dòng DB thô | Ném `ApiError`, biết về HTTP |

Feature hiện có: `auth`, `dashboard`, `health`, `item`, `master` (categories, units, suppliers), `movement`, `recipe` (stage 2, #68). Mỗi feature có một file ở mỗi tầng, cùng tên gốc, ví dụ `item.routes.js` → `item.controller.js` → `item.service.js` → `item.repository.js`.

Express 5 tự chuyển lỗi của hàm `async` xuống `errorHandler`, nên controller không cần `try/catch`.

## 3. Vòng đời một request

Ví dụ `POST /api/v1/movements` (xuất 10 hộp sữa đặc):

```mermaid
flowchart TD
    A[Client: React / curl] -->|HTTP JSON| B[app.js<br/>cors, express.json]
    B --> C[routes/index.js<br/>/api/v1/movements]
    C --> D[movement.routes.js<br/>optionalAuth → validate body bằng Joi]
    D -->|400 VALIDATION_ERROR| Z[errorHandler.js]
    D --> E[movement.controller.js]
    E --> F[movement.service.js<br/>withTransaction]
    F --> G[movement.repository.js<br/>SELECT ... FOR UPDATE]
    G --> H[(PostgreSQL 16)]
    F -->|đủ tồn kho| I[repository: UPDATE stock + INSERT movement]
    I --> H
    F -->|400 INSUFFICIENT_STOCK → ROLLBACK| Z
    F --> J[COMMIT → item, stockStatus, alertTriggered]
    J --> E
    E -->|201 success: true| A
    Z -->|success: false, error| A
```

1. **Nhận:** `app.js` parse JSON, chuyển mọi path `/api/v1/*` vào `routes/index.js`.
2. **Validate:** `validate({ body: createMovementBodySchema })` chạy Joi. Sai thì ném `ApiError(400, "VALIDATION_ERROR")`, request dừng ở đây.
3. **Nghiệp vụ:** service mở transaction, khoá dòng item (`FOR UPDATE`) để hai request đồng thời không làm âm kho, tính `quantityDelta`, giá vốn bình quân gia quyền khi nhập.
4. **Ghi DB:** repository `UPDATE inventory_items` và `INSERT stock_movements` trên cùng `client`, rồi `COMMIT`. Lỗi bất kỳ → `ROLLBACK`.
5. **Trả về:** controller gửi `201` với `movement`, `item`, `stockStatus`, `alertTriggered`.

## 4. BE → DB: kết nối và truy vấn

- **Driver:** `pg` (node-postgres), không dùng ORM. Lý do: schema chỉ 6 bảng, cần kiểm soát chính xác transaction + `FOR UPDATE`, và cả nhóm đọc được SQL thuần.
- **Kết nối:** `config/db.js` tạo một `Pool` từ `DATABASE_URL`. Truy vấn thường dùng `query(text, params)`; transaction lấy một `client` riêng qua `withTransaction`.
- **An toàn:** mọi giá trị đi qua tham số `$1, $2...`. Tên cột động (sort, cột được sửa trong `PUT`) chỉ lấy từ whitelist trong repository.
- **Toàn vẹn dữ liệu ở DB:** `CHECK (stock_after = stock_before + quantity_delta)`, tồn kho không âm, FK `ON DELETE RESTRICT`, soft delete (`deleted_at`), unique SKU một phần (`WHERE deleted_at IS NULL`). Xem `server/database/migrations/001_init_core_schema.sql`.

## 5. FE → BE

- Frontend gọi API qua `client/src/api/` (base URL `/api/v1`), gửi `Authorization: Bearer <token>` sau khi đăng nhập.
- `VITE_USE_MOCK=true` dùng dữ liệu giả trong `client/src/api/mock/`; `false` gọi backend thật.
- Mọi response có cùng envelope, nên FE xử lý lỗi một chỗ (`error.code`, `error.message`).

## 6. Vì sao chọn cấu trúc này

| Quyết định | Lý do |
| --- | --- |
| Chia thư mục theo tầng (`routes/`, `controllers/`, `services/`, `repositories/`, `validations/`) | Là layout phổ biến nhất của Express API (vd `hagopj13/node-express-boilerplate`), người mới vào nhìn là biết request đi qua đâu. Express không bắt buộc cấu trúc nào (FAQ: *"Express makes no assumptions in terms of structure"*), nên nhóm chọn kiểu quen thuộc nhất. Trước đó (#54) nhóm chia theo feature (`modules/<feature>/`); chuyển sang theo tầng ở #66 sau góp ý mid-project review. |
| Tên file `<feature>.<tầng>.js` giống nhau ở mọi tầng | Vẫn tìm nhanh mọi file của một feature (search `item.`), giữ được ưu điểm của kiểu chia theo feature. |
| Tách repository khỏi service | Một chỗ duy nhất có SQL, dễ review truy vấn và trả lời "BE gọi DB ở đâu". Service đọc như quy tắc nghiệp vụ thuần. |
| Một file `routes/index.js` | Nhìn một file là thấy toàn bộ API; thêm module mới chỉ thêm một dòng. |
| `withTransaction` dùng chung | Không lặp `BEGIN/COMMIT/ROLLBACK/release`, không quên `release()` gây cạn pool. |
| Joi ở tầng router | Dữ liệu sai bị chặn trước khi vào nghiệp vụ; service nhận dữ liệu đã chuẩn hoá. |
| Stock status tính, không lưu | Tránh lệch giữa cột status và `current_stock`. |

## 7. Thêm một feature mới

Lấy `dashboard` làm mẫu:

1. Tạo `repositories/<feature>.repository.js` (SQL), `services/<feature>.service.js` (map + quy tắc), `controllers/<feature>.controller.js`, `routes/<feature>.routes.js`, và `validations/<feature>.validation.js` nếu có params/query/body.
2. Mount trong `routes/index.js`, ví dụ `apiRouter.use("/dashboard", dashboardRouter);`
3. Unit test mock `config/db.js`; integration test dùng `tests/helpers/testDatabase.js` để chạy trên DB `freshbrew_test_*` riêng.
