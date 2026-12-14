# Chợ Pi Sandbox (Testnet) — Sandbox thử luồng Pi SDK. Không giao dịch hàng hóa/dịch vụ thật

> **Sandbox thử luồng Pi SDK. Không giao dịch hàng hóa/dịch vụ thật.** Tin chỉ để thử nghiệm, không giao hàng/dịch vụ thật, Test-π không có giá trị. Điều khoản sandbox: /cho/terms.

Cập nhật: 14/12/2026 (UTC+7). Nhánh git cục bộ `cho-pi` (worktree của `/workspace/pi-next-linkguard-repo`), **chưa push, chưa deploy** — chờ Li duyệt.

Bản demo sandbox cho nhà phát triển: thử **luồng thanh toán Pi SDK 2.0 (U2A)** trên Testnet trong Pi Browser, dùng Test-π (không có giá trị). Huy hiệu **"Hồ sơ thử đã xác minh"** dựa trên lớp chống lừa đảo LinkGuard.

## Stack
Giống hệt LinkGuard để deploy chung 1 service Render free ($0): Node ≥18, **0 dependency**, `node:http`, lưu JSON file (ghi nguyên tử), frontend HTML/JS thuần, CSP chặt (`script-src 'self' https://sdk.minepi.com`). Đường dẫn: `/cho/` (giao diện), `/api/market/*` (API).

## Tính năng đã xong
| Hạng mục | Trạng thái |
|---|---|
| Danh mục 6 nhóm + tìm kiếm + lọc, thẻ tin, giá "x Test-π" | ✔ |
| Trang chi tiết (`#/item/:id`), trang người bán (`#/seller/:id`) với bảng kiểm huy hiệu | ✔ |
| Đăng tin thử (`#/sell`): hồ sơ thử + đăng tin thử (bắt buộc tick "Tôi hiểu đây là tin thử, không giao dịch thật", kiểm cả phía trình duyệt và máy chủ), cần đăng nhập Pi (xác thực server qua `/v2/me`), giới hạn 10 tin/người/ngày | ✔ |
| Dữ liệu mẫu: 4 hồ sơ thử + 8 tin thử, tiêu đề dạng "MẪU – Tin thử #n", gắn nhãn **MẪU** ở mọi nơi (1 hồ sơ "mẫu lừa đảo" để minh họa huy hiệu bị từ chối) | ✔ |
| Huy hiệu xác minh: 5 kiểm tra bắt buộc (Pi auth · link sạch theo LinkGuard · liên hệ không có dấu hiệu lừa đảo/đòi passphrase · không nằm trong danh sách tên miền cộng đồng báo cáo · tuân thủ) + 1 tùy chọn (đơn Testnet đã hoàn tất). Tính lại mỗi lần đọc → **tự thu hồi** khi cộng đồng báo cáo đủ ngưỡng | ✔ |
| Thanh toán Testnet chuẩn Pi SDK: `Pi.init({version:"2.0", sandbox})` → `Pi.authenticate(['username','payments'], onIncompletePaymentFound)` → `Pi.createPayment` → `onReadyForServerApproval` → server `POST /v2/payments/{id}/approve` → `onReadyForServerCompletion` → server `POST /v2/payments/{id}/complete` (txid) | ✔ |
| **Khóa cứng Testnet**: server luôn đọc lại PaymentDTO từ Pi và chỉ duyệt/hoàn tất khi `network === "Pi Testnet"` (hằng số, không có biến môi trường nào đổi được). Mainnet ("Pi Network") → 409 trước mọi lệnh approve/complete, kể cả đường `/api/payments/incomplete` cũ của LinkGuard | ✔ |
| Chống giả mạo thanh toán: đúng `metadata.kind`, đúng listing, đúng giá, đúng memo `Cho Pi Testnet #<id>`, chiều `user_to_app`, chặn người bán tự mua, complete chỉ cho đơn server này đã approve, idempotent | ✔ |
| Bộ lọc cấm (code + test): giá theo VND/USD/USDT, quy đổi Pi, mua bán Pi P2P/OTC/nạp-rút, tên sàn crypto/OKX…, thanh toán hộ hóa đơn điện nước; tin đăng không được chứa link | ✔ |
| Giao diện VI (mặc định) + EN, mobile-first 375px, chỉ `textContent` (chống XSS), link người bán chỉ hiển thị dạng chữ (không redirect ra ngoài) | ✔ |
| Khóa API riêng tùy chọn `CHO_PI_API_KEY` (cho app Pi đăng ký Testnet), fallback `PI_API_KEY` | ✔ |

**Chưa làm (cố ý):** chi trả cho người đăng tin (A2U) — cần seed ví app + rà pháp lý; giai đoạn Testnet tiền thử về ví app (escrow demo). Không có chat, giao hàng, đánh giá sao.

## Kiểm thử
`cd app && npm run lint && npm test` → **77/77 pass** (47 LinkGuard cũ + 30 mới), chạy 3 lần liên tiếp đều xanh:
- `tests/market-core.test.js` (6): khóa Testnet, chuỗi cấm, validate tin, luật huy hiệu, dữ liệu mẫu, giá/memo.
- `tests/market-server.test.js` (14): API approve/complete/incomplete với **mock Pi Platform API**, khóa Mainnet, giả mạo số tiền/memo, tự mua, thu hồi huy hiệu khi bị báo cáo, giới hạn ngày, không lộ khóa.
- `tests/market-dom.test.js` (6): **Chrome headless qua CDP, viewport 375×812 mobile**: danh mục, chi tiết, hồ sơ thử (huy hiệu trượt), đăng tin thử, **luồng thanh toán đầy đủ** (createPayment → approve → complete), kiểm tra không tràn ngang.
- `tests/compliance.test.js` (4): 0 chuỗi cấm trong UI, không innerHTML/window.open/link ngoài, khóa Testnet không đổi được bằng env, **quét 0 bí mật**.
Ảnh chụp 375px: `docs/screens/*.png`.

Chạy demo cục bộ không cần khóa thật: `cd app && npm run dev:mock` → http://127.0.0.1:3000/cho/ (mock Pi API; id bắt đầu `pay_main` giả lập Mainnet để thấy khóa).

## Deploy 1 bước (CHỈ chạy khi Li duyệt)
```
cd /workspace/digital-products/cho-pi && CONFIRM=LI_APPROVED ./deploy-cho-pi.sh
```
Script: kiểm tra nhánh sạch → lint + test → kiểm tra origin/main chưa đổi → `git push origin cho-pi:main` (Render `linkguard-pi` tự build từ main — *giả định, script tự kiểm chứng*) → chờ tối đa 10 phút tới khi `/cho/` = 200 và `/api/market/config` báo `Pi Testnet`. Rollback: Render → linkguard-pi → Rollback về bản trước (hoặc `git revert` rồi push).

## Biến môi trường
| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `PI_API_KEY` | đã có trên Render | dùng chung nếu app Pi hiện tại là Testnet |
| `CHO_PI_API_KEY` | tùy chọn | Server API key của app Pi đăng ký **Testnet** riêng cho Chợ Pi |
| `MARKET_FILE` | không | mặc định `app/data/market.json` |

## Hạn chế đã biết
1. Render free: ổ đĩa tạm → `market.json` mất khi redeploy/khởi động lại (dữ liệu mẫu vẫn còn vì nằm trong code).
2. Mạng của app Pi `6b1e5c0de18138bab346ecd0` (Testnet hay Mainnet) **chưa kiểm chứng được** từ máy chủ. Nếu là Mainnet, mọi thanh toán Chợ Pi sẽ bị khóa Testnet từ chối (an toàn, nhưng không mua thử được) → cần app Testnet riêng (xem báo cáo).
3. Pi Browser có chấp nhận URL app dạng có đường dẫn (`/cho/`) cho app thứ 2 hay không: **giả định cần kiểm chứng**; phương án dự phòng là service Render thứ 2 từ cùng nhánh.

## Persistent storage (Supabase) and anonymous KPI
- Env (server-side only, set in Render, never in the repo): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. Both set = Supabase via REST (plain fetch, no dependency); otherwise the local JSON file store is used (dev/tests). The startup log prints only `storage backend: supabase|file`.
- Schema: run `app/db/supabase_schema.sql` once in the Supabase SQL editor (idempotent; RLS on, no public policies).
- KPI: `GET /api/market/stats?days=7` returns daily `cho_view` (page views of /cho/) and `listing_new`, UTC days, aggregate only. No cookies, no IP/UA stored; bots, HEAD, health checks and DNT are skipped.
