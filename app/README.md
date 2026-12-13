# LinkGuard
Phishing/look-alike link checker + daily safety quiz for Pi ecosystem users. Zero dependencies (Node >= 18).
npm run lint && npm test   # 45 tests incl. headless Chrome
npm run build              # -> public/
PI_API_KEY=... node server/server.js
Env: PI_API_KEY (server only), PI_SANDBOX, PI_VALIDATION_KEY, PORT, REPORTS_FILE, MIN_REPORTERS. License MIT.
