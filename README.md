# Portfolio 3D

Portfolio dạng timeline cuộn dọc: 9 năm kinh nghiệm và các dự án cá nhân năm 2026, mỗi mốc là một "trạm" 3D dựng bằng Three.js. Nội dung là HTML tĩnh sinh lúc build, cảnh 3D chỉ tô điểm và tải sau khi trang đã hiển thị.

## Chạy trên máy

Node.js 22.18+ hoặc 24.

```sh
npm ci
npm run dev      # server phát triển
npm run format   # định dạng code bằng Prettier
npm run check    # kiểm tra định dạng, type check, build và unit test
npm run preview  # xem bản build
```

## Sửa nội dung

Toàn bộ nội dung nằm trong [`content/timeline.json`](content/timeline.json): HTML và cảnh 3D cùng đọc từ file này. Build sẽ dừng nếu dữ liệu sai: thiếu `ai.split` cho dự án có AI cùng viết, ngày sai định dạng, trạm không theo thứ tự thời gian, link không phải https, hoặc có email hay số điện thoại.

Mức dùng AI (`ai.level`) có 3 giá trị:

| Giá trị   | Nhãn               | Khi nào dùng                                                                                                    |
| --------- | ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `none`    | No AI              | Không dùng AI                                                                                                   |
| `assist`  | AI suggestions     | Autocomplete, hỏi đáp                                                                                           |
| `cowrite` | Co-written with AI | Agent lên kế hoạch hoặc sinh code; bạn định hướng, review và merge. Bắt buộc có `ai.split` (Me / AI / Check it) |

`demo` (tuỳ chọn) thêm nút Play vào thẻ của trạm. Hiện có `firegroup-game`: game 2D về ba app Shopify ở Firegroup.

`visual` chọn cảnh 3D cho trạm: `org-tree`, `stream`, `gauge`, `handheld`, `stairs`, `triangle`. Hai trạm cùng `org-tree` được nối bằng một đường cong nét đứt.

## Cấu trúc

| Đường dẫn        | Vai trò                                                               |
| ---------------- | --------------------------------------------------------------------- |
| `vite.config.ts` | Plugin chèn HTML từ timeline vào `index.html` và kiểm tra dữ liệu     |
| `src/content/`   | Kiểu dữ liệu, kiểm tra, render HTML                                   |
| `src/main.ts`    | Bật lớp 3D khi có WebGL 2, sau sự kiện `load` và lúc trình duyệt rảnh |
| `src/scroll.ts`  | Chuyển vị trí cuộn thành tiến độ 0–1 trên ray, không chặn cuộn gốc    |
| `src/scene/`     | Renderer, góc làm việc mở đầu, ray camera, cảnh từng trạm, chất lượng |
| `src/sims/`      | Mô phỏng 2D các app Firegroup, chunk lazy                             |
| `tests/`         | Unit test chạy bằng `node --test`                                     |

## Hiệu năng và truy cập

- Three.js là chunk riêng (~140 KB gzip), không preload, tải sau LCP. CI chặn JS entry vượt 10 KiB và tổng JS vượt 160 KiB gzip.
- Hai cấu hình chất lượng: `full` (pixel ratio ≤ 2, khử răng cưa, 600 hạt) và `low` (pixel ratio 1, 160 hạt). Màn hình hẹp, máy ≤ 4 nhân hoặc bật tiết kiệm dữ liệu bắt đầu ở `low`. Nếu p95 thời gian khung vượt 20 ms trên 120 khung, trang tự hạ xuống `low`.
- Dừng render khi tab bị ẩn; mất WebGL context thì chuyển về nền tĩnh. Rời trang thì giải phóng geometry, material và renderer.
- `prefers-reduced-motion`: camera không bay mà chuyển giữa các trạm bằng fade, cảnh đứng yên.
- Tắt JavaScript hoặc không có WebGL 2 vẫn đọc được toàn bộ nội dung. Canvas có `aria-hidden`, có skip link và mục lục.

## Góc làm việc mở đầu

`src/scene/room.ts` dựng một căn phòng isometric dạng cutaway (hai tường, không trần) bằng khối cơ bản, không tải model. Màn hình trên bàn là một desktop (`desktop.ts`) có icon cho từng mục trong `timeline.json`: bấm màn hình để phóng to, bấm icon để tới mục đó, bấm ra ngoài hoặc Esc để lùi lại. Khi camera tới gần, desktop mờ dần sang cảnh timeline trực tiếp qua render target. Khi cuộn, camera bay vào màn hình cho tới khi màn hình phủ kín viewport, rồi `stage.ts` chuyển sang vẽ timeline. Nét vẽ trên bảng viết (`whiteboard.ts`) được vẽ bằng canvas 2D. Chú chó con (`puppy.ts`) đuổi bóng giữa kệ sách và tấm thảm; chuyển động là hàm thuần theo thời gian nên lặp đều và test được. Với reduced motion, cảnh chỉ chuyển mờ, không bay.

## Game Firegroup

Trạm Firegroup có nút **Play** mở một game 2D top-down toàn màn hình (chỉ tải khi bấm, ~11 KB JS gzip, dùng chung chunk three). Người chơi đi trên bản đồ có 3 khu, mỗi khu là một app trong CV:

| Khu        | Cách chơi                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Swift      | Chạm vào lỗi trên trang store (ảnh nặng, JS chặn, layout shift) để sửa; điểm PageSpeed phải vượt 80   |
| OneMobile  | Nhặt block từ băng chuyền Team A / Team B, ráp màn hình app đúng thứ tự; sai thứ tự là merge conflict |
| OneLoyalty | Nhặt điểm, đổi voucher, giao cho khách có dấu sao; CSS của theme bay qua, nhặt khiên Shadow DOM       |

Qua mỗi khu sẽ mở thẻ thành tích lấy từ CV. Điều khiển: phím mũi tên/WASD, trên màn hình cảm ứng thì kéo để di chuyển, Esc để thoát. Tiến độ lưu trong `localStorage`.

Kiến trúc: mỗi khu (`src/game/scenes/`) là logic thuần chỉ mô tả "vẽ gì" (`Drawable`) và HUD; `engine/view2d.ts` vẽ bằng Three.js camera orthographic. Lên 3D chỉ cần nghiêng camera và thay mesh theo loại drawable. Test cho một bot chơi thử từng khu với nhiều seed để chắc màn nào cũng thắng được trong thời gian. Store, sản phẩm, số liệu đều giả, không dùng branding của Shopify hay Firegroup.

Ghi số đo thật vào [docs/benchmark.md](docs/benchmark.md).

## Triển khai

GitHub Pages qua GitHub Actions ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)): mỗi lần push lên `main`, job `check` chạy kiểm tra định dạng (Prettier), type check, build, test và kiểm tra ngân sách bundle; chỉ khi pass thì job `deploy` mới đưa `dist/` lên Pages. Commit chỉ sửa `*.md` hoặc `docs/` vẫn kiểm tra định dạng nhưng không build lại. Bật một lần trong **Settings → Pages → Build and deployment → Source: GitHub Actions**. Địa chỉ: <https://vuongnq.github.io/Portfolio-3d/>.

Vite dùng `base: './'` (URL tương đối), nên cùng một bản build chạy được ở subpath `/Portfolio-3d/`, ở domain riêng, hay trên Cloudflare Pages.
