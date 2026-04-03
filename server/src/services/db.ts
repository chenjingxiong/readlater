import initSqlJs, { Database } from 'sql.js';
import fs from 'fs';
import path from 'path';

let db: Database;
const dbPath = path.resolve(process.env.DB_PATH || './readlater.db');

export function getDb(): Database {
  return db;
}

export async function initDb(): Promise<void> {
  const SQL = await initSqlJs();

  // 加载已有数据库文件，或创建新的
  if (fs.existsSync(dbPath)) {
    const fileBuffer = fs.readFileSync(dbPath);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // 创建表结构
  db.run(`
    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      url TEXT UNIQUE NOT NULL,
      source TEXT DEFAULT '手动收藏',
      author TEXT DEFAULT '',
      cover TEXT DEFAULT '',
      tags TEXT DEFAULT '[]',
      filepath TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      content_hash TEXT DEFAULT '',
      word_count INTEGER DEFAULT 0,
      priority INTEGER DEFAULT 0,
      read_status INTEGER DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_articles_source ON articles(source);
    CREATE INDEX IF NOT EXISTS idx_articles_saved_at ON articles(saved_at);
    CREATE INDEX IF NOT EXISTS idx_articles_url ON articles(url);
    CREATE INDEX IF NOT EXISTS idx_articles_priority ON articles(priority);
    CREATE INDEX IF NOT EXISTS idx_articles_read_status ON articles(read_status);
  `);

  // 迁移：给旧数据库增加 priority 和 read_status 列（如果不存在）
  try { db.run(`ALTER TABLE articles ADD COLUMN priority INTEGER DEFAULT 0`); } catch (_) {}
  try { db.run(`ALTER TABLE articles ADD COLUMN read_status INTEGER DEFAULT 0`); } catch (_) {}

  // 持久化写回磁盘的辅助函数
  persistDb();

  console.log('✅ 数据库初始化完成:', dbPath);
}

/**
 * 将内存数据库写回磁盘（每次写操作后调用）
 */
export function persistDb(): void {
  if (!db) return;
  try {
    const data = db.export();
    fs.writeFileSync(dbPath, Buffer.from(data));
  } catch (e) {
    console.error('数据库持久化失败:', e);
  }
}

/**
 * 执行查询，返回结果数组
 */
export function dbQuery<T = Record<string, any>>(sql: string, params: any[] = []): T[] {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows: T[] = [];
  while (stmt.step()) {
    const row = stmt.getAsObject();
    rows.push(row as any);
  }
  stmt.free();
  return rows;
}

/**
 * 执行写操作（INSERT/UPDATE/DELETE）
 */
export function dbRun(sql: string, params: any[] = []): void {
  db.run(sql, params);
  persistDb();
}

/**
 * 获取单行
 */
export function dbGet<T = Record<string, any>>(sql: string, params: any[] = []): T | null {
  const rows = dbQuery<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}
