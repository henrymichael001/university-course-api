import express from 'express';
import { getAllCourses, createCourse } from '../controllers/courseController.js';
import { protect, authorizeRoles } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get('/', protect, getAllCourses);
router.post('/', protect, authorizeRoles('admin', 'advisor'), createCourse);

export default router;