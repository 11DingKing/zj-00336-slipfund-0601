import { Router, Request, Response } from 'express';
import * as statsService from '../services/statistics.service';

const router = Router();

router.get('/dashboard', (_req: Request, res: Response) => {
  try {
    res.json({ code: 0, data: statsService.getDashboardSummary() });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.get('/by-unit', (_req: Request, res: Response) => {
  try {
    res.json({ code: 0, data: statsService.getStatsByUnit() });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.get('/by-batch', (_req: Request, res: Response) => {
  try {
    res.json({ code: 0, data: statsService.getStatsByBatch() });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

export default router;
