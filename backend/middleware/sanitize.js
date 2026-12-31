/**
 * Strip MongoDB operator keys (starting with `$` or containing `.`) from
 * incoming objects to prevent NoSQL operator injection across req.body,
 * req.query, and req.params.
 */
function stripOperators(value, depth = 0) {
  if (depth > 10 || value === null || typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      value[i] = stripOperators(value[i], depth + 1);
    }
    return value;
  }

  for (const key of Object.keys(value)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
      delete value[key];
      continue;
    }
    value[key] = stripOperators(value[key], depth + 1);
  }
  return value;
}

export function sanitizeRequest(req, res, next) {
  if (req.body) stripOperators(req.body);
  if (req.query) stripOperators(req.query);
  if (req.params) stripOperators(req.params);
  next();
}

export default sanitizeRequest;
