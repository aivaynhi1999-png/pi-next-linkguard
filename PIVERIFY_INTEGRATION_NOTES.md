# Ghi chú hướng tích hợp PiVerify cho huy hiệu "Người bán đã xác minh"

Cập nhật 14/12/2026 (UTC+7). Trạng thái trong code: `badge.piVerify = "not_integrated"` — **chưa tích hợp**, không gọi API nào.

## Điều đã kiểm chứng (có nguồn)
- PiVerify là hệ thống xác minh danh tính Pi xây cho người dùng của mình, nay mở cho doanh nghiệp bên ngoài, **tính phí bằng PI**; gồm kiểm tra giấy tờ khi đăng ký và kiểm tra liveness/khuôn mặt lặp lại sau khi mở tài khoản. Pi **chưa công bố giá mỗi lần kiểm tra**. Bên dùng tự chịu trách nhiệm lưu trữ dữ liệu và quyết định tài khoản. Nguồn: BigGo Finance 11/12/2026 https://finance.biggo.com/news/83453f17-e102-4e8d-a0a9-75e8970a1137 (dẫn công bố Pi2Day 28/06/2026). Đây là nguồn báo chí, không phải tài liệu kỹ thuật chính thức.
- Pi Platform API công khai (https://github.com/pi-apps/pi-platform-docs, `platform_API.md`) hiện chỉ có `/v2/me`, payments, ads — **không có endpoint PiVerify**. `UserDTO` trả `uid`, `username`, `credentials`; tài liệu này không có trường "đã KYC".

## Điều CHƯA biết (giả định cần kiểm chứng trước khi viết code)
| # | Giả định | Cách kiểm chứng |
|---|---|---|
| A1 | PiVerify có API/SDK cho app trong Pi Browser (không chỉ hợp đồng doanh nghiệp) | Đọc Developer Web Console / tài liệu chính thức khi Pi công bố |
| A2 | Có thể nhận kết quả dạng "đã xác minh: có/không" mà không phải lưu giấy tờ | Như trên; ưu tiên chỉ lưu kết quả để giảm dữ liệu cá nhân (đúng chính sách "Limit data collection") |
| A3 | Chi phí mỗi lần kiểm tra đủ thấp, trả bằng PI | Cần ví Mainnet → **đang vướng KYC của Li** |
| A4 | Pháp lý VN cho việc dùng kết quả xác minh danh tính của bên thứ ba (NĐ 13/2023 về dữ liệu cá nhân) | Rà pháp lý trước khi bật |

## Thiết kế đã chừa chỗ (không cần sửa kiến trúc)
- `sellerBadge()` trong `app/src/market-core.js` trả mảng `checks[]`; thêm 1 check `piverify_identity` (bắt buộc ở bậc huy hiệu cao hơn, ví dụ "Đã xác minh danh tính") mà không đổi 5 check hiện có.
- Đề xuất 2 bậc: **Bậc 1 "Đã xác minh (LinkGuard)"** = hiện tại; **Bậc 2 "Đã xác minh danh tính (PiVerify)"** = Bậc 1 + kết quả PiVerify hợp lệ, lưu `{verifiedAt, level}` chứ không lưu giấy tờ.
- Kết quả PiVerify phải lấy **phía máy chủ** bằng khóa server (giống `/v2/me`), không bao giờ tin dữ liệu client gửi lên.
