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

/**
 * Cursor-paginated infinite scroll loader. `fetchCursor(cursor)` returns
 * `{ items, nextCursor, hasMore, ... }`. Appends new unique entries without skips
 * or duplicates when fresh posts arrive mid-scroll.
 */
export function useCursorFeed(fetchCursor, deps = []) {
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [meta, setMeta] = useState({});
  const mounted = useRef(true);
  const loadingMoreRef = useRef(false);
  const cursorRef = useRef(null);
  const fetchRef = useRef(fetchCursor);
  fetchRef.current = fetchCursor;

  const load = useCallback(async (nextCursor = null) => {
    const initial = !nextCursor;
    if (initial) {
      setLoading(true);
    } else {
      if (loadingMoreRef.current) return;
      loadingMoreRef.current = true;
      setLoadingMore(true);
    }
    setError(null);
    try {
      const data = await fetchRef.current(nextCursor);
      if (!mounted.current) return;
      const incoming = data.items || [];
      setItems((prev) => {
        if (initial) return incoming;
        const seen = new Set(prev.map((x) => String(x._id)));
        const unique = incoming.filter((x) => !seen.has(String(x._id)));
        return [...prev, ...unique];
      });
      const nc = data.nextCursor || null;
      cursorRef.current = nc;
      setCursor(nc);
      setHasMore(Boolean(data.hasMore && nc));
      const { items: _items, ...rest } = data || {};
      setMeta(rest);
    } catch (err) {
      if (mounted.current) setError(err);
    } finally {
      loadingMoreRef.current = false;
      if (mounted.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    cursorRef.current = null;
    setItems([]);
    setCursor(null);
    setHasMore(false);
    load(null);
    return () => {
      mounted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const loadMore = useCallback(() => {
    if (!loadingMoreRef.current && hasMore && cursorRef.current) {
      load(cursorRef.current);
    }
  }, [hasMore, load]);

  return {
    items,
    setItems,
    cursor,
    hasMore,
    loading,
    loadingMore,
    error,
    meta,
    loadMore,
    reload: () => load(null),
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
