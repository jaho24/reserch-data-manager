import { CITATION_STYLES } from '../../utils/citationStyles';

export default function StyleSelector({ value, onChange }) {
  return (
    <div className="form-group">
      <label className="form-label">引用风格</label>
      <select
        className="form-input"
        value={value}
        onChange={e => {
          const style = CITATION_STYLES.find(s => s.id === e.target.value);
          onChange(style);
        }}
      >
        {CITATION_STYLES.map(s => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
      {value && (
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
          文内引用格式：{CITATION_STYLES.find(s => s.id === value?.id)?.inTextExample}
        </div>
      )}
    </div>
  );
}
