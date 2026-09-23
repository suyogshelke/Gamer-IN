import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Generic loader for a single async call. Handles loading / error / data and
 * re-runs whenever `deps` change. Returns a `reload` for manual refreshes.
 *
 *   const { data, loading, error, reload } = useAsync(() => gamesApi.get(slug), [slug]);
 */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const mounted = useRef(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fnRef.current();
      if (mounted.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (mounted.current) setState({ data: null, loading: false, error });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    mounted.current = true;
    run();
    return () => {
      mounted.current = false;
    };
  }, [run]);

  return { ...state, reload: run, setData: (data) => setState((s) => ({ ...s, data })) };
}

/**
 * Paginated list loader. `fetchPage(page)` must resolve to a { items, pagination }
 * payload (the shape every list endpoint returns). Exposes items, loadMore and
 * whether more pages remain.
 */
export function usePaginated(fetchPage, deps = []) {
  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const mounted = useRef(true);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;

  const load = useCallback(async (nextPage) => {
    const first = nextPage === 1;
    if (first) setLoading(true);
    else setLoadingMore(true);
    setError(null);
    try {
      const data = await fetchRef.current(nextPage);
      if (!mounted.current) return;
      const list = data.items || [];
      setItems((prev) => (first ? list : [...prev, ...list]));
      setPagination(data.pagination || null);
      setPage(nextPage);
    } catch (err) {
      if (mounted.current) setError(err);
    } finally {
      if (mounted.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    setItems([]);
    load(1);
    return () => {
      mounted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const hasMore = pagination ? pagination.hasMore : false;
  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) load(page + 1);
  }, [loadingMore, hasMore, page, load]);

  return {
    items,
    setItems,
    pagination,
    loading,
    loadingMore,
    error,
    hasMore,
    loadMore,
    reload: () => load(1),
  };
}

/** Debounce any fast-changing value (used by the search box). */
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}
