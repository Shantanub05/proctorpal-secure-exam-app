# ProctorPal 🛡️

ProctorPal is a next-generation, AI-powered proctoring solution for remote examinations that ensures academic integrity while maintaining user privacy and a seamless developer experience.

It replaces the legacy ExamSecure hybrid stack with a clean, unified architecture built from the ground up on Next.js, NestJS, and PostgreSQL.

---

## 🏗️ Architecture

* **Frontend:** Next.js App Router (Tailwind CSS, shadcn/ui) containing client portals for both Candidates (`/candidate`) and Educators (`/educator`).
* **Backend:** NestJS Server providing REST API endpoints, JWT authentication, and WebSockets (Socket.io) for live violation events.
* **Database:** PostgreSQL database mapped with Prisma ORM.
* **AI & Media:** AWS Rekognition (programmatically accessed from backend for face index matching, device detection, and head pose calculations) and AWS S3 bucket (for upload of flagged frames).

---

## 📂 Documentation

Detailed plan and developer resources are maintained in the `/docs` folder:
* [Implementation Migration Plan](docs/implementation_plan.md) — Architectural overview, key decisions, database schema draft, and step-by-step phases.
* [Developer Local Setup Guide](docs/developer_setup.md) — Guide on setting up PostgreSQL database credentials, configuring environment files (`.env`), database migrations, and running the dev servers.

---

## 🛠️ Getting Started Quick Link

1. **Install Workspace Dependencies:**
   ```bash
   yarn install
   ```
2. **Setup Environment Files:**
   * Create `backend/.env` (see config template in `docs/developer_setup.md` with your PostgreSQL database URL)
   * Create `frontend/.env.local`
3. **Run DB Migrations:**
   ```bash
   yarn --cwd backend prisma migrate dev --name init
   ```
4. **Start Dev Servers:**
   ```bash
   yarn dev
   ```
