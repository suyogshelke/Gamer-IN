import Spinner from './Spinner.jsx';
import EmptyState from './EmptyState.jsx';

/**
 * Standard loading / error / empty wrapper so pages don't repeat the same
 * three branches. Renders children once data is ready.
 */
export default function Loadable({
  loading,
  error,
  isEmpty,
  emptyIcon = 'gamepad',
  emptyTitle = 'Nothing here yet',
  emptyText,
  onRetry,
  children,
}) {
  if (loading) {
    return (
      <div className="center" style={{ padding: '56px 0' }}>
        <Spinner />
      </div>
    );
  }
  if (error) {
    return (
      <EmptyState
        icon="alert"
        title="Couldn't load this"
        action={
          onRetry && (
            <button className="btn btn-outline btn-sm" onClick={onRetry}>
              Try again
            </button>
          )
        }
      >
        {error.message || 'Something went wrong. Please try again.'}
      </EmptyState>
    );
  }
  if (isEmpty) {
    return (
      <EmptyState icon={emptyIcon} title={emptyTitle}>
        {emptyText}
      </EmptyState>
    );
  }
  return children;
}
