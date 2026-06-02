import { useParams, Link } from 'react-router-dom';
import { useEffect } from 'react';
import { usePapers } from '../hooks/usePapers';
import { useAnnotations } from '../hooks/useAnnotations';
import PdfViewer from '../components/PdfViewer/PdfViewer';

export default function PdfReaderPage() {
  const { id } = useParams();
  const { papers, fetchPapers } = usePapers();
  const paper = papers.find(p => p.id === id);

  const {
    annotations,
    fetchAnnotations,
    addAnnotation,
    deleteAnnotation,
    updateAnnotation,
  } = useAnnotations(id);

  useEffect(() => {
    fetchPapers();
  }, []);

  useEffect(() => {
    if (id) fetchAnnotations();
  }, [id, fetchAnnotations]);

  if (!paper) {
    return (
      <div style={{ padding: 60, textAlign: 'center' }}>
        <p>文献不存在或加载中...</p>
        <Link to="/" style={{ color: 'var(--primary)' }}>← 返回文献库</Link>
      </div>
    );
  }

  if (!paper.hasPdf) {
    return (
      <div style={{ padding: 60, textAlign: 'center' }}>
        <p>该文献没有上传 PDF</p>
        <Link to={`/paper/${id}`} style={{ color: 'var(--primary)' }}>← 返回详情页</Link>
      </div>
    );
  }

  const pdfUrl = `/api/papers/${id}/pdf`;

  return (
    <div className="pdf-reader-page">
      {/* 顶部信息栏 */}
      <div className="pdf-reader-page__header">
        <Link to="/" className="pdf-reader-page__back">← 文献库</Link>
        <h2 className="pdf-reader-page__title" title={paper.title}>
          {paper.title}
        </h2>
        <span className="pdf-reader-page__meta">
          {paper.authors && `${paper.authors} · `}
          {paper.year}
        </span>
      </div>

      {/* PDF 阅读器 */}
      <div className="pdf-reader-page__viewer">
        <PdfViewer
          pdfUrl={pdfUrl}
          annotations={annotations}
          onAddAnnotation={addAnnotation}
        />
      </div>

      {/* 标注列表面板 */}
      <div className="pdf-reader-page__sidebar">
        <h3 className="pdf-reader-page__sidebar-title">
          标注 ({annotations.length})
        </h3>
        {annotations.length === 0 ? (
          <p className="pdf-reader-page__sidebar-empty">
            还没有标注。选择文字高亮或使用画线工具。
          </p>
        ) : (
          <div className="pdf-reader-page__annotation-list">
            {annotations.map(ann => (
              <div key={ann.id} className="annotation-item">
                <div className="annotation-item__header">
                  <span className="annotation-item__type">
                    {ann.type === 'highlight' ? '🖍️' : ann.type === 'drawing' ? '✏️' : '📝'}
                  </span>
                  <span className="annotation-item__page">P{ann.pageNumber}</span>
                  <button
                    className="annotation-item__delete"
                    onClick={() => deleteAnnotation(ann.id)}
                    title="删除"
                  >×</button>
                </div>
                {ann.content && (
                  <p className="annotation-item__content">{ann.content}</p>
                )}
                {ann.tags?.length > 0 && (
                  <div className="annotation-item__tags">
                    {ann.tags.map(tag => (
                      <span key={tag} className="tag-sm">{tag}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
