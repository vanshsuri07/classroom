import express from "express";
import { and, count, eq, getTableColumns } from "drizzle-orm";

import { db } from "../db/index.js";
import { requireRole } from "../middleware/auth.js";
import { classes, departments, enrollments, subjects, user } from "../db/schema/index.js";
import { z } from "zod";

const router = express.Router();

const createEnrollmentSchema = z.object({
  classId: z.coerce.number().int().positive(),
  studentId: z.string().min(1),
});

const joinEnrollmentSchema = z.object({
  inviteCode: z.string().trim().min(1),
  studentId: z.string().min(1),
});

const getEnrollmentDetails = async (enrollmentId: number) => {
  const [enrollment] = await db
    .select({
      ...getTableColumns(enrollments),
      class: {
        ...getTableColumns(classes),
      },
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
    .from(enrollments)
    .leftJoin(classes, eq(enrollments.classId, classes.id))
    .leftJoin(subjects, eq(classes.subjectId, subjects.id))
    .leftJoin(departments, eq(subjects.departmentId, departments.id))
    .leftJoin(user, eq(classes.teacherId, user.id))
    .where(eq(enrollments.id, enrollmentId));

  return enrollment;
};

type EnrollResult =
  | { ok: true; enrollmentId: number }
  | { ok: false; status: number; error: string };

/**
 * Enrolls a student in a class, enforcing the class rules in one transaction:
 * the class must be active, the student must not already be enrolled, and the
 * class must have a free seat. The class row is locked (FOR UPDATE) so two
 * simultaneous requests cannot both take the last seat.
 */
const enrollStudent = (classId: number, studentId: string): Promise<EnrollResult> =>
  db.transaction(async (tx): Promise<EnrollResult> => {
    const [classRecord] = await tx
      .select()
      .from(classes)
      .where(eq(classes.id, classId))
      .for("update");

    if (!classRecord) return { ok: false, status: 404, error: "Class not found" };

    if (classRecord.status !== "active") {
      return { ok: false, status: 409, error: "This class is not open for enrollment" };
    }

    const [student] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.id, studentId));

    if (!student) return { ok: false, status: 404, error: "Student not found" };

    const [existingEnrollment] = await tx
      .select({ id: enrollments.id })
      .from(enrollments)
      .where(and(eq(enrollments.classId, classId), eq(enrollments.studentId, studentId)));

    if (existingEnrollment) {
      return { ok: false, status: 409, error: "Student already enrolled in class" };
    }

    const [seats] = await tx
      .select({ taken: count() })
      .from(enrollments)
      .where(eq(enrollments.classId, classId));

    if ((seats?.taken ?? 0) >= classRecord.capacity) {
      return { ok: false, status: 409, error: "This class is full" };
    }

    const [created] = await tx
      .insert(enrollments)
      .values({ classId, studentId })
      .returning({ id: enrollments.id });

    if (!created) return { ok: false, status: 500, error: "Failed to create enrollment" };

    return { ok: true, enrollmentId: created.id };
  });

// Create enrollment (teacher/admin enrolling a student)
router.post("/", requireRole("teacher", "admin"), async (req, res) => {
  try {
    const parsedBody = createEnrollmentSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({
        error: "Invalid request body",
        details: parsedBody.error.issues.map(({ path, message }) => ({ path, message })),
      });
    }

    const { classId, studentId } = parsedBody.data;
    const result = await enrollStudent(Number(classId), String(studentId));
    if (!result.ok) return res.status(result.status).json({ error: result.error });

    const enrollment = await getEnrollmentDetails(result.enrollmentId);
    res.status(201).json({ data: enrollment });
  } catch (error) {
    console.error("POST /enrollments error:", error);
    res.status(500).json({ error: "Failed to create enrollment" });
  }
});

// Join class by invite code (student enrolling themselves)
router.post("/join", async (req, res) => {
  try {
    const parsedBody = joinEnrollmentSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({
        error: "Invalid request body",
        details: parsedBody.error.issues.map(({ path, message }) => ({ path, message })),
      });
    }

    const { inviteCode, studentId } = parsedBody.data;

    // A student may only enroll themselves; admins may enroll anyone.
    if (req.user?.role !== "admin" && studentId !== req.user?.id) {
      return res.status(403).json({ error: "You can only join classes as yourself" });
    }

    const [classRecord] = await db
      .select({ id: classes.id })
      .from(classes)
      .where(eq(classes.inviteCode, inviteCode));

    if (!classRecord) return res.status(404).json({ error: "Class not found" });

    const result = await enrollStudent(classRecord.id, String(studentId));
    if (!result.ok) return res.status(result.status).json({ error: result.error });

    const enrollment = await getEnrollmentDetails(result.enrollmentId);
    res.status(201).json({ data: enrollment });
  } catch (error) {
    console.error("POST /enrollments/join error:", error);
    res.status(500).json({ error: "Failed to join class" });
  }
});

// List enrollments (scoped: students see their own, teachers/admins can filter by classId/studentId)
router.get("/", async (req, res) => {
  try {
    const { classId, studentId } = req.query;
    const conditions = [];

    if (classId !== undefined) {
      const parsedClassId = Number(classId);
      if (!Number.isInteger(parsedClassId) || parsedClassId <= 0) {
        return res.status(400).json({ error: "Invalid classId" });
      }
      conditions.push(eq(enrollments.classId, parsedClassId));
    }

    if (req.user?.role === "student" && req.user.id) {
      conditions.push(eq(enrollments.studentId, req.user.id));
    } else if (typeof studentId === "string" && studentId) {
      conditions.push(eq(enrollments.studentId, studentId));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const rows = await db
      .select({
        ...getTableColumns(enrollments),
        class: { ...getTableColumns(classes) },
        subject: { ...getTableColumns(subjects) },
      })
      .from(enrollments)
      .leftJoin(classes, eq(enrollments.classId, classes.id))
      .leftJoin(subjects, eq(classes.subjectId, subjects.id))
      .where(whereClause);

    res.status(200).json({ data: rows });
  } catch (error) {
    console.error("GET /enrollments error:", error);
    res.status(500).json({ error: "Failed to fetch enrollments" });
  }
});

// Unenroll by enrollment ID (admin, class teacher, or the enrolled student)
router.delete("/:id", async (req, res) => {
  try {
    const enrollmentId = Number(req.params.id);
    if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
      return res.status(400).json({ error: "Invalid enrollment id" });
    }

    const [existing] = await db
      .select({
        id: enrollments.id,
        studentId: enrollments.studentId,
        classId: enrollments.classId,
        teacherId: classes.teacherId,
      })
      .from(enrollments)
      .leftJoin(classes, eq(enrollments.classId, classes.id))
      .where(eq(enrollments.id, enrollmentId));

    if (!existing) {
      return res.status(404).json({ error: "Enrollment not found" });
    }

    const canUnenroll =
      req.user?.role === "admin" ||
      existing.studentId === req.user?.id ||
      (req.user?.role === "teacher" && existing.teacherId === req.user.id);

    if (!canUnenroll) {
      return res
        .status(403)
        .json({ error: "You do not have permission to remove this enrollment" });
    }

    const [deleted] = await db
      .delete(enrollments)
      .where(eq(enrollments.id, enrollmentId))
      .returning();

    res.status(200).json({ data: deleted });
  } catch (error) {
    console.error("DELETE /enrollments/:id error:", error);
    res.status(500).json({ error: "Failed to remove enrollment" });
  }
});

// Unenroll a student from a class by classId and studentId
router.delete("/class/:classId/student/:studentId", async (req, res) => {
  try {
    const classId = Number(req.params.classId);
    const studentId = String(req.params.studentId);

    if (!Number.isInteger(classId) || classId <= 0 || !studentId) {
      return res.status(400).json({ error: "Invalid classId or studentId" });
    }

    const [classRecord] = await db
      .select({ id: classes.id, teacherId: classes.teacherId })
      .from(classes)
      .where(eq(classes.id, classId));

    if (!classRecord) {
      return res.status(404).json({ error: "Class not found" });
    }

    const canUnenroll =
      req.user?.role === "admin" ||
      studentId === req.user?.id ||
      (req.user?.role === "teacher" && classRecord.teacherId === req.user.id);

    if (!canUnenroll) {
      return res
        .status(403)
        .json({ error: "You do not have permission to unenroll this student" });
    }

    const [deleted] = await db
      .delete(enrollments)
      .where(and(eq(enrollments.classId, classId), eq(enrollments.studentId, studentId)))
      .returning();

    if (!deleted) {
      return res.status(404).json({ error: "Enrollment not found" });
    }

    res.status(200).json({ data: deleted });
  } catch (error) {
    console.error("DELETE /enrollments/class/:classId/student/:studentId error:", error);
    res.status(500).json({ error: "Failed to unenroll student" });
  }
});

export default router;
