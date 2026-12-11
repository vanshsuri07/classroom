# 🎓 Classroom Management Platform

<div align="center">

**A modern, role-based classroom management system with dashboards, enrollments, and DevOps-ready deployments.**

[![Frontend](https://img.shields.io/badge/Frontend-React%20%2B%20Refine-61DAFB?logo=react&logoColor=white)](classroom-frontend)
[![Backend](https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-339933?logo=node.js&logoColor=white)](classroom-backend)
[![Database](https://img.shields.io/badge/Database-PostgreSQL-4169E1?logo=postgresql&logoColor=white)](#)
[![ORM](https://img.shields.io/badge/ORM-Drizzle-0C4B33?logo=drizzle&logoColor=white)](#)
[![DevOps](https://img.shields.io/badge/DevOps-Docker%20%7C%20Kubernetes-2496ED?logo=docker&logoColor=white)](#devops--infrastructure)

</div>

---

## ✨ Overview

**Classroom** streamlines academic operations for **admins, teachers, and students** with a clean dashboard, role-aware workflows, and full CRUD management screens for departments, subjects, classes, enrollments, and user roles.

---

## 🖼️ Screenshots

> _Login screen sample (clean, recruiter-friendly UI)._

![Classroom login screen](assets/screenshots/classroom.PNG)

---

## 🚀 Key Features

- ✅ **Role-based access** for Admin, Teacher, and Student (enforced on the API via Better Auth session middleware).
- 📊 **Dashboard metrics** and recent activity snapshots.
- 🧩 **Full CRUD modules**: Departments, Subjects, Classes (create, view, edit, delete), Faculty, Enrollments (enroll, join by invite code, unenroll), and Admin User Role Management (`/admin/users`).
- 🔐 **Authentication** flow with Better Auth session handling.
- ☁️ **Cloudinary-ready uploads** for profile and class banner images.
- ⚙️ **REST API** with Express 5, Drizzle ORM, and PostgreSQL.

---

## 🧱 Tech Stack

**Frontend**

- ⚛️ React 19 + Refine
- 🎨 Tailwind CSS + shadcn/ui + Radix UI
- 📈 Recharts for analytics

**Backend**

- 🟢 Node.js + Express 5
- 🧬 Drizzle ORM + PostgreSQL
- 🔐 Better Auth
- 🛡️ Arcjet security middleware (included in `src/middleware/security.ts`; currently commented out in `src/index.ts`)

---

## 🧰 DevOps & Infrastructure

- 🐳 **Dockerized services** (multi-stage builds for frontend & backend).
- 🧩 **Docker Compose** for local multi-container orchestration.
- ☸️ **Kubernetes manifests** (Deployments, NodePort Services, NGINX Ingress).
- 🛡️ **Secrets + environment config** patterns (`k8s/secret.example.yml`, `.env.example`).
- 📦 **Static frontend served via Nginx**.

---

### 🏗️ Architecture (High-Level)

### ☁️ Cloud Infrastructure

The Kubernetes cluster runs on an Azure VM using k3s:

- Azure Virtual Machine (Ubuntu 22.04)
- k3s lightweight Kubernetes
- Public NodePort exposure (`30080` for frontend, `30082` for backend)
- GitHub Actions CI/CD deployment

![Azure VM](assets/screenshots/azure-vm.PNG)

### **CI/CD Pipeline**

Automated workflows using **GitHub Actions** (`.github/workflows/ci.yml` and `.github/workflows/k8s-deploy.yml`):

1. **Checks (`ci.yml`)**: Runs `tsc --noEmit` on both frontend and backend, plus ESLint on the frontend.
2. **Docker Build & Push (`k8s-deploy.yml`)**: On push to `main` (after checks pass), Docker images for Frontend and Backend are built with GitHub Actions cache, tagged with the commit SHA, and pushed to Docker Hub (`<DOCKER_USERNAME>/classroom-*`).
3. **Deploy to K8s**: Applies manifests in `k8s/`, updates deployment images in-place via `kubectl set image`, and verifies rollout status.

![Github Actions success](assets/screenshots/cicd-success.PNG)

### **Kubernetes Cluster**

The Kubernetes manifests in `k8s/` define:

- **Ingress (`k8s/ingress.yml`)**: NGINX Ingress routing `/api` to `backend:8000` and `/` to `frontend:80` for host `classroom.local`.
- **Services**: `NodePort` for both Backend (`30082`) and Frontend (`30080`).
- **Deployments**: Pods for both services, with HTTP `livenessProbe` and `readinessProbe` on the backend.
- **Secrets**: `backend-secrets` providing `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `ARCJET_KEY` (see `k8s/secret.example.yml`).

![kubectl gets pods](assets/screenshots/k8s-pods.PNG)

![kubectl gets svc](assets/screenshots/k8s-svc.PNG)

```mermaid
flowchart TD
  A[User] -->|Browser| B[Frontend - Refine + React]
  B -->|REST API| C[Backend - Express + Drizzle]
  C -->|SQL| D[(PostgreSQL)]
  B -->|Uploads| E[Cloudinary]
  subgraph Kubernetes
    B
    C
  end
```

---

## 📂 Project Structure

```
classroom/
├── .github/workflows/    # CI checks & Kubernetes deploy workflows
├── classroom-frontend/   # UI + dashboard (React + Refine + Vite)
├── classroom-backend/    # API + auth + Drizzle schema/routes
├── k8s/                  # Kubernetes manifests & secret template
├── docker-compose.yml    # Local multi-container orchestration
└── Readme.md             # This file
```

---

## 🔧 Environment Variables

### Frontend (`classroom-frontend/.env`)

```env
VITE_BACKEND_BASE_URL=http://localhost:8000/api/
VITE_CLOUDINARY_UPLOAD_URL=<cloudinary_url>
VITE_CLOUDINARY_CLOUD_NAME=<cloud_name>
VITE_CLOUDINARY_UPLOAD_PRESET=<preset>
```

### Backend (`classroom-backend/.env`)

```env
DATABASE_URL=postgres://...
FRONTEND_URLS=http://localhost:3000
BETTER_AUTH_SECRET=your_secret
ARCJET_KEY=your_arcjet_key
ARCJET_ENV=development
```

*(Note: `FRONTEND_URLS` supports a comma-separated list of allowed CORS origins.)*

---

## ▶️ Run Locally

### Prerequisites

- Node.js 18 or later (Node 20 recommended) and pnpm (`9` for frontend, `10.26.1` for backend).
- PostgreSQL 16 or Docker to run it locally.

### 1) Start PostgreSQL

For a quick local database with Docker:

```bash
docker run --name classroom-postgres -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=classroom -p 5432:5432 -d postgres:16
```

If you already created the container, start it with `docker start classroom-postgres`. You can also use an existing PostgreSQL instance; create an empty database named `classroom` and adjust the connection URL below.

### 2) Configure and start the backend

Copy `classroom-backend/.env.example` to `classroom-backend/.env`, then set at least:

```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/classroom
FRONTEND_URLS=http://localhost:3000
BETTER_AUTH_SECRET=<a unique secret for local development>
```

From the backend directory, install dependencies, push the schema, and start the API:

```bash
cd classroom-backend
pnpm install
pnpm exec drizzle-kit push
pnpm dev
```

`drizzle-kit push` applies the current Drizzle schema to the database. Run it again after pulling schema changes. The backend also has `pnpm db:migrate` for applying checked-in Drizzle migrations.

### 3) Start the frontend

In another terminal, copy `.env.example` to `classroom-frontend/.env` and set `VITE_BACKEND_BASE_URL=http://localhost:8000/api/`. Set the Cloudinary variables there too if you want image uploads; they are not needed to start the app.

```bash
cd classroom-frontend
pnpm install
pnpm dev
```

Open `http://localhost:3000`. The frontend uses this port to match the backend's local CORS and authentication origin settings. The backend listens on `http://localhost:8000`.

### 4) Create local data & promote an admin

There is no sample-data seed script. After the backend is running, create an account through the app's sign-up page; new accounts are always created with the `student` role. To promote an account to `admin` (or `teacher`) in local development, run the helper script from `classroom-backend`:

```bash
pnpm exec tsx src/scripts/make-admin.ts your-email@example.com admin
```

Alternatively, you can update the role directly in PostgreSQL:

```bash
docker exec -it classroom-postgres psql -U postgres -d classroom
```

```sql
UPDATE "user" SET role = 'admin' WHERE email = 'your-email@example.com';
```

Sign out and back in after changing the role. You can then create/edit/delete departments, subjects, and classes, and manage user roles at `/admin/users`.

---

## 🐳 Run with Docker Compose

```bash
docker compose up --build
```

The included Compose file starts the frontend and backend but does not provision PostgreSQL. Configure `classroom-backend/.env` with a `DATABASE_URL` that the backend container can reach; `localhost` inside the container refers to that container, not your host machine.

---

## 🎡 Deployment

### Kubernetes Deployment

Ensure you have `kubectl` configured and pointing to your cluster.

1. **Create Secrets** (using `k8s/secret.example.yml` as a template, or via `kubectl`):

   ```bash
   kubectl create secret generic backend-secrets \
     --from-literal=DATABASE_URL=<your_db_url> \
     --from-literal=BETTER_AUTH_SECRET=<your_better_auth_secret> \
     --from-literal=ARCJET_KEY=<your_arcjet_key>
   ```

2. **Deploy Resources**:

   ```bash
   kubectl apply -f k8s/backend.yml
   kubectl apply -f k8s/frontend.yml
   kubectl apply -f k8s/ingress.yml
   ```

3. **Access the App**:
   Add `127.0.0.1 classroom.local` to your `/etc/hosts` file (if running locally/minikube) to access via ingress, or use the NodePort services (`30080` for frontend, `30082` for backend).

---

## 🧠 Production Notes

- Images are tagged using the Git commit SHA
- Rolling updates are handled by Kubernetes Deployments
- Secrets are injected via Kubernetes Secret objects (`backend-secrets`)
- Backend exposes `/health` for readiness/liveness checks
- CI/CD deploys without SSH access using `KUBE_CONFIG`

---

## 📬 Contact

If you'd like a live demo or walkthrough, reach out!

---

⭐ **If this project helped you, please star the repo!**
