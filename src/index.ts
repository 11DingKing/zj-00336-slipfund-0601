import express from 'express';
import cors from 'cors';
import { initDatabase } from './db/database';
import maintenanceUnitRoutes from './routes/maintenanceUnit.routes';
import fundApplicationRoutes from './routes/fundApplication.routes';
import statisticsRoutes from './routes/statistics.routes';

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

initDatabase();

app.get('/api/health', (_req, res) => {
  res.json({ code: 0, message: '防滑改造专项经费管理系统运行正常', timestamp: new Date().toISOString() });
});

app.use('/api/units', maintenanceUnitRoutes);
app.use('/api/applications', fundApplicationRoutes);
app.use('/api/statistics', statisticsRoutes);

app.use((err: any, _req: any, res: any, _next: any) => {
  console.error(err);
  res.status(500).json({ code: 1, message: err.message || '服务器错误' });
});

app.listen(PORT, () => {
  console.log(`\n========================================`);
  console.log(`  防滑改造专项经费管理系统 服务端已启动`);
  console.log(`  端口: ${PORT}`);
  console.log(`  健康检查: http://localhost:${PORT}/api/health`);
  console.log(`========================================\n`);
});

export default app;
