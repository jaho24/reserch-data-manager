import { useState } from 'react';

const STORAGE_KEY = 'reading-manager-ai-settings';

function loadSettings() {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    return s ? JSON.parse(s) : {};
  } catch { return {}; }
}

function saveSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export default function AiSettingsModal({ onClose }) {
  const [settings, setSettings] = useState(loadSettings());

  const update = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    saveSettings(settings);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <h3 style={{ fontSize: 18, fontWeight: 700, marginBottom: 20 }}>⚙️ AI 设置</h3>

        <div className="form-group">
          <label className="form-label">API Base URL</label>
          <input
            className="form-input"
            value={settings.baseUrl || 'https://api.openai.com/v1'}
            onChange={e => update('baseUrl', e.target.value)}
            placeholder="https://api.openai.com/v1"
          />
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            支持 OpenAI、Ollama (http://localhost:11434/v1)、LM Studio 等
          </span>
        </div>

        <div className="form-group">
          <label className="form-label">API Key</label>
          <input
            className="form-input"
            type="password"
            value={settings.apiKey || ''}
            onChange={e => update('apiKey', e.target.value)}
            placeholder="sk-..."
          />
        </div>

        <div className="form-group">
          <label className="form-label">模型名称</label>
          <input
            className="form-input"
            value={settings.model || 'gpt-4o-mini'}
            onChange={e => update('model', e.target.value)}
            placeholder="gpt-4o-mini"
          />
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button className="btn btn-ghost" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={handleSave}>保存</button>
        </div>
      </div>
    </div>
  );
}

export function getApiConfig() {
  return loadSettings();
}
