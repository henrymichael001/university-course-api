import Student from './Student.js';
import Course from './Course.js';
import Enrollment from './Enrollment.js';

Student.hasMany(Enrollment, { foreignKey: 'studentId', onDelete: 'CASCADE' });
Enrollment.belongsTo(Student, { foreignKey: 'studentId' });

Course.hasMany(Enrollment, { foreignKey: 'courseId', onDelete: 'CASCADE' });
Enrollment.belongsTo(Course, { foreignKey: 'courseId' });

export { Student, Course, Enrollment };