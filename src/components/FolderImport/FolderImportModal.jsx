import { useState, useRef } from 'react';

export default function FolderImportModal({ onClose, onImported }) {
  const [files, setFiles] = useState([]);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  const handleFolderSelect = (e) => {
    const selected = Array.from(e.target.files).filter(f =>
      f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    setFiles(selected);
    setError('');
  };

  const handleImport = async () => {
    if (files.length === 0) return;
    setImporting(true);
    setProgress({ done: 0, total: files.length });
    setError('');

    const formData = new FormData();
    files.forEach(f => formData.append('files', f));

    try {
      const res = await fetch('/api/papers/batch-import', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || '导入失败');

      const total = data.papers.length + data.errors.length;
      setProgress({ done: total, total, result: data });
    } catch (err) {
      setError(err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>📁 导入文件夹</h3>
          <button onClick={onClose} style={{ fontSize: 20, color: 'var(--text-secondary)' }}>×</button>
        </div>

        {/* 文件夹选择 */}
        <input
          ref={inputRef}
          type="file"
          webkitdirectory=""
          directory=""
          multiple
          onChange={handleFolderSelect}
          style={{ display: 'none' }}
        />
        <button
          className="btn btn-ghost"
          onClick={() => inputRef.current.click()}
          style={{ width: '100%', justifyContent: 'center', padding: '24px 16px', fontSize: 15 }}
        >
          📂 选择文件夹
        </button>

        {/* 已选文件信息 */}
        {files.length > 0 && (
          <div style={{ marginTop: 16, padding: 12, background: 'var(--bg)', borderRadius: 'var(--radius)', fontSize: 14 }}>
            <p style={{ marginBottom: 8, fontWeight: 600 }}>已选择 {files.length} 个 PDF 文件</p>
            <div style={{ maxHeight: 120, overflow: 'auto', fontSize: 12, color: 'var(--text-secondary)' }}>
              {files.map((f, i) => (
                <div key={i}>{f.name}</div>
              ))}
            </div>
          </div>
        )}

        {/* 进度 */}
        {progress && !importing && (
          <div style={{ marginTop: 16, padding: 12, background: 'var(--green-light)', borderRadius: 'var(--radius)', fontSize: 14 }}>
            <p>✅ 导入完成！成功 {progress.result?.papers.length} 个{progress.result?.errors.length > 0 ? `，失败 ${progress.result.errors.length} 个` : ''}</p>
            <button
              className="btn btn-primary"
              style={{ marginTop: 8, fontSize: 13 }}
              onClick={() => { onImported(); onClose(); }}
            >
              完成
            </button>
          </div>
        )}

        {importing && (
          <div style={{ marginTop: 16, textAlign: 'center', fontSize: 14, color: 'var(--text-secondary)' }}>
            <div className="pdf-parsing-spinner" style={{ margin: '0 auto 8px' }}></div>
            正在导入 {progress?.done || 0} / {progress?.total || files.length}...
          </div>
        )}

        {error && (
          <p style={{ marginTop: 12, color: '#ef4444', fontSize: 13 }}>{error}</p>
        )}

        {/* 操作按钮 */}
        {!progress && (
          <div style={{ marginTop: 16, display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost" onClick={onClose}>取消</button>
            <button
              className="btn btn-primary"
              onClick={handleImport}
              disabled={files.length === 0 || importing}
            >
              开始导入
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
