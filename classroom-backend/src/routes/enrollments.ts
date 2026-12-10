import express from "express";
import { and, count, eq, getTableColumns } from "drizzle-orm";

import { db } from "../db/index.js";
import { requireRole } from "../middleware/auth.js";
import { classes, departments, enrollments, subjects, user } from "../db/schema/index.js";

const router = express.Router();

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
    const { classId, studentId } = req.body;

    if (!classId || !studentId) {
      return res
        .status(400)
        .json({ error: "classId and studentId are required" });
    }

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
    const { inviteCode, studentId } = req.body;

    // A student may only enroll themselves; admins may enroll anyone.
    if (req.user?.role !== "admin" && studentId !== req.user?.id) {
      return res.status(403).json({ error: "You can only join classes as yourself" });
    }

    if (!inviteCode || !studentId) {
      return res
        .status(400)
        .json({ error: "inviteCode and studentId are required" });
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

export default router;
