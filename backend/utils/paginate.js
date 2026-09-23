/**
 * Normalise ?page= and ?limit= into safe numbers.
 * Everything list-shaped in the API returns the same envelope so the frontend
 * can use one shared hook for all of it.
 */
export function getPagination(query, { defaultLimit = 20, maxLimit = 50 } = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

export function buildPage({ items, total, page, limit }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages,
      hasMore: page < pages,
    },
  };
}

export default { getPagination, buildPage };
