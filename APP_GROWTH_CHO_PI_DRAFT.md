# App Growth Initiative — bản nháp bổ sung cho Chợ Pi (DRAFT, CHƯA NỘP)

Soạn 14/12/2026 (UTC+7) bởi Xưởng Sản Phẩm Số. Bổ sung cho bản nháp LinkGuard của Quản gia tại `/workspace/bot-backups/quan-gia/pi-applications/APP_GROWTH_APPLICATION_DRAFT.md` (mục 5.5 đã nhắc Chợ Pi). **Không nộp form nào.**

## 1. Thông tin chương trình đã kiểm chứng (kèm nguồn)
| Thông tin | Nguồn |
|---|---|
| App Growth Initiative: ngân sách marketing **tối đa 20 triệu Pi**, do Pi Foundation tài trợ, công bố ngày 1 Ecosystem Summit (17/11/2026) | https://minepi.com/blog/ecosystem-summit-begins/ |
| "eligible developers can qualify for access to a portion of this marketing budget based on the merits and performance of their applications" | như trên |
| Ví dụ: Pioneer đã KYC mời Pioneer đã KYC dùng app tham gia → cả hai có thể nhận Pi; "More details on exact eligibility requirements and reward amounts will be announced later." | như trên |
| Phân bổ có thể dựa trên chất lượng app, utility, mức tương tác người dùng thực tế | như trên |
| Recap: thưởng cho Pioneer đã KYC với hoạt động & giới thiệu hợp lệ; dev không phải tự chi thưởng | https://minepi.com/blog/ecosystem-summit-recap/ (24/11/2026) |
| Trang Pi Next: 20M Pi giúp "eligible applications attract and engage real users" | https://minepi.com/pi-next/ |
| Báo chí: chưa có danh sách tham gia, mức thưởng, lịch phân phối; không phải airdrop | https://icoannouncement.io/pi-network-app-growth-initiative-20m-pi-rewards (21/11/2026) |

**Chưa có (tính đến 14/12/2026):** form đăng ký, mục trong Developer Console, điều kiện cụ thể, mức thưởng, ngày. → Bản nháp này chỉ để sẵn.

## 2. Mô tả Chợ Pi (EN, để dán)
Chợ Pi Sandbox is a Vietnamese-language developer sandbox inside LinkGuard for trying the Pi SDK payment flow on Pi Testnet ("Sandbox thử luồng Pi SDK. Không giao dịch hàng hóa/dịch vụ thật"). Test listings are for testing only: nothing real is sold, delivered or provided, and Test-π has no value. Its core is trust: every test profile is checked by LinkGuard's anti-phishing engine (look-alike domains, unicode tricks, short links, passphrase bait) and against the community scam-domain list maintained by Pi-authenticated users. Only sellers that pass all checks get the "Verified test profile" badge, and the badge is revoked automatically when the community reports a profile domain. Checkout uses the standard Pi SDK user-to-app flow with server-side approval and completion. The current release runs on Pi Testnet only. It has no currency conversion, no peer-to-peer Pi deals, no fiat prices and no external links.

## 3. Hoạt động đủ điều kiện đề xuất (nếu được nhận — Pi Foundation chi thưởng, app không hứa thưởng)
1. Người thử tạo hồ sơ thử và **đạt huy hiệu xác minh** (hành động an toàn thật, không phải click rỗng).
2. Người thử **hoàn tất 1 lượt chạy thử luồng thanh toán** trong app.
3. Người dùng **báo cáo 1 tên miền lừa đảo** được xác nhận bởi ≥3 người.
4. Giới thiệu: người thử mời người đã dùng sandbox vào thử trong Pi Browser.

## 4. KPI dự kiến gửi kèm (mục tiêu, chưa phải kết quả)
Xem `KPI_AND_STOP_RULES.md`. Số liệu thật lấy từ `GET /api/market/stats` sau deploy.

## 5. Điều kiện chặn đã biết
- Thưởng chỉ cho Pioneer **đã KYC**; dev muốn niêm yết Mainnet phải KYC → KYC của Li đang treo >1 năm là điểm chặn lớn nhất.
- Chợ Pi hiện Testnet: có thể chưa đủ điều kiện nếu chương trình yêu cầu app Mainnet (chưa công bố).
