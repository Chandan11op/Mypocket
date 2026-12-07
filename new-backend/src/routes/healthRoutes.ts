import { Router } from 'express';
import { env } from '../config/env';
import { getLastSuccessfulPing, pingDatabase } from '../database/connection';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'OK',
    data: { status: 'alive', uptime: process.uptime() },
    meta: null,
  });
});

router.get('/health/ready', async (_req, res) => {
  const ready = await pingDatabase();
  if (!ready) {
    return res.status(503).json({
      success: false,
      message: 'Database not ready',
      code: 'NOT_READY',
      data: { db: 'disconnected' },
      meta: null,
    });
  }
  return res.status(200).json({
    success: true,
    message: 'Ready',
    data: { db: 'connected' },
    meta: null,
  });
});

router.get('/health/details', async (req, res) => {
  const token = req.headers['x-health-token'] || req.query.token;
  if (!env.HEALTH_DETAILS_TOKEN || token !== env.HEALTH_DETAILS_TOKEN) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
      code: 'FORBIDDEN',
      data: null,
      meta: null,
    });
  }

  const dbConnected = await pingDatabase();
  return res.status(200).json({
    success: true,
    message: 'Operational diagnostics',
    data: {
      db_connected: dbConnected,
      last_successful_ping: getLastSuccessfulPing(),
      uptime_seconds: process.uptime(),
      memory_usage: process.memoryUsage(),
      version: '2.0.0',
    },
    meta: null,
  });
});

export default router;
