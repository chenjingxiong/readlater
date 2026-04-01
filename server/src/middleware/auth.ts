import { FastifyRequest, FastifyReply } from 'fastify';

export function requireApiKey(request: FastifyRequest, reply: FastifyReply, done: () => void) {
  const apiKey = process.env.API_KEY;
  if (!apiKey) { done(); return; } // 未配置则不验证

  const provided = request.headers['x-api-key'] || request.query as any['api_key'];
  if (provided !== apiKey) {
    reply.code(401).send({ error: 'Unauthorized: Invalid API Key' });
    return;
  }
  done();
}
