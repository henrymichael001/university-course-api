import 'dotenv/config';
import express from 'express';
import sequelize from './src/config/database.js';
import './src/models/index.js';
import authRoutes from './src/routes/authRoutes.js';
import courseRoutes from './src/routes/courseRoutes.js';
import enrollmentRoutes from './src/routes/enrollmentRoutes.js';

const app = express();

app.use(express.json());

app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Smart University Course Registration & Prerequisite Audit API is running.'
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1/enrollments', enrollmentRoutes);

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found.`
  });
});

// Global error handler (Sequelize constraints, invalid JSON, unexpected errors)
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON payload in request body.'
    });
  }

  if (err.name === 'SequelizeUniqueConstraintError') {
    const details = err.errors?.map((e) => e.message).join(', ');
    return res.status(409).json({
      success: false,
      message: details || 'Duplicate record violates a unique constraint.'
    });
  }

  if (
    err.name === 'SequelizeValidationError' ||
    err.name === 'SequelizeForeignKeyConstraintError' ||
    err.name === 'SequelizeDatabaseError'
  ) {
    const details = err.errors?.map((e) => e.message).join(', ');
    return res.status(400).json({
      success: false,
      message: details || err.message || 'Invalid database input.'
    });
  }

  console.error('Unhandled API error:', err);
  return res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Internal server error.'
  });
});

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
  }
};

startServer();