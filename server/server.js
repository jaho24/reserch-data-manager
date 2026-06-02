import express from 'express';
import multer from 'multer';
import initSqlJs from 'sql.js';
import { v4 as uuidv4 } from 'uuid';
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, unlinkSync, createReadStream } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// 生产环境支持通过环境变量指定数据目录（Railway 挂载卷）
const DATA_ROOT = process.env.DATA_DIR || join(__dirname, 'data');
const DB_FILE = join(DATA_ROOT, 'papers.db');
const PDF_DIR = join(DATA_ROOT, 'pdfs');

// 确保 data 目录存在
mkdirSync(DATA_ROOT, { recursive: true });
mkdirSync(PDF_DIR, { recursive: true });

// ==================== 初始化 SQLite ====================
const SQL = await initSqlJs();
let db;

function loadDatabase() {
  if (existsSync(DB_FILE)) {
    const buffer = readFileSync(DB_FILE);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
    createTables();
    saveDatabase();
    console.log('数据库已创建:', DB_FILE);
  }
  createTables(); // 确保表存在（版本兼容）
}

function saveDatabase() {
  const data = db.export();
  const buffer = Buffer.from(data);
  writeFileSync(DB_FILE, buffer);
}

function createTables() {
  db.run(`
    CREATE TABLE IF NOT EXISTS papers (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      authors TEXT DEFAULT '',
      year TEXT DEFAULT '',
      journal TEXT DEFAULT '',
      link TEXT DEFAULT '',
      doi TEXT DEFAULT '',
      arxiv_id TEXT DEFAULT '',
      pdf_path TEXT DEFAULT '',
      has_pdf INTEGER DEFAULT 0,
      status TEXT DEFAULT 'unread',
      notes TEXT DEFAULT '',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS tags (
      paper_id TEXT NOT NULL,
      tag TEXT NOT NULL,
      PRIMARY KEY (paper_id, tag),
      FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
    )
  `);

  // 数据库迁移：新增字段（如果不存在）
  try { db.run('ALTER TABLE papers ADD COLUMN doi TEXT DEFAULT \'\''); } catch {}
  try { db.run('ALTER TABLE papers ADD COLUMN arxiv_id TEXT DEFAULT \'\''); } catch {}

  // 标注表
  db.run(`
    CREATE TABLE IF NOT EXISTS annotations (
      id TEXT PRIMARY KEY,
      paper_id TEXT NOT NULL,
      type TEXT NOT NULL,
      content TEXT DEFAULT '',
      page_number INTEGER NOT NULL,
      position_data TEXT NOT NULL,
      color TEXT DEFAULT '#FFEB3B',
      tags TEXT DEFAULT '[]',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (paper_id) REFERENCES papers(id) ON DELETE CASCADE
    )
  `);
  try { db.run('CREATE INDEX IF NOT EXISTS idx_annotations_paper ON annotations(paper_id)'); } catch {}
  try { db.run('CREATE INDEX IF NOT EXISTS idx_annotations_page ON annotations(paper_id, page_number)'); } catch {}
}

loadDatabase();

// ==================== Express 配置 ====================
const app = express();
app.use(express.json());

// CORS（开发用）
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// PDF 文件上传配置
const upload = multer({
  dest: PDF_DIR,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('只支持 PDF 文件'));
    }
  },
  onError: (err, req, res, next) => {
    res.status(400).json({ error: err.message });
  },
});

// ==================== API 路由 ====================

// 获取文献列表（支持搜索 + 筛选）
app.get('/api/papers', (req, res) => {
  const { q, status, tag } = req.query;
  let where = [];
  let params = [];

  if (q) {
    where.push('(title LIKE ? OR authors LIKE ? OR journal LIKE ?)');
    const keyword = `%${q}%`;
    params.push(keyword, keyword, keyword);
  }

  if (status) {
    where.push('status = ?');
    params.push(status);
  }

  if (tag) {
    where.push('id IN (SELECT paper_id FROM tags WHERE tag = ?)');
    params.push(tag);
  }

  const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';
  const rows = db.exec(`SELECT * FROM papers ${whereClause} ORDER BY updated_at DESC`, params);

  const papers = rows.length > 0 ? parsePapers(rows[0]) : [];

  // 查询标签
  const tagRows = db.exec('SELECT paper_id, tag FROM tags');
  const tagMap = {};
  if (tagRows.length > 0) {
    for (const row of tagRows[0].values) {
      if (!tagMap[row[0]]) tagMap[row[0]] = [];
      tagMap[row[0]].push(row[1]);
    }
  }

  // 给每篇文献挂上标签
  for (const paper of papers) {
    paper.tags = tagMap[paper.id] || [];
  }

  // 收集所有标签（去重）
  const allTagsResult = db.exec('SELECT DISTINCT tag FROM tags ORDER BY tag');
  const allTags = allTagsResult.length > 0 ? allTagsResult[0].values.map((r) => r[0]) : [];

  res.json({ papers, allTags });
});

// 获取单篇文献
app.get('/api/papers/:id', (req, res) => {
  const rows = db.exec('SELECT * FROM papers WHERE id = ?', [req.params.id]);
  if (rows.length === 0) return res.status(404).json({ error: '文献不存在' });

  const paper = parsePapers(rows[0])[0];

  const tagRows = db.exec('SELECT tag FROM tags WHERE paper_id = ?', [req.params.id]);
  paper.tags = tagRows.length > 0 ? tagRows[0].values.map((r) => r[0]) : [];

  res.json(paper);
});

// 新增文献
app.post('/api/papers', (req, res) => {
  const { title, authors, year, journal, link, doi, arxivId, pdfPath, hasPdf, status, tags, notes } = req.body;
  if (!title && title !== '') return res.status(400).json({ error: '标题不能为空' });

  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  const now = Date.now();

  db.run(
    `INSERT INTO papers (id, title, authors, year, journal, link, doi, arxiv_id, pdf_path, has_pdf, status, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, title || '', authors || '', year || '', journal || '', link || '', doi || '', arxivId || '', pdfPath || '', hasPdf ? 1 : 0, status || 'unread', notes || '', now, now]
  );

  // 保存标签
  const tagsArr = Array.isArray(tags) ? tags : [];
  for (const tag of tagsArr) {
    db.run('INSERT OR IGNORE INTO tags (paper_id, tag) VALUES (?, ?)', [id, tag]);
  }

  saveDatabase();

  res.status(201).json({
    id,
    title: title || '',
    authors: authors || '',
    year: year || '',
    journal: journal || '',
    link: link || '',
    doi: doi || '',
    arxivId: arxivId || '',
    pdfPath: pdfPath || '',
    hasPdf: hasPdf || false,
    status: status || 'unread',
    tags: tagsArr,
    notes: notes || '',
    createdAt: now,
    updatedAt: now,
  });
});

// 全量更新文献
app.put('/api/papers/:id', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) return res.status(404).json({ error: '文献不存在' });

  const { title, authors, year, journal, link, doi, arxivId, pdfPath, hasPdf, status, tags, notes } = req.body;
  const now = Date.now();

  db.run(
    `UPDATE papers SET title=?, authors=?, year=?, journal=?, link=?, doi=?, arxiv_id=?, pdf_path=?, has_pdf=?, status=?, notes=?, updated_at=?
     WHERE id=?`,
    [title ?? paper.title, authors ?? paper.authors, year ?? paper.year, journal ?? paper.journal,
     link ?? paper.link, doi ?? paper.doi, arxivId ?? paper.arxivId, pdfPath ?? paper.pdfPath,
     hasPdf != null ? (hasPdf ? 1 : 0) : paper.has_pdf,
     status ?? paper.status, notes ?? paper.notes, now, req.params.id]
  );

  // 更新标签
  if (tags !== undefined) {
    db.run('DELETE FROM tags WHERE paper_id = ?', [req.params.id]);
    const tagsArr = Array.isArray(tags) ? tags : [];
    for (const tag of tagsArr) {
      db.run('INSERT OR IGNORE INTO tags (paper_id, tag) VALUES (?, ?)', [req.params.id, tag]);
    }
  }

  saveDatabase();
  res.json({ success: true });
});

// 部分更新文献（用于防抖保存笔记、切换状态等）
app.patch('/api/papers/:id', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) return res.status(404).json({ error: '文献不存在' });

  const updates = [];
  const params = [];

  const fields = ['title', 'authors', 'year', 'journal', 'link', 'notes', 'status', 'doi', 'arxiv_id'];
  for (const field of fields) {
    const camelKey = field === 'pdf_path' ? 'pdfPath' : field === 'arxiv_id' ? 'arxivId' : field;
    if (req.body[camelKey] !== undefined) {
      updates.push(`${field} = ?`);
      params.push(req.body[camelKey]);
    }
  }

  if (req.body.hasPdf !== undefined) {
    updates.push('has_pdf = ?');
    params.push(req.body.hasPdf ? 1 : 0);
  }

  // 更新标签（如果传了的话）
  if (req.body.tags !== undefined) {
    db.run('DELETE FROM tags WHERE paper_id = ?', [req.params.id]);
    const tagsArr = Array.isArray(req.body.tags) ? req.body.tags : [];
    for (const tag of tagsArr) {
      db.run('INSERT OR IGNORE INTO tags (paper_id, tag) VALUES (?, ?)', [req.params.id, tag]);
    }
  }

  if (updates.length === 0) return res.json({ success: true });

  updates.push('updated_at = ?');
  params.push(Date.now());
  params.push(req.params.id);

  db.run(`UPDATE papers SET ${updates.join(', ')} WHERE id = ?`, params);
  saveDatabase();
  res.json({ success: true });
});

// 删除文献
app.delete('/api/papers/:id', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) return res.status(404).json({ error: '文献不存在' });

  db.run('DELETE FROM tags WHERE paper_id = ?', [req.params.id]);
  db.run('DELETE FROM annotations WHERE paper_id = ?', [req.params.id]);
  db.run('DELETE FROM papers WHERE id = ?', [req.params.id]);
  saveDatabase();

  // 删除关联的 PDF 文件
  if (paper.has_pdf) {
    try {
      unlinkSync(join(PDF_DIR, `${req.params.id}.pdf`));
    } catch {
      // 文件可能不存在，忽略
    }
  }

  res.json({ success: true });
});

// 上传 PDF
app.post('/api/papers/:id/pdf', upload.single('file'), (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) {
    // multer 已经存了文件，需要清理
    if (req.file) {
      try { unlinkSync(join(PDF_DIR, req.file.filename)); } catch {}
    }
    return res.status(404).json({ error: '文献不存在' });
  }
  if (!req.file) return res.status(400).json({ error: '请上传文件' });

  // multer 用随机文件名存储，重命名为 paperId.pdf
  const newPath = join(PDF_DIR, `${req.params.id}.pdf`);
  try {
    renameSync(req.file.path, newPath);
  } catch {
    // 如果重命名失败，先删旧的再移
    try { unlinkSync(newPath); } catch {}
    renameSync(req.file.path, newPath);
  }

  // 更新数据库
  db.run(
    'UPDATE papers SET pdf_path = ?, has_pdf = 1, updated_at = ? WHERE id = ?',
    [req.file.originalname || 'unknown.pdf', Date.now(), req.params.id]
  );
  saveDatabase();

  res.json({ pdfPath: req.file.originalname, hasPdf: true });
});

// 获取 PDF（浏览器直接渲染）
app.get('/api/papers/:id/pdf', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper || !paper.has_pdf) return res.status(404).json({ error: 'PDF 不存在' });

  const filePath = join(PDF_DIR, `${req.params.id}.pdf`);
  if (!existsSync(filePath)) return res.status(404).json({ error: 'PDF 文件丢失' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(paper.pdf_path || 'paper.pdf')}"`);
  createReadStream(filePath).pipe(res);
});

// 删除 PDF
app.delete('/api/papers/:id/pdf', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) return res.status(404).json({ error: '文献不存在' });

  const filePath = join(PDF_DIR, `${req.params.id}.pdf`);
  if (existsSync(filePath)) {
    try { unlinkSync(filePath); } catch {}
  }

  db.run('UPDATE papers SET has_pdf = 0, updated_at = ? WHERE id = ?', [Date.now(), req.params.id]);
  saveDatabase();

  res.json({ success: true });
});

// ==================== 批量导入文件夹 ====================

const batchUpload = multer({
  dest: PDF_DIR,
  limits: { fileSize: 50 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(null, false);
    }
  },
});

app.post('/api/papers/batch-import', batchUpload.array('files', 20), (req, res) => {
  const papers = [];
  const errors = [];
  const now = Date.now();

  for (const file of req.files) {
    try {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
      const title = file.originalname.replace(/\.pdf$/i, '')
        .replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim() || file.originalname;

      const newPath = join(PDF_DIR, `${id}.pdf`);
      renameSync(file.path, newPath);

      db.run(
        `INSERT INTO papers (id, title, pdf_path, has_pdf, status, created_at, updated_at)
         VALUES (?, ?, ?, 1, 'unread', ?, ?)`,
        [id, title, file.originalname, now, now]
      );

      papers.push({ id, title, pdfPath: file.originalname });
    } catch (err) {
      errors.push({ file: file.originalname, error: err.message });
    }
  }

  saveDatabase();
  res.status(201).json({ papers, errors });
});

// ==================== 标注 CRUD ====================

// 获取文献的所有标注
app.get('/api/papers/:id/annotations', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) return res.status(404).json({ error: '文献不存在' });

  const { type, page } = req.query;
  let where = ['paper_id = ?'];
  let params = [req.params.id];
  if (type) { where.push('type = ?'); params.push(type); }
  if (page) { where.push('page_number = ?'); params.push(parseInt(page)); }

  const rows = db.exec(`SELECT * FROM annotations WHERE ${where.join(' AND ')} ORDER BY page_number, created_at`, params);
  const annotations = rows.length > 0 ? parseAnnotations(rows[0]) : [];
  res.json({ annotations });
});

// 获取指定页的标注
app.get('/api/papers/:id/annotations/page/:pageNum', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) return res.status(404).json({ error: '文献不存在' });

  const pageNum = parseInt(req.params.pageNum);
  const rows = db.exec('SELECT * FROM annotations WHERE paper_id = ? AND page_number = ? ORDER BY created_at', [req.params.id, pageNum]);
  const annotations = rows.length > 0 ? parseAnnotations(rows[0]) : [];
  res.json({ annotations });
});

// 创建标注
app.post('/api/papers/:id/annotations', (req, res) => {
  const paper = getPaperById(req.params.id);
  if (!paper) return res.status(404).json({ error: '文献不存在' });

  const { type, content, pageNumber, positionData, color, tags } = req.body;
  if (!type || !pageNumber || !positionData) {
    return res.status(400).json({ error: '缺少必要字段: type, pageNumber, positionData' });
  }

  const id = uuidv4();
  const now = Date.now();

  db.run(
    `INSERT INTO annotations (id, paper_id, type, content, page_number, position_data, color, tags, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, req.params.id, type, content || '', parseInt(pageNumber), JSON.stringify(positionData), color || '#FFEB3B', JSON.stringify(tags || []), now, now]
  );
  saveDatabase();

  res.status(201).json({
    id, paperId: req.params.id, type, content: content || '',
    pageNumber: parseInt(pageNumber), positionData, color: color || '#FFEB3B',
    tags: tags || [], createdAt: now, updatedAt: now,
  });
});

// 更新标注
app.put('/api/annotations/:annotationId', (req, res) => {
  const rows = db.exec('SELECT * FROM annotations WHERE id = ?', [req.params.annotationId]);
  if (rows.length === 0) return res.status(404).json({ error: '标注不存在' });

  const { content, color, tags, positionData } = req.body;
  const now = Date.now();

  const updates = ['updated_at = ?'];
  const params = [now];

  if (content !== undefined) { updates.push('content = ?'); params.push(content); }
  if (color !== undefined) { updates.push('color = ?'); params.push(color); }
  if (tags !== undefined) { updates.push('tags = ?'); params.push(JSON.stringify(tags)); }
  if (positionData !== undefined) { updates.push('position_data = ?'); params.push(JSON.stringify(positionData)); }

  params.push(req.params.annotationId);
  db.run(`UPDATE annotations SET ${updates.join(', ')} WHERE id = ?`, params);
  saveDatabase();
  res.json({ success: true });
});

// 删除标注
app.delete('/api/annotations/:annotationId', (req, res) => {
  db.run('DELETE FROM annotations WHERE id = ?', [req.params.annotationId]);
  saveDatabase();
  res.json({ success: true });
});

// ==================== 全局标注查询 ====================

// 全局标注搜索
app.get('/api/annotations', (req, res) => {
  const { tag, type, paper_id, q } = req.query;
  let where = [];
  let params = [];

  if (tag) {
    where.push("tags LIKE ?");
    params.push(`%"${tag}"%`);
  }
  if (type) {
    where.push('type = ?');
    params.push(type);
  }
  if (paper_id) {
    where.push('paper_id = ?');
    params.push(paper_id);
  }
  if (q) {
    where.push('content LIKE ?');
    params.push(`%${q}%`);
  }

  const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';
  const rows = db.exec(
    `SELECT a.*, p.title as paper_title, p.authors as paper_authors, p.doi as paper_doi
     FROM annotations a
     LEFT JOIN papers p ON a.paper_id = p.id
     ${whereClause}
     ORDER BY a.created_at DESC
     LIMIT 200`,
    params
  );

  const annotations = rows.length > 0 ? rows[0].values.map((row) => {
    const cols = rows[0].columns;
    const obj = {};
    cols.forEach((col, i) => { obj[col] = row[i]; });
    return {
      id: obj.id,
      paperId: obj.paper_id,
      type: obj.type,
      content: obj.content,
      pageNumber: obj.page_number,
      positionData: JSON.parse(obj.position_data || '{}'),
      color: obj.color,
      tags: JSON.parse(obj.tags || '[]'),
      createdAt: obj.created_at,
      updatedAt: obj.updated_at,
      paperTitle: obj.paper_title || '',
      paperAuthors: obj.paper_authors || '',
      paperDoi: obj.paper_doi || '',
    };
  }) : [];

  res.json({ annotations });
});

// 所有标注标签及计数
app.get('/api/annotations/tags', (req, res) => {
  const rows = db.exec('SELECT tags FROM annotations');
  const tagCounts = {};
  if (rows.length > 0) {
    for (const row of rows[0].values) {
      try {
        const tags = JSON.parse(row[0]);
        tags.forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1; });
      } catch {}
    }
  }
  const tags = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([tag, count]) => ({ tag, count }));
  res.json({ tags });
});

// ==================== AI 段落生成 ====================

app.post('/api/ai/generate', async (req, res) => {
  const { annotations, style, paperInfo, apiConfig } = req.body;

  if (!annotations?.length) return res.status(400).json({ error: '请至少选择一个标注' });
  if (!apiConfig?.apiKey) return res.status(400).json({ error: '请先配置 API Key' });

  const { baseUrl = 'https://api.openai.com/v1', apiKey, model = 'gpt-4o-mini' } = apiConfig;

  const systemPrompt = `You are a scientific writing assistant. Your task is to synthesize annotations from academic papers into a coherent paragraph with proper citations.

Citation style: ${style.name}
In-text citation format: ${style.inTextExample}
Reference format: ${style.referenceExample}

Rules:
1. Write ONE coherent paragraph (150-300 words) synthesizing ideas from the annotations.
2. Use in-text citations in the specified format.
3. NEVER fabricate facts not present in the annotations.
4. Use academic but readable language.
5. After the paragraph, include "---REFERENCES---" followed by properly formatted references.`;

  const userPrompt = annotations.map((a, i) => {
    let text = `[${i + 1}] (Page ${a.pageNumber})`;
    if (a.content) text += ` ${a.content}`;
    if (a.paperTitle) text += ` — from "${a.paperTitle}"`;
    if (a.paperAuthors) text += ` by ${a.paperAuthors}`;
    if (a.paperDoi) text += ` (DOI: ${a.paperDoi})`;
    return text;
  }).join('\n\n');

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 1500,
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: `LLM API 错误: ${response.status} ${errText.slice(0, 200)}` });
    }

    const data = await response.json();
    const fullText = data.choices?.[0]?.message?.content || '';

    const parts = fullText.split('---REFERENCES---');
    const paragraph = parts[0]?.trim() || '';
    const references = parts[1]?.trim() || '';

    res.json({ paragraph, references });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return res.status(504).json({ error: '请求超时，请稍后重试' });
    }
    res.status(500).json({ error: `请求失败: ${err.message}` });
  }
});

// ==================== DOI / arXiv 元信息搜索 ====================

// 通过 DOI 从 CrossRef 获取论文元信息
app.post('/api/fetch-doi', async (req, res) => {
  const { doi } = req.body;
  if (!doi || !doi.trim()) return res.status(400).json({ error: '请输入 DOI' });

  const cleanDoi = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  const url = `https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`;

  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'ReadingManager/1.0 (mailto:reading-manager@example.com)' },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) {
      return res.status(404).json({ error: `未找到 DOI: ${cleanDoi}` });
    }

    const data = await resp.json();
    const item = data.message;

    // 提取标题（CrossRef 返回数组）
    const title = (item.title && item.title[0]) || '';
    // 提取作者
    const authors = (item.author || []).map(a => {
      return [a.given, a.family].filter(Boolean).join(' ');
    }).join(', ');
    // 提取年份
    const year = (item.published && item.published['date-parts'] && item.published['date-parts'][0])?.[0]?.toString() || '';
    // 提取期刊
    const journal = (item['container-title'] && item['container-title'][0]) || (item['short-container-title'] && item['short-container-title'][0]) || '';
    // 提取链接
    const link = item.URL || `https://doi.org/${cleanDoi}`;
    // 提取摘要（如果有）
    let abstract = item.abstract || '';
    if (abstract) {
      abstract = abstract.replace(/<jats:p>/g, '').replace(/<\/jats:p>/g, ' ').replace(/<[^>]+>/g, '').trim();
    }

    res.json({ title, authors, year, journal, doi: cleanDoi, link, abstract });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return res.status(504).json({ error: '请求超时，请稍后重试' });
    }
    console.error('CrossRef 请求失败:', err);
    res.status(500).json({ error: '查询 CrossRef 失败' });
  }
});

// 通过 arXiv ID 获取论文元信息
app.post('/api/fetch-arxiv', async (req, res) => {
  const { arxivId } = req.body;
  if (!arxivId || !arxivId.trim()) return res.status(400).json({ error: '请输入 arXiv ID' });

  // 清理输入：支持 2301.12345 或 arXiv:2301.12345 或完整 URL
  const cleanId = arxivId.trim()
    .replace(/^https?:\/\/(www\.)?(arxiv\.org\/abs\/|arxiv\.org\/pdf\/)/i, '')
    .replace(/^arxiv:\s*/i, '')
    .replace(/\.pdf$/i, '')
    .trim();

  const url = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(cleanId)}`;

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!resp.ok) {
      return res.status(502).json({ error: 'arXiv API 请求失败' });
    }

    const xml = await resp.text();

    // 简单 XML 解析（arXiv Atom 格式固定，用正则即可）
    const extract = (tag) => {
      const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return match ? match[1].trim() : '';
    };
    const extractAll = (tag) => {
      const matches = [];
      const regex = new RegExp(`<${tag}[^>]*>[\\s\\S]*?<name>([\\s\\S]*?)<\\/name>[\\s\\S]*?<\\/${tag}>`, 'ig');
      let m;
      while ((m = regex.exec(xml)) !== null) {
        const name = m[1].trim();
        if (name) matches.push(name);
      }
      return matches;
    };

    // 检查是否找到了论文
    if (xml.includes('<entry>') === false) {
      return res.status(404).json({ error: `未找到 arXiv 论文: ${cleanId}` });
    }

    const title = extract('title').replace(/\s+/g, ' ').trim();
    const authorNames = extractAll('author');
    const authors = authorNames.join(', ');
    const publishedStr = extract('published');
    const year = publishedStr.match(/(\d{4})/)?.[1] || '';
    const abstract = extract('summary').replace(/\s+/g, ' ').trim();
    const link = `https://arxiv.org/abs/${cleanId}`;

    // 尝试从分类中提取期刊信息
    const categories = [];
    const catRegex = /<category[^>]*term="([^"]+)"/g;
    let catMatch;
    while ((catMatch = catRegex.exec(xml)) !== null) {
      categories.push(catMatch[1]);
    }

    res.json({
      title,
      authors,
      year,
      journal: categories.length > 0 ? `arXiv:${categories[0]}` : 'arXiv',
      arxivId: cleanId,
      link,
      abstract,
    });
  } catch (err) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') {
      return res.status(504).json({ error: '请求超时，请稍后重试' });
    }
    console.error('arXiv 请求失败:', err);
    res.status(500).json({ error: '查询 arXiv 失败' });
  }
});

// ==================== 辅助函数 ====================

function getPaperById(id) {
  const rows = db.exec('SELECT * FROM papers WHERE id = ?', [id]);
  return rows.length > 0 ? parsePaper(rows[0]) : null;
}

function parsePapers(result) {
  const cols = result.columns;
  return result.values.map((row) => {
    const obj = {};
    cols.forEach((col, i) => { obj[col] = row[i]; });
    return {
      id: obj.id,
      title: obj.title,
      authors: obj.authors,
      year: obj.year,
      journal: obj.journal,
      link: obj.link,
      doi: obj.doi || '',
      arxivId: obj.arxiv_id || '',
      pdfPath: obj.pdf_path,
      hasPdf: Boolean(obj.has_pdf),
      status: obj.status,
      notes: obj.notes,
      createdAt: obj.created_at,
      updatedAt: obj.updated_at,
    };
  });
}

function parsePaper(result) {
  const cols = result.columns;
  const obj = {};
  cols.forEach((col, i) => { obj[col] = result.values[0][i]; });
  return {
    id: obj.id,
    title: obj.title,
    authors: obj.authors,
    year: obj.year,
    journal: obj.journal,
    link: obj.link,
    doi: obj.doi || '',
    arxivId: obj.arxiv_id || '',
    pdfPath: obj.pdf_path,
    hasPdf: Boolean(obj.has_pdf),
    status: obj.status,
    notes: obj.notes,
    createdAt: obj.created_at,
    updatedAt: obj.updated_at,
  };
}

function parseAnnotations(result) {
  const cols = result.columns;
  return result.values.map((row) => {
    const obj = {};
    cols.forEach((col, i) => { obj[col] = row[i]; });
    return {
      id: obj.id,
      paperId: obj.paper_id,
      type: obj.type,
      content: obj.content,
      pageNumber: obj.page_number,
      positionData: JSON.parse(obj.position_data || '{}'),
      color: obj.color,
      tags: JSON.parse(obj.tags || '[]'),
      createdAt: obj.created_at,
      updatedAt: obj.updated_at,
    };
  });
}

// ==================== 生产环境：托管前端静态文件 ====================
// 前端 build 后生成在项目根目录的 dist/，相对 server/ 是 ../dist/
const DIST_DIR = join(__dirname, '..', 'dist');
if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  // 所有非 /api 路由都返回 index.html（SPA 路由支持）
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(join(DIST_DIR, 'index.html'));
  });
  console.log(`静态文件目录: ${DIST_DIR}`);
}

// ==================== 启动 ====================
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`文献管理后端已启动: http://localhost:${PORT}`);
  console.log(`数据库位置: ${DB_FILE}`);
  console.log(`PDF 存储目录: ${PDF_DIR}`);
});
