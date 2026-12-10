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

**Classroom** streamlines academic operations for **admins, teachers, and students** with a clean dashboard, role-aware workflows, and intuitive management screens for departments, subjects, classes, and enrollments.

---

## 🖼️ Screenshots

> _Login screen sample (clean, recruiter-friendly UI)._

![Classroom login screen](assets/screenshots/classroom.PNG)

---

## 🚀 Key Features

- ✅ **Role-based access** for Admin, Teacher, and Student.
- 📊 **Dashboard metrics** and recent activity snapshots.
- 🧩 **Modules**: Departments, Subjects, Classes, Faculty, Enrollments.
- 🔐 **Authentication** flow with secure session handling.
- ☁️ **Cloudinary-ready uploads** for profile/asset handling.
- ⚙️ **Scalable REST API** with clean resource routes.

---

## 🧱 Tech Stack

**Frontend**

- ⚛️ React 19 + Refine
- 🎨 Tailwind + shadcn/ui + Radix UI
- 📈 Recharts for analytics

**Backend**

- 🟢 Node.js + Express
- 🧬 Drizzle ORM + PostgreSQL
- 🔐 Better Auth
- 🛡️ Arcjet security middleware

---

## 🧰 DevOps & Infrastructure

This repo includes **real-world DevOps concepts** — perfect for recruiters evaluating production readiness:

- 🐳 **Dockerized services** (frontend & backend).
- 🧩 **Docker Compose** for local multi-container orchestration.
- ☸️ **Kubernetes manifests** (Deployments, Services, Ingress).
- 🛡️ **Secrets + environment config** patterns.
- 📦 **Static frontend served via Nginx**.

---

### 🏗️ Architecture (High-Level)

This project implements a complete DevOps lifecycle.

### ☁️ Cloud Infrastructure

The Kubernetes cluster runs on an Azure VM using k3s.

- Azure Virtual Machine (Ubuntu 22.04)
- k3s lightweight Kubernetes
- Public NodePort exposure
- GitHub Actions deployment

![Azure VM](assets/screenshots/azure-vm.PNG)

### **CI/CD Pipeline**

Automated workflows using **GitHub Actions**:

1.  **Docker Build**: On push to `main`, Docker images for Frontend and Backend are built.
2.  **Push to Registry**: Images are tagged with the commit SHA and pushed to Docker Hub (`vanshsuri07/classroom-*`).
3.  **Deploy to K8s**: The manifest files are updated with the new image tags, and `kubectl` commands apply the changes to the cluster.

![Github Actions success](assets/screenshots/cicd-success.PNG)

### **Kubernetes Cluster**

The application runs on a Kubernetes cluster with the following components:

- **Ingress Controller**: Routes traffic to Backend (`/api`) and Frontend (`/`).
- **Services**: `LoadBalancer` for Backend, `NodePort` for Frontend (Internal communication).
- **Deployments**: Scalable pods for both services with health checks (Liveness/Readiness probes).
- **Secrets**: Secure management of credentials (DB URL, API Keys).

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
├── classroom-frontend/   # UI + dashboard
├── classroom-backend/    # API + auth + database
├── k8s/                  # Kubernetes manifests
├── docker-compose.yml    # Local dev orchestration
└── Readme.md             # This file
```

---

## 🔧 Environment Variables

### Frontend (`classroom-frontend/.env`)

```
VITE_BACKEND_BASE_URL=http://localhost:8000/api/
VITE_CLOUDINARY_UPLOAD_URL=<cloudinary_url>
VITE_CLOUDINARY_CLOUD_NAME=<cloud_name>
VITE_CLOUDINARY_UPLOAD_PRESET=<preset>
```

### Backend (`classroom-backend/.env`)

```
DATABASE_URL=postgres://...
FRONTEND_URL=http://localhost:3000
BETTER_AUTH_SECRET=your_secret
ARCJET_KEY=your_arcjet_key
ARCJET_ENV=development
```

---

## ▶️ Run Locally

### Prerequisites

- Node.js 18 or later and pnpm 10.26.1.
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
FRONTEND_URL=http://localhost:3000
BETTER_AUTH_SECRET=<a unique secret for local development>
```

From the backend directory, install dependencies, create the database schema, and start the API:

```bash
cd classroom-backend
pnpm install
pnpm exec drizzle-kit push
pnpm dev
```

`drizzle-kit push` applies the current Drizzle schema to the database. Run it again after pulling schema changes. The backend also has `pnpm db:migrate` for applying checked-in Drizzle migrations.

### 3) Start the frontend

In another terminal, set `VITE_BACKEND_BASE_URL=http://localhost:8000/api/` in `classroom-frontend/.env`. Set the Cloudinary variables there too if you want profile image uploads; they are not needed to start the app.

```bash
cd classroom-frontend
pnpm install
pnpm dev
```

Open `http://localhost:3000`. The frontend uses this port to match the backend's local CORS and authentication origin settings. The backend listens on `http://localhost:8000`.

### 4) Create local data

There is currently no seed script. After the backend is running, create an account through the app's sign-up page; new accounts have the `student` role by default. To use admin-only screens in a local development database, promote your account after signing up by running this SQL against the same database:

Connect to the Docker database with:

```bash
docker exec -it classroom-postgres psql -U postgres -d classroom
```

Then run:

```sql
UPDATE "user" SET role = 'admin' WHERE email = 'your-email@example.com';
```

For an existing PostgreSQL instance, run the SQL using its `psql` client or another database client. Sign out and back in after changing the role. You can then create departments, subjects, and classes through the app.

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

1.  **Apply Secrets**:

    ```bash
    kubectl create secret generic backend-secrets --from-literal=DATABASE_URL=<your_db_url>
    ```

2.  **Deploy Resources**:

    ```bash
    kubectl apply -f k8s/backend.yml
    kubectl apply -f k8s/frontend.yml
    kubectl apply -f k8s/ingress.yml
    ```

3.  **Access the App**:
    Add `127.0.0.1 classroom.local` to your `/etc/hosts` file (if running locally/minikube) to access via ingress.

---

## 🧠 Production Notes

- Images are tagged using Git commit SHA
- Rolling updates handled by Kubernetes Deployments
- Secrets injected via Kubernetes Secret objects
- Backend supports graceful shutdown (SIGTERM)
- CI/CD deploys without SSH access

---

## 📬 Contact

If you'd like a live demo or walkthrough, reach out!

---

⭐ **If this project helped you, please star the repo!**
