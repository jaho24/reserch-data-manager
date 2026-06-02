import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// 配置 worker（Vite ?url 语法确保路径正确）
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

// 已知期刊/会议关键词列表
const KNOWN_VENUES = [
  'Nature', 'Science', 'Cell', 'PNAS', 'Lancet', 'NEJM',
  'IEEE', 'ACM', 'CVPR', 'ICCV', 'ECCV', 'NeurIPS', 'ICML',
  'ICLR', 'AAAI', 'IJCAI', 'SIGGRAPH', 'NAACL', 'ACL', 'EMNLP',
  'arXiv', 'Arxiv', 'bioRxiv', 'medRxiv',
  'Physical Review', 'Journal of', 'Transactions on',
  'Proceedings of', 'Workshop on', 'Conference on',
  'Letters', 'Communications', 'Advances in',
];

/**
 * 从 PDF File 对象中提取文献元信息
 * @param {File} file
 * @returns {{ title: string, authors: string, year: string, journal: string }}
 */
export async function extractMetadata(file) {
  const arrayBuffer = await file.arrayBuffer();

  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  // 只分析第一页
  const page = await pdf.getPage(1);
  const textContent = await page.getTextContent();
  const items = textContent.items;

  // 获取页面尺寸
  const viewport = page.getViewport({ scale: 1 });
  const pageHeight = viewport.height;

  // 尝试从 PDF metadata 获取额外信息
  let pdfInfo = {};
  try {
    const meta = await pdf.getMetadata();
    pdfInfo = meta.info || {};
  } catch {
    // ignore
  }

  const title = extractTitle(items, pageHeight);
  const year = extractYear(items, file.name);
  const authors = extractAuthors(items, title);
  const journal = extractJournal(items, pdfInfo);

  return { title, authors, year, journal };
}

/**
 * 提取标题：找第一页顶部 45% 区域内字体最大的连续文本行
 */
function extractTitle(items, pageHeight) {
  if (!items || items.length === 0) return '';

  const topRegion = pageHeight * 0.45;

  // 过滤出顶部区域内的文本项
  const topItems = items.filter((item) => {
    const y = item.transform[5];
    return y >= pageHeight - topRegion && item.str.trim().length > 1;
  });

  if (topItems.length === 0) return '';

  // 找最大字体高度
  const maxFontSize = Math.max(...topItems.map((item) => Math.abs(item.transform[3])));
  if (maxFontSize <= 0) return '';

  // 收集字体接近最大值的文本（允许 15% 误差）
  const threshold = maxFontSize * 0.85;
  const titleItems = topItems.filter((item) => Math.abs(item.transform[3]) >= threshold);

  // 按 Y 坐标分组（同一行 Y 坐标接近）
  const lines = groupByLines(titleItems);

  // 拼接所有标题行
  const titleText = lines
    .map((line) => line.map((item) => item.str).join(' ').trim())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 过滤明显的页眉（纯数字、过短的文本）
  if (!titleText || titleText.length < 5 || /^\d+$/.test(titleText)) return '';

  return titleText;
}

/**
 * 将文本项按 Y 坐标分组成行（Y 差值 < 3 认为同一行）
 */
function groupByLines(items) {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => b.transform[5] - a.transform[5]);
  const lines = [];
  let currentLine = [sorted[0]];
  let currentY = sorted[0].transform[5];

  for (let i = 1; i < sorted.length; i++) {
    const y = sorted[i].transform[5];
    if (Math.abs(y - currentY) < 5) {
      currentLine.push(sorted[i]);
    } else {
      lines.push(currentLine.sort((a, b) => a.transform[4] - b.transform[4]));
      currentLine = [sorted[i]];
      currentY = y;
    }
  }
  lines.push(currentLine.sort((a, b) => a.transform[4] - b.transform[4]));

  return lines;
}

/**
 * 提取年份：优先从文本中找，备选从文件名提取
 */
function extractYear(items, filename) {
  const fullText = items.map((item) => item.str).join(' ');
  const yearPattern = /\b(19|20)\d{2}\b/g;

  // 优先找 ©, received, published, accepted, submitted 附近的年份
  const priorityPatterns = [
    /©\s*((?:19|20)\d{2})/i,
    /copyright\s*((?:19|20)\d{2})/i,
    /received[^.]{0,50}((?:19|20)\d{2})/i,
    /published[^.]{0,50}((?:19|20)\d{2})/i,
    /accepted[^.]{0,50}((?:19|20)\d{2})/i,
    /submitted[^.]{0,50}((?:19|20)\d{2})/i,
    /\b(20[12]\d)\b/,  // 近年论文（2010-2029）
  ];

  for (const pattern of priorityPatterns) {
    const match = fullText.match(pattern);
    if (match) {
      const year = match[1] || match[0];
      const y = parseInt(year.replace(/\D/g, ''));
      if (y >= 1900 && y <= 2099) return String(y);
    }
  }

  // 普通年份匹配
  const years = [];
  let m;
  while ((m = yearPattern.exec(fullText)) !== null) {
    const y = parseInt(m[0]);
    if (y >= 1990 && y <= 2099) years.push(y);
  }
  if (years.length > 0) {
    // 返回出现最多的年份
    const freq = {};
    years.forEach((y) => { freq[y] = (freq[y] || 0) + 1; });
    return String(Object.entries(freq).sort((a, b) => b[1] - a[1])[0][0]);
  }

  // 从文件名提取
  const fnMatch = filename.match(/\b(19|20)\d{2}\b/);
  if (fnMatch) return fnMatch[0];

  return '';
}

/**
 * 提取作者：找标题之后、Abstract 之前的人名行
 */
function extractAuthors(items, title) {
  if (!items || items.length === 0) return '';

  // 所有文本按 Y 坐标从上到下排列
  const sorted = [...items].sort((a, b) => b.transform[5] - a.transform[5]);
  const lines = groupByLines(sorted);
  const lineTexts = lines.map((line) => line.map((item) => item.str).join(' ').trim());

  // 找标题的位置
  let titleEnd = 0;
  if (title) {
    const titleWords = title.toLowerCase().split(/\s+/).slice(0, 4);
    for (let i = 0; i < lineTexts.length; i++) {
      const lineL = lineTexts[i].toLowerCase();
      if (titleWords.every((w) => lineL.includes(w))) {
        titleEnd = i + 1;
        break;
      }
    }
  }

  // 找 Abstract 的位置
  let abstractStart = lineTexts.length;
  for (let i = titleEnd; i < lineTexts.length; i++) {
    if (/^\s*abstract\s*$/i.test(lineTexts[i]) || /^\s*abstract[:\s]/i.test(lineTexts[i])) {
      abstractStart = i;
      break;
    }
  }

  // 在标题和 Abstract 之间找作者行
  const candidateLines = lineTexts.slice(titleEnd, Math.min(abstractStart, titleEnd + 15));

  const authorLines = [];
  for (const line of candidateLines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.length < 2) continue;

    // 排除机构行（含大学、研究所、@符号、数字开头、URL）
    if (
      /university|institute|department|laboratory|lab|school|college/i.test(trimmed) ||
      /\d{4,}/.test(trimmed) ||
      /@/.test(trimmed) ||
      /https?:\/\//.test(trimmed) ||
      /correspondence|contact|email/i.test(trimmed) ||
      trimmed.length > 200 ||
      /^\d/.test(trimmed)
    ) continue;

    // 看起来像人名的行：包含逗号或 "and"，且大写字母开头
    if (
      /^[A-Z]/.test(trimmed) &&
      (trimmed.includes(',') || /\band\b/.test(trimmed) || /^[A-Z][a-z]+ [A-Z]/.test(trimmed))
    ) {
      authorLines.push(trimmed);
    }
  }

  return authorLines
    .join(', ')
    .replace(/,\s*,/g, ',')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 提取期刊/来源
 */
function extractJournal(items, pdfInfo) {
  const fullText = items.map((item) => item.str).join(' ');

  // 匹配已知期刊/会议名称
  for (const venue of KNOWN_VENUES) {
    const escaped = venue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(${escaped}[^.\\n,]{0,60})`, 'i');
    const match = fullText.match(pattern);
    if (match) {
      const result = match[1].trim().replace(/\s+/g, ' ');
      if (result.length > 3 && result.length < 100) {
        return result;
      }
    }
  }

  // 备选：从 PDF 元数据中提取
  if (pdfInfo.Creator && pdfInfo.Creator.length > 0 && pdfInfo.Creator.length < 80) {
    const creator = pdfInfo.Creator.trim();
    if (!/acrobat|word|latex|texstudio|overleaf|libreoffice/i.test(creator)) {
      return creator;
    }
  }

  return '';
}
