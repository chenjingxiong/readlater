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
}

export function saveArticle(opts: ArticleSaveOptions): ArticleMeta {
  const {
    title, url, content_md, source = '手动收藏',
    author = '', cover = '', tags = [], word_count = 0,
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
  dbRun(`INSERT INTO articles (id, title, url, source, author, cover, tags, filepath, saved_at, content_hash, word_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, title, url, source, author, cover, JSON.stringify(tags), filepath, saved_at, hash, word_count]);

  return { id, title, url, source, author, cover, tags, filepath, saved_at, word_count };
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

export function listArticles(opts: { source?: string; page?: number; pageSize?: number; q?: string }): { articles: ArticleMeta[]; total: number } {
  const { source, page = 1, pageSize = 20, q } = opts;
  const offset = (page - 1) * pageSize;

  let articles: any[];
  let total: number;

  if (q) {
    const searchStr = `%${q}%`;
    articles = dbQuery('SELECT * FROM articles WHERE title LIKE ? OR author LIKE ? ORDER BY saved_at DESC LIMIT ? OFFSET ?',
      [searchStr, searchStr, pageSize, offset]);
    total = (dbGet<any>('SELECT COUNT(*) as c FROM articles WHERE title LIKE ? OR author LIKE ?', [searchStr, searchStr]))?.c || 0;
  } else if (source) {
    articles = dbQuery('SELECT * FROM articles WHERE source = ? ORDER BY saved_at DESC LIMIT ? OFFSET ?', [source, pageSize, offset]);
    total = (dbGet<any>('SELECT COUNT(*) as c FROM articles WHERE source = ?', [source]))?.c || 0;
  } else {
    articles = dbQuery('SELECT * FROM articles ORDER BY saved_at DESC LIMIT ? OFFSET ?', [pageSize, offset]);
    total = (dbGet<any>('SELECT COUNT(*) as c FROM articles', []))?.c || 0;
  }

  return { articles: articles.map(r => ({ ...r, tags: JSON.parse(r.tags || '[]') })), total };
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
