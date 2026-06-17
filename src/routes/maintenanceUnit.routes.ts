import { Router, Request, Response } from 'express';
import * as unitService from '../services/maintenanceUnit.service';

const router = Router();

router.get('/', (_req: Request, res: Response) => {
  try {
    const units = unitService.getAllUnits();
    res.json({ code: 0, data: units });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.get('/:id', (req: Request, res: Response) => {
  try {
    const unit = unitService.getUnitById(Number(req.params.id));
    if (!unit) return res.status(404).json({ code: 1, message: '不存在' });
    res.json({ code: 0, data: unit });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/', (req: Request, res: Response) => {
  try {
    const unit = unitService.createUnit(req.body);
    res.json({ code: 0, data: unit });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.put('/:id', (req: Request, res: Response) => {
  try {
    const unit = unitService.updateUnit(Number(req.params.id), req.body);
    res.json({ code: 0, data: unit });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  try {
    unitService.removeUnit(Number(req.params.id));
    res.json({ code: 0, message: '删除成功' });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

export default router;
