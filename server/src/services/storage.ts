import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import slugify from 'slugify';
import { dbQuery, dbRun, dbGet } from './db';

const ARTICLES_DIR = path.resolve(process.env.ARTICLES_DIR || './articles');

export interface ArticleSaveOptions {
  title: string;
  url: string;
  content_md: string;
  source?: string;
  author?: string;
  cover?: string;
  tags?: string[];
  word_count?: number;
  priority?: number;
}

export interface ArticleMeta {
  id: string;
  title: string;
  url: string;
  source: string;
  author: string;
  cover?: string;
  tags: string[];
  filepath: string;
  saved_at: string;
  word_count: number;
  priority: number;
  read_status: number;
}

export function saveArticle(opts: ArticleSaveOptions): ArticleMeta {
  const {
    title, url, content_md, source = '手动收藏',
    author = '', cover = '', tags = [], word_count = 0, priority = 0,
  } = opts;

  const hash = crypto.createHash('md5').update(content_md).digest('hex');

  // 检查是否已存在
  const existing = dbGet<{ id: string; filepath: string; content_hash: string }>('SELECT id, filepath, content_hash FROM articles WHERE url = ?', [url]);
  if (existing) {
    if (hash === existing.content_hash) {
      return getArticleById(existing.id)!;
    }
    // 更新内容
    writeArticleFile(existing.filepath, title, url, source, author, cover, tags, content_md);
    dbRun('UPDATE articles SET title=?, author=?, cover=?, tags=?, content_hash=?, word_count=?, saved_at=? WHERE url=?',
      [title, author, cover, JSON.stringify(tags), hash, word_count, new Date().toISOString(), url]);
    return getArticleById(existing.id)!;
  }

  // 新建
  const id = uuidv4();
  const date = new Date().toISOString().slice(0, 10);
  const safeTitle = slugify(title, { locale: 'zh', lower: true, strict: true }).slice(0, 50) || id.slice(0, 8);
  const sourceDir = path.join(ARTICLES_DIR, sanitizeDirName(source));
  fs.mkdirSync(sourceDir, { recursive: true });

  const filename = `${date}-${safeTitle || id.slice(0, 8)}.md`;
  const filepath = path.join(sourceDir, filename);

  writeArticleFile(filepath, title, url, source, author, cover, tags, content_md);

  const saved_at = new Date().toISOString();
  dbRun(`INSERT INTO articles (id, title, url, source, author, cover, tags, filepath, saved_at, content_hash, word_count, priority, read_status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, title, url, source, author, cover, JSON.stringify(tags), filepath, saved_at, hash, word_count, priority, 0]);

  return { id, title, url, source, author, cover, tags, filepath, saved_at, word_count, priority, read_status: 0 };
}

function writeArticleFile(filepath: string, title: string, url: string, source: string,
  author: string, cover: string, tags: string[], content_md: string) {
  const frontMatter = `---
title: "${title.replace(/"/g, '\\"')}"
url: "${url}"
source: "${source}"
author: "${author}"
saved_at: "${new Date().toISOString()}"
tags: ${JSON.stringify(tags)}
cover: "${cover || ''}"
---

`;
  fs.writeFileSync(filepath, frontMatter + `# ${title}\n\n` + content_md, 'utf-8');
}

function sanitizeDirName(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').slice(0, 50) || '其他';
}

export function getArticleById(id: string): ArticleMeta | null {
  const row = dbGet<any>('SELECT * FROM articles WHERE id = ?', [id]);
  if (!row) return null;
  return { ...row, tags: JSON.parse(row.tags || '[]') };
}

export function listArticles(opts: { source?: string; page?: number; pageSize?: number; q?: string; tag?: string; sort?: string; read_status?: number }): { articles: ArticleMeta[]; total: number } {
  const { source, page = 1, pageSize = 20, q, tag, sort, read_status } = opts;
  const offset = (page - 1) * pageSize;

  // ORDER BY: priority 置顶优先，然后按时间或指定排序
  const orderBy = sort === 'oldest' ? 'priority DESC, saved_at ASC'
    : sort === 'priority' ? 'priority DESC, saved_at DESC'
    : 'priority DESC, saved_at DESC';

  const conditions: string[] = [];
  const params: any[] = [];

  if (q) {
    conditions.push('(title LIKE ? OR author LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }
  if (source) {
    conditions.push('source = ?');
    params.push(source);
  }
  if (tag) {
    conditions.push("tags LIKE ?");
    params.push(`%${tag}%`);
  }
  if (read_status !== undefined && read_status !== null) {
    conditions.push('read_status = ?');
    params.push(read_status);
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const articles = dbQuery<any>(`SELECT * FROM articles ${where} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [...params, pageSize, offset]);
  const countRow = dbGet<any>(`SELECT COUNT(*) as c FROM articles ${where}`, params);
  const total = countRow?.c || 0;

  return { articles: articles.map(r => ({ ...r, tags: JSON.parse(r.tags || '[]'), priority: r.priority || 0, read_status: r.read_status || 0 })), total };
}

export function deleteArticle(id: string): boolean {
  const article = getArticleById(id);
  if (!article) return false;
  if (fs.existsSync(article.filepath)) fs.unlinkSync(article.filepath);
  dbRun('DELETE FROM articles WHERE id = ?', [id]);
  return true;
}

export function getArticleContent(id: string): string | null {
  const article = getArticleById(id);
  if (!article || !fs.existsSync(article.filepath)) return null;
  return fs.readFileSync(article.filepath, 'utf-8');
}

export function getSources(): { source: string; count: number }[] {
  return dbQuery('SELECT source, COUNT(*) as count FROM articles GROUP BY source ORDER BY count DESC');
}

export function urlExists(url: string): string | null {
  const row = dbGet<any>('SELECT id FROM articles WHERE url = ?', [url]);
  return row?.id || null;
}

/** 获取所有标签及使用次数 */
export function getAllTags(): { tag: string; count: number }[] {
  const rows = dbQuery<any>('SELECT tags FROM articles WHERE tags != \'[]\'');
  const map: Record<string, number> = {};
  for (const r of rows) {
    const tags: string[] = JSON.parse(r.tags || '[]');
    for (const t of tags) {
      if (t) map[t] = (map[t] || 0) + 1;
    }
  }
  return Object.entries(map).map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
}

/** 更新文章标签 */
export function updateArticleTags(id: string, tags: string[]): boolean {
  const article = getArticleById(id);
  if (!article) return false;
  dbRun('UPDATE articles SET tags = ? WHERE id = ?', [JSON.stringify(tags), id]);
  // 同步更新 Markdown 文件的 frontmatter（简单替换 tags 行）
  if (article.filepath && fs.existsSync(article.filepath)) {
    const content = fs.readFileSync(article.filepath, 'utf-8');
    const updated = content.replace(/^tags:.*$/m, `tags: ${JSON.stringify(tags)}`);
    fs.writeFileSync(article.filepath, updated, 'utf-8');
  }
  return true;
}

/** 更新文章优先级（0=普通, 1=重要, 2=置顶）*/
export function updateArticlePriority(id: string, priority: number): boolean {
  const article = getArticleById(id);
  if (!article) return false;
  dbRun('UPDATE articles SET priority = ? WHERE id = ?', [priority, id]);
  return true;
}

/** 更新文章已读状态（0=未读, 1=已读）*/
export function updateArticleReadStatus(id: string, read_status: number): boolean {
  const article = getArticleById(id);
  if (!article) return false;
  dbRun('UPDATE articles SET read_status = ? WHERE id = ?', [read_status, id]);
  return true;
}
