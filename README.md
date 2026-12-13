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

Static SPA — build with `bun run build` and host `dist/` on the platform's
`SkidsParentPortalStack` (S3 + CloudFront, ap-south-1, same WAF as the staff app).
The distribution proxies `/api/*` to the platform API Gateway same-origin, so no
CORS setup is needed.

**Domain constraint:** the parent portal must live on a host the `report_ready`
WhatsApp allowlist accepts — `https://(app.|leap.)(skids.clinic|skidshealth.com)`.
Use the `parentDomainName` CDK context (e.g. `app.skids.clinic`) when synthesizing;
`PARENT_LINK_BASE` on the API must be set to the same origin or report links stay off.

Deploy (owner-run, from the platform repo — agents never deploy):

```bash
cd ../skids-parent-portal && bun run build
cd ../skids-aws-platform
AWS_PROFILE=skids-staging SKIDS_STAGING_ACCOUNT=<account> \
  PARENT_WEB_BUCKET_NAME=<ParentPortalBucketName output> \
  PARENT_DISTRIBUTION_ID=<ParentPortalDistributionId output> \
  bun run deploy:parent-web          # defaults to ../skids-parent-portal/dist
```

Set `VITE_API_ORIGIN` empty for same-origin `/api` calls, and
`VITE_COGNITO_USER_POOL_ID` / `VITE_COGNITO_CLIENT_ID` (ap-south-1 pool only) at
build time for real OTP sign-in.
