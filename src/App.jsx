import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import ListPage from './pages/ListPage';
import AddEditPage from './pages/AddEditPage';
import DetailPage from './pages/DetailPage';

export default function App() {
  return (
    <BrowserRouter>
      {/* 顶部导航 */}
      <nav className="nav">
        <Link to="/" className="nav__logo">📚 文献库</Link>
      </nav>

      <Routes>
        <Route path="/" element={<ListPage />} />
        <Route path="/add" element={<AddEditPage />} />
        <Route path="/edit/:id" element={<AddEditPage />} />
        <Route path="/paper/:id" element={<DetailPage />} />
      </Routes>
    </BrowserRouter>
  );
}
