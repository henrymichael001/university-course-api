import { DataTypes } from 'sequelize';
import sequelize from '../config/database.js';

const Enrollment = sequelize.define('Enrollment', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  semester: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.ENUM('REGISTERED', 'COMPLETED', 'DROPPED'), defaultValue: 'REGISTERED' },
  grade: { type: DataTypes.STRING, allowNull: true },
  aiAuditNote: { type: DataTypes.TEXT, allowNull: true }
});

export default Enrollment;