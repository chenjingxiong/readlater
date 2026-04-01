import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';

// 初始化 Turndown（HTML→Markdown）
const td = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  bulletListMarker: '-',
  linkStyle: 'inlined',
});
td.use(gfm);

// 自定义规则：保留图片
td.addRule('images', {
  filter: 'img',
  replacement: (_content, node) => {
    const img = node as HTMLImageElement;
    const src = img.getAttribute('src') || '';
    const alt = img.getAttribute('alt') || '';
    if (!src || src.startsWith('data:')) return ''; // 跳过base64图片
    return `\n\n![${alt}](${src})\n\n`;
  },
});

// 跳过无用元素
td.addRule('removeUseless', {
  filter: ['script', 'style', 'nav', 'footer', 'aside', 'iframe'],
  replacement: () => '',
});

export interface ExtractResult {
  title: string;
  author: string;
  content_md: string;
  content_html: string;
  excerpt: string;
  word_count: number;
  cover?: string;
}

/**
 * 从 HTML 中提取文章正文，转为 Markdown
 */
export function extractArticle(html: string, url: string): ExtractResult {
  // 使用 Readability 提取文章
  const dom = new JSDOM(html, { url });
  const reader = new Readability(dom.window.document);
  const article = reader.parse();

  if (!article) {
    throw new Error('无法提取文章内容，页面可能不是文章页');
  }

  const content_html = article.content || '';
  const content_md = htmlToMarkdown(content_html);

  // 提取封面图（第一张图片）
  const coverMatch = content_html.match(/<img[^>]+src="([^"]+)"/);
  const cover = coverMatch ? coverMatch[1] : undefined;

  return {
    title: article.title || '无标题',
    author: article.byline || '',
    content_html,
    content_md,
    excerpt: article.excerpt || content_md.slice(0, 200),
    word_count: article.length || 0,
    cover,
  };
}

/**
 * 直接将 HTML 转为 Markdown（已知是文章正文时使用）
 */
export function htmlToMarkdown(html: string): string {
  // 预处理：移除常见噪声
  const cleaned = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  return td.turndown(cleaned).trim();
}
