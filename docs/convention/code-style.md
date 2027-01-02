# Quy ước viết code (Code Style)

Dự án FreshBrew sử dụng **JavaScript (ES Modules)** cho cả Backend (`Node.js + Express 5 + pg + Joi`) và Frontend (`ReactJS + Tailwind CSS`). File này quy định các nguyên tắc đặt tên, tổ chức lớp và import thống nhất cho cả nhóm 7 thành viên.

## 1. Đặt tên file & Tổ chức thư mục

- **Backend theo tầng (`server/src/<tầng>/`):**
  - Mỗi tầng một thư mục: `routes/`, `controllers/`, `services/`, `repositories/`, `validations/`. File đặt tên `<feature>.<tầng>.js`, cùng tên gốc ở mọi tầng:
    - `routes/item.routes.js`, `controllers/item.controller.js`, `services/item.service.js`, `repositories/item.repository.js`, `validations/item.validation.js`
    - `movement.routes.js`, `movement.controller.js`, `movement.service.js`, `movement.repository.js`
    - `master.routes.js`, `master.controller.js`, `master.service.js`, `master.repository.js`
  - Router của mỗi feature được mount tại **một chỗ duy nhất**: `server/src/routes/index.js` (dưới `/api/v1`).
- **Backend Shared (`server/src/config/`, `middlewares/`, `utils/`):**
  - Dùng `camelCase.js`: `db.js`, `env.js`, `transaction.js`, `errorHandler.js`, `validate.js`, `apiError.js`, `stockStatus.js`.
  - Biến môi trường chỉ đọc qua `config/env.js`, không gọi `process.env` rải rác. Biến bắt buộc (`DATABASE_URL`, `JWT_SECRET`) được `assertRequiredEnv()` kiểm tra khi `server.js` khởi động: thiếu là dừng ngay với thông báo rõ ràng.
  - **Không** tạo lại thư mục theo feature (`src/modules/<feature>/`) hay `src/models/`; truy cập DB đặt trong `repositories/`.
- **Database (`server/database/`):**
  - Migrations & Seeds đặt số thứ tự tăng dần bằng `snake_case.sql`: `001_init_core_schema.sql`, `001_dev_seed.sql`.
- **Frontend (`client/src/`):**
  - React Pages & Components viết `PascalCase.jsx`: `Dashboard.jsx`, `Inventory.jsx`, `History.jsx`.
  - File gọi API và hàm tiện ích viết `camelCase.js` trong `client/src/api/` và `client/src/utils/`.

## 2. Quy ước đặt tên: PostgreSQL vs JavaScript / JSON

| Tầng | Chuẩn đặt tên | Ví dụ |
| --- | --- | --- |
| **PostgreSQL** (bảng, cột, index, constraint) | `snake_case` | `inventory_items`, `default_supplier_id`, `current_stock`, `unit_cost_at_time` |
| **JavaScript** (biến, hàm, tham số) | `camelCase` | `defaultSupplierId`, `currentStock`, `computeStockStatus()` |
| **REST API JSON** (request body, query, response) | `camelCase` | `{ "currentStock": 10, "reorderLevel": 3, "stockStatus": "OK", "alertTriggered": false }` |
| **Hằng số nghiệp vụ** | `UPPER_SNAKE_CASE` | `MOVEMENT_TYPES`, `MOVEMENT_REASONS`, `STOCK_STATUSES` |
| **Class** (như custom error) | `PascalCase` | `ApiError` |

- Việc chuyển đổi dòng dữ liệu DB (`snake_case`) sang object trả về (`camelCase`) phải thực hiện gọn bằng hàm mapper tại tầng `*.service.js` trước khi trả lên `controller`.
- Cấu hình bắt buộc trong `server/src/config/db.js` để cột `NUMERIC` trả về kiểu `number` của JS thay vì `string`:
  ```js
  import pg from 'pg';
  pg.types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));
  ```

## 3. Hằng số cố định (Domain Constants)

Các tập giá trị nghiệp vụ cố định phải khai báo một chỗ bằng `Object.freeze(...)` (ví dụ trong `server/src/utils/` hoặc đầu module tương ứng), tránh rải chuỗi rời (`magic strings`) khắp nơi:

```js
export const MOVEMENT_TYPES = Object.freeze({
  IN: 'IN',
  OUT: 'OUT',
  ADJUST: 'ADJUST',
});

export const STOCK_STATUSES = Object.freeze({
  OK: 'OK',
  LOW: 'LOW',
  OUT: 'OUT',
});
```

## 4. Đặt tên Validation Schema (Joi)

| Vai trò | Mẫu tên biến | Ví dụ |
| --- | --- | --- |
| Request Body | `<action><Resource>BodySchema` | `createItemBodySchema`, `updateItemBodySchema`, `createMovementBodySchema` |
| Query Params | `list<Resources>QuerySchema` | `listItemsQuerySchema`, `listMovementsQuerySchema` |
| URL Params | `<name>ParamsSchema` | `idParamsSchema` (kiểm tra UUID hợp lệ) |

## 5. Trách nhiệm 4 lớp Backend (`routes` -> `controller` -> `service` -> `repository`)

Chi tiết và sơ đồ: [`docs/architecture/backend-architecture.md`](../architecture/backend-architecture.md).

1. **`*.routes.js`**: Khai báo HTTP method, đường dẫn và gắn middleware `validate(...)`. Không chứa logic xử lý.
2. **`*.controller.js`**: Lấy dữ liệu từ `req.params`, `req.query`, `req.body`, gọi hàm của `service`, trả về HTTP status (`200`, `201`) kèm JSON envelope chuẩn `{ success: true, data, meta }`. Express 5 tự chuyển lỗi `async` xuống `errorHandler` nên không cần bọc `try/catch` lặp lại ở mọi controller.
3. **`*.service.js`**:
   - Chứa logic nghiệp vụ, kiểm tra ràng buộc, map dòng DB (`snake_case`) sang object API (`camelCase`). **Không viết SQL** ở đây.
   - Mọi thao tác làm thay đổi tồn kho (`POST /movements`, hoặc `POST /items` khi `initialStock > 0`) bắt buộc bọc trong `withTransaction(async (client) => ...)` (`config/transaction.js` lo `BEGIN`, `COMMIT`, `ROLLBACK`, `release`).
   - Khi vi phạm nghiệp vụ hoặc không tìm thấy bản ghi, `throw new ApiError(statusCode, code, message)`.
4. **`*.repository.js`**:
   - Nơi duy nhất chứa SQL, luôn parameterized (`$1, $2, ...` — tuyệt đối không nối chuỗi giá trị vào SQL; tên cột động chỉ lấy từ whitelist).
   - Trả về dòng DB thô (hoặc `undefined` khi không thấy), không ném `ApiError`.
   - Hàm chỉ chạy trong transaction nhận `client` bắt buộc làm tham số **đầu tiên** (`insertItem(client, item)`, `lockItemForUpdate(client, itemId)`). Hàm dùng được cả trong lẫn ngoài transaction nhận `db` tuỳ chọn làm tham số **cuối**, mặc định là pool (`findItemById(id, db)`, `findActiveUserId(id, db)`). Khi cập nhật tồn kho, khoá dòng bằng `SELECT ... FOR UPDATE` (`lockItemForUpdate`).

## 6. Quy tắc Import (ES Modules)

- Cả `server/package.json` và `client/package.json` đều khai báo `"type": "module"`:
  - Luôn dùng `import` / `export`, **cấm** dùng `require()` hoặc `module.exports`.
  - Trong Backend Node.js ESM, mọi đường dẫn import tương đối **bắt buộc ghi đầy đủ đuôi `.js`**:
    ```js
    // Đúng
    import * as itemService from './item.service.js';
    import { ApiError } from '../../utils/apiError.js';

    // Sai (sẽ lỗi ERR_MODULE_NOT_FOUND khi chạy Node.js)
    import * as itemService from './item.service';
    ```

## 7. Comment

Chỉ viết comment ngắn gọn (tiếng Anh hoặc tiếng Việt rõ nghĩa) ở những chỗ giải thích **tại sao (why)** chứ không lặp lại code làm gì, ví dụ: lý do dùng `FOR UPDATE` chống âm kho đồng thời, cách xử lý WAC khi tồn đầu bằng `0`, hay chính sách Soft Delete để bảo toàn khóa ngoại `stock_movements`.
