import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { usePapers } from '../hooks/usePapers';
import { extractMetadata } from '../utils/pdfParser';

const STATUS_LIST = [
  { value: 'unread', label: '未读' },
  { value: 'reading', label: '阅读中' },
  { value: 'done', label: '已读' },
];

const DEFAULT_FORM = {
  title: '',
  authors: '',
  year: '',
  journal: '',
  link: '',
  doi: '',
  arxivId: '',
  pdfPath: '',
  hasPdf: false,
  status: 'unread',
  tags: [],
  notes: '',
};

export default function AddEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { papers, addPaper, updatePaperFull } = usePapers();
  const isEdit = Boolean(id);

  const [form, setForm] = useState(DEFAULT_FORM);
  const [tagInput, setTagInput] = useState('');

  // DOI / arXiv 搜索相关状态
  const [searchInput, setSearchInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  // PDF 上传相关状态
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfParsing, setPdfParsing] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [pdfParsed, setPdfParsed] = useState(false);
  const fileInputRef = useRef(null);
  const dropzoneRef = useRef(null);

  // 编辑模式：填入已有数据
  useEffect(() => {
    if (isEdit) {
      const paper = papers.find((p) => p.id === id);
      if (paper) {
        setForm({
          title: paper.title,
          authors: paper.authors,
          year: paper.year,
          journal: paper.journal,
          link: paper.link,
          doi: paper.doi || '',
          arxivId: paper.arxivId || '',
          pdfPath: paper.pdfPath,
          hasPdf: paper.hasPdf || false,
          status: paper.status,
          tags: [...paper.tags],
          notes: paper.notes,
        });
        // 编辑模式如果已有 PDF，显示文件名
        if (paper.hasPdf && paper.pdfPath) {
          setPdfParsed(true);
        }
      } else {
        navigate('/', { replace: true });
      }
    }
  }, [id]);

  function set(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  // 只预填空字段
  function smartFill(metadata) {
    const fields = ['title', 'authors', 'year', 'journal'];
    const updates = {};
    for (const field of fields) {
      if (!form[field].trim() && metadata[field]) {
        updates[field] = metadata[field];
      }
    }
    if (Object.keys(updates).length > 0) {
      setForm((prev) => ({ ...prev, ...updates }));
    }
  }

  // 处理文件选择
  async function handleFileSelected(file) {
    if (!file) return;

    // 校验文件类型
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('请上传 PDF 文件');
      return;
    }

    // 校验文件大小（50MB）
    if (file.size > 50 * 1024 * 1024) {
      setPdfError('文件太大，请上传 50MB 以内的 PDF');
      return;
    }

    setPdfFile(file);
    setPdfError('');
    setPdfParsing(true);
    set('pdfPath', file.name);

    try {
      const metadata = await extractMetadata(file);
      smartFill(metadata);
      setPdfParsed(true);
    } catch (err) {
      console.error('PDF 解析失败:', err);
      setPdfError('PDF 解析失败，你可以手动填写信息');
      setPdfParsed(true); // 仍然可以保存文件，只是元信息没提取到
    } finally {
      setPdfParsing(false);
    }
  }

  // 拖拽处理
  function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzoneRef.current?.classList.add('pdf-dropzone--active');
  }

  function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzoneRef.current?.classList.remove('pdf-dropzone--active');
  }

  function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    dropzoneRef.current?.classList.remove('pdf-dropzone--active');
    const file = e.dataTransfer.files[0];
    handleFileSelected(file);
  }

  function addTag() {
    const tag = tagInput.trim();
    if (tag && !form.tags.includes(tag)) {
      setForm((prev) => ({ ...prev, tags: [...prev.tags, tag] }));
    }
    setTagInput('');
  }

  function removeTag(tag) {
    setForm((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim()) return;

    const paperData = { ...form, hasPdf: form.hasPdf || !!pdfFile };

    if (isEdit) {
      await updatePaperFull(id, paperData);
      if (pdfFile) {
        await uploadPdfToServer(id, pdfFile);
      }
      navigate(`/paper/${id}`);
    } else {
      const newPaper = await addPaper(paperData);
      if (pdfFile) {
        await uploadPdfToServer(newPaper.id, pdfFile);
      }
      navigate(`/paper/${newPaper.id}`);
    }
  }

  // 上传 PDF 到后端服务器
  async function uploadPdfToServer(paperId, file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`/api/papers/${paperId}/pdf`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      console.error('PDF 上传失败:', await res.text());
    }
  }

  // 移除已选的 PDF
  function removePdf() {
    setPdfFile(null);
    setPdfError('');
    setPdfParsed(false);
    set('pdfPath', '');
    set('hasPdf', form.hasPdf && isEdit ? false : false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  // 判断输入是 DOI 还是 arXiv ID
  function detectInputType(input) {
    const trimmed = input.trim();
    if (/^10\.\d{4,9}\/[^\s]+/i.test(trimmed)) return 'doi';
    if (/^(https?:\/\/)?(dx\.)?doi\.org\//i.test(trimmed)) return 'doi';
    if (/^\d{4}\.\d{4,5}(v\d+)?$/.test(trimmed)) return 'arxiv';
    if (/^arxiv:\s*\d{4}\.\d{4,5}/i.test(trimmed)) return 'arxiv';
    if (/^(https?:\/\/)?(www\.)?arxiv\.org\/(abs|pdf)\//i.test(trimmed)) return 'arxiv';
    return null;
  }

  // 搜索 DOI / arXiv
  async function handleSearchMetadata() {
    const type = detectInputType(searchInput);
    if (!type) {
      setSearchError('请输入有效的 DOI（如 10.1038/s41586-024-07386-0）或 arXiv ID（如 2401.12345）');
      return;
    }

    setSearching(true);
    setSearchError('');

    try {
      const endpoint = type === 'doi' ? '/api/fetch-doi' : '/api/fetch-arxiv';
      const body = type === 'doi' ? { doi: searchInput } : { arxivId: searchInput };

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await resp.json();
      if (!resp.ok) {
        setSearchError(data.error || '查询失败');
        return;
      }

      // 自动填充
      smartFill(data);
      // 额外填充 DOI / arXiv ID / 摘要
      const extraUpdates = {};
      if (data.doi) extraUpdates.doi = data.doi;
      if (data.arxivId) extraUpdates.arxivId = data.arxivId;
      if (data.link && !form.link.trim()) extraUpdates.link = data.link;
      if (Object.keys(extraUpdates).length > 0) {
        setForm((prev) => ({ ...prev, ...extraUpdates }));
      }

      setSearchInput('');
    } catch (err) {
      console.error('元信息查询失败:', err);
      setSearchError('网络请求失败，请检查网络连接');
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="page">
      <button className="back-link" onClick={() => navigate(-1)}>← 返回</button>
      <h1 className="page-title">{isEdit ? '编辑文献' : '添加文献'}</h1>

      <form onSubmit={handleSubmit}>
        {/* DOI / arXiv 搜索 */}
        <div className="form-group">
          <label className="form-label">通过 DOI / arXiv 搜索（自动填充信息）</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              className="form-input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleSearchMetadata(); } }}
              placeholder="输入 DOI 或 arXiv ID，按回车搜索"
              disabled={searching}
              style={{ flex: 1 }}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSearchMetadata}
              disabled={searching || !searchInput.trim()}
              style={{ whiteSpace: 'nowrap' }}
            >
              {searching ? '搜索中...' : '搜索'}
            </button>
          </div>
          {searchError && (
            <p style={{ color: '#ef4444', fontSize: '13px', marginTop: '6px' }}>{searchError}</p>
          )}
          {(form.doi || form.arxivId) && (
            <p style={{ fontSize: '12px', color: '#888', marginTop: '4px' }}>
              {form.doi ? `DOI: ${form.doi}` : ''}
              {form.doi && form.arxivId ? ' | ' : ''}
              {form.arxivId ? `arXiv: ${form.arxivId}` : ''}
            </p>
          )}
        </div>

        {/* PDF 上传区域 */}
        <div className="form-group">
          <label className="form-label">上传 PDF（可选）</label>

          {!pdfParsed && !pdfFile && (
            <div
              ref={dropzoneRef}
              className="pdf-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="pdf-dropzone__icon">📄</div>
              <p className="pdf-dropzone__text">
                点击或拖拽 PDF 文件到此处
              </p>
              <p className="pdf-dropzone__hint">
                上传后自动识别文献信息
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => handleFileSelected(e.target.files[0])}
              />
            </div>
          )}

          {pdfParsing && (
            <div className="pdf-dropzone pdf-dropzone--parsing">
              <div className="pdf-parsing-spinner" />
              <p className="pdf-dropzone__text">正在解析 PDF...</p>
            </div>
          )}

          {pdfError && (
            <p style={{ color: '#ef4444', fontSize: '13px', marginTop: '6px' }}>{pdfError}</p>
          )}

          {pdfParsed && (pdfFile || form.hasPdf) && !pdfParsing && (
            <div className="pdf-dropzone pdf-dropzone--done">
              <span>📄</span>
              <span style={{ marginLeft: '8px', flex: 1 }}>{pdfFile?.name || form.pdfPath}</span>
              {!isEdit && (
                <button type="button" className="btn btn-ghost" style={{ fontSize: '12px', padding: '4px 10px' }} onClick={removePdf}>
                  移除
                </button>
              )}
            </div>
          )}
        </div>

        {/* 标题（必填） */}
        <div className="form-group">
          <label className="form-label">标题 *</label>
          <input
            className="form-input"
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="论文标题"
            required
          />
        </div>

        {/* 作者 */}
        <div className="form-group">
          <label className="form-label">作者</label>
          <input
            className="form-input"
            value={form.authors}
            onChange={(e) => set('authors', e.target.value)}
            placeholder="如：Zhang et al. 或 Wang, Li"
          />
        </div>

        {/* 年份 + 期刊并排 */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px' }}>
          <div className="form-group">
            <label className="form-label">年份</label>
            <input
              className="form-input"
              type="number"
              value={form.year}
              onChange={(e) => set('year', e.target.value)}
              placeholder="2024"
              min="1900"
              max="2099"
            />
          </div>
          <div className="form-group">
            <label className="form-label">期刊/来源</label>
            <input
              className="form-input"
              value={form.journal}
              onChange={(e) => set('journal', e.target.value)}
              placeholder="如：Nature, arXiv"
            />
          </div>
        </div>

        {/* 链接 */}
        <div className="form-group">
          <label className="form-label">链接</label>
          <input
            className="form-input"
            type="url"
            value={form.link}
            onChange={(e) => set('link', e.target.value)}
            placeholder="https://..."
          />
        </div>

        {/* 阅读状态 */}
        <div className="form-group">
          <label className="form-label">阅读状态</label>
          <div style={{ display: 'flex', gap: '8px' }}>
            {STATUS_LIST.map((s) => (
              <button
                key={s.value}
                type="button"
                className="btn btn-ghost"
                style={{
                  fontSize: '13px',
                  background: form.status === s.value ? 'var(--primary)' : undefined,
                  color: form.status === s.value ? '#fff' : undefined,
                  borderColor: form.status === s.value ? 'var(--primary)' : undefined,
                }}
                onClick={() => set('status', s.value)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* 标签 */}
        <div className="form-group">
          <label className="form-label">标签</label>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
            {form.tags.map((tag) => (
              <span
                key={tag}
                className="tag tag-active"
                style={{ cursor: 'pointer' }}
                onClick={() => removeTag(tag)}
              >
                {tag} ×
              </span>
            ))}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              className="form-input"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
              placeholder="输入标签后按 Enter 添加"
              style={{ flex: 1 }}
            />
            <button type="button" className="btn btn-ghost" onClick={addTag}>添加</button>
          </div>
        </div>

        {/* 笔记 */}
        <div className="form-group">
          <label className="form-label">笔记</label>
          <textarea
            className="form-input form-textarea"
            value={form.notes}
            onChange={(e) => set('notes', e.target.value)}
            placeholder="写下你的思考、摘要、关键结论..."
          />
        </div>

        {/* 操作按钮 */}
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '8px' }}>
          <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>取消</button>
          <button type="submit" className="btn btn-primary" disabled={pdfParsing}>
            {pdfParsing ? '解析中...' : (isEdit ? '保存修改' : '添加文献')}
          </button>
        </div>
      </form>
    </div>
  );
}
