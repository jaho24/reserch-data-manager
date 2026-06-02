export default function GenerateResult({ paragraph, references, error, loading }) {
  if (error) {
    return (
      <div style={{ padding: 16, background: '#fef2f2', borderRadius: 'var(--radius)', color: '#ef4444', fontSize: 14 }}>
        <p style={{ fontWeight: 600, marginBottom: 4 }}>生成失败</p>
        <p>{error}</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-secondary)' }}>
        <div className="pdf-parsing-spinner" style={{ margin: '0 auto 12px' }} />
        <p>AI 正在生成段落...</p>
      </div>
    );
  }

  if (!paragraph) return null;

  const copyText = references ? `${paragraph}\n\n${references}` : paragraph;

  const handleCopy = () => {
    navigator.clipboard.writeText(copyText).then(() => {
      const btn = document.getElementById('copy-ai-result');
      if (btn) { btn.textContent = '已复制！'; setTimeout(() => { btn.textContent = '复制'; }, 2000); }
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 段落 */}
      <div style={{ padding: 16, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span className="form-label" style={{ marginBottom: 0 }}>生成段落</span>
          <button id="copy-ai-result" className="btn btn-ghost" style={{ fontSize: 12, padding: '4px 12px' }} onClick={handleCopy}>
            复制
          </button>
        </div>
        <p style={{ lineHeight: 1.8, fontSize: 14 }}>{paragraph}</p>
      </div>

      {/* 参考文献 */}
      {references && (
        <div style={{ padding: 16, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
          <span className="form-label">参考文献</span>
          <pre style={{ marginTop: 8, fontSize: 13, lineHeight: 1.7, whiteSpace: 'pre-wrap', fontFamily: 'inherit' }}>
            {references}
          </pre>
        </div>
      )}
    </div>
  );
}
