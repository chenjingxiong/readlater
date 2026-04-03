import 'dotenv/config';
import Fastify from 'fastify';
import fastifyCors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { initDb } from './services/db';
import { articlesRoutes } from './routes/articles';
import { syncRoutes } from './routes/sync';
import { webRoutes } from './routes/web';
import { importRoutes } from './routes/import';

const app = Fastify({ 
  logger: true,
  bodyLimit: 10 * 1024 * 1024, // 10MB
});





async function start() {
  // 初始化数据库
  await initDb();

  // CORS
  await app.register(fastifyCors, {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'DELETE', 'PUT'],
  });

  // 静态文件（Web展示前端）
  await app.register(fastifyStatic, {
    root: path.join(__dirname, '../public'),
    prefix: '/static/',
  });

  // API 路由
  await app.register(articlesRoutes, { prefix: '/api' });
  await app.register(syncRoutes, { prefix: '/api' });
  await app.register(importRoutes, { prefix: '/api' });

  // Web 展示路由（文章渲染页面）
  await app.register(webRoutes, { prefix: '/' });

  const port = parseInt(process.env.PORT || '3000');
  await app.listen({ port, host: '0.0.0.0' });
  console.log(`\n🚀 ReadLater 服务已启动: http://localhost:${port}`);
  console.log(`📚 文章展示: http://localhost:${port}/articles`);
  console.log(`🔑 API Key: ${process.env.API_KEY}\n`);
}

start().catch(console.error);
