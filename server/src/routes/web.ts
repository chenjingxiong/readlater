import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { marked } from 'marked';
import hljs from 'highlight.js';
import matter from 'gray-matter';
import { listArticles, getArticleById, getArticleContent, getSources } from '../services/storage';

// 配置 marked 使用 highlight.js
marked.setOptions({
  highlight: (code: string, lang: string) => {
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value;
    }
    return hljs.highlightAuto(code).value;
  },
} as any);

// 通用 HTML 模板
function layout(title: string, body: string, extraHead = ''): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} - ReadLater</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github.min.css">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f5f5; color: #333; line-height: 1.7; }
    .container { max-width: 1200px; margin: 0 auto; padding: 0 20px; }
    header { background: #1a1a2e; color: white; padding: 16px 0; position: sticky; top: 0; z-index: 100; box-shadow: 0 2px 8px rgba(0,0,0,0.3); }
    header .container { display: flex; align-items: center; gap: 20px; }
    header h1 { font-size: 1.4rem; }
    header a { color: #a8d8ea; text-decoration: none; }
    .search-bar { flex: 1; max-width: 400px; display: flex; gap: 8px; }
    .search-bar input { flex: 1; padding: 8px 14px; border: none; border-radius: 20px; font-size: 0.9rem; outline: none; }
    .search-bar button { padding: 8px 16px; background: #e94560; color: white; border: none; border-radius: 20px; cursor: pointer; }
    
    /* 侧边栏 + 内容区 */
    .layout { display: flex; gap: 24px; padding: 24px 0; min-height: calc(100vh - 60px); }
    .sidebar { width: 200px; flex-shrink: 0; }
    .sidebar-section { background: white; border-radius: 12px; padding: 16px; margin-bottom: 16px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
    .sidebar-section h3 { font-size: 0.85rem; text-transform: uppercase; color: #999; margin-bottom: 12px; letter-spacing: 0.5px; }
    .sidebar-link { display: block; padding: 6px 10px; border-radius: 8px; color: #555; text-decoration: none; font-size: 0.9rem; margin-bottom: 2px; transition: all 0.15s; }
    .sidebar-link:hover, .sidebar-link.active { background: #f0f4ff; color: #4a6fa5; }
    .sidebar-link .count { float: right; background: #eee; border-radius: 10px; padding: 1px 8px; font-size: 0.75rem; color: #999; }
    
    /* 文章列表 */
    .main-content { flex: 1; min-width: 0; }
    .article-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
    .article-card { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.08); transition: transform 0.2s, box-shadow 0.2s; text-decoration: none; color: inherit; display: block; }
    .article-card:hover { transform: translateY(-2px); box-shadow: 0 4px 16px rgba(0,0,0,0.12); }
    .card-cover { width: 100%; height: 180px; object-fit: cover; background: linear-gradient(135deg, #667eea, #764ba2); display: flex; align-items: center; justify-content: center; color: white; font-size: 2rem; }
    .card-body { padding: 16px; }
    .card-source { font-size: 0.75rem; color: #e94560; font-weight: 600; text-transform: uppercase; margin-bottom: 6px; }
    .card-title { font-size: 1rem; font-weight: 600; color: #1a1a2e; margin-bottom: 8px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .card-meta { font-size: 0.8rem; color: #aaa; display: flex; gap: 12px; }
    
    /* 文章详情页 */
    .article-page { background: white; border-radius: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); overflow: hidden; }
    .article-header { padding: 40px 48px 32px; border-bottom: 1px solid #f0f0f0; }
    .article-header .source-tag { display: inline-block; background: #fff0f3; color: #e94560; padding: 4px 12px; border-radius: 20px; font-size: 0.8rem; font-weight: 600; margin-bottom: 16px; }
    .article-header h1 { font-size: 2rem; font-weight: 700; color: #1a1a2e; line-height: 1.3; margin-bottom: 16px; }
    .article-header .meta { display: flex; gap: 20px; color: #999; font-size: 0.85rem; }
    .article-header .meta a { color: #4a6fa5; text-decoration: none; }
    .article-body { padding: 40px 48px; max-width: 860px; }
    
    /* Markdown 正文样式 */
    .md-content h1, .md-content h2, .md-content h3 { color: #1a1a2e; margin: 1.5em 0 0.6em; font-weight: 600; }
    .md-content h1 { font-size: 1.8rem; border-bottom: 2px solid #f0f0f0; padding-bottom: 0.4em; }
    .md-content h2 { font-size: 1.4rem; }
    .md-content h3 { font-size: 1.15rem; }
    .md-content p { margin: 1em 0; }
    .md-content a { color: #4a6fa5; }
    .md-content img { max-width: 100%; border-radius: 8px; margin: 1em 0; }
    .md-content blockquote { border-left: 4px solid #e94560; padding: 0.5em 1em; margin: 1em 0; background: #fff5f5; color: #666; border-radius: 0 8px 8px 0; }
    .md-content pre { background: #f8f8f8; padding: 1em 1.5em; border-radius: 8px; overflow-x: auto; margin: 1em 0; border: 1px solid #e8e8e8; }
    .md-content code { font-family: 'Fira Code', 'Consolas', monospace; font-size: 0.88em; }
    .md-content :not(pre) > code { background: #f0f4ff; padding: 2px 6px; border-radius: 4px; color: #4a6fa5; }
    .md-content table { width: 100%; border-collapse: collapse; margin: 1em 0; }
    .md-content th, .md-content td { border: 1px solid #e0e0e0; padding: 8px 14px; }
    .md-content th { background: #f8f8f8; font-weight: 600; }
    .md-content ul, .md-content ol { padding-left: 1.5em; margin: 0.8em 0; }
    .md-content li { margin: 0.3em 0; }
    .md-content hr { border: none; border-top: 1px solid #eee; margin: 2em 0; }
    
    .empty-state { text-align: center; padding: 80px 20px; color: #aaa; }
    .empty-state .icon { font-size: 4rem; margin-bottom: 16px; }
    .back-btn { display: inline-flex; align-items: center; gap: 8px; color: #4a6fa5; text-decoration: none; font-size: 0.9rem; margin-bottom: 24px; }
    .back-btn:hover { color: #e94560; }
    .pagination { display: flex; gap: 8px; justify-content: center; padding: 24px 0; }
    .page-btn { padding: 8px 16px; border-radius: 8px; background: white; color: #4a6fa5; text-decoration: none; box-shadow: 0 1px 4px rgba(0,0,0,0.1); font-size: 0.9rem; }
    .page-btn.active { background: #4a6fa5; color: white; }
    ${extraHead}
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

export async function webRoutes(app: FastifyInstance) {
  // 首页 = 文章列表
  app.get('/', async (req: FastifyRequest, reply: FastifyReply) => {
    return reply.redirect('/articles');
  });

  // 文章列表页
  app.get('/articles', async (req: FastifyRequest, reply: FastifyReply) => {
    const query = req.query as any;
    const page = parseInt(query.page || '1');
    const source = query.source || '';
    const q = query.q || '';
    const pageSize = 24;

    const { articles, total } = listArticles({ source, page, pageSize, q });
    const sources = getSources();
    const totalPages = Math.ceil(total / pageSize);

    const sidebar = `
      <div class="sidebar-section">
        <h3>来源分类</h3>
        <a href="/articles" class="sidebar-link ${!source ? 'active' : ''}">
          全部 <span class="count">${total}</span>
        </a>
        ${sources.map(s => `
          <a href="/articles?source=${encodeURIComponent(s.source)}" class="sidebar-link ${source === s.source ? 'active' : ''}">
            ${s.source} <span class="count">${s.count}</span>
          </a>
        `).join('')}
      </div>
    `;

    const cards = articles.length ? articles.map(a => {
      const date = new Date(a.saved_at).toLocaleDateString('zh-CN');
      const cover = a.cover
        ? `<img class="card-cover" src="${a.cover}" onerror="this.style.display='none'">`
        : `<div class="card-cover">${a.source[0] || '📄'}</div>`;
      return `
        <a href="/articles/${a.id}" class="article-card">
          ${cover}
          <div class="card-body">
            <div class="card-source">${a.source}</div>
            <div class="card-title">${escapeHtml(a.title)}</div>
            <div class="card-meta">
              <span>${a.author || '未知作者'}</span>
              <span>${date}</span>
              <span>${formatWordCount(a.word_count)}</span>
            </div>
          </div>
        </a>
      `;
    }).join('') : `<div class="empty-state"><div class="icon">📭</div><p>还没有文章，安装浏览器插件开始收藏吧！</p></div>`;

    const pageTitle = q ? `搜索"${q}"` : source ? source : '全部文章';

    const pagination = totalPages > 1 ? `
      <div class="pagination">
        ${page > 1 ? `<a href="/articles?page=${page - 1}&source=${source}&q=${q}" class="page-btn">← 上一页</a>` : ''}
        <span class="page-btn active">${page} / ${totalPages}</span>
        ${page < totalPages ? `<a href="/articles?page=${page + 1}&source=${source}&q=${q}" class="page-btn">下一页 →</a>` : ''}
      </div>
    ` : '';

    const html = layout(pageTitle, `
      <header>
        <div class="container">
          <h1><a href="/articles">📚 ReadLater</a></h1>
          <form class="search-bar" action="/articles" method="get">
            <input type="text" name="q" placeholder="搜索文章..." value="${escapeHtml(q)}">
            <button type="submit">搜索</button>
          </form>
        </div>
      </header>
      <div class="container">
        <div class="layout">
          <aside class="sidebar">${sidebar}</aside>
          <main class="main-content">
            <h2 style="margin-bottom:16px;color:#1a1a2e;font-size:1.2rem">${escapeHtml(pageTitle)} <span style="color:#aaa;font-weight:normal;font-size:0.9rem">(${total} 篇)</span></h2>
            <div class="article-grid">${cards}</div>
            ${pagination}
          </main>
        </div>
      </div>
    `);

    return reply.type('text/html').send(html);
  });

  // 文章详情页
  app.get('/articles/:id', async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as any;
    const article = getArticleById(id);
    if (!article) return reply.code(404).type('text/html').send(layout('404', '<div class="container" style="padding:80px 0;text-align:center"><h2>文章不存在</h2><a href="/articles">← 返回列表</a></div>'));

    const raw = getArticleContent(id) || '';
    // 去掉 Front Matter
    const parsed = matter(raw);
    const mdContent = parsed.content.replace(/^#\s+.+\n/, ''); // 去掉第一行标题（已在header显示）
    const htmlContent = marked(mdContent) as string;
    const date = new Date(article.saved_at).toLocaleString('zh-CN');

    const html = layout(article.title, `
      <header>
        <div class="container">
          <h1><a href="/articles">📚 ReadLater</a></h1>
        </div>
      </header>
      <div class="container">
        <div class="layout">
          <aside class="sidebar"></aside>
          <main class="main-content">
            <a href="/articles" class="back-btn">← 返回列表</a>
            <article class="article-page">
              <div class="article-header">
                <span class="source-tag">${escapeHtml(article.source)}</span>
                <h1>${escapeHtml(article.title)}</h1>
                <div class="meta">
                  ${article.author ? `<span>✍️ ${escapeHtml(article.author)}</span>` : ''}
                  <span>📅 ${date}</span>
                  ${formatWordCount(article.word_count) ? `<span>📖 ${formatWordCount(article.word_count)}</span>` : ''}
                  <a href="${article.url}" target="_blank">🔗 原文链接</a>
                </div>
              </div>
              <div class="article-body">
                <div class="md-content">${htmlContent}</div>
              </div>
            </article>
          </main>
        </div>
      </div>
    `);

    return reply.type('text/html').send(html);
  });
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatWordCount(n: number): string {
  if (!n) return '';
  if (n < 1000) return `${n}字`;
  return `${(n / 1000).toFixed(1)}k字`;
}
