import { webcrypto } from "crypto";

// Polyfill crypto for better-auth in Node.js ESM
if (!globalThis.crypto) {
  globalThis.crypto = webcrypto as any;
}

import cors from "cors";
import express from "express";
import { toNodeHandler } from "better-auth/node";

import subjectsRouter from "./routes/subject.js";
import usersRouter from "./routes/users.js";
import classesRouter from "./routes/classes.js";
import departmentsRouter from "./routes/departments.js";
import statsRouter from "./routes/stats.js";
import enrollmentsRouter from "./routes/enrollments.js";

// import securityMiddleware from "./middleware/security.js";
import { auth } from "./lib/auth.js";
import { requireAuth } from "./middleware/auth.js";

const app = express();
const PORT = 8000;

// Trust proxy for nginx ingress
app.set('trust proxy', 1);

const allowedOrigins = process.env.FRONTEND_URLS
  ?.split(",")
  .map((origin) => origin.trim()) ?? [];

app.use(cors({
  origin: allowedOrigins,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  credentials: true,
}));

app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

// app.use(securityMiddleware);

app.use("/api/subjects", requireAuth, subjectsRouter);
app.use("/api/users", requireAuth, usersRouter);
app.use("/api/classes", requireAuth, classesRouter);
app.use("/api/departments", requireAuth, departmentsRouter);
app.use("/api/stats", requireAuth, statsRouter);
app.use("/api/enrollments", requireAuth, enrollmentsRouter);

app.get("/", (req, res) => {
  res.send("Backend server is running!");
});

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});