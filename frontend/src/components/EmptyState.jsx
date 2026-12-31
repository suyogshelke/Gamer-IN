import Icon from './Icon.jsx';

export default function EmptyState({ icon = 'gamepad', title, children, action }) {
  return (
    <div className="empty fade-in">
      <div className="empty-icon-wrap">
        <Icon name={icon} size={26} />
      </div>
      {title && <h3>{title}</h3>}
      {children && <p>{children}</p>}
      {action && <div className="mt-16 center">{action}</div>}
    </div>
  );
}
