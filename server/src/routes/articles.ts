import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { requireApiKey } from '../middleware/auth';
import { saveArticle, listArticles, getArticleById, deleteArticle, getArticleContent, getSources } from '../services/storage';
import { extractArticle, htmlToMarkdown } from '../services/extractor';

export async function articlesRoutes(app: FastifyInstance) {
  // 保存文章
  // Body: { url, title?, html_content?, markdown_content?, source?, author?, tags? }
  app.post('/articles', { preHandler: requireApiKey }, async (req: FastifyRequest, reply: FastifyReply) => {
    const body = req.body as any;
    const { url, title, html_content, markdown_content, source, author, tags, cover } = body;

    if (!url) {
      return reply.code(400).send({ error: 'url 字段必须' });
    }

    let content_md = markdown_content || '';
    let finalTitle = title || '无标题';
    let finalAuthor = author || '';
    let finalCover = cover || '';
    let word_count = 0;

    if (!content_md && html_content) {
      // 有HTML内容时用 Readability 提取
      try {
        const extracted = extractArticle(html_content, url);
        content_md = extracted.content_md;
        finalTitle = title || extracted.title;
        finalAuthor = author || extracted.author;
        finalCover = cover || extracted.cover || '';
        word_count = extracted.word_count;
      } catch (e) {
        // Readability失败时直接转换
        content_md = htmlToMarkdown(html_content);
        word_count = content_md.length;
      }
    }

    if (!content_md) {
      return reply.code(400).send({ error: 'html_content 或 markdown_content 字段至少提供一个' });
    }

    const saved = saveArticle({
      title: finalTitle,
      url,
      content_md,
      source: source || '手动收藏',
      author: finalAuthor,
      cover: finalCover,
      tags: tags || [],
      word_count,
    });

    return reply.code(201).send({ success: true, article: saved });
  });

  // 列出文章
  app.get('/articles', async (req: FastifyRequest, reply: FastifyReply) => {
    const query = req.query as any;
    const result = listArticles({
      source: query.source,
      page: parseInt(query.page || '1'),
      pageSize: parseInt(query.page_size || '20'),
      q: query.q,
    });
    return reply.send(result);
  });

  // 获取单篇文章（返回元数据 + Markdown内容）
  app.get('/articles/:id', async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as any;
    const article = getArticleById(id);
    if (!article) return reply.code(404).send({ error: '文章不存在' });
    const content = getArticleContent(id);
    return reply.send({ ...article, content });
  });

  // 删除文章
  app.delete('/articles/:id', { preHandler: requireApiKey }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as any;
    const ok = deleteArticle(id);
    if (!ok) return reply.code(404).send({ error: '文章不存在' });
    return reply.send({ success: true });
  });

  // 获取来源分类列表
  app.get('/sources', async (_req: FastifyRequest, reply: FastifyReply) => {
    return reply.send(getSources());
  });
}
