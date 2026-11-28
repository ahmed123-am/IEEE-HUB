# IEEE Branch Hub

A multi-tenant workspace for IEEE student branches. Each university has an isolated branch space, its own seasons, committees, membership records, events, tasks, hour ledger, and certificate templates.

## Included workflows

- Branch applications are reviewed by the platform owner. Approval creates the branch representative account, the first season, and one subscription for the branch.
- Platform owners choose the activation period in months, can suspend or renew a branch, and can view branch data without editing it. Expired subscriptions remain readable while write actions are blocked.
- Branch administrators, supervisors, and council members manage branch-wide records. Committee heads work within their committee. Students can join more than one committee, while a head can lead only one.
- Events support internal, college, or combined approval; onsite, online, or hybrid attendance; member and optional guest registration; custom registration questions; QR check-in; and manual attendance entry.
- Approved event attendance and accepted task submissions add preset hours to an immutable ledger. Authorized branch managers can make reasoned adjustments or reversals and export the ledger to Excel.
- Branches can create different certificate templates for students, committee heads, council members, supervisors, and guests. Templates may use an image background or a Word file with placeholders such as `{{recipientName}}`, `{{branchName}}`, `{{seasonName}}`, and `{{hours}}`. Certificates are generated for eligible recipients, approved individually, then printed or saved as PDF. Word templates also produce a personalized `.docx` file.
- Branches can choose their language, colors, approval roles, guest rules, notification preferences, season count, and optional minimum certificate hours.

## Requirements

- Node.js version supported by Next.js 16 (Node.js 20.9 or newer)
- Docker Desktop, or a reachable PostgreSQL database
- SMTP credentials for email delivery outside local development
- S3-compatible storage for production file uploads

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the local environment file and set the platform owner email:

   ```powershell
   Copy-Item .env.example .env
   ```

   Set `PLATFORM_ADMIN_EMAILS` to the email address you will use to sign in. It does not have to be a university email.

3. Start PostgreSQL if using Docker:

   ```bash
   docker compose up -d
   ```

4. Run the checked-in database migrations:

   ```bash
   npm run db:migrate
   ```

5. Start the app:

   ```bash
   npm run dev
   ```

Open `http://localhost:3000`. Sign in with the platform owner email and open `/platform` to review branch applications.

When `SMTP_HOST` is empty in development, email verification codes are written to the server terminal. Configure SMTP before production use.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_URL` | Base URL used by authentication and QR links |
| `BETTER_AUTH_SECRET` | Long random secret for auth sessions |
| `PLATFORM_ADMIN_EMAILS` | Comma-separated platform owner emails |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Email OTP and notification delivery |
| `UPLOADS_DIR` | Local development upload directory |
| `BLOB_READ_WRITE_TOKEN` | Private Vercel Blob access token, injected when the Blob store is linked to the project |
| `MAX_UPLOAD_BYTES` | Optional upload size limit; blank means no application-level limit |
| `CRON_SECRET` | Bearer token for the subscription reminder endpoint |
| `NEXT_PUBLIC_APP_URL` | Public app URL used in reminder links |

The subscription reminder endpoint is `GET /api/cron/subscription-reminders`. Call it once per day with `Authorization: Bearer <CRON_SECRET>`. It sends a reminder when an active or suspended subscription is within 10 days of its end date, then records the reminder so it is not duplicated for the same expiry date.

## Database changes

The SQL migrations are stored in `drizzle/` and applied with `npm run db:migrate`. After editing `src/db/schema.ts`, create a migration with:

```bash
npm run db:generate
```

Review the generated SQL before applying it to any shared or production database.

## Main code areas

- `src/app/` — branch pages, platform pages, and route handlers
- `src/components/` — dashboards, forms, event attendance, and certificate interfaces
- `src/db/schema.ts` — PostgreSQL tables and constraints
- `src/lib/permissions.ts` — tenant access, role checks, and read-only subscription behavior
- `src/lib/storage.ts` — local and S3-compatible file storage

## Useful commands

```bash
npm run dev
npm run lint
npm run db:generate
npm run db:migrate
npm run db:studio
```


