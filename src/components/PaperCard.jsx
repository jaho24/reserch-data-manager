import { useNavigate } from 'react-router-dom';
import StatusBadge from './StatusBadge';
import TagBadge from './TagBadge';

export default function PaperCard({ paper }) {
  const navigate = useNavigate();

  return (
    <div
      className="card"
      style={{ padding: '16px 20px', marginBottom: '12px', cursor: 'pointer' }}
      onClick={() => navigate(`/paper/${paper.id}`)}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: '600', flex: 1, lineHeight: '1.4' }}>
          {paper.title || '（无标题）'}
        </h3>
        <StatusBadge status={paper.status} />
      </div>

      {(paper.authors || paper.year || paper.journal) && (
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginTop: '6px' }}>
          {[paper.authors, paper.year, paper.journal].filter(Boolean).join(' · ')}
        </p>
      )}

      {paper.tags.length > 0 && (
        <div style={{ marginTop: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {paper.tags.map((tag) => (
            <TagBadge key={tag} tag={tag} />
          ))}
        </div>
      )}

      {paper.notes && (
        <p style={{
          marginTop: '10px',
          fontSize: '13px',
          color: 'var(--text-secondary)',
          overflow: 'hidden',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          lineHeight: '1.5'
        }}>
          {paper.notes}
        </p>
      )}
    </div>
  );
}
