import { Course, Enrollment, Student } from '../models/index.js';
import { generateAuditSummary } from '../services/aiAuditService.js';
import { sendRegistrationSlip } from '../services/mailerService.js';

function getMaxSemesterCredits() {
  const parsed = Number(process.env.MAX_SEMESTER_CREDITS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 24;
}

async function buildStudentAuditSnapshot(studentId, semesterFilter = null) {
  const [student, allCourses, enrollments] = await Promise.all([
    Student.findByPk(studentId, {
      attributes: ['id', 'fullName', 'email', 'matricNo', 'role']
    }),
    Course.findAll({
      attributes: ['id', 'courseCode', 'title', 'creditUnits', 'prerequisiteCode'],
      order: [['courseCode', 'ASC']]
    }),
    Enrollment.findAll({
      where: { studentId },
      include: [
        {
          model: Course,
          attributes: ['id', 'courseCode', 'title', 'creditUnits', 'prerequisiteCode']
        }
      ],
      order: [['id', 'ASC']]
    })
  ]);

  const completedEnrollments = enrollments.filter((e) => e.status === 'COMPLETED' && e.Course);
  const completedCourseCodes = new Set(
    completedEnrollments.map((e) => e.Course.courseCode.toUpperCase())
  );

  const completedCourses = completedEnrollments.map((e) => ({
    enrollmentId: e.id,
    courseId: e.courseId,
    courseCode: e.Course.courseCode,
    title: e.Course.title,
    creditUnits: Number(e.Course.creditUnits || 0),
    semester: e.semester,
    grade: e.grade ?? null,
    aiAuditNote: e.aiAuditNote ?? null
  }));

  const earnedCredits = completedCourses.reduce((sum, c) => sum + c.creditUnits, 0);

  const registeredEnrollments = enrollments.filter((e) => {
    if (e.status !== 'REGISTERED' || !e.Course) return false;
    if (semesterFilter && e.semester !== semesterFilter) return false;
    return true;
  });

  const registeredCourses = registeredEnrollments.map((e) => ({
    enrollmentId: e.id,
    courseId: e.courseId,
    courseCode: e.Course.courseCode,
    title: e.Course.title,
    creditUnits: Number(e.Course.creditUnits || 0),
    semester: e.semester,
    aiAuditNote: e.aiAuditNote ?? null
  }));

  const registeredCredits = registeredCourses.reduce((sum, c) => sum + c.creditUnits, 0);

  const activeOrCompletedCourseIds = new Set(
    enrollments
      .filter((e) => e.status === 'COMPLETED' || e.status === 'REGISTERED')
      .map((e) => e.courseId)
  );

  const eligibleCourses = [];
  const lockedCourses = [];

  for (const course of allCourses) {
    if (activeOrCompletedCourseIds.has(course.id)) {
      continue;
    }

    const prereqCode = course.prerequisiteCode ? course.prerequisiteCode.trim().toUpperCase() : null;
    const isMet = !prereqCode || completedCourseCodes.has(prereqCode);

    if (isMet) {
      eligibleCourses.push({
        id: course.id,
        courseCode: course.courseCode,
        title: course.title,
        creditUnits: Number(course.creditUnits || 0),
        prerequisiteCode: course.prerequisiteCode ?? null
      });
    } else {
      lockedCourses.push({
        id: course.id,
        courseCode: course.courseCode,
        title: course.title,
        creditUnits: Number(course.creditUnits || 0),
        prerequisiteCode: course.prerequisiteCode,
        missingPrerequisite: course.prerequisiteCode
      });
    }
  }

  return {
    student,
    completedCourses,
    earnedCredits,
    registeredCourses,
    registeredCredits,
    eligibleCourses,
    lockedCourses
  };
}

// POST /api/v1/enrollments (Protected: student)
export const enrollInCourse = async (req, res, next) => {
  try {
    const studentId = req.user.id;
    const { courseId, semester } = req.body;
    const targetSemester = semester ? String(semester).trim() : '2026/2027-1';

    if (!courseId) {
      return res.status(400).json({
        success: false,
        message: 'courseId is required.'
      });
    }

    const course = await Course.findByPk(courseId);

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found.'
      });
    }

    // Check existing enrollment (allow re-enrollment if previously DROPPED)
    const existingEnrollment = await Enrollment.findOne({
      where: { studentId, courseId: course.id }
    });

    if (existingEnrollment && existingEnrollment.status !== 'DROPPED') {
      return res.status(409).json({
        success: false,
        message: `You already have an active or completed enrollment (${existingEnrollment.status}) for ${course.courseCode}.`
      });
    }

    // Prerequisite audit via prerequisiteCode
    if (course.prerequisiteCode) {
      const prereqCourse = await Course.findOne({
        where: { courseCode: course.prerequisiteCode }
      });

      if (prereqCourse) {
        const completedPrereq = await Enrollment.findOne({
          where: {
            studentId,
            courseId: prereqCourse.id,
            status: 'COMPLETED'
          }
        });

        if (!completedPrereq) {
          const snapshot = await buildStudentAuditSnapshot(studentId, targetSemester);
          const aiAuditNote = await generateAuditSummary({
            studentName: snapshot.student?.fullName || req.user.fullName || 'Student',
            matricNo: snapshot.student?.matricNo || req.user.matricNo || 'N/A',
            semester: targetSemester,
            completedCourses: snapshot.completedCourses,
            earnedCredits: snapshot.earnedCredits,
            registeredCredits: snapshot.registeredCredits,
            targetCourse: {
              courseCode: course.courseCode,
              title: course.title,
              creditUnits: course.creditUnits,
              prerequisiteCode: course.prerequisiteCode
            },
            auditStatus: 'BLOCKED_PREREQUISITE',
            blockedPrerequisites: [course.prerequisiteCode],
            unlockedCourses: snapshot.eligibleCourses.map((c) => c.courseCode),
            notes: `Blocked enrollment in ${course.courseCode} because ${course.prerequisiteCode} is not COMPLETED.`
          });

          return res.status(400).json({
            success: false,
            message: `Prerequisite audit failed: you must complete ${course.prerequisiteCode} before enrolling in ${course.courseCode}.`,
            missingPrerequisite: course.prerequisiteCode,
            aiAuditNote
          });
        }
      }
    }

    // Enforce semester credit unit cap
    const maxCredits = getMaxSemesterCredits();
    const semesterEnrollments = await Enrollment.findAll({
      where: {
        studentId,
        semester: targetSemester,
        status: 'REGISTERED'
      },
      include: [{ model: Course, attributes: ['creditUnits'] }]
    });

    const currentSemesterCredits = semesterEnrollments.reduce(
      (sum, item) => sum + Number(item.Course?.creditUnits || 0),
      0
    );
    const requestedCredits = Number(course.creditUnits || 0);
    const projectedCredits = currentSemesterCredits + requestedCredits;

    if (projectedCredits > maxCredits) {
      return res.status(400).json({
        success: false,
        message: `Credit limit exceeded for ${targetSemester}: current ${currentSemesterCredits} + ${requestedCredits} requested = ${projectedCredits} units (max ${maxCredits}).`,
        currentCredits: currentSemesterCredits,
        requestedCredits,
        maxCredits
      });
    }

    let enrollment;
    const isReEnrollment = Boolean(existingEnrollment && existingEnrollment.status === 'DROPPED');

    if (isReEnrollment) {
      existingEnrollment.semester = targetSemester;
      existingEnrollment.status = 'REGISTERED';
      existingEnrollment.grade = null;
      existingEnrollment.aiAuditNote = `Re-enrolled in ${course.courseCode} for ${targetSemester} after previous DROPPED status.`;
      await existingEnrollment.save();
      enrollment = existingEnrollment;
    } else {
      enrollment = await Enrollment.create({
        studentId,
        courseId: course.id,
        semester: targetSemester,
        status: 'REGISTERED'
      });
    }

    const student = await Student.findByPk(studentId, {
      attributes: ['id', 'fullName', 'email', 'matricNo']
    });

    const mailResult = await sendRegistrationSlip({
      student: student || req.user,
      course,
      enrollment
    });

    return res.status(201).json({
      success: true,
      message: isReEnrollment
        ? `Re-enrolled in ${course.courseCode} - ${course.title}!`
        : `Enrolled in ${course.courseCode} - ${course.title}!`,
      reEnrolled: isReEnrollment,
      slipDispatched: Boolean(mailResult?.dispatched),
      data: enrollment
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/v1/enrollments/my-courses (Protected: authenticated user)
export const getMyEnrollments = async (req, res, next) => {
  try {
    const enrollments = await Enrollment.findAll({
      where: { studentId: req.user.id },
      include: [
        {
          model: Course,
          attributes: ['id', 'courseCode', 'title', 'creditUnits', 'prerequisiteCode']
        }
      ],
      order: [['id', 'ASC']]
    });

    return res.status(200).json({
      success: true,
      count: enrollments.length,
      data: enrollments
    });
  } catch (error) {
    return next(error);
  }
};

// GET /api/v1/enrollments/audit (Protected: student, admin, or advisor)
export const getAcademicAudit = async (req, res, next) => {
  try {
    const requestedStudentId = req.query.studentId ? Number(req.query.studentId) : req.user.id;
    if (!Number.isInteger(requestedStudentId) || requestedStudentId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'studentId must be a valid positive integer.'
      });
    }

    const isPrivileged = ['admin', 'advisor'].includes(String(req.user.role || '').toLowerCase());

    if (!isPrivileged && requestedStudentId !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only view your own academic audit.'
      });
    }

    const semesterFilter = req.query.semester ? String(req.query.semester).trim() : null;
    const snapshot = await buildStudentAuditSnapshot(requestedStudentId, semesterFilter);

    if (!snapshot.student) {
      return res.status(404).json({
        success: false,
        message: 'Student record not found.'
      });
    }

    const aiSummary = await generateAuditSummary({
      studentName: snapshot.student.fullName,
      matricNo: snapshot.student.matricNo,
      semester: semesterFilter || 'ALL_SEMESTERS',
      completedCourses: snapshot.completedCourses,
      earnedCredits: snapshot.earnedCredits,
      registeredCredits: snapshot.registeredCredits,
      auditStatus: 'ACADEMIC_AUDIT',
      blockedPrerequisites: snapshot.lockedCourses.map(
        (c) => `${c.courseCode} (needs ${c.missingPrerequisite})`
      ),
      unlockedCourses: snapshot.eligibleCourses.map((c) => c.courseCode)
    });

    return res.status(200).json({
      success: true,
      data: {
        student: snapshot.student,
        semesterFilter,
        maxSemesterCredits: getMaxSemesterCredits(),
        earnedCredits: snapshot.earnedCredits,
        registeredCredits: snapshot.registeredCredits,
        completedCourses: snapshot.completedCourses,
        registeredCourses: snapshot.registeredCourses,
        eligibleCourses: snapshot.eligibleCourses,
        lockedCourses: snapshot.lockedCourses,
        aiSummary
      }
    });
  } catch (error) {
    return next(error);
  }
};

// PATCH /api/v1/enrollments/:id/status (Protected: admin or advisor)
export const updateEnrollmentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const normalizedStatus = req.body.status ? String(req.body.status).trim().toUpperCase() : '';
    const allowedStatuses = ['REGISTERED', 'COMPLETED', 'DROPPED'];

    if (!allowedStatuses.includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        message: `Status must be one of: ${allowedStatuses.join(', ')}.`
      });
    }

    const enrollment = await Enrollment.findByPk(id, {
      include: [
        { model: Student, attributes: ['id', 'fullName', 'matricNo', 'email'] },
        { model: Course, attributes: ['id', 'courseCode', 'title', 'creditUnits', 'prerequisiteCode'] }
      ]
    });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment record not found.'
      });
    }

    enrollment.status = normalizedStatus;
    if (req.body.grade !== undefined) {
      enrollment.grade = req.body.grade;
    }

    if (req.body.aiAuditNote !== undefined) {
      enrollment.aiAuditNote = req.body.aiAuditNote;
    } else {
      const snapshot = await buildStudentAuditSnapshot(enrollment.studentId, enrollment.semester);
      const unlockedAfterChange =
        normalizedStatus === 'COMPLETED' && enrollment.Course
          ? snapshot.eligibleCourses
              .filter(
                (c) =>
                  c.prerequisiteCode &&
                  c.prerequisiteCode.toUpperCase() === enrollment.Course.courseCode.toUpperCase()
              )
              .map((c) => c.courseCode)
          : [];

      enrollment.aiAuditNote = await generateAuditSummary({
        studentName: enrollment.Student?.fullName || 'Student',
        matricNo: enrollment.Student?.matricNo || 'N/A',
        semester: enrollment.semester,
        completedCourses: snapshot.completedCourses,
        earnedCredits: snapshot.earnedCredits,
        registeredCredits: snapshot.registeredCredits,
        targetCourse: enrollment.Course
          ? {
              courseCode: enrollment.Course.courseCode,
              title: enrollment.Course.title,
              creditUnits: enrollment.Course.creditUnits,
              prerequisiteCode: enrollment.Course.prerequisiteCode
            }
          : null,
        auditStatus: `STATUS_${normalizedStatus}`,
        unlockedCourses: unlockedAfterChange,
        notes: `Enrollment #${enrollment.id} status updated to ${normalizedStatus}${
          req.body.grade ? ` (grade: ${req.body.grade})` : ''
        }.`
      });
    }

    await enrollment.save();

    return res.status(200).json({
      success: true,
      message: `Enrollment status updated to "${normalizedStatus}".`,
      data: enrollment
    });
  } catch (error) {
    return next(error);
  }
};