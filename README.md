# ProctorPal 🛡️

ProctorPal is a next-generation, AI-powered proctoring solution for remote examinations that ensures academic integrity while maintaining user privacy and a seamless developer experience.

It replaces the legacy ExamSecure hybrid stack with a clean, unified architecture built from the ground up on Next.js, NestJS, and PostgreSQL.

---

## 🏗️ Architecture

* **Frontend:** Next.js App Router (Tailwind CSS, shadcn/ui) containing client portals for both Candidates (`/candidate`) and Educators (`/educator`).
* **Backend:** NestJS Server providing REST API endpoints, JWT authentication, and WebSockets (Socket.io) for live violation events.
* **Database:** PostgreSQL database mapped with Prisma ORM.
* **AI & Media:** AWS Rekognition analyzes faces, head pose, and prohibited objects. Flagged frames can be stored in Amazon S3, Cloudflare R2, or PostgreSQL.

---

## Run locally with Docker

```bash
docker compose up --build -d
```

Open [the frontend](http://localhost:3000) or [the API](http://localhost:3001/api).
Compose starts a separate PostgreSQL database and applies the migrations before
starting the backend. The database stays in a named volume when you run
`docker compose down`.

If those ports are already in use, run
`FRONTEND_PORT=3310 BACKEND_PORT=3311 docker compose up --build -d`.
Compose reads optional AWS and object storage settings from `backend/.env`,
using its own database URL for the containerized database.

## Run locally with Yarn

Use Node 24 and Yarn 1. Install with `yarn install --frozen-lockfile`.
Use [backend/.env.example](backend/.env.example) to configure `backend/.env`,
then point `DATABASE_URL` to your PostgreSQL database. Set
`NEXT_PUBLIC_API_URL=http://localhost:3001` in `frontend/.env.local`.

For a **new database**, run:

```bash
yarn --cwd backend prisma generate
yarn --cwd backend prisma migrate deploy
yarn dev
```

For an **existing database with ProctorPal tables and no matching migration
history**, compare it to the Prisma schema first:

```bash
yarn --cwd backend prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script
```

For a database created from the original schema, the only expected diff is the
new `ViolationImage` table and its constraints. If the original tables match
and `0001_init` is absent from the migration history, record the baseline with
`yarn --cwd backend prisma migrate resolve --applied 0001_init`. Then run
`yarn --cwd backend prisma migrate deploy` to add the image table.

## Choose screenshot storage

Amazon S3 remains the default and uses the existing AWS credentials,
`AWS_REGION`, and `AWS_S3_BUCKET_NAME`. Optional `S3_*` settings can override
storage credentials, the region, and the bucket independently.

For **Cloudflare R2**, keep `EVIDENCE_STORAGE=s3` and set these backend variables:

| Variable | Value |
| --- | --- |
| `S3_ENDPOINT` | `https://<account-id>.r2.cloudflarestorage.com` |
| `S3_REGION` | `auto` |
| `S3_BUCKET_NAME` | Your private R2 bucket name |
| `S3_ACCESS_KEY_ID` | The R2 token access key ID |
| `S3_SECRET_ACCESS_KEY` | The R2 token secret |

For **PostgreSQL**, set `EVIDENCE_STORAGE=postgres` and `API_PUBLIC_URL` to the
backend's public origin, such as `http://localhost:3001` for local Yarn development.
Screenshots are stored as binary data and served with links that expire after
15 minutes. This mode uses database storage for new images instead of a bucket.

Restart the backend after changing storage. Existing PostgreSQL images stay readable after switching
providers. Keep the original object bucket configured if you switch to PostgreSQL
and want to keep reading older object-backed images. When changing buckets,
copy the images you want to keep with their original object keys.

## Live Rekognition

Set `REKOGNITION_ENABLED=true` and configure AWS credentials on the backend to
enable the opt-in live demo and live exam checks. The AWS principal needs
`rekognition:DetectFaces` and `rekognition:DetectLabels` in the configured region.
When live scanning is unavailable, the demo explains why and shows any scans
that completed.

The backend reserves two API calls per frame in PostgreSQL before sending either
request. Demo and exam traffic share limits of 100 live frames per UTC day and
1,000 per UTC calendar month. Each trial allows up to 15 frames, at least three
seconds apart, and opens the report when the trial ends. Flagged demo frames
stay in browser memory until the demo is reset or the page is closed.
Requests that fail still count against the limit. Set
`REKOGNITION_ENABLED=false` to turn off paid scans.

## Build for a hosting provider

Run these from the repository root. Set the frontend build argument to the
public HTTPS API origin so browser requests and Socket.IO reach the backend.

```bash
docker build -f backend/Dockerfile -t proctorpal-backend .
docker build -f backend/Dockerfile --target migration -t proctorpal-migration .
docker build -f frontend/Dockerfile --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t proctorpal-frontend .
```

Run the migration image once against the target `DATABASE_URL` before
starting or updating the backend. Supply backend secrets and `APP_URL` at
runtime. Route HTTPS requests and WebSocket upgrades to the backend.
