import { useState, useEffect, useCallback, useRef } from 'react';

const API = '/api/papers';

// 网络请求工具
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

export function usePapers(filters = {}) {
  const [papers, setPapers] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [loading, setLoading] = useState(true);

  // 加载列表（支持搜索 + 筛选参数）
  const fetchPapers = useCallback(async (params = {}) => {
    setLoading(true);
    try {
      const searchParams = { ...params };
      if (searchParams.q) searchParams.q = searchParams.q;
      if (searchParams.status) searchParams.status = searchParams.status;
      if (searchParams.tag) searchParams.tag = searchParams.tag;

      const qs = new URLSearchParams(searchParams).toString();
      const url = qs ? `${API}?${qs}` : API;
      const data = await apiFetch(url);
      setPapers(data.papers);
      setAllTags(data.allTags || []);
    } catch (err) {
      console.error('加载文献失败:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPapers(filters);
  }, [fetchPapers, filters.q, filters.status, filters.tag]);

  function addPaper(data) {
    return apiFetch(API, {
      method: 'POST',
      body: JSON.stringify(data),
    }).then((newPaper) => {
      setPapers((prev) => [newPaper, ...prev]);
      if (data.tags?.length) {
        setAllTags((prev) => [...new Set([...prev, ...data.tags])].sort());
      }
      return newPaper;
    });
  }

  function updatePaper(id, data) {
    return apiFetch(`${API}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }).then(() => {
      setPapers((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...data, updatedAt: Date.now() } : p))
      );
    });
  }

  function updatePaperFull(id, data) {
    return apiFetch(`${API}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }).then(() => {
      fetchPapers(filters);
    });
  }

  function deletePaper(id) {
    return apiFetch(`${API}/${id}`, {
      method: 'DELETE',
    }).then(() => {
      setPapers((prev) => prev.filter((p) => p.id !== id));
    });
  }

  return { papers, allTags, loading, addPaper, updatePaper, updatePaperFull, deletePaper, fetchPapers };
}
