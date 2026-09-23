export default function Spinner({ size, className = '' }) {
  const cls = size === 'sm' ? 'spinner spinner-sm' : 'spinner';
  return <div className={`${cls} ${className}`} role="status" aria-label="Loading" />;
}
