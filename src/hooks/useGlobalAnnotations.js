import { useState, useCallback } from 'react';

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

export function useGlobalAnnotations() {
  const [annotations, setAnnotations] = useState([]);
  const [tags, setTags] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchAnnotations = useCallback(async (filters = {}) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.tag) params.set('tag', filters.tag);
      if (filters.type) params.set('type', filters.type);
      if (filters.q) params.set('q', filters.q);
      const qs = params.toString();
      const data = await apiFetch(`/api/annotations${qs ? '?' + qs : ''}`);
      setAnnotations(data.annotations);
    } catch (err) {
      console.error('获取标注失败:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchTags = useCallback(async () => {
    try {
      const data = await apiFetch('/api/annotations/tags');
      setTags(data.tags);
    } catch (err) {
      console.error('获取标签失败:', err);
    }
  }, []);

  const deleteAnnotation = useCallback(async (annotationId) => {
    await apiFetch(`/api/annotations/${annotationId}`, { method: 'DELETE' });
    setAnnotations(prev => prev.filter(a => a.id !== annotationId));
  }, []);

  const updateAnnotation = useCallback(async (annotationId, updates) => {
    await apiFetch(`/api/annotations/${annotationId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    setAnnotations(prev => prev.map(a =>
      a.id === annotationId ? { ...a, ...updates } : a
    ));
  }, []);

  return {
    annotations, tags, loading,
    fetchAnnotations, fetchTags, deleteAnnotation, updateAnnotation,
  };
}
