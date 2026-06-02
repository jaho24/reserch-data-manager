import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

import { useState, useCallback, useRef } from 'react';
import PdfPageItem from './PdfPageItem';
import PdfToolbar from './PdfToolbar';
import './PdfViewer.css';

// 配置 pdf.js worker（使用 react-pdf 内置的 worker entry）
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'react-pdf/dist/pdf.worker.entry.js',
  import.meta.url,
).toString();

export default function PdfViewer({ pdfUrl, annotations, onAddAnnotation, scale: externalScale }) {
  const [numPages, setNumPages] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(externalScale || 1.5);
  const [activeTool, setActiveTool] = useState('pointer'); // pointer | highlight | draw | note
  const [drawingColor, setDrawingColor] = useState('#FF0000');
  const [highlightColor, setHighlightColor] = useState('#FFEB3B');
  const containerRef = useRef(null);
  const pageRefs = useRef({});

  const onDocumentLoadSuccess = useCallback(({ numPages }) => {
    setNumPages(numPages);
    setCurrentPage(1);
  }, []);

  const goToPage = useCallback((pageNum) => {
    if (pageNum < 1) pageNum = 1;
    if (numPages && pageNum > numPages) pageNum = numPages;
    setCurrentPage(pageNum);
    const el = pageRefs.current[pageNum];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [numPages]);

  const handleZoomIn = () => setScale(s => Math.min(s * 1.25, 4));
  const handleZoomOut = () => setScale(s => Math.max(s / 1.25, 0.5));
  const handleFitWidth = () => {
    if (!containerRef.current) return;
    const containerWidth = containerRef.current.clientWidth - 48; // padding
    setScale(containerWidth / 595); // A4 width at scale 1 = 595px
  };

  // 高亮相关状态
  const [pendingHighlight, setPendingHighlight] = useState(null);

  // 画线相关状态
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState('');
  const [drawStartPage, setDrawStartPage] = useState(null);

  const handleTextSelect = useCallback((pageNumber, textContent, range) => {
    if (activeTool !== 'highlight') return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;

    const selRange = selection.getRangeAt(0);
    const selectedText = selection.toString().trim();
    if (!selectedText) return;

    // 尝试从 textContent items 中匹配文本并计算位置
    const items = textContent.items;
    let startIdx = -1, endIdx = -1;
    let fullText = '';
    for (let i = 0; i < items.length; i++) {
      const itemText = items[i].str;
      if (startIdx === -1) {
        const idx = fullText.length;
        if (fullText + itemText.includes(selectedText.substring(0, 50))) {
          startIdx = i;
        }
      }
      fullText += itemText;
      if (startIdx !== -1 && endIdx === -1) {
        if (fullText.includes(selectedText)) {
          endIdx = i;
        }
      }
    }

    // 获取选区的 DOM 位置
    const rects = selRange.getClientRects();
    const pageContainer = selRange.startContainer.parentElement?.closest('.pdf-page-item');
    if (!pageContainer || rects.length === 0) return;

    const pageRect = pageContainer.getBoundingClientRect();

    // 转换为 PDF 坐标（scale=1.0）
    const highlightRects = [];
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      highlightRects.push({
        x: (r.left - pageRect.left) / scale,
        y: (r.top - pageRect.top) / scale,
        width: r.width / scale,
        height: r.height / scale,
      });
    }

    // 合并矩形
    const minX = Math.min(...highlightRects.map(r => r.x));
    const minY = Math.min(...highlightRects.map(r => r.y));
    const maxX = Math.max(...highlightRects.map(r => r.x + r.width));
    const maxY = Math.max(...highlightRects.map(r => r.y + r.height));

    setPendingHighlight({
      pageNumber,
      text: selectedText,
      positionData: {
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
        rects: highlightRects,
        textStartOffset: startIdx >= 0 ? startIdx : 0,
        textEndOffset: endIdx >= 0 ? endIdx : 0,
      },
      color: highlightColor,
    });
    selection.removeAllRanges();
  }, [activeTool, scale, highlightColor]);

  const handleAddHighlight = () => {
    if (!pendingHighlight || !onAddAnnotation) return;
    onAddAnnotation({
      type: 'highlight',
      content: pendingHighlight.text,
      pageNumber: pendingHighlight.pageNumber,
      positionData: pendingHighlight.positionData,
      color: pendingHighlight.color,
    });
    setPendingHighlight(null);
  };

  const handleCancelHighlight = () => setPendingHighlight(null);

  // 画线事件
  const handleDrawStart = (pageNumber, point) => {
    if (activeTool !== 'draw') return;
    setIsDrawing(true);
    setDrawStartPage(pageNumber);
    setCurrentPath(`M${point.x},${point.y}`);
  };

  const handleDrawMove = (point) => {
    if (!isDrawing) return;
    setCurrentPath(prev => `${prev} L${point.x},${point.y}`);
  };

  const handleDrawEnd = () => {
    if (!isDrawing || !onAddAnnotation) return;
    setIsDrawing(false);
    if (currentPath && currentPath.length > 5) {
      onAddAnnotation({
        type: 'drawing',
        content: '',
        pageNumber: drawStartPage,
        positionData: {
          svgPath: currentPath,
          strokeWidth: 2,
          strokeColor: drawingColor,
        },
        color: drawingColor,
      });
    }
    setCurrentPath('');
    setDrawStartPage(null);
  };

  // 笔记（点击位置添加）
  const handleAddNote = (pageNumber, point) => {
    if (activeTool !== 'note' || !onAddAnnotation) return;
    onAddAnnotation({
      type: 'note',
      content: '',
      pageNumber,
      positionData: { x: point.x / scale, y: point.y / scale, width: 200, height: 80 },
      color: '#FFEB3B',
    });
  };

  // 点击页面空白处取消高亮确认
  const handlePageClick = (pageNumber, point) => {
    if (activeTool === 'note') {
      handleAddNote(pageNumber, point);
    }
  };

  return (
    <div className="pdf-viewer">
      <PdfToolbar
        currentPage={currentPage}
        numPages={numPages}
        scale={scale}
        activeTool={activeTool}
        highlightColor={highlightColor}
        drawingColor={drawingColor}
        onGoToPage={goToPage}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitWidth={handleFitWidth}
        onSetActiveTool={setActiveTool}
        onSetHighlightColor={setHighlightColor}
        onSetDrawingColor={setDrawingColor}
      />

      {/* 高亮确认浮层 */}
      {pendingHighlight && (
        <div className="highlight-confirm">
          <span className="highlight-confirm__text">{pendingHighlight.text.slice(0, 100)}{pendingHighlight.text.length > 100 ? '...' : ''}</span>
          <div className="highlight-confirm__actions">
            <button className="btn btn-sm btn-primary" onClick={handleAddHighlight}>高亮</button>
            <button className="btn btn-sm btn-ghost" onClick={handleCancelHighlight}>取消</button>
          </div>
        </div>
      )}

      <div className="pdf-viewer__pages" ref={containerRef}
        onMouseUp={handleDrawEnd}
      >
        <Document
          file={pdfUrl}
          onLoadSuccess={onDocumentLoadSuccess}
          loading={<div className="pdf-viewer__loading">加载中...</div>}
          error={<div className="pdf-viewer__error">PDF 加载失败</div>}
        >
          {numPages && Array.from({ length: numPages }, (_, i) => i + 1).map(pageNum => (
            <div key={pageNum} ref={el => pageRefs.current[pageNum] = el}>
              <PdfPageItem
                pageNumber={pageNum}
                scale={scale}
                activeTool={activeTool}
                annotations={annotations?.filter(a => a.pageNumber === pageNum) || []}
                pendingHighlight={pendingHighlight?.pageNumber === pageNum ? pendingHighlight : null}
                currentPath={isDrawing && drawStartPage === pageNum ? currentPath : null}
                drawingColor={drawingColor}
                isDrawing={isDrawing}
                onTextSelect={handleTextSelect}
                onDrawStart={(point) => handleDrawStart(pageNum, point)}
                onDrawMove={handleDrawMove}
                onAddNote={(point) => handleAddNote(pageNum, point)}
                onPageClick={(point) => handlePageClick(pageNum, point)}
              />
            </div>
          ))}
        </Document>
      </div>
    </div>
  );
}
