export default function EmptyState({ message = '还没有文献', tip }) {
  return (
    <div style={{
      textAlign: 'center',
      padding: '60px 20px',
      color: 'var(--text-secondary)',
    }}>
      <div style={{ fontSize: '40px', marginBottom: '12px' }}>📚</div>
      <p style={{ fontSize: '16px', marginBottom: '6px' }}>{message}</p>
      {tip && <p style={{ fontSize: '13px' }}>{tip}</p>}
    </div>
  );
}
