// 阅读状态标签
const STATUS_MAP = {
  unread: { label: '未读', className: 'status-unread', icon: '○' },
  reading: { label: '阅读中', className: 'status-reading', icon: '◑' },
  done: { label: '已读', className: 'status-done', icon: '●' },
};

export default function StatusBadge({ status }) {
  const s = STATUS_MAP[status] || STATUS_MAP.unread;
  return (
    <span className={`status-badge ${s.className}`}>
      <span>{s.icon}</span>
      {s.label}
    </span>
  );
}
