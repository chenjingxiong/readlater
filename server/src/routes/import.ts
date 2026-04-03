import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { requireApiKey } from '../middleware/auth';
import { saveArticle, urlExists } from '../services/storage';

/**
 * 导入路由：支持
 * - POST /api/import/bookmarks  - 浏览器书签 HTML（Netscape Bookmark Format）
 * - POST /api/import/pocket     - Pocket 导出 CSV
 * - POST /api/import/instapaper - Instapaper 导出 CSV
 */
export async function importRoutes(app: FastifyInstance) {
  // 导入浏览器书签（Netscape HTML 格式）
  // Body: { html: string, source?: string }
  app.post('/import/bookmarks', { preHandler: requireApiKey }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { html, source = '浏览器书签' } = req.body as any;
    if (!html) return reply.code(400).send({ error: 'html 字段必须' });

    const items = parseNetscapeBookmarks(html);
    const result = await importItems(items, source);
    return reply.send(result);
  });

  // 导入 Pocket 导出的 CSV
  // Body: { csv: string }  （CSV 格式: title,url,time_added,tags,status）
  app.post('/import/pocket', { preHandler: requireApiKey }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { csv } = req.body as any;
    if (!csv) return reply.code(400).send({ error: 'csv 字段必须' });

    const items = parsePocketCsv(csv);
    const result = await importItems(items, 'Pocket');
    return reply.send(result);
  });

  // 导入 Instapaper 导出的 CSV
  // Body: { csv: string }  （CSV 格式: URL,Title,Selection,Folder）
  app.post('/import/instapaper', { preHandler: requireApiKey }, async (req: FastifyRequest, reply: FastifyReply) => {
    const { csv } = req.body as any;
    if (!csv) return reply.code(400).send({ error: 'csv 字段必须' });

    const items = parseInstapaperCsv(csv);
    const result = await importItems(items, 'Instapaper');
    return reply.send(result);
  });
}

interface ImportItem {
  url: string;
  title: string;
  tags?: string[];
  addDate?: string;
}

async function importItems(items: ImportItem[], source: string) {
  let imported = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const item of items) {
    if (!item.url || !item.url.startsWith('http')) {
      skipped++;
      continue;
    }
    // 跳过已存在的
    if (urlExists(item.url)) {
      skipped++;
      continue;
    }
    try {
      saveArticle({
        url: item.url,
        title: item.title || item.url,
        content_md: `> 此书签尚未抓取正文。\n>\n> 原文链接：[${item.title || item.url}](${item.url})`,
        source,
        tags: item.tags || [],
        word_count: 0,
      });
      imported++;
    } catch (e: any) {
      errors.push(`${item.url}: ${e.message}`);
    }
  }

  return {
    success: true,
    total: items.length,
    imported,
    skipped,
    errors: errors.slice(0, 20),
  };
}

/**
 * 解析 Netscape 书签 HTML 格式（Chrome/Firefox 导出）
 */
function parseNetscapeBookmarks(html: string): ImportItem[] {
  const items: ImportItem[] = [];

  // 匹配所有书签 <A HREF="..." ...>title</A>
  const linkRegex = /<A\s+HREF="([^"]+)"[^>]*(?:TAGS="([^"]*)"[^>]*)?(?:ADD_DATE="(\d+)"[^>]*)?>([^<]*)<\/A>/gi;
  let match;
  while ((match = linkRegex.exec(html)) !== null) {
    const url = match[1];
    const tagsStr = match[2] || '';
    const addDate = match[3];
    const title = match[4].trim();

    const tags = tagsStr ? tagsStr.split(',').map(t => t.trim()).filter(Boolean) : [];

    items.push({ url, title: decodeHTMLEntities(title), tags, addDate });
  }
  return items;
}

/**
 * 解析 Pocket 导出的 CSV
 * 格式: title,url,time_added,tags,status
 */
function parsePocketCsv(csv: string): ImportItem[] {
  const lines = csv.trim().split('\n');
  if (lines.length === 0) return [];

  // 跳过表头
  const header = lines[0].toLowerCase();
  const startIdx = header.includes('url') ? 1 : 0;
  const cols = parseCSVHeader(header);

  const items: ImportItem[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const row = parseCSVRow(lines[i]);
    if (!row) continue;
    const url = row[cols.url ?? 1] || '';
    const title = row[cols.title ?? 0] || url;
    const tagsStr = row[cols.tags ?? 3] || '';
    const tags = tagsStr ? tagsStr.split(',').map(t => t.trim()).filter(Boolean) : [];
    if (url) items.push({ url: url.trim(), title: title.trim(), tags });
  }
  return items;
}

/**
 * 解析 Instapaper 导出的 CSV
 * 格式: URL,Title,Selection,Folder
 */
function parseInstapaperCsv(csv: string): ImportItem[] {
  const lines = csv.trim().split('\n');
  if (lines.length === 0) return [];

  const header = lines[0].toLowerCase();
  const startIdx = header.includes('url') ? 1 : 0;
  const cols = parseCSVHeader(header);

  const items: ImportItem[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const row = parseCSVRow(lines[i]);
    if (!row) continue;
    const url = row[cols.url ?? 0] || '';
    const title = row[cols.title ?? 1] || url;
    const folder = row[cols.folder ?? 3] || '';
    const tags = folder ? [folder] : [];
    if (url && url.startsWith('http')) items.push({ url: url.trim(), title: title.trim(), tags });
  }
  return items;
}

function parseCSVHeader(header: string): Record<string, number> {
  const cols: Record<string, number> = {};
  const parts = parseCSVRow(header) || [];
  parts.forEach((p, i) => { cols[p.toLowerCase().trim()] = i; });
  return cols;
}

function parseCSVRow(line: string): string[] | null {
  if (!line.trim()) return null;
  const result: string[] = [];
  let inQuote = false;
  let current = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') { current += '"'; i++; }
      else { inQuote = !inQuote; }
    } else if (ch === ',' && !inQuote) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function decodeHTMLEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}
