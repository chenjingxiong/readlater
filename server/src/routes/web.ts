import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { marked } from 'marked';
import hljs from 'highlight.js';
import matter from 'gray-matter';
import { listArticles, getArticleById, getArticleContent, getSources, getAllTags } from '../services/storage';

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
    header .container { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; }
    header h1 { font-size: 1.4rem; white-space: nowrap; }
    header h1 a { color: white; text-decoration: none; }
    .header-nav { display: flex; gap: 12px; align-items: center; }
    .header-nav a { color: #a8d8ea; text-decoration: none; font-size: 0.85rem; padding: 4px 10px; border-radius: 16px; transition: background 0.15s; }
    .header-nav a:hover { background: rgba(255,255,255,0.1); }
    .search-bar { flex: 1; min-width: 200px; max-width: 380px; display: flex; gap: 8px; }
    .search-bar input { flex: 1; padding: 8px 14px; border: none; border-radius: 20px; font-size: 0.9rem; outline: none; background: rgba(255,255,255,0.12); color: white; }
    .search-bar input::placeholder { color: rgba(255,255,255,0.5); }
    .search-bar button { padding: 8px 16px; background: #e94560; color: white; border: none; border-radius: 20px; cursor: pointer; white-space: nowrap; }
    
    /* 侧边栏 + 内容区 */
    .layout { display: flex; gap: 24px; padding: 24px 0; min-height: calc(100vh - 60px); }
    .sidebar { width: 210px; flex-shrink: 0; }
    .sidebar-section { background: white; border-radius: 12px; padding: 16px; margin-bottom: 16px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
    .sidebar-section h3 { font-size: 0.8rem; text-transform: uppercase; color: #999; margin-bottom: 12px; letter-spacing: 0.5px; }
    .sidebar-link { display: block; padding: 6px 10px; border-radius: 8px; color: #555; text-decoration: none; font-size: 0.88rem; margin-bottom: 2px; transition: all 0.15s; }
    .sidebar-link:hover, .sidebar-link.active { background: #f0f4ff; color: #4a6fa5; }
    .sidebar-link .count { float: right; background: #eee; border-radius: 10px; padding: 1px 8px; font-size: 0.75rem; color: #999; }
    .tag-cloud { display: flex; flex-wrap: wrap; gap: 6px; }
    .tag-chip { display: inline-block; padding: 3px 10px; border-radius: 12px; background: #f0f4ff; color: #4a6fa5; font-size: 0.78rem; text-decoration: none; transition: background 0.15s; }
    .tag-chip:hover, .tag-chip.active { background: #4a6fa5; color: white; }
    
    /* 筛选工具栏 */
    .filter-bar { display: flex; gap: 10px; align-items: center; margin-bottom: 16px; flex-wrap: wrap; }
    .filter-select { padding: 6px 12px; border: 1px solid #e0e0e0; border-radius: 20px; font-size: 0.85rem; outline: none; background: white; cursor: pointer; color: #555; }
    .filter-select:focus { border-color: #4a6fa5; }
    .read-filter { display: flex; gap: 6px; }
    .read-filter a { padding: 5px 12px; border-radius: 16px; font-size: 0.82rem; text-decoration: none; background: white; color: #555; border: 1px solid #e0e0e0; transition: all 0.15s; }
    .read-filter a:hover, .read-filter a.active { background: #4a6fa5; color: white; border-color: #4a6fa5; }
    
    /* 文章列表 */
    .main-content { flex: 1; min-width: 0; }
    .article-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
    .article-card { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.08); transition: transform 0.2s, box-shadow 0.2s; text-decoration: none; color: inherit; display: block; position: relative; }
    .article-card:hover { transform: translateY(-2px); box-shadow: 0 4px 16px rgba(0,0,0,0.12); }
    .article-card.pinned { border: 2px solid #f0b429; }
    .article-card.important { border-left: 4px solid #e94560; }
    .article-card.read-done { opacity: 0.65; }
    .card-cover { width: 100%; height: 160px; object-fit: cover; display: block; }
    .card-cover-placeholder { width: 100%; height: 160px; background: linear-gradient(135deg, #667eea, #764ba2); display: flex; align-items: center; justify-content: center; color: white; font-size: 2rem; }
    .card-body { padding: 14px 16px; }
    .card-source { font-size: 0.72rem; color: #e94560; font-weight: 600; text-transform: uppercase; margin-bottom: 6px; }
    .card-title { font-size: 0.95rem; font-weight: 600; color: #1a1a2e; margin-bottom: 8px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .card-meta { font-size: 0.78rem; color: #aaa; display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; }
    .card-tags { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; }
    .card-tag { font-size: 0.7rem; padding: 2px 8px; background: #f0f4ff; color: #4a6fa5; border-radius: 10px; }
    .card-actions { position: absolute; top: 8px; right: 8px; display: flex; gap: 4px; opacity: 0; transition: opacity 0.2s; }
    .article-card:hover .card-actions { opacity: 1; }
    .action-btn { width: 28px; height: 28px; border-radius: 50%; border: none; cursor: pointer; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,0.92); box-shadow: 0 1px 4px rgba(0,0,0,0.15); transition: background 0.15s; }
    .action-btn:hover { background: white; }
    .priority-badge { position: absolute; top: 8px; left: 8px; font-size: 0.7rem; padding: 2px 8px; border-radius: 10px; font-weight: 600; }
    .priority-badge.pinned { background: #fef3c7; color: #d97706; }
    .priority-badge.important { background: #fce7f3; color: #be185d; }
    .read-badge { position: absolute; bottom: 8px; right: 10px; font-size: 0.68rem; color: #aaa; }

    /* 文章详情页 */
    .article-page { background: white; border-radius: 12px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); overflow: hidden; }
    .article-header { padding: 36px 48px 28px; border-bottom: 1px solid #f0f0f0; }
    .article-header .source-tag { display: inline-block; background: #fff0f3; color: #e94560; padding: 4px 12px; border-radius: 20px; font-size: 0.8rem; font-weight: 600; margin-bottom: 16px; }
    .article-header h1 { font-size: 1.8rem; font-weight: 700; color: #1a1a2e; line-height: 1.3; margin-bottom: 16px; }
    .article-header .meta { display: flex; gap: 20px; color: #999; font-size: 0.85rem; flex-wrap: wrap; align-items: center; }
    .article-header .meta a { color: #4a6fa5; text-decoration: none; }
    .article-tags { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 14px; align-items: center; }
    .article-tag { display: inline-block; padding: 3px 12px; background: #f0f4ff; color: #4a6fa5; border-radius: 12px; font-size: 0.8rem; text-decoration: none; }
    .article-tag:hover { background: #4a6fa5; color: white; }
    .article-body { padding: 36px 48px; max-width: 860px; }
    .article-actions { margin-top: 20px; display: flex; gap: 10px; flex-wrap: wrap; }
    .action-pill { padding: 6px 16px; border-radius: 20px; border: 1px solid #e0e0e0; font-size: 0.82rem; cursor: pointer; background: white; color: #555; transition: all 0.15s; text-decoration: none; }
    .action-pill:hover { border-color: #4a6fa5; color: #4a6fa5; }
    .action-pill.active { background: #4a6fa5; color: white; border-color: #4a6fa5; }
    .action-pill.danger { border-color: #e94560; color: #e94560; }
    .action-pill.danger:hover { background: #e94560; color: white; }
    
    /* 标签编辑器 */
    .tag-editor { background: #f8f9fa; border-radius: 10px; padding: 14px; margin-top: 16px; }
    .tag-editor-title { font-size: 0.82rem; color: #999; margin-bottom: 10px; }
    .tag-input-row { display: flex; gap: 8px; }
    .tag-input { flex: 1; padding: 7px 12px; border: 1px solid #e0e0e0; border-radius: 20px; font-size: 0.85rem; outline: none; }
    .tag-input:focus { border-color: #4a6fa5; }
    .tag-add-btn { padding: 7px 16px; background: #4a6fa5; color: white; border: none; border-radius: 20px; cursor: pointer; font-size: 0.85rem; }
    .tag-list { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
    .tag-item { display: inline-flex; align-items: center; gap: 4px; padding: 3px 10px 3px 12px; background: #e8eeff; color: #4a6fa5; border-radius: 12px; font-size: 0.8rem; }
    .tag-remove { cursor: pointer; opacity: 0.6; margin-left: 2px; font-size: 0.9rem; }
    .tag-remove:hover { opacity: 1; }

    /* 导入页 */
    .import-page { max-width: 720px; margin: 0 auto; }
    .import-card { background: white; border-radius: 12px; padding: 28px; margin-bottom: 20px; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
    .import-card h2 { font-size: 1.15rem; margin-bottom: 8px; color: #1a1a2e; display: flex; align-items: center; gap: 8px; }
    .import-card p { color: #666; font-size: 0.88rem; margin-bottom: 16px; line-height: 1.6; }
    .import-card textarea { width: 100%; height: 120px; padding: 10px 14px; border: 1px solid #e0e0e0; border-radius: 8px; font-size: 0.85rem; font-family: monospace; outline: none; resize: vertical; }
    .import-card textarea:focus { border-color: #4a6fa5; }
    .import-btn { padding: 10px 24px; background: #4a6fa5; color: white; border: none; border-radius: 20px; cursor: pointer; font-size: 0.9rem; font-weight: 600; margin-top: 12px; }
    .import-btn:hover { background: #3a5f95; }
    .import-btn:disabled { opacity: 0.5; cursor: not-allowed; }
    .import-result { margin-top: 14px; padding: 12px 16px; border-radius: 8px; font-size: 0.85rem; display: none; }
    .import-result.success { background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; }
    .import-result.error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
    .file-drop { border: 2px dashed #d0d7e3; border-radius: 10px; padding: 28px; text-align: center; cursor: pointer; transition: border-color 0.15s; margin-bottom: 12px; }
    .file-drop:hover, .file-drop.drag-over { border-color: #4a6fa5; background: #f8fbff; }
    .file-drop-icon { font-size: 2.5rem; margin-bottom: 8px; }
    .file-drop-text { color: #888; font-size: 0.88rem; }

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
    
    .empty-state { text-align: center; padding: 80px 20px; color: #aaa; grid-column: 1/-1; }
    .empty-state .icon { font-size: 4rem; margin-bottom: 16px; }
    .back-btn { display: inline-flex; align-items: center; gap: 8px; color: #4a6fa5; text-decoration: none; font-size: 0.9rem; margin-bottom: 24px; }
    .back-btn:hover { color: #e94560; }
    .pagination { display: flex; gap: 8px; justify-content: center; padding: 24px 0; }
    .page-btn { padding: 8px 16px; border-radius: 8px; background: white; color: #4a6fa5; text-decoration: none; box-shadow: 0 1px 4px rgba(0,0,0,0.1); font-size: 0.9rem; }
    .page-btn.active { background: #4a6fa5; color: white; }
    .section-title { margin-bottom: 16px; color: #1a1a2e; font-size: 1.15rem; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .section-title span { color: #aaa; font-weight: normal; font-size: 0.9rem; }
    ${extraHead}
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

function renderHeader(q = '', activeNav = 'articles'): string {
  return `
  <header>
    <div class="container">
      <h1><a href="/articles">📚 ReadLater</a></h1>
      <form class="search-bar" action="/articles" method="get">
        <input type="text" name="q" placeholder="搜索标题、作者..." value="${escapeHtml(q)}">
        <button type="submit">搜索</button>
      </form>
      <nav class="header-nav">
        <a href="/articles" ${activeNav === 'articles' ? 'style="background:rgba(255,255,255,0.15)"' : ''}>📖 文章</a>
        <a href="/import" ${activeNav === 'import' ? 'style="background:rgba(255,255,255,0.15)"' : ''}>📥 导入</a>
      </nav>
    </div>
  </header>`;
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
    const tag = query.tag || '';
    const sort = query.sort || '';
    const readFilter = query.read !== undefined ? parseInt(query.read) : -1; // -1=全部, 0=未读, 1=已读
    const pageSize = 24;

    const listOpts: Parameters<typeof listArticles>[0] = {
      source, page, pageSize, q, tag, sort,
    };
    if (readFilter >= 0) listOpts.read_status = readFilter;

    const { articles, total } = listArticles(listOpts);
    const sources = getSources();
    const allTags = getAllTags();
    const totalPages = Math.ceil(total / pageSize);

    // 构建查询参数（保持其他条件不变）
    function buildUrl(extra: Record<string, any> = {}) {
      const base: Record<string, any> = { source, q, tag, sort };
      if (readFilter >= 0) base.read = readFilter;
      const merged = { ...base, ...extra };
      const qs = Object.entries(merged).filter(([, v]) => v !== '' && v !== undefined && v !== null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
      return '/articles' + (qs ? '?' + qs : '');
    }

    const sidebar = `
      <div class="sidebar-section">
        <h3>来源分类</h3>
        <a href="${buildUrl({ source: '', page: 1 })}" class="sidebar-link ${!source ? 'active' : ''}">
          全部 <span class="count">${total}</span>
        </a>
        ${sources.map(s => `
          <a href="${buildUrl({ source: s.source, page: 1 })}" class="sidebar-link ${source === s.source ? 'active' : ''}">
            ${escapeHtml(s.source)} <span class="count">${s.count}</span>
          </a>
        `).join('')}
      </div>
      ${allTags.length ? `
      <div class="sidebar-section">
        <h3>标签</h3>
        <div class="tag-cloud">
          ${allTags.map(t => `<a href="${buildUrl({ tag: t.tag, page: 1 })}" class="tag-chip ${tag === t.tag ? 'active' : ''}">${escapeHtml(t.tag)} <span style="opacity:.6">${t.count}</span></a>`).join('')}
        </div>
      </div>
      ` : ''}
    `;

    const pageTitle = q ? `搜索 "${q}"` : tag ? `标签：${tag}` : source ? source : '全部文章';

    const filterBar = `
      <div class="filter-bar">
        <div class="read-filter">
          <a href="${buildUrl({ read: undefined, page: 1 })}" class="${readFilter < 0 ? 'active' : ''}">全部</a>
          <a href="${buildUrl({ read: 0, page: 1 })}" class="${readFilter === 0 ? 'active' : ''}">📌 未读</a>
          <a href="${buildUrl({ read: 1, page: 1 })}" class="${readFilter === 1 ? 'active' : ''}">✅ 已读</a>
        </div>
        <select class="filter-select" onchange="location.href=this.value">
          <option value="${buildUrl({ sort: '', page: 1 })}" ${!sort ? 'selected' : ''}>最新保存</option>
          <option value="${buildUrl({ sort: 'oldest', page: 1 })}" ${sort === 'oldest' ? 'selected' : ''}>最早保存</option>
          <option value="${buildUrl({ sort: 'priority', page: 1 })}" ${sort === 'priority' ? 'selected' : ''}>按优先级</option>
        </select>
        ${tag ? `<a href="${buildUrl({ tag: '', page: 1 })}" style="font-size:0.82rem;color:#e94560;text-decoration:none">✕ 清除标签筛选</a>` : ''}
      </div>
    `;

    const cards = articles.length ? articles.map(a => {
      const date = new Date(a.saved_at).toLocaleDateString('zh-CN');
      const cover = a.cover
        ? `<img class="card-cover" src="${a.cover}" onerror="this.style.display='none'">`
        : `<div class="card-cover-placeholder">${a.source[0] || '📄'}</div>`;
      const cardClass = [
        'article-card',
        a.priority === 2 ? 'pinned' : '',
        a.priority === 1 ? 'important' : '',
        a.read_status === 1 ? 'read-done' : '',
      ].filter(Boolean).join(' ');
      const priorityBadge = a.priority === 2 ? '<div class="priority-badge pinned">📌 置顶</div>'
        : a.priority === 1 ? '<div class="priority-badge important">⭐ 重要</div>' : '';
      const readBadge = a.read_status === 1 ? '<div class="read-badge">✅ 已读</div>' : '';
      const tagsHtml = a.tags?.length ? `<div class="card-tags">${a.tags.slice(0, 3).map((t: string) => `<span class="card-tag">${escapeHtml(t)}</span>`).join('')}</div>` : '';
      return `
        <a href="/articles/${a.id}" class="${cardClass}">
          ${priorityBadge}
          <div class="card-actions">
            <button class="action-btn" title="置顶/取消置顶" onclick="event.preventDefault();setPriority('${a.id}', ${a.priority === 2 ? 0 : 2})">${a.priority === 2 ? '📌' : '📍'}</button>
            <button class="action-btn" title="${a.read_status === 1 ? '标记为未读' : '标记为已读'}" onclick="event.preventDefault();setRead('${a.id}', ${a.read_status === 1 ? 0 : 1})">${a.read_status === 1 ? '↩️' : '✅'}</button>
          </div>
          ${cover}
          <div class="card-body">
            <div class="card-source">${escapeHtml(a.source)}</div>
            <div class="card-title">${escapeHtml(a.title)}</div>
            <div class="card-meta">
              <span>${escapeHtml(a.author || '未知作者')}</span>
              <span>${date}</span>
              ${formatWordCount(a.word_count) ? `<span>${formatWordCount(a.word_count)}</span>` : ''}
            </div>
            ${tagsHtml}
          </div>
          ${readBadge}
        </a>
      `;
    }).join('') : `<div class="empty-state"><div class="icon">📭</div><p>暂无文章</p></div>`;

    const pagination = totalPages > 1 ? `
      <div class="pagination">
        ${page > 1 ? `<a href="${buildUrl({ page: page - 1 })}" class="page-btn">← 上一页</a>` : ''}
        <span class="page-btn active">${page} / ${totalPages}</span>
        ${page < totalPages ? `<a href="${buildUrl({ page: page + 1 })}" class="page-btn">下一页 →</a>` : ''}
      </div>
    ` : '';

    const html = layout(pageTitle, `
      ${renderHeader(q, 'articles')}
      <div class="container">
        <div class="layout">
          <aside class="sidebar">${sidebar}</aside>
          <main class="main-content">
            <div class="section-title">${escapeHtml(pageTitle)} <span>(${total} 篇)</span></div>
            ${filterBar}
            <div class="article-grid">${cards}</div>
            ${pagination}
          </main>
        </div>
      </div>
      <script>
        const apiKey = '';  // 前端操作暂不需要 key（或可从 localStorage 读）
        async function setPriority(id, priority) {
          const key = localStorage.getItem('readlater_api_key') || '';
          await fetch('/api/articles/' + id, { method: 'PATCH', headers: {'Content-Type':'application/json','X-API-Key': key}, body: JSON.stringify({priority}) });
          location.reload();
        }
        async function setRead(id, read_status) {
          const key = localStorage.getItem('readlater_api_key') || '';
          await fetch('/api/articles/' + id, { method: 'PATCH', headers: {'Content-Type':'application/json','X-API-Key': key}, body: JSON.stringify({read_status}) });
          location.reload();
        }
      </script>
    `);

    return reply.type('text/html').send(html);
  });

  // 文章详情页
  app.get('/articles/:id', async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = req.params as any;
    const article = getArticleById(id);
    if (!article) return reply.code(404).type('text/html').send(layout('404', `${renderHeader()}<div class="container" style="padding:80px 0;text-align:center"><h2>文章不存在</h2><a href="/articles">← 返回列表</a></div>`));

    const raw = getArticleContent(id) || '';
    // 去掉 Front Matter
    const parsed = matter(raw);
    const mdContent = parsed.content.replace(/^#\s+.+\n/, ''); // 去掉第一行标题（已在header显示）
    const htmlContent = marked(mdContent) as string;
    const date = new Date(article.saved_at).toLocaleString('zh-CN');

    const tagsHtml = (article.tags || []).length
      ? (article.tags as string[]).map(t => `<a href="/articles?tag=${encodeURIComponent(t)}" class="article-tag">${escapeHtml(t)}</a>`).join('')
      : '<span style="color:#ccc;font-size:0.82rem">暂无标签</span>';

    const priorityLabel = article.priority === 2 ? '📌 置顶' : article.priority === 1 ? '⭐ 重要' : '📍 普通';
    const readLabel = article.read_status === 1 ? '↩️ 标记未读' : '✅ 标记已读';

    const html = layout(article.title, `
      ${renderHeader('', 'articles')}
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
                <div class="article-tags" id="tagContainer">
                  ${tagsHtml}
                </div>
                <div class="article-actions">
                  <button class="action-pill" id="priorityBtn" onclick="cyclePriority('${id}', ${article.priority || 0})">${priorityLabel}</button>
                  <button class="action-pill" id="readBtn" onclick="toggleRead('${id}', ${article.read_status || 0})">${readLabel}</button>
                  <button class="action-pill" onclick="toggleTagEditor()"># 编辑标签</button>
                  <button class="action-pill danger" onclick="deleteArticle('${id}')">🗑 删除</button>
                </div>
                <div class="tag-editor" id="tagEditor" style="display:none">
                  <div class="tag-editor-title">编辑标签（回车添加）</div>
                  <div class="tag-input-row">
                    <input class="tag-input" id="tagInput" placeholder="输入标签名..." onkeydown="if(event.key==='Enter'){event.preventDefault();addTag();}">
                    <button class="tag-add-btn" onclick="addTag()">添加</button>
                  </div>
                  <div class="tag-list" id="tagList">
                    ${(article.tags || []).map((t: string) => `<span class="tag-item">${escapeHtml(t)}<span class="tag-remove" onclick="removeTag('${escapeHtml(t).replace(/'/g, "\\'")}')" title="删除">×</span></span>`).join('')}
                  </div>
                  <button class="tag-add-btn" style="margin-top:10px" onclick="saveTags()">💾 保存标签</button>
                </div>
              </div>
              <div class="article-body">
                <div class="md-content">${htmlContent}</div>
              </div>
            </article>
          </main>
        </div>
      </div>
      <script>
        let currentTags = ${JSON.stringify(article.tags || [])};
        const articleId = '${id}';
        function getApiKey() { return localStorage.getItem('readlater_api_key') || ''; }

        async function cyclePriority(id, current) {
          const next = (current + 1) % 3;
          await fetch('/api/articles/' + id, { method: 'PATCH', headers: {'Content-Type':'application/json','X-API-Key':getApiKey()}, body: JSON.stringify({priority: next}) });
          location.reload();
        }
        async function toggleRead(id, current) {
          await fetch('/api/articles/' + id, { method: 'PATCH', headers: {'Content-Type':'application/json','X-API-Key':getApiKey()}, body: JSON.stringify({read_status: current === 1 ? 0 : 1}) });
          location.reload();
        }
        async function deleteArticle(id) {
          if (!confirm('确认删除这篇文章？')) return;
          const r = await fetch('/api/articles/' + id, { method: 'DELETE', headers: {'X-API-Key':getApiKey()} });
          if (r.ok) { location.href = '/articles'; }
        }
        function toggleTagEditor() {
          const el = document.getElementById('tagEditor');
          el.style.display = el.style.display === 'none' ? 'block' : 'none';
        }
        function addTag() {
          const input = document.getElementById('tagInput');
          const val = input.value.trim();
          if (!val || currentTags.includes(val)) { input.value = ''; return; }
          currentTags.push(val);
          renderTagList();
          input.value = '';
        }
        function removeTag(t) {
          currentTags = currentTags.filter(x => x !== t);
          renderTagList();
        }
        function renderTagList() {
          document.getElementById('tagList').innerHTML = currentTags.map(t =>
            '<span class="tag-item">' + t + '<span class="tag-remove" onclick="removeTag(\\'' + t.replace(/'/g,"\\'") + '\\')" title="删除">×</span></span>'
          ).join('');
        }
        async function saveTags() {
          const r = await fetch('/api/articles/' + articleId, { method: 'PATCH', headers: {'Content-Type':'application/json','X-API-Key':getApiKey()}, body: JSON.stringify({tags: currentTags}) });
          if (r.ok) { location.reload(); }
        }
      </script>
    `);

    return reply.type('text/html').send(html);
  });

  // 导入页面
  app.get('/import', async (_req: FastifyRequest, reply: FastifyReply) => {
    const html = layout('导入书签', `
      ${renderHeader('', 'import')}
      <div class="container" style="padding: 28px 0">
        <div class="import-page">
          <h2 style="margin-bottom:24px;color:#1a1a2e;font-size:1.4rem">📥 批量导入</h2>

          <!-- 浏览器书签 -->
          <div class="import-card">
            <h2>🌐 浏览器书签</h2>
            <p>支持 Chrome / Firefox / Edge 导出的书签 HTML 文件（Netscape 格式）。<br>
            操作：Chrome → 书签 → 书签管理器 → 导出书签，得到 bookmarks_X.html 文件。</p>
            <div class="file-drop" id="bookmarkDrop" onclick="document.getElementById('bookmarkFile').click()">
              <div class="file-drop-icon">📂</div>
              <div class="file-drop-text">点击选择文件，或拖拽 .html 文件到此处</div>
            </div>
            <input type="file" id="bookmarkFile" accept=".html" style="display:none" onchange="handleFile(this, 'bookmarks')">
            <div id="bookmarkResult" class="import-result"></div>
            <p style="margin-top:12px;color:#999;font-size:0.8rem">或手动粘贴书签 HTML 内容：</p>
            <textarea id="bookmarkText" placeholder="粘贴书签 HTML 文件内容..."></textarea>
            <button class="import-btn" onclick="doImport('bookmarks')">开始导入</button>
          </div>

          <!-- Pocket -->
          <div class="import-card">
            <h2>🦊 Pocket</h2>
            <p>Pocket 导出 CSV 格式。<br>
            操作：登录 <a href="https://getpocket.com/export" target="_blank">getpocket.com/export</a> → 下载 CSV 文件。</p>
            <div class="file-drop" id="pocketDrop" onclick="document.getElementById('pocketFile').click()">
              <div class="file-drop-icon">📂</div>
              <div class="file-drop-text">点击选择 .csv 文件</div>
            </div>
            <input type="file" id="pocketFile" accept=".csv" style="display:none" onchange="handleFile(this, 'pocket')">
            <div id="pocketResult" class="import-result"></div>
            <p style="margin-top:12px;color:#999;font-size:0.8rem">或粘贴 CSV 内容：</p>
            <textarea id="pocketText" placeholder="title,url,time_added,tags,status&#10;..."></textarea>
            <button class="import-btn" onclick="doImport('pocket')">开始导入</button>
          </div>

          <!-- Instapaper -->
          <div class="import-card">
            <h2>📰 Instapaper</h2>
            <p>Instapaper 导出 CSV 格式。<br>
            操作：登录 Instapaper → Settings → Export → Download .csv。</p>
            <div class="file-drop" id="instapaperDrop" onclick="document.getElementById('instapaperFile').click()">
              <div class="file-drop-icon">📂</div>
              <div class="file-drop-text">点击选择 .csv 文件</div>
            </div>
            <input type="file" id="instapaperFile" accept=".csv" style="display:none" onchange="handleFile(this, 'instapaper')">
            <div id="instapaperResult" class="import-result"></div>
            <p style="margin-top:12px;color:#999;font-size:0.8rem">或粘贴 CSV 内容：</p>
            <textarea id="instapaperText" placeholder="URL,Title,Selection,Folder&#10;..."></textarea>
            <button class="import-btn" onclick="doImport('instapaper')">开始导入</button>
          </div>

          <!-- API Key 提示 -->
          <div class="import-card" style="background:#f8f9fa">
            <h2>🔑 API Key 设置</h2>
            <p>导入操作需要 API Key 验证（与浏览器插件中的 API Key 相同）。</p>
            <div style="display:flex;gap:10px;align-items:center">
              <input type="password" id="importApiKey" placeholder="输入 API Key" style="flex:1;padding:8px 14px;border:1px solid #e0e0e0;border-radius:20px;font-size:0.88rem;outline:none">
              <button class="import-btn" onclick="saveApiKey()">保存</button>
            </div>
          </div>
        </div>
      </div>
      <script>
        // 加载保存的 API Key
        document.getElementById('importApiKey').value = localStorage.getItem('readlater_api_key') || '';
        function saveApiKey() {
          localStorage.setItem('readlater_api_key', document.getElementById('importApiKey').value.trim());
          showMsg('importApiKey', '✅ API Key 已保存', true);
        }
        function showMsg(prefix, msg, ok) {
          const el = document.getElementById(prefix + 'Result') || document.createElement('div');
          el.textContent = msg;
          el.className = 'import-result ' + (ok ? 'success' : 'error');
          el.style.display = 'block';
        }

        async function handleFile(input, type) {
          const file = input.files[0];
          if (!file) return;
          const text = await file.text();
          document.getElementById(type + 'Text').value = text;
          document.getElementById(type + 'Drop').querySelector('.file-drop-text').textContent = '✅ 已选择: ' + file.name;
        }

        async function doImport(type) {
          const content = document.getElementById(type + 'Text').value.trim();
          if (!content) { showMsg(type, '❌ 请先选择文件或粘贴内容', false); return; }
          const apiKey = localStorage.getItem('readlater_api_key') || '';
          const btn = event.target;
          btn.disabled = true; btn.textContent = '⏳ 导入中...';
          try {
            const field = type === 'bookmarks' ? 'html' : 'csv';
            const resp = await fetch('/api/import/' + type, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
              body: JSON.stringify({ [field]: content }),
            });
            const data = await resp.json();
            if (resp.ok) {
              showMsg(type, '✅ 导入完成：共 ' + data.total + ' 条，成功导入 ' + data.imported + ' 条，已跳过 ' + data.skipped + ' 条' + (data.errors?.length ? ('，错误 ' + data.errors.length + ' 条') : ''), true);
            } else {
              showMsg(type, '❌ 导入失败：' + (data.error || '未知错误'), false);
            }
          } catch(e) {
            showMsg(type, '❌ 请求失败：' + e.message, false);
          } finally {
            btn.disabled = false; btn.textContent = '开始导入';
          }
        }

        // 拖拽支持
        ['bookmarks', 'pocket', 'instapaper'].forEach(type => {
          const drop = document.getElementById(type + 'Drop');
          drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('drag-over'); });
          drop.addEventListener('dragleave', () => drop.classList.remove('drag-over'));
          drop.addEventListener('drop', async e => {
            e.preventDefault(); drop.classList.remove('drag-over');
            const file = e.dataTransfer.files[0];
            if (!file) return;
            const text = await file.text();
            document.getElementById(type + 'Text').value = text;
            drop.querySelector('.file-drop-text').textContent = '✅ 已选择: ' + file.name;
          });
        });
      </script>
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
