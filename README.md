# Smart University Course Registration & Prerequisite Audit API

Pure backend RESTful API built with **Node.js (ES Modules)**, **Express**, **Sequelize**, and **MySQL**, featuring **Groq AI** academic audit summaries (`aiAuditService.js`) and **Nodemailer** registration slip emails (`mailerService.js`).

- **Student:** Henry Michael (`BAD/2026/TC-9/0125`)
- **Supervisor / Team Lead:** Oluwatobi Adelabu
- **Base URL:** `http://localhost:5000`

---

## 1. Key Features & Business Rules

- **User Registration & Login:** Registers user accounts and issues JWT bearer tokens for role-based access (`student`, `advisor`, `admin`).
- **Course Management:** Allows `admin` and `advisor` accounts to create courses with credit units and optional `prerequisiteCode`, and lets authenticated users list or fetch courses.
- **Prerequisite Enforcement:** Blocks enrollment (`400`) when a course defines a `prerequisiteCode` that the student has not yet `COMPLETED`, returning prerequisite and audit details.
- **Semester Credit Cap:** Enforces `MAX_SEMESTER_CREDITS` (default `24`) per semester across active `REGISTERED` courses and rejects enrollments (`400`) that exceed the cap.
- **Duplicate & Re-Enrollment Lifecycle:** Returns `409` if a student already has a `REGISTERED` or `COMPLETED` enrollment for the course, and reactivates the record (`201`, `reEnrolled: true`) if the previous status was `DROPPED`.
- **Groq AI Academic Audit:** Calculates earned credits, registered credits, eligible courses, and locked courses (`missingPrerequisite`), generating an `aiSummary` via Groq with an automatic fallback summary when Groq is unconfigured, rate-limited, or times out.
- **Automated Registration Slip Email:** Dispatches a registration slip via Nodemailer on successful `201` enrollment and reports `slipDispatched: true` or `false` without blocking enrollment if SMTP is disabled or fails.

---

## 2. Folder Structure

```text
├── server.js
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── src/
    ├── config/
    │   └── database.js
    ├── controllers/
    │   ├── authController.js
    │   ├── courseController.js
    │   └── enrollmentController.js
    ├── middlewares/
    │   └── authMiddleware.js
    ├── models/
    │   ├── index.js
    │   ├── Student.js
    │   ├── Course.js
    │   └── Enrollment.js
    ├── routes/
    │   ├── authRoutes.js
    │   ├── courseRoutes.js
    │   └── enrollmentRoutes.js
    └── services/
        ├── aiAuditService.js
        └── mailerService.js