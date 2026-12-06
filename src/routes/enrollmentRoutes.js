import express from 'express';
import {
  enrollInCourse,
  getMyEnrollments,
  getAcademicAudit,
  updateEnrollmentStatus
} from '../controllers/enrollmentController.js';
import { protect, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/', protect, authorizeRoles('student'), enrollInCourse);
router.get('/my-courses', protect, getMyEnrollments);
router.get('/audit', protect, getAcademicAudit);
router.patch('/:id/status', protect, authorizeRoles('admin', 'advisor'), updateEnrollmentStatus);

export default router;