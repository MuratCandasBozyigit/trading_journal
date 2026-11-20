# Ledgerly

## Project layout

- `index.html`: public home page
- `pages/pricing.html`: plans, market roadmap, and coffee support
- `pages/admin.html`: server-authenticated plan and upcoming-feature administration
- `pages/legal.html`: privacy, terms, and payment notes (review before launch)
- `assets/css/`: public and admin styles
- `assets/js/`: public and admin browser code
- `assets/fonts/`: locally served DM Sans and Manrope fonts with OFL licenses
- `backend/server.mjs`: Node HTTP server, SQL Server API, and SMTP password-reset mailer
- `backend/data/`: server-side plan/feature/payment files, uploaded previews, and optional legacy SQLite data for one-time migration; raw files are not served directly

## Run locally

Requires Node.js 22.13 or newer. Keep `.env` private; it is ignored by Git and blocked by the static server. Configure these environment variables in `.env` locally and in the hosting control panel when deployed:

```sh
MSSQL_SERVER=<SQL Server host or IP>
MSSQL_INSTANCE=
MSSQL_PORT=1433
MSSQL_DATABASE=<database name>
MSSQL_USER=<database username>
MSSQL_PASSWORD=<database password>
APP_BASE_URL=https://YOUR_PUBLIC_DOMAIN
APP_ENCRYPTION_KEY=

SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASSWORD=
SMTP_FROM=

ADMIN_USERNAME=
ADMIN_PASSWORD=
```

Set `MSSQL_PASSWORD` to the password from the database host before starting. The SQL Server database itself must already exist and allow remote TCP connections from the app host. The server creates the users, trades, password-reset-token, attachments, and schema-metadata tables automatically on first startup; no manual table setup is needed. The default port is 1433; use the actual TCP port supplied by the hosting provider if it differs. For a named instance, set `MSSQL_INSTANCE` and leave `MSSQL_PORT` unset; the SQL Server Browser service must be reachable, or use the instance's fixed TCP port instead. Do not commit credentials or overwrite your existing `.env`.

For Gmail SMTP, enable 2-Step Verification on the sender's Google account, create a Google App Password, and use that app password as `SMTP_PASS` (or `SMTP_PASSWORD`); the normal Google account password is not an SMTP app password. Configure `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, and set `SMTP_USER` and `SMTP_FROM` to the authorized sender address. Keep the app password only in `.env` or the hosting secret settings. The app sends localized, branded welcome, new-login, password-reset, and password-changed emails. Reset tokens are never returned by the API or written to logs; a reset link is single-use and expires after 30 minutes. If SMTP authentication or delivery fails, the server records the delivery failure and removes the reset token.

Check SMTP credentials without sending a test email:

```sh
npm run email:check
```

After changing `.env`, restart `npm start` so the app loads the updated settings. If the check reports Gmail authentication failure, create a new Google App Password and update `SMTP_PASS`; do not paste it into chat or source control.

Start the app:

```sh
npm start
```

Open the address printed by the server (the default is `http://localhost:3000`), then visit `/pages/account.html` or `/pages/admin.html`. Do not open the HTML files directly with `file://` or use a static-only preview: the account and admin screens need the running Node API. Keep your existing `.env`; do not replace it with `.env.example`. The server reads `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `.env` at startup; these credentials control the admin panel and are intentionally separate from customer account logins. Do not promote a customer or disable authentication to access the panel. PayTR checkout stays unavailable until its merchant credentials are set.

Generate the private-data encryption key with `openssl rand -base64 32` and put it in `APP_ENCRYPTION_KEY`. Back this key up separately and securely. Losing it makes encrypted private user records unreadable; when moving existing users, keep the same key that encrypted their data. User passwords are stored as scrypt hashes; profiles, trade entries, and uploaded chart screenshots are encrypted with per-user AES-256-GCM data keys, themselves wrapped by the app key. User profiles, trades, and encrypted screenshots are stored in the hosted SQL Server database. If the old local SQLite database is present when the app first connects to SQL Server, its existing accounts, trades, and attachments are copied once; the local database and any JSON backup are preserved. The trade journal records entry/exit prices, SL/TP, break-even moves, outcome, entry thesis, confirmations, market context, exit notes, and screenshots. User sessions are server-side and use HttpOnly/SameSite cookies plus CSRF tokens for mutations.

The `.env` file is read by the Node server when it starts; it is not a browser URL or an API endpoint. This server deliberately returns `404` for dotfiles, including `.env`. Never load it with `fetch()` or publish it. API origin checks accept the configured public origin and the actual origin serving the app, which supports an existing `APP_BASE_URL` while using the app on its current local/hosted address. In hosted environments, run this project as a Node app and forward `/api/*` requests to it. Confirm the app is reachable with `GET /api/health`; a static-host/proxy response instead of JSON means the request is not reaching this server. If real credentials were ever committed in `.env.example`, rotate them; removing them from the current file does not erase Git history.

Admins can manage individual upcoming-feature cards on the admin page. Each card can include one JPEG, PNG, GIF, WebP, MP4, or WebM preview of up to 8 MB; the server checks the media signature and stores uploads under `backend/data/upcoming-media`. Cards expand and reveal their preview after being hovered or focused for 1.2 seconds. Back up `backend/data/upcoming-features.json` and the `upcoming-media` directory with the rest of the server data.

Accounts can export all or selected trades from the personal dashboard as UTF-8 CSV or JSON. Export files are plaintext, so store them securely.

## PayTR setup

1. Fill `PAYTR_MERCHANT_ID`, `PAYTR_MERCHANT_KEY`, and `PAYTR_MERCHANT_SALT` in `.env` using the merchant panel values. Keep `PAYTR_TEST_MODE=1` while testing.
2. Deploy behind HTTPS and set `APP_BASE_URL` to the public HTTPS origin.
3. Set the PayTR merchant panel notification URL to `https://YOUR_DOMAIN/api/payments/paytr/notify`.
4. Test a payment and confirm the callback marks the order paid before switching test mode off.

The server creates PayTR iFrame tokens and validates callback hashes. Browser code never sees merchant secrets. A customer redirect alone is not treated as proof of payment. The payment form requires separate privacy-notice acknowledgment and payment-terms acceptance; accepted versions and server timestamps are retained with the order. Account registration similarly records the terms version and privacy-notice acknowledgment in the encrypted profile vault. Donation amounts include 25, 50, 100, 200, 500 TRY and a custom integer amount from 25 to 50,000 TRY. Plans and payment orders remain files under `backend/data`; SQL Server holds user profiles, trades, and encrypted screenshots. Back up the SQL Server database together with the encryption key. Use a durable session store before running multiple server instances or production traffic.

## Legal content

`pages/legal.html` is a compliance-oriented draft, not legal advice or a claim of legal compliance. It explicitly marks business identity, contact, retention, infrastructure/transfer, and payment/refund details that must be completed using verified facts and reviewed by qualified counsel before collecting real users' data or payments. The BytewaveStudio link points to `https://bytewavestudio.com`.
