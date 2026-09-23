export default function EmptyState({ emoji = '🎮', title, children, action }) {
  return (
    <div className="empty fade-in">
      <div className="empty-emoji">{emoji}</div>
      {title && <h3>{title}</h3>}
      {children && <p>{children}</p>}
      {action && <div className="mt-16 center">{action}</div>}
    </div>
  );
}
