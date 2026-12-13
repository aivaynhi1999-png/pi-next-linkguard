# LinkGuard — Pi Next Hackathon 2026

LinkGuard is a phishing / look-alike link checker plus a daily safety quiz for Pi ecosystem users.
Paste any link or message and it flags look-alike domains, unicode/punycode tricks, shorteners, risky TLDs and passphrase bait.
Pi Authentication is verified server-side via the Pi Platform API; an optional U2A "Support LinkGuard (0.1 π)" payment is approved/completed server-side.
Zero runtime dependencies, Node.js >= 18.

## Layout
- `app/` — the Node web service (server, source, tests, build script)
  - `app/server/server.js` — static files + API, listens on `process.env.PORT || 3000`, bound to `0.0.0.0`
  - `app/src/` — UI and checker source; `npm run build` copies it to `app/public/`
  - `app/tests/` — 45 tests (node:test, includes headless Chrome DOM tests)
- `render.yaml` — Render Blueprint (free Node web service)

## Endpoints
- `/` — app (HTTP 200 after build)
- `/health` and `/api/health` — health checks (HTTP 200)
- `/validation-key.txt` — Pi domain validation key, served as plain text from env `PI_VALIDATION_KEY` (HTTP 200 when set, 404 otherwise)

## Local run
```bash
cd app
npm run lint && npm test
npm run build
npm start            # http://localhost:3000
```

## Deploy on Render (free)
Use the Blueprint (`render.yaml`) or create a Web Service manually:
| Setting | Value |
|---|---|
| Runtime | Node |
| Root Directory | `app` |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Plan | Free |
| Health Check Path | `/health` |

Environment variables (set in the Render dashboard, never commit them):
- `PI_VALIDATION_KEY` — domain validation key from the Pi Developer Console
- `PI_API_KEY` — server API key from the Pi Developer Console (needed for payments)
- `PI_SANDBOX` — optional, `false` for Mainnet (default)

## License
MIT — see [LICENSE](LICENSE).
