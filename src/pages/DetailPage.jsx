import { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { usePapers } from '../hooks/usePapers';
import StatusBadge from '../components/StatusBadge';
import TagBadge from '../components/TagBadge';

const STATUS_CYCLE = ['unread', 'reading', 'done'];

// PDF 内嵌预览组件（直接用后端 URL）
function PdfPreview({ paperId }) {
  const [expanded, setExpanded] = useState(false);
  const pdfUrl = `/api/papers/${paperId}/pdf`;

  return (
    <div>
      <button
        className="btn btn-ghost"
        style={{ fontSize: '13px', marginBottom: '8px' }}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? '▾ 收起 PDF' : '▸ 查看 PDF'}
      </button>

      {expanded && (
        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
          <iframe
            src={pdfUrl}
            style={{ width: '100%', height: '600px', border: 'none', display: 'block' }}
            title="PDF 预览"
          />
        </div>
      )}
    </div>
  );
}

export default function DetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { papers, updatePaper, deletePaper } = usePapers();
  const paper = papers.find((p) => p.id === id);

  const [notes, setNotes] = useState('');
  const saveTimer = useRef(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (paper) setNotes(paper.notes || '');
  }, [id]);

  if (!paper) {
    return (
      <div className="page" style={{ textAlign: 'center', paddingTop: '80px' }}>
        <p style={{ color: 'var(--text-secondary)' }}>文献不存在</p>
        <Link to="/" style={{ marginTop: '12px', display: 'inline-block' }}>返回列表</Link>
      </div>
    );
  }

  function handleNotesChange(val) {
    setNotes(val);
    setSaved(false);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      updatePaper(id, { notes: val });
      setSaved(true);
    }, 800);
  }

  function cycleStatus() {
    const idx = STATUS_CYCLE.indexOf(paper.status);
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
    updatePaper(id, { status: next });
  }

  function handleDelete() {
    if (window.confirm('确认删除这篇文献？此操作无法撤销。')) {
      deletePaper(id);
      navigate('/', { replace: true });
    }
  }

  return (
    <div className="page">
      <button className="back-link" onClick={() => navigate('/')}>← 文献列表</button>

      {/* 标题 + 操作 */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', marginBottom: '16px' }}>
        <h1 style={{ flex: 1, fontSize: '22px', fontWeight: '700', lineHeight: '1.35' }}>
          {paper.title}
        </h1>
        <div style={{ display: 'flex', gap: '8px', flexShrink: 0, alignItems: 'center' }}>
          <Link to={`/edit/${id}`} className="btn btn-ghost" style={{ fontSize: '13px' }}>编辑</Link>
          <button className="btn btn-danger" onClick={handleDelete} style={{ fontSize: '13px' }}>删除</button>
        </div>
      </div>

      {/* 元信息 */}
      {(paper.authors || paper.year || paper.journal) && (
        <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '12px' }}>
          {[paper.authors, paper.year, paper.journal].filter(Boolean).join(' · ')}
        </p>
      )}

      {/* DOI / arXiv */}
      {(paper.doi || paper.arxivId) && (
        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
          {paper.doi && (
            <span>
              DOI:{' '}
              <a href={`https://doi.org/${paper.doi}`} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>
                {paper.doi}
              </a>
            </span>
          )}
          {paper.doi && paper.arxivId && ' · '}
          {paper.arxivId && (
            <span>
              arXiv:{' '}
              <a href={`https://arxiv.org/abs/${paper.arxivId}`} target="_blank" rel="noreferrer" style={{ color: 'var(--primary)' }}>
                {paper.arxivId}
              </a>
            </span>
          )}
        </p>
      )}

      {/* 状态 + 链接 */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '16px' }}>
        <button
          onClick={cycleStatus}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0' }}
          title="点击切换阅读状态"
        >
          <StatusBadge status={paper.status} />
        </button>
        {paper.link && (
          <a href={paper.link} target="_blank" rel="noreferrer" style={{ fontSize: '14px' }}>
            🔗 查看原文
          </a>
        )}
      </div>

      {/* 标签 */}
      {paper.tags.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '20px' }}>
          {paper.tags.map((tag) => (
            <TagBadge key={tag} tag={tag} />
          ))}
        </div>
      )}

      {/* PDF 预览（存储在 IndexedDB 中的） */}
      {paper.hasPdf && (
        <>
          <hr className="divider" />
          <PdfPreview paperId={id} />
        </>
      )}

      <hr className="divider" />

      {/* 笔记编辑区 */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span className="form-label">📝 笔记</span>
          {saved && (
            <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>已保存</span>
          )}
        </div>
        <textarea
          className="form-input form-textarea"
          value={notes}
          onChange={(e) => handleNotesChange(e.target.value)}
          placeholder="记录这篇文献的关键点、思考、摘要..."
          style={{ minHeight: '200px' }}
        />
      </div>

      {/* 底部时间信息 */}
      <p style={{ marginTop: '20px', fontSize: '12px', color: 'var(--text-secondary)' }}>
        添加于 {new Date(paper.createdAt).toLocaleDateString('zh-CN')}
        {paper.updatedAt !== paper.createdAt && (
          <> · 更新于 {new Date(paper.updatedAt).toLocaleDateString('zh-CN')}</>
        )}
      </p>
    </div>
  );
}
