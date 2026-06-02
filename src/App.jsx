import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import ListPage from './pages/ListPage';
import AddEditPage from './pages/AddEditPage';
import DetailPage from './pages/DetailPage';
import PdfReaderPage from './pages/PdfReaderPage';
import AnnotationsPage from './pages/AnnotationsPage';

export default function App() {
  return (
    <BrowserRouter>
      {/* 顶部导航 */}
      <nav className="nav">
        <Link to="/" className="nav__logo">📚 文献库</Link>
        <Link to="/annotations" className="nav__link">📝 标注</Link>
      </nav>

      <Routes>
        <Route path="/" element={<ListPage />} />
        <Route path="/add" element={<AddEditPage />} />
        <Route path="/edit/:id" element={<AddEditPage />} />
        <Route path="/paper/:id" element={<DetailPage />} />
        <Route path="/paper/:id/read" element={<PdfReaderPage />} />
        <Route path="/annotations" element={<AnnotationsPage />} />
      </Routes>
    </BrowserRouter>
  );
}
