# Quyết định: Chợ Pi với hồ sơ Pi Next (hạn 05/01/2027 23:59 PST = 06/01/2027 14:59 UTC+7)

## Thể lệ đã kiểm chứng (14/12/2026)
- Nguồn: https://minepi.com/pi-next/ và https://developers.minepi.com/hackathon/register
- Mỗi người/đội nộp **tối đa 3 app**; loại được nộp: **"Mainnet Pi apps and SoloHost apps"**.
- Tiêu chí Judges' Pick: phù hợp Mainnet Listing Guidelines; utility cho Pi & cộng đồng; hoàn thiện kỹ thuật & sáng tạo; UI/UX; **tiện ích dài hạn trên Pi Mainnet**; độc đáo. Community Engagement Awards: người dùng thật, giữ chân, sức kéo cộng đồng.
- Mainnet Listing Requirements: nhà phát triển phải hoàn tất KYC trước khi nộp niêm yết (https://pi-apps.github.io/community-developer-guide/docs/gettingStarted/mainnetListingRequirements/). Ví Mainnet cần KYC; ví Testnet ai cũng tạo được (devPortal guide, theo ghi chép của Quản gia 14/12).

## 3 phương án
| PA | Mô tả | Ưu | Nhược / rủi ro |
|---|---|---|---|
| 1 | Nộp Chợ Pi thành app riêng (suất thứ 2/3) | Thêm 1 vé dự thi | Chợ Pi chỉ Testnet → **không đạt điều kiện "Mainnet Pi app"**; tốn công làm hồ sơ riêng; KYC vẫn chặn |
| **2 (CHỌN)** | **Gộp vào hồ sơ LinkGuard**: "LinkGuard + Kiểm tra người bán / Chợ Pi (Testnet preview)" | Tăng 3 tiêu chí: utility (giải bài toán "mua bán có an toàn không"), độc đáo (huy hiệu người bán dựa trên chống lừa đảo), tiện ích dài hạn (đường lên Mainnet khi KYC xong). Cùng app, cùng Pi auth, không tốn suất | Giám khảo có thể coi phần thanh toán Testnet là chưa hoàn chỉnh → phải ghi rõ "preview", giữ lõi LinkGuard là sản phẩm chính |
| 3 | Không nhắc Chợ Pi | Hồ sơ gọn, không rủi ro | Bỏ lỡ điểm utility/độc đáo; LinkGuard đơn thuần dễ bị coi là công cụ nhỏ |

## Lý do chọn PA2
1. Chợ Pi không thể tự đủ điều kiện (Testnet-only, KYC treo) → PA1 gần như chắc chắn bị loại.
2. Huy hiệu người bán là ứng dụng trực tiếp của lõi LinkGuard → câu chuyện "check before you tap → check before you pay" liền mạch, tăng utility & retention (người bán quay lại quản lý tin, người mua kiểm tra người bán).
3. Chi phí 0: cùng repo, cùng service, cùng Pi app.

## Điều kiện kèm theo
- Chỉ đưa vào hồ sơ **sau khi** Li duyệt deploy và `/cho/` live 200.
- Mô tả: "Chợ Pi preview — Testnet only, Test-π has no monetary value, no currency conversion". Không đưa vào video nếu luồng thanh toán Testnet chưa chạy thật trong Pi Browser.
- **Rủi ro chặn chung (không thuộc Chợ Pi):** LinkGuard tự nó vẫn cần KYC nhà phát triển + ví nhận Mainnet để đủ điều kiện Pi Next. Nếu KYC chưa xong trước 06/01/2027, mọi phương án đều không nộp được.

Đoạn mô tả bổ sung (EN, dán vào long description của LinkGuard):
> **New: Seller check & Chợ Pi preview (Testnet).** Vietnamese sellers list goods and services priced in Test-π. Every seller profile is scanned by LinkGuard: look-alike/phishing links, passphrase bait and community-reported domains block the "Verified seller" badge, and a new community report revokes it automatically. Checkout uses the standard Pi SDK U2A flow with server-side approval/completion and is hard-locked to Pi Testnet. No currency conversion, no peer-to-peer Pi deals, no external links.
