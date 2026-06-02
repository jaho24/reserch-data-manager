import { useRef } from 'react';

// 带防抖的搜索框
export default function SearchBar({ value, onChange, placeholder = '搜索标题、作者、期刊...' }) {
  const timer = useRef(null);

  function handleChange(e) {
    clearTimeout(timer.current);
    const val = e.target.value;
    timer.current = setTimeout(() => onChange(val), 200);
  }

  return (
    <input
      className="form-input"
      defaultValue={value}
      onChange={handleChange}
      placeholder={placeholder}
      style={{ marginBottom: '0' }}
    />
  );
}
