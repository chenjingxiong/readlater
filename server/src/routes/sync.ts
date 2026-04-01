import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { requireApiKey } from '../middleware/auth';
import { urlExists } from '../services/storage';

export async function syncRoutes(app: FastifyInstance) {
  /**
   * 插件上报一批URL，服务器返回哪些还没同步
   * Body: { platform: string, urls: string[] }
   * Response: { need_sync: string[] }
   */
  app.post('/sync/check', { preHandler: requireApiKey }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { urls } = req.body as { platform: string; urls: string[] };
    if (!Array.isArray(urls)) {
      return reply.code(400).send({ error: 'urls 字段必须为数组' });
    }

    const need_sync: string[] = [];
    for (const url of urls) {
      if (!urlExists(url)) {
        need_sync.push(url);
      }
    }

    return reply.send({ need_sync, total: urls.length, new_count: need_sync.length });
  });

  /**
   * 检查单个URL是否已同步
   */
  app.get('/sync/exists', async (req: FastifyRequest, reply: FastifyReply) => {
    const { url } = req.query as { url: string };
    if (!url) return reply.code(400).send({ error: 'url参数必须' });
    const id = urlExists(url);
    return reply.send({ exists: !!id, id });
  });
}
