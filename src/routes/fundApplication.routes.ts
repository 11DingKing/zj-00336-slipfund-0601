import { Router, Request, Response } from 'express';
import * as appService from '../services/fundApplication.service';
import { ApplicationStatus } from '../types';

const router = Router();

router.get('/pool', (_req: Request, res: Response) => {
  try {
    res.json({ code: 0, data: appService.getPoolInfo() });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.get('/', (req: Request, res: Response) => {
  try {
    const params: { status?: ApplicationStatus; unit_id?: number; batch_no?: string } = {};
    if (req.query.status) params.status = req.query.status as ApplicationStatus;
    if (req.query.unit_id) params.unit_id = Number(req.query.unit_id);
    if (req.query.batch_no) params.batch_no = req.query.batch_no as string;
    res.json({ code: 0, data: appService.getAllApplications(params) });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.get('/:id', (req: Request, res: Response) => {
  try {
    const app = appService.getApplicationById(Number(req.params.id));
    if (!app) return res.status(404).json({ code: 1, message: '不存在' });
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/', (req: Request, res: Response) => {
  try {
    const app = appService.createDraftApplication(req.body);
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.put('/:id', (req: Request, res: Response) => {
  try {
    const app = appService.updateDraft(Number(req.params.id), req.body);
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/:id/submit', (req: Request, res: Response) => {
  try {
    const app = appService.submitApplication(Number(req.params.id));
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/:id/review', (req: Request, res: Response) => {
  try {
    const app = appService.reviewApplication(Number(req.params.id), req.body);
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/:id/disburse', (req: Request, res: Response) => {
  try {
    const app = appService.disburse(Number(req.params.id), req.body);
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.put('/:id/plans', (req: Request, res: Response) => {
  try {
    const app = appService.setDisbursementPlans(Number(req.params.id), req.body.plans);
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/:id/plans', (req: Request, res: Response) => {
  try {
    const plan = appService.addDisbursementPlan(Number(req.params.id), req.body);
    res.json({ code: 0, data: plan });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.put('/plans/:planId', (req: Request, res: Response) => {
  try {
    const plan = appService.updateDisbursementPlan(Number(req.params.planId), req.body);
    res.json({ code: 0, data: plan });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.delete('/plans/:planId', (req: Request, res: Response) => {
  try {
    appService.deleteDisbursementPlan(Number(req.params.planId));
    res.json({ code: 0, message: '删除成功' });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/:id/terminate', (req: Request, res: Response) => {
  try {
    const app = appService.terminateApplication(Number(req.params.id), req.body);
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.post('/:id/settle', (req: Request, res: Response) => {
  try {
    const app = appService.settleApplication(Number(req.params.id), req.body);
    res.json({ code: 0, data: app });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

router.delete('/:id', (req: Request, res: Response) => {
  try {
    appService.removeApplication(Number(req.params.id));
    res.json({ code: 0, message: '删除成功' });
  } catch (e: any) {
    res.status(400).json({ code: 1, message: e.message });
  }
});

export default router;
