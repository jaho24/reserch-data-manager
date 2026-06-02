const STORAGE_KEY = 'reading-manager-papers';

export function loadPapers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function savePapers(papers) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(papers));
}

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}
