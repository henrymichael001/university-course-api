import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Student } from '../models/index.js';

export const register = async (req, res) => {
  try {
    const { matricNo, fullName, email, password, level, role } = req.body;

    const existingUser = await Student.findOne({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Email is already registered.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newStudent = await Student.create({
      matricNo,
      fullName,
      email,
      password: hashedPassword,
      level: level || 100,
      role: role || 'student'
    });

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully!',
      data: {
        id: newStudent.id,
        matricNo: newStudent.matricNo,
        fullName: newStudent.fullName,
        email: newStudent.email,
        level: newStudent.level,
        role: newStudent.role
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const student = await Student.findOne({ where: { email } });
    if (!student) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, student.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const token = jwt.sign(
      { id: student.id, email: student.email, role: student.role },
      process.env.JWT_SECRET,
      { expiresIn: '1d' }
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful!',
      token,
      data: {
        id: student.id,
        fullName: student.fullName,
        email: student.email,
        role: student.role
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};