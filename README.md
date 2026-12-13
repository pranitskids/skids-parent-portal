# SKIDS Parent Portal

Parent-facing web app extracted from `skids-aws-platform/web` (PAR-8). Covers:

- **Parent home** (`/`, `/parent`) — OTP sign-in (mobile → WhatsApp code), released school
  screening reports + PDFs, consultation booking, 0–18 Life Record (growth Z-scores,
  vaccinations, milestones, observations, wellness visits, diet, habits), Gold Visa
  purchase via Razorpay, and the text-only Dr. SKIDS companion.
- **Family share links** (`/r/:token`) — the WhatsApp report link view: report projection,
  report/Rx PDFs (15-minute presigned links), prescriptions, and clinic-access revocation.

## API

All calls go to the platform API (`skids-aws-platform`) — `/api/parent/*` and
`/api/family/report/:token/*`. Nothing here touches the database directly.

Auth: Cognito `CUSTOM_AUTH` WhatsApp OTP; the ID token is sent as
`Authorization: Bearer` and kept in memory + `sessionStorage` only (DPDP — never
localStorage, no PII in logs).

## Develop

```bash
bun install
bun run dev        # vite on :5174, proxies /api + /local-dev to the platform dev server
bun run typecheck
bun run build
```

For `dev:local` (no Cognito), run the platform's `bun run dev:local` first — this app
reads `/local-dev/context` and injects the laptop-only `x-test-parent-otp-sub` header.
Set `VITE_API_ORIGIN` to point the dev proxy elsewhere, and `VITE_COGNITO_USER_POOL_ID` /
`VITE_COGNITO_CLIENT_ID` (ap-south-1 pool only) for real OTP sign-in.

## Deploy

Static SPA — build with `bun run build` and host `dist/` (S3 + CloudFront, same pattern
as the staff app). SPA fallback must rewrite all paths to `index.html` so `/r/:token`
share links resolve. Set the Cognito env vars at build time.
