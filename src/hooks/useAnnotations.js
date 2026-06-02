import { useState, useCallback } from 'react';

const API = '/api/papers';

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || '请求失败');
  }
  return res.json();
}

export function useAnnotations(paperId) {
  const [annotations, setAnnotations] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchAnnotations = useCallback(async () => {
    if (!paperId) return;
    setLoading(true);
    try {
      const data = await apiFetch(`${API}/${paperId}/annotations`);
      setAnnotations(data.annotations);
    } catch (err) {
      console.error('获取标注失败:', err);
    } finally {
      setLoading(false);
    }
  }, [paperId]);

  const addAnnotation = useCallback(async (annotationData) => {
    const data = await apiFetch(`${API}/${paperId}/annotations`, {
      method: 'POST',
      body: JSON.stringify(annotationData),
    });
    setAnnotations(prev => [...prev, data]);
    return data;
  }, [paperId]);

  const updateAnnotation = useCallback(async (annotationId, updates) => {
    await apiFetch(`/api/annotations/${annotationId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    setAnnotations(prev => prev.map(a =>
      a.id === annotationId ? { ...a, ...updates } : a
    ));
  }, []);

  const deleteAnnotation = useCallback(async (annotationId) => {
    await apiFetch(`/api/annotations/${annotationId}`, { method: 'DELETE' });
    setAnnotations(prev => prev.filter(a => a.id !== annotationId));
  }, []);

  return {
    annotations,
    loading,
    fetchAnnotations,
    addAnnotation,
    updateAnnotation,
    deleteAnnotation,
  };
}
