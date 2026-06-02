import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { usePapers } from '../hooks/usePapers';
import PaperCard from '../components/PaperCard';
import SearchBar from '../components/SearchBar';
import TagBadge from '../components/TagBadge';
import EmptyState from '../components/EmptyState';
import FolderImportModal from '../components/FolderImport/FolderImportModal';

const STATUS_OPTIONS = [
  { value: '', label: '全部' },
  { value: 'unread', label: '未读' },
  { value: 'reading', label: '阅读中' },
  { value: 'done', label: '已读' },
];

export default function ListPage() {
  const [search, setSearch] = useState('');
  const [activeTag, setActiveTag] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const searchTimer = useRef(null);

  function handleSearchChange(val) {
    // 搜索框防抖：立即更新 UI 输入，但延迟 200ms 传给后端
    setSearch(val);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => setSearchQuery(val), 200);
  }

  // 用防抖后的值传给 usePapers
  const [searchQuery, setSearchQuery] = useState('');
  const [showFolderImport, setShowFolderImport] = useState(false);

  const filters = {};
  if (searchQuery) filters.q = searchQuery;
  if (statusFilter) filters.status = statusFilter;
  if (activeTag) filters.tag = activeTag;

  const { papers, allTags, loading, fetchPapers } = usePapers(filters);

  function handleExport() {
    const blob = new Blob([JSON.stringify(papers, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'papers-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page">
      {/* 标题区 */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: '20px', gap: '12px' }}>
        <h1 style={{ flex: 1, fontSize: '22px', fontWeight: '700' }}>
          我的文献库
          <span style={{ fontSize: '14px', fontWeight: '400', color: 'var(--text-secondary)', marginLeft: '8px' }}>
            {papers.length} 篇
          </span>
        </h1>
        {papers.length > 0 && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-ghost" onClick={() => setShowFolderImport(true)} style={{ fontSize: '13px' }}>
              📁 导入文件夹
            </button>
            <button className="btn btn-ghost" onClick={handleExport} style={{ fontSize: '13px' }}>
              导出备份
            </button>
          </div>
        )}
      </div>

      {/* 搜索 */}
      <SearchBar value={search} onChange={handleSearchChange} />

      {/* 状态筛选 */}
      <div style={{ display: 'flex', gap: '8px', margin: '12px 0', flexWrap: 'wrap' }}>
        {STATUS_OPTIONS.map((s) => (
          <button
            key={s.value}
            className="btn btn-ghost"
            style={{
              fontSize: '13px',
              padding: '5px 14px',
              background: statusFilter === s.value ? 'var(--primary)' : undefined,
              color: statusFilter === s.value ? '#fff' : undefined,
              borderColor: statusFilter === s.value ? 'var(--primary)' : undefined,
            }}
            onClick={() => setStatusFilter(statusFilter === s.value ? '' : s.value)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {/* 标签筛选 */}
      {allTags.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', marginBottom: '16px', flexWrap: 'wrap' }}>
          {allTags.map((tag) => (
            <TagBadge
              key={tag}
              tag={tag}
              active={activeTag === tag}
              onClick={() => setActiveTag(activeTag === tag ? '' : tag)}
            />
          ))}
        </div>
      )}

      {/* 加载中 */}
      {loading && (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
          <div className="pdf-parsing-spinner" style={{ margin: '0 auto 12px' }} />
          <p>加载中...</p>
        </div>
      )}

      {/* 文献列表 */}
      {!loading && papers.length === 0 && (
        <EmptyState
          message={search || activeTag || statusFilter ? '没有匹配的文献' : '还没有添加文献'}
          tip={!(search || activeTag || statusFilter) ? '点击右下角 + 开始添加' : undefined}
        />
      )}

      {!loading && papers.length > 0 && (
        <div>
          {papers.map((paper) => (
            <PaperCard key={paper.id} paper={paper} />
          ))}
        </div>
      )}

      {/* 悬浮新增按钮 */}
      <Link to="/add" className="fab" title="新增文献">+</Link>

      {/* 文件夹导入弹窗 */}
      {showFolderImport && (
        <FolderImportModal
          onClose={() => setShowFolderImport(false)}
          onImported={() => fetchPapers()}
        />
      )}
    </div>
  );
}
