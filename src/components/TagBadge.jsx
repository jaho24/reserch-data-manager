export default function TagBadge({ tag, active, onClick }) {
  return (
    <span
      className={`tag ${active ? 'tag-active' : ''}`}
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      {tag}
      {active && <span>×</span>}
    </span>
  );
}
