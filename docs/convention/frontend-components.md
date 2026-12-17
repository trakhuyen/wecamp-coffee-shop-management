# Khung giao diện & Component dùng chung (Frontend)

Tài liệu cho issue #9. Mục tiêu: các bạn Frontend (#6, #7, #8, #12, #14) dùng chung một khung trang và một bộ component, không tự viết lại nút, modal, badge, toast.

Wireframe Figma: [FreshBrew – UI Wireframes (v0.1)](https://www.figma.com/design/iuFeXhLjkg10Tw4EhrsQva/FreshBrew-%E2%80%93-UI-Wireframes--v0.1-?node-id=1-3)

| Trang Figma | Nội dung |
| --- | --- |
| `1. Design System` | Màu, chữ, nút, badge, ô nhập (nguồn của token trong `client/src/index.css`) |
| `2. Screens` | 01 Dashboard · 02 Ingredients list (+ 02b lọc "Needs restock") · 03 Ingredient detail + history · 04 Stock in / out (+ 04b prefilled từ alert) · 05 Usage history + search · 06 Add / Edit modal · 07 Suppliers · 08 Login (bonus) · Dashboard empty & edge states |
| `3. Mobile` | Bố cục màn hình nhỏ |

## 1. Thêm một trang mới

1. Tạo file `client/src/pages/<TenTrang>.jsx`.
2. Thêm 1 dòng `<Route>` trong `client/src/App.jsx`.
3. Nếu trang cần có trên sidebar: thêm 1 phần tử vào mảng `NAV` trong `client/src/components/Layout.jsx`.

Trang `/suppliers` đã có sẵn file `pages/Suppliers.jsx` (placeholder) và route. **#6 chỉ cần sửa `Suppliers.jsx`**, không cần đụng `App.jsx` hay `Layout.jsx`.

Khung một trang chuẩn:

```jsx
import PageHeader, { PageBody } from '../components/PageHeader';
import { Card } from '../components/States';

export default function Suppliers() {
  return (
    <>
      <PageHeader title="Suppliers" subtitle="Who you buy ingredients from" />
      <PageBody>
        <Card className="overflow-hidden">{/* nội dung */}</Card>
      </PageBody>
    </>
  );
}
```

## 2. Danh sách component (`client/src/components/`)

| Component | Import | Dùng khi | Props chính |
| --- | --- | --- | --- |
| `Layout` | `./components/Layout` | Đã gắn sẵn trong `App.jsx` (sidebar + `<Outlet />`) | — |
| `PageHeader`, `PageBody` | `./components/PageHeader` | Tiêu đề trang (kèm ô tìm kiếm + chuông cảnh báo) và phần thân trang | `title`, `subtitle`, `breadcrumb` |
| `Card` | `./components/States` | Khung trắng bo góc cho mọi panel | `className`, `as` |
| `Spinner`, `EmptyState`, `ErrorState` | `./components/States` | Trạng thái loading / rỗng / lỗi | `EmptyState`: `icon`, `title`, `hint`, `action`; `ErrorState`: `error`, `onRetry` |
| `Button` | `./components/Button` | Mọi nút bấm | `variant` (`primary`, `secondary`, `ghost`, `link`, `danger`, `light`), `size` (`sm`, `md`), `icon`, `loading` |
| `Modal` | `./components/Modal` | Hộp thoại có form (Esc để đóng, tự focus ô đầu tiên) | `open`, `title`, `subtitle`, `onClose`, `footer`, `size` (`sm`, `md`, `lg`) |
| `ConfirmDialog` | `./components/ConfirmDialog` | Xác nhận xoá (item, supplier...) | `open`, `title`, `message`, `confirmLabel`, `loading`, `onConfirm`, `onCancel` |
| `FormField`, `inputClass`, `selectClass` | `./components/FormField` | Ô nhập có label + lỗi inline | `id`, `label`, `required`, `error`, `hint` |
| `StatusBadge`, `MovementBadge` | `./components/StatusBadge` | Badge `OK / LOW / OUT` và `IN / OUT / ADJUST` | `status` / `type` |
| `Pagination`, `rangeText` | `./components/Pagination` | Phân trang phía server (đọc `meta` từ API) | `summary`, `page`, `pages`, `onPage` |
| `useToast` | `./components/Toast` | Thông báo thành công / lỗi | `toast.success(msg)`, `toast.error(msg)` |
| `Icon` | `./components/Icon` | Icon nét mảnh | `name`, `size` |

Icon có sẵn: `dashboard`, `box`, `swap`, `history`, `truck`, `search`, `bell`, `alert`, `cup`, `pencil`, `archive`, `trash`, `plus`, `arrowUp`, `arrowDown`, `adjust`, `calendar`, `chevronDown`, `chevronLeft`, `close`, `user`, `check`, `sort`.

## 3. Gọi API

- Trang **không gọi `fetch` trực tiếp**. Dùng các hàm trong `client/src/api/` (`items.js`, `movements.js`, `masterData.js`, `dashboard.js`); thêm hàm mới vào đúng file đó (ví dụ `api/suppliers.js` cho #6).
- `api/client.js` tự bóc envelope `{ success, data, meta }` và ném `ApiError` (`message`, `status`, `code`) khi lỗi.
- `VITE_USE_MOCK=true` (mặc định) dùng dữ liệu giả trong `api/mock/db.js`; đặt `false` trong `client/.env` để gọi API thật tại `VITE_API_URL`.
- Hook có sẵn: `useAsync(loader, deps)` trả `{ data, loading, error, reload }`; `useDebounce(value, ms)` cho ô tìm kiếm.
- Sau khi thay đổi tồn kho, gọi `notifyStockChanged()` (từ `PageHeader`) để Dashboard và chuông cảnh báo tự cập nhật.

## 4. Màu & quy ước giao diện

- Màu khai báo một chỗ trong `client/src/index.css` (`@theme`): `brand-*` (đỏ rượu), `cream-*` (nền), `ink-*` (chữ), `ok-*`, `low-*`, `out-*`, `info-*` (badge). Dùng class Tailwind theo tên này (`bg-brand-700`, `text-ink-500`...), **không** viết mã màu hex trong component.
- Trạng thái tồn kho luôn hiển thị bằng `StatusBadge`; nhãn và cách tính nằm trong `client/src/utils/stock.js` (khớp `server/src/utils/stockStatus.js`).
- Mỗi danh sách cần đủ 3 trạng thái: loading (`Spinner`), rỗng (`EmptyState`), lỗi (`ErrorState` có nút thử lại).
- Màn hình demo mục tiêu: laptop 1280px trở lên.
