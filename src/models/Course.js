import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Course = sequelize.define('Course', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  courseCode: { type: DataTypes.STRING, allowNull: false, unique: true }, // e.g., CSC301
  title: { type: DataTypes.STRING, allowNull: false },
  creditUnits: { type: DataTypes.INTEGER, allowNull: false },
  prerequisiteCode: { type: DataTypes.STRING, allowNull: true } // e.g., CSC201
});

export default Course;