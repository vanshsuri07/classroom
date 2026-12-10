import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";

import { auth } from "../lib/auth.js";

const ROLES: readonly UserRoles[] = ["student", "teacher", "admin"];

/**
 * Reads the Better Auth session cookie, loads the user from the database and
 * attaches { id, role } to req.user. Responds 401 when there is no valid session.
 * The role always comes from the database, never from the request body.
 */
export const requireAuth = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const role = ROLES.find((r) => r === session.user.role) ?? "student";
    req.user = { id: session.user.id, role };
    next();
  } catch (error) {
    console.error("requireAuth error:", error);
    res.status(401).json({ error: "Authentication required" });
  }
};

/** Allows the request only when the signed-in user has one of the given roles. */
export const requireRole =
  (...allowed: UserRoles[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    await requireAuth(req, res, () => {
      if (!req.user?.role || !allowed.includes(req.user.role)) {
        return res.status(403).json({ error: "Insufficient permissions" });
      }
      next();
    });
  };
