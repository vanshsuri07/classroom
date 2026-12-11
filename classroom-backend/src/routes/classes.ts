import express from "express";
import { and, desc, eq, getTableColumns, ilike, or, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { requireRole } from "../middleware/auth.js";
import { classes, departments, enrollments, subjects, user } from "../db/schema/index.js";
import { z } from "zod";

const router = express.Router();

const scheduleSchema = z.object({
  day: z.string().trim().min(1),
  startTime: z.string().trim().min(1),
  endTime: z.string().trim().min(1),
});

const createClassSchema = z.object({
  name: z.string().trim().min(1).max(255),
  teacherId: z.string().min(1),
  subjectId: z.number().int().positive(),
  capacity: z.number().int().positive().optional(),
  description: z.string().nullable().optional(),
  status: z.enum(["active", "inactive", "archived"]).optional(),
  bannerUrl: z.string().nullable().optional(),
  bannerCldPubId: z.string().nullable().optional(),
  schedules: z.array(scheduleSchema).optional().default([]),
});

// Get all classes with optional search, subject, teacher filters, and pagination
router.get("/", async (req, res) => {
  try {
    const { search, subject, teacher, page = 1, limit = 10 } = req.query;

    const currentPage = Math.max(1, +page);
    const limitPerPage = Math.max(1, +limit);
    const offset = (currentPage - 1) * limitPerPage;

    const filterConditions = [];

    if (search) {
      filterConditions.push(
        or(
          ilike(classes.name, `%${search}%`),
          ilike(classes.inviteCode, `%${search}%`)
        )
      );
    }

    if (subject) {
      filterConditions.push(ilike(subjects.name, `%${subject}%`));
    }

    if (teacher) {
      filterConditions.push(ilike(user.name, `%${teacher}%`));
    }

    const whereClause =
      filterConditions.length > 0 ? and(...filterConditions) : undefined;

    const countResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(classes)
      .leftJoin(subjects, eq(classes.subjectId, subjects.id))
      .leftJoin(user, eq(classes.teacherId, user.id))
      .where(whereClause);

    const totalCount = countResult[0]?.count ?? 0;

    const classesList = await db
      .select({
        ...getTableColumns(classes),
        subject: {
          ...getTableColumns(subjects),
        },
        teacher: {
          ...getTableColumns(user),
        },
      })
      .from(classes)
      .leftJoin(subjects, eq(classes.subjectId, subjects.id))
      .leftJoin(user, eq(classes.teacherId, user.id))
      .where(whereClause)
      .orderBy(desc(classes.createdAt))
      .limit(limitPerPage)
      .offset(offset);

    res.status(200).json({
      data: classesList,
      pagination: {
        page: currentPage,
        limit: limitPerPage,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limitPerPage),
      },
    });
  } catch (error) {
    console.error("GET /classes error:", error);
    res.status(500).json({ error: "Failed to fetch classes" });
  }
});

router.post("/", requireRole("teacher", "admin"), async (req, res) => {
  try {
    const parsedBody = createClassSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({
        error: "Invalid request body",
        details: parsedBody.error.issues.map(({ path, message }) => ({ path, message })),
      });
    }

    const {
      name,
      teacherId,
      subjectId,
      capacity,
      description,
      status,
      bannerUrl,
      bannerCldPubId,
      schedules,
    } = parsedBody.data;

    // Teachers may only create classes for themselves; admins may assign any teacher.
    if (req.user?.role === "teacher" && teacherId !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Teachers can only create classes for themselves" });
    }

    const [createdClass] = await db
      .insert(classes)
      .values({
        subjectId,
        inviteCode: Math.random().toString(36).substring(2, 9),
        name,
        teacherId,
        bannerCldPubId,
        bannerUrl,
        capacity,
        description,
        schedules,
        status,
      })
      .returning({ id: classes.id });

    if (!createdClass) throw Error;

    res.status(201).json({ data: createdClass });
  } catch (error) {
    console.error("POST /classes error:", error);
    res.status(500).json({ error: "Failed to create class" });
  }
});

// Get class details with counts
router.get("/:id", async (req, res) => {
  try {
    const classId = Number(req.params.id);

    if (!Number.isFinite(classId)) {
      return res.status(400).json({ error: "Invalid class id" });
    }

    const [classDetails] = await db
      .select({
        ...getTableColumns(classes),
        subject: {
          ...getTableColumns(subjects),
        },
        department: {
          ...getTableColumns(departments),
        },
        teacher: {
          ...getTableColumns(user),
        },
      })
      .from(classes)
      .leftJoin(subjects, eq(classes.subjectId, subjects.id))
      .leftJoin(departments, eq(subjects.departmentId, departments.id))
      .leftJoin(user, eq(classes.teacherId, user.id))
      .where(eq(classes.id, classId));

    if (!classDetails) {
      return res.status(404).json({ error: "Class not found" });
    }

    res.status(200).json({ data: classDetails });
  } catch (error) {
    console.error("GET /classes/:id error:", error);
    res.status(500).json({ error: "Failed to fetch class details" });
  }
});

// List users in a class by role with pagination
router.get("/:id/users", async (req, res) => {
  try {
    const classId = Number(req.params.id);
    const { role, page = 1, limit = 10 } = req.query;

    if (!Number.isFinite(classId)) {
      return res.status(400).json({ error: "Invalid class id" });
    }

    if (role !== "teacher" && role !== "student") {
      return res.status(400).json({ error: "Invalid role" });
    }

    const currentPage = Math.max(1, +page);
    const limitPerPage = Math.max(1, +limit);
    const offset = (currentPage - 1) * limitPerPage;

    const baseSelect = {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      image: user.image,
      role: user.role,
      imageCldPubId: user.imageCldPubId,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    const groupByFields = [
      user.id,
      user.name,
      user.email,
      user.emailVerified,
      user.image,
      user.role,
      user.imageCldPubId,
      user.createdAt,
      user.updatedAt,
    ];

    const countResult =
      role === "teacher"
        ? await db
            .select({ count: sql<number>`count(distinct ${user.id})` })
            .from(user)
            .leftJoin(classes, eq(user.id, classes.teacherId))
            .where(and(eq(user.role, role), eq(classes.id, classId)))
        : await db
            .select({ count: sql<number>`count(distinct ${user.id})` })
            .from(user)
            .leftJoin(enrollments, eq(user.id, enrollments.studentId))
            .where(and(eq(user.role, role), eq(enrollments.classId, classId)));

    const totalCount = countResult[0]?.count ?? 0;

    const usersList =
      role === "teacher"
        ? await db
            .select(baseSelect)
            .from(user)
            .leftJoin(classes, eq(user.id, classes.teacherId))
            .where(and(eq(user.role, role), eq(classes.id, classId)))
            .groupBy(...groupByFields)
            .orderBy(desc(user.createdAt))
            .limit(limitPerPage)
            .offset(offset)
        : await db
            .select(baseSelect)
            .from(user)
            .leftJoin(enrollments, eq(user.id, enrollments.studentId))
            .where(and(eq(user.role, role), eq(enrollments.classId, classId)))
            .groupBy(...groupByFields)
            .orderBy(desc(user.createdAt))
            .limit(limitPerPage)
            .offset(offset);

    res.status(200).json({
      data: usersList,
      pagination: {
        page: currentPage,
        limit: limitPerPage,
        total: totalCount,
        totalPages: Math.ceil(totalCount / limitPerPage),
      },
    });
  } catch (error) {
    console.error("GET /classes/:id/users error:", error);
    res.status(500).json({ error: "Failed to fetch class users" });
  }
});

const VALID_CLASS_STATUSES = ["active", "inactive", "archived"] as const;

const updateClass = async (req: express.Request, res: express.Response) => {
  try {
    const classId = Number(req.params.id);
    if (!Number.isInteger(classId) || classId <= 0) {
      return res.status(400).json({ error: "Invalid class id" });
    }

    const [existing] = await db
      .select()
      .from(classes)
      .where(eq(classes.id, classId));

    if (!existing) {
      return res.status(404).json({ error: "Class not found" });
    }

    if (req.user?.role === "teacher" && existing.teacherId !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Teachers can only edit their own classes" });
    }

    const {
      name,
      teacherId,
      subjectId,
      capacity,
      description,
      status,
      bannerUrl,
      bannerCldPubId,
      schedules,
    } = req.body ?? {};

    if (
      req.user?.role === "teacher" &&
      teacherId !== undefined &&
      teacherId !== req.user.id
    ) {
      return res
        .status(403)
        .json({ error: "Teachers cannot reassign a class to another teacher" });
    }

    const updates: Partial<typeof classes.$inferInsert> = {};

    if (typeof name === "string") updates.name = name.trim();
    if (typeof teacherId === "string") updates.teacherId = teacherId;
    if (subjectId !== undefined) {
      const parsedSubjectId = Number(subjectId);
      if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
        return res.status(400).json({ error: "Invalid subjectId" });
      }
      updates.subjectId = parsedSubjectId;
    }
    if (capacity !== undefined) {
      const parsedCapacity = Number(capacity);
      if (!Number.isInteger(parsedCapacity) || parsedCapacity <= 0) {
        return res.status(400).json({ error: "Capacity must be a positive integer" });
      }
      updates.capacity = parsedCapacity;
    }
    if (description !== undefined) {
      updates.description = typeof description === "string" ? description.trim() : null;
    }
    if (status !== undefined) {
      if (!VALID_CLASS_STATUSES.includes(status)) {
        return res.status(400).json({ error: "Invalid class status" });
      }
      updates.status = status;
    }
    if (bannerUrl !== undefined) updates.bannerUrl = bannerUrl || null;
    if (bannerCldPubId !== undefined) updates.bannerCldPubId = bannerCldPubId || null;
    if (Array.isArray(schedules)) updates.schedules = schedules;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields provided for update" });
    }

    const [updated] = await db
      .update(classes)
      .set(updates)
      .where(eq(classes.id, classId))
      .returning();

    res.status(200).json({ data: updated });
  } catch (error: unknown) {
    const pgCode = (error as { code?: string })?.code;
    if (pgCode === "23503") {
      return res.status(400).json({ error: "Invalid subjectId or teacherId" });
    }
    console.error("UPDATE /classes/:id error:", error);
    res.status(500).json({ error: "Failed to update class" });
  }
};

router.patch("/:id", requireRole("teacher", "admin"), updateClass);
router.put("/:id", requireRole("teacher", "admin"), updateClass);

router.delete("/:id", requireRole("teacher", "admin"), async (req, res) => {
  try {
    const classId = Number(req.params.id);
    if (!Number.isInteger(classId) || classId <= 0) {
      return res.status(400).json({ error: "Invalid class id" });
    }

    const [existing] = await db
      .select({ id: classes.id, teacherId: classes.teacherId })
      .from(classes)
      .where(eq(classes.id, classId));

    if (!existing) {
      return res.status(404).json({ error: "Class not found" });
    }

    if (req.user?.role === "teacher" && existing.teacherId !== req.user.id) {
      return res
        .status(403)
        .json({ error: "Teachers can only delete their own classes" });
    }

    const [deleted] = await db
      .delete(classes)
      .where(eq(classes.id, classId))
      .returning();

    res.status(200).json({ data: deleted });
  } catch (error) {
    console.error("DELETE /classes/:id error:", error);
    res.status(500).json({ error: "Failed to delete class" });
  }
});

export default router;