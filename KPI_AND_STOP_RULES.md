# KPI & ngưỡng dừng — Chợ Pi (Testnet)

Mốc D0 = ngày `/cho/` live 200 sau khi Li duyệt deploy. Số liệu đo bằng `GET /api/market/stats` + log Render (không thu thập thêm dữ liệu cá nhân).
Doanh thu trực tiếp kỳ vọng giai đoạn Testnet: **$0** (Test-π không có giá trị). Giá trị kinh tế gián tiếp: tăng sức cạnh tranh hồ sơ LinkGuard (Pi Next, giải 10.000–25.000 USDT Judges' Pick; xác suất thắng thấp, ước 2–3% theo ghi chú Quản gia) và đủ điều kiện App Growth khi Pi mở.

## KPI ngày 14 (D+14)
| Chỉ số | Mục tiêu |
|---|---|
| Hồ sơ người bán thật (không tính MẪU) | ≥ 10 |
| Trong đó đạt huy hiệu xác minh | ≥ 5 |
| Tin đăng thật | ≥ 20 |
| Đơn Testnet hoàn tất (`ordersCompleted`) | ≥ 15 |
| Tỷ lệ hoàn tất/duyệt (`ordersCompleted/ordersApproved`) | ≥ 90% |
| Thanh toán Mainnet được duyệt | **0** (tuyệt đối) |
| Tin vi phạm chuỗi cấm lọt lên live | 0 |
| Chi phí | $0 |

## KPI ngày 30 (D+30)
| Chỉ số | Mục tiêu |
|---|---|
| Người bán thật | ≥ 30 (≥ 15 có huy hiệu) |
| Tin đăng thật | ≥ 60 |
| Đơn Testnet hoàn tất | ≥ 50 |
| Người bán quay lại đăng tin tuần thứ 2 | ≥ 30% |
| Hồ sơ Pi Next đã có mục Chợ Pi preview (nếu KYC cho phép nộp) | Có |

## Ngưỡng dừng (tự áp dụng, báo Quản gia)
1. **Bất kỳ** thanh toán Mainnet nào được approve → rollback ngay trên Render, điều tra, báo Quản gia priority true.
2. Phát hiện nội dung quy đổi tiền/P2P/sàn lọt lên live → ẩn tin, vá bộ lọc trong 24h; tái diễn lần 2 → tắt đăng tin công khai.
3. D+14 < 3 người bán thật → ngừng phát triển tính năng mới, giữ Chợ Pi chỉ là "kiểm tra người bán" trong LinkGuard.
4. D+30 < 10 người bán thật **hoặc** < 10 đơn hoàn tất → dừng đầu tư thời gian, gộp hẳn thành tính năng huy hiệu của LinkGuard.
5. Phát sinh bất kỳ chi phí nào (Render trả phí, DB trả phí) chưa được Li duyệt → dừng.
6. Đến 06/01/2027 KYC của Li vẫn treo → đóng băng ở Testnet, không nhận Pi thật.
