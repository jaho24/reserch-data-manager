import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useGlobalAnnotations } from '../hooks/useGlobalAnnotations';
import TagBadge from '../components/TagBadge';
import StyleSelector from '../components/AiGenerator/StyleSelector';
import GenerateResult from '../components/AiGenerator/GenerateResult';
import AiSettingsModal, { getApiConfig } from '../components/AiGenerator/AiSettingsModal';
import { CITATION_STYLES } from '../utils/citationStyles';

export default function AnnotationsPage() {
  const { annotations, tags, loading, fetchAnnotations, fetchTags, deleteAnnotation, updateAnnotation } = useGlobalAnnotations();
  const [activeTag, setActiveTag] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showSettings, setShowSettings] = useState(false);
  const [selectedStyle, setSelectedStyle] = useState(CITATION_STYLES[0]);
  const [showGenerate, setShowGenerate] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    fetchAnnotations();
    fetchTags();
  }, []);

  useEffect(() => {
    fetchAnnotations({ tag: activeTag, q: searchQuery });
  }, [activeTag, searchQuery]);

  const toggleSelect = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAddTag = async (annotationId, tag) => {
    const ann = annotations.find(a => a.id === annotationId);
    if (!ann) return;
    const newTags = [...new Set([...ann.tags, tag])];
    await updateAnnotation(annotationId, { tags: newTags });
    fetchTags();
  };

  const handleRemoveTag = async (annotationId, tag) => {
    const ann = annotations.find(a => a.id === annotationId);
    if (!ann) return;
    const newTags = ann.tags.filter(t => t !== tag);
    await updateAnnotation(annotationId, { tags: newTags });
    fetchTags();
  };

  const selectedAnnotations = annotations.filter(a => selectedIds.has(a.id));

  const handleGenerate = async () => {
    const apiConfig = getApiConfig();
    if (!apiConfig.apiKey) {
      setShowSettings(true);
      return;
    }

    setAiLoading(true);
    setAiError('');

    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          annotations: selectedAnnotations.map(a => ({
            content: a.content,
            pageNumber: a.pageNumber,
            paperTitle: a.paperTitle,
            paperAuthors: a.paperAuthors,
            paperDoi: a.paperDoi,
          })),
          style: selectedStyle,
          apiConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '生成失败');
      setAiResult(data);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700 }}>
          📝 标注管理
          <span style={{ fontSize: 14, fontWeight: 400, color: 'var(--text-secondary)', marginLeft: 8 }}>
            {annotations.length} 条
          </span>
        </h1>
        {selectedAnnotations.length > 0 && (
          <button className="btn btn-primary" style={{ fontSize: 13 }} onClick={() => setShowGenerate(true)}>
            🤖 生成段落 ({selectedAnnotations.length})
          </button>
        )}
        <button className="btn btn-ghost" style={{ fontSize: 13 }} onClick={() => setShowSettings(true)}>
          ⚙️
        </button>
      </div>

      {/* 搜索 */}
      <input
        type="text"
        className="form-input"
        placeholder="搜索标注内容..."
        value={searchQuery}
        onChange={e => setSearchQuery(e.target.value)}
        style={{ marginBottom: 12 }}
      />

      {/* 标签筛选 */}
      {tags.length > 0 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 20 }}>
          <TagBadge tag="全部" active={!activeTag} onClick={() => setActiveTag('')} />
          {tags.map(t => (
            <TagBadge key={t.tag} tag={`${t.tag} (${t.count})`} active={activeTag === t.tag} onClick={() => setActiveTag(activeTag === t.tag ? '' : t.tag)} />
          ))}
        </div>
      )}

      {/* 加载中 */}
      {loading && (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-secondary)' }}>
          <div className="pdf-parsing-spinner" style={{ margin: '0 auto 12px' }} />
          <p>加载中...</p>
        </div>
      )}

      {/* 标注列表 */}
      {!loading && annotations.length === 0 && (
        <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-secondary)' }}>
          <p>{activeTag || searchQuery ? '没有匹配的标注' : '还没有任何标注'}</p>
          {!activeTag && !searchQuery && (
            <p style={{ fontSize: 13, marginTop: 8 }}>在 PDF 阅读器中高亮文字或画线来创建标注</p>
          )}
        </div>
      )}

      {!loading && annotations.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {annotations.map(ann => (
            <div
              key={ann.id}
              className={`annotation-item ${selectedIds.has(ann.id) ? 'annotation-item--selected' : ''}`}
              onClick={() => toggleSelect(ann.id)}
            >
              <div className="annotation-item__header">
                <input
                  type="checkbox"
                  checked={selectedIds.has(ann.id)}
                  onChange={() => toggleSelect(ann.id)}
                  onClick={e => e.stopPropagation()}
                />
                <span className="annotation-item__type">
                  {ann.type === 'highlight' ? '🖍️' : ann.type === 'drawing' ? '✏️' : '📝'}
                </span>
                <Link
                  to={`/paper/${ann.paperId}/read`}
                  className="annotation-item__paper"
                  onClick={e => e.stopPropagation()}
                >
                  {ann.paperTitle?.slice(0, 40) || '未知文献'}
                </Link>
                <span className="annotation-item__page">P{ann.pageNumber}</span>
                <button
                  className="annotation-item__delete"
                  onClick={e => { e.stopPropagation(); deleteAnnotation(ann.id); }}
                  title="删除"
                >×</button>
              </div>

              {ann.content && (
                <p className="annotation-item__content">{ann.content}</p>
              )}

              {/* 标签 */}
              <div className="annotation-item__tags">
                {(ann.tags || []).map(tag => (
                  <span key={tag} className="tag-sm" style={{ cursor: 'pointer' }} onClick={e => { e.stopPropagation(); handleRemoveTag(ann.id, tag); }}>
                    {tag} ×
                  </span>
                ))}
                <input
                  type="text"
                  placeholder="+ 标签"
                  className="tag-input-sm"
                  onClick={e => e.stopPropagation()}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && e.target.value.trim()) {
                      handleAddTag(ann.id, e.target.value.trim());
                      e.target.value = '';
                    }
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI 生成弹窗 */}
      {showGenerate && (
        <div className="modal-overlay" onClick={() => setShowGenerate(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>🤖 AI 段落生成</h3>
              <button onClick={() => setShowGenerate(false)} style={{ fontSize: 20, color: 'var(--text-secondary)' }}>×</button>
            </div>

            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              已选择 {selectedAnnotations.length} 条标注，将合成为一段带引用的学术段落。
            </p>

            <StyleSelector value={selectedStyle} onChange={setSelectedStyle} />

            <div style={{ display: 'flex', gap: 8, marginTop: 12, marginBottom: 20 }}>
              <button className="btn btn-primary" onClick={handleGenerate} disabled={aiLoading}>
                {aiLoading ? '生成中...' : '生成段落'}
              </button>
              <button className="btn btn-ghost" onClick={() => setShowSettings(true)}>⚙️ 修改 API 设置</button>
            </div>

            <GenerateResult paragraph={aiResult?.paragraph} references={aiResult?.references} error={aiError} loading={aiLoading} />
          </div>
        </div>
      )}

      {/* 设置弹窗 */}
      {showSettings && (
        <AiSettingsModal onClose={() => setShowSettings(false)} />
      )}
    </div>
  );
}
