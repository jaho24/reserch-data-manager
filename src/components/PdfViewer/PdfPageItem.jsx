import { useState, useCallback, useRef } from 'react';
import { Page } from 'react-pdf';

export default function PdfPageItem({
  pageNumber,
  scale,
  activeTool,
  annotations,
  pendingHighlight,
  currentPath,
  drawingColor,
  isDrawing,
  onTextSelect,
  onDrawStart,
  onDrawMove,
  onAddNote,
  onPageClick,
}) {
  const containerRef = useRef(null);
  const [textContent, setTextContent] = useState(null);

  const handlePageLoadSuccess = useCallback((page) => {
    page.getTextContent().then(content => {
      setTextContent(content);
    });
  }, []);

  // 文本选择处理
  const handleMouseUp = (e) => {
    if (activeTool === 'highlight' && textContent) {
      // 延迟一帧让 selection 更新
      requestAnimationFrame(() => {
        onTextSelect(pageNumber, textContent);
      });
    }
    if (activeTool === 'draw' && isDrawing) {
      // 画线结束由父组件处理
    }
  };

  // 画线事件
  const handleMouseDown = (e) => {
    if (activeTool === 'draw') {
      e.preventDefault();
      const rect = containerRef.current.getBoundingClientRect();
      const point = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
      onDrawStart(point);
    }
  };

  const handleMouseMove = (e) => {
    if (isDrawing) {
      const rect = containerRef.current.getBoundingClientRect();
      onDrawMove({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  // 点击空白处（用于添加笔记）
  const handleClick = (e) => {
    if (activeTool !== 'note') return;
    // 只在点击非标注区域时触发
    if (e.target === containerRef.current || e.target.closest('.react-pdf__Page')) {
      const rect = containerRef.current.getBoundingClientRect();
      onPageClick({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  };

  const cursorClass = activeTool === 'draw' ? 'cursor-draw' :
    activeTool === 'highlight' ? 'cursor-highlight' :
    activeTool === 'note' ? 'cursor-note' : '';

  return (
    <div
      className={`pdf-page-item ${cursorClass}`}
      ref={containerRef}
      onMouseUp={handleMouseUp}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onClick={handleClick}
    >
      <Page
        pageNumber={pageNumber}
        scale={scale}
        onLoadSuccess={handlePageLoadSuccess}
        renderTextLayer={true}
        renderAnnotationLayer={false}
      />
      {/* 标注叠加层 */}
      <AnnotationLayer
        scale={scale}
        annotations={annotations}
        pendingHighlight={pendingHighlight}
        currentPath={currentPath}
        drawingColor={drawingColor}
      />
    </div>
  );
}

function AnnotationLayer({ scale, annotations, pendingHighlight, currentPath, drawingColor }) {
  return (
    <div className="annotation-layer" style={{ position: 'relative' }}>
      <svg
        className="annotation-svg"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
        }}
      >
        {/* 已保存的标注 */}
        {annotations.map(ann => (
          <AnnotationShape key={ann.id} annotation={ann} scale={scale} />
        ))}

        {/* 待确认的高亮 */}
        {pendingHighlight && (
          <rect
            x={pendingHighlight.positionData.x * scale}
            y={pendingHighlight.positionData.y * scale}
            width={pendingHighlight.positionData.width * scale}
            height={pendingHighlight.positionData.height * scale}
            fill={pendingHighlight.color}
            fillOpacity={0.4}
            stroke={pendingHighlight.color}
            strokeWidth={1}
          />
        )}

        {/* 当前画线 */}
        {currentPath && (
          <path
            d={currentPath}
            fill="none"
            stroke={drawingColor}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {/* 笔记浮层 */}
      {annotations.filter(a => a.type === 'note').map(ann => (
        <NoteBubble key={ann.id} annotation={ann} scale={scale} />
      ))}
    </div>
  );
}

function AnnotationShape({ annotation, scale }) {
  const { type, positionData, color } = annotation;

  if (type === 'highlight') {
    const { x, y, width, height, rects } = positionData;
    // 如果有多个矩形（跨行），分别渲染
    if (rects && rects.length > 1) {
      return rects.map((r, i) => (
        <rect
          key={i}
          x={r.x * scale}
          y={r.y * scale}
          width={r.width * scale}
          height={r.height * scale}
          fill={color}
          fillOpacity={0.35}
          stroke={color}
          strokeWidth={0.5}
          rx={2}
        />
      ));
    }
    return (
      <rect
        x={x * scale}
        y={y * scale}
        width={width * scale}
        height={height * scale}
        fill={color}
        fillOpacity={0.35}
        stroke={color}
        strokeWidth={0.5}
        rx={2}
      />
    );
  }

  if (type === 'drawing') {
    const { svgPath, strokeColor, strokeWidth } = positionData;
    return (
      <path
        d={svgPath}
        fill="none"
        stroke={strokeColor || color}
        strokeWidth={strokeWidth || 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }

  return null;
}

function NoteBubble({ annotation, scale }) {
  const { positionData, content } = annotation;
  return (
    <div
      className="note-bubble"
      style={{
        position: 'absolute',
        left: positionData.x * scale,
        top: positionData.y * scale,
        width: positionData.width * scale,
        minHeight: positionData.height * scale,
        fontSize: `${12 * scale}px`,
        transform: 'translateY(-100%)',
      }}
    >
      {content || '📝'}
    </div>
  );
}
