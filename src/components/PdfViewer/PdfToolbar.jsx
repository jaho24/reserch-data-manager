export default function PdfToolbar({
  currentPage, numPages, scale, activeTool,
  highlightColor, drawingColor,
  onGoToPage, onZoomIn, onZoomOut, onFitWidth,
  onSetActiveTool, onSetHighlightColor, onSetDrawingColor,
}) {
  const tools = [
    { id: 'pointer', icon: '👆', label: '选择' },
    { id: 'highlight', icon: '🖍️', label: '高亮' },
    { id: 'draw', icon: '✏️', label: '画线' },
    { id: 'note', icon: '📝', label: '笔记' },
  ];

  const highlightColors = ['#FFEB3B', '#FF9800', '#4CAF50', '#2196F3', '#E91E63'];
  const drawingColors = ['#FF0000', '#0000FF', '#00AA00', '#FF8800', '#000000'];

  return (
    <div className="pdf-toolbar">
      {/* 翻页 */}
      <div className="pdf-toolbar__group">
        <button className="pdf-toolbar__btn" onClick={() => onGoToPage(currentPage - 1)} disabled={currentPage <= 1}>
          ‹
        </button>
        <span className="pdf-toolbar__page-info">
          <input
            type="number"
            min={1}
            max={numPages || 9999}
            value={currentPage}
            onChange={e => onGoToPage(parseInt(e.target.value) || 1)}
            className="pdf-toolbar__page-input"
          />
          / {numPages || '—'}
        </span>
        <button className="pdf-toolbar__btn" onClick={() => onGoToPage(currentPage + 1)} disabled={!numPages || currentPage >= numPages}>
          ›
        </button>
      </div>

      {/* 缩放 */}
      <div className="pdf-toolbar__group">
        <button className="pdf-toolbar__btn" onClick={onZoomOut} title="缩小">−</button>
        <span className="pdf-toolbar__zoom-info">{Math.round(scale * 100)}%</span>
        <button className="pdf-toolbar__btn" onClick={onZoomIn} title="放大">+</button>
        <button className="pdf-toolbar__btn" onClick={onFitWidth} title="适合宽度">⊞</button>
      </div>

      <div className="pdf-toolbar__sep" />

      {/* 工具切换 */}
      <div className="pdf-toolbar__group">
        {tools.map(tool => (
          <button
            key={tool.id}
            className={`pdf-toolbar__tool ${activeTool === tool.id ? 'active' : ''}`}
            onClick={() => onSetActiveTool(tool.id)}
            title={tool.label}
          >
            {tool.icon}
          </button>
        ))}
      </div>

      {/* 颜色选择 */}
      {activeTool === 'highlight' && (
        <div className="pdf-toolbar__group pdf-toolbar__colors">
          {highlightColors.map(c => (
            <button
              key={c}
              className={`pdf-toolbar__color ${highlightColor === c ? 'active' : ''}`}
              style={{ backgroundColor: c }}
              onClick={() => onSetHighlightColor(c)}
            />
          ))}
        </div>
      )}

      {activeTool === 'draw' && (
        <div className="pdf-toolbar__group pdf-toolbar__colors">
          {drawingColors.map(c => (
            <button
              key={c}
              className={`pdf-toolbar__color ${drawingColor === c ? 'active' : ''}`}
              style={{ backgroundColor: c }}
              onClick={() => onSetDrawingColor(c)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
