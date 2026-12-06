import { Course } from '../models/index.js';

export const getAllCourses = async (req, res) => {
  try {
    const courses = await Course.findAll({
      order: [['courseCode', 'ASC']]
    });

    return res.status(200).json({
      success: true,
      count: courses.length,
      data: courses
    });
  } catch (error) {
    console.error('Error fetching courses:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve courses.'
    });
  }
};

export const createCourse = async (req, res) => {
  try {
    const { courseCode, title, creditUnits, prerequisiteCode } = req.body;

    if (!courseCode || !title || !creditUnits) {
      return res.status(400).json({
        success: false,
        message: 'courseCode, title, and creditUnits are required.'
      });
    }

    const normalizedCode = courseCode.trim().toUpperCase();

    const existingCourse = await Course.findOne({ where: { courseCode: normalizedCode } });
    if (existingCourse) {
      return res.status(409).json({
        success: false,
        message: `Course with code ${normalizedCode} already exists.`
      });
    }

    let verifiedPrereqCode = null;
    if (prerequisiteCode) {
      const normalizedPrereq = prerequisiteCode.trim().toUpperCase();
      const prereqCourse = await Course.findOne({ where: { courseCode: normalizedPrereq } });

      if (!prereqCourse) {
        return res.status(404).json({
          success: false,
          message: `Specified prerequisite course (${normalizedPrereq}) was not found.`
        });
      }

      verifiedPrereqCode = prereqCourse.courseCode;
    }

    const newCourse = await Course.create({
      courseCode: normalizedCode,
      title: title.trim(),
      creditUnits,
      prerequisiteCode: verifiedPrereqCode
    });

    return res.status(201).json({
      success: true,
      message: 'Course created successfully!',
      data: newCourse
    });
  } catch (error) {
    console.error('Error creating course:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to create course.'
    });
  }
};