'use client';

// Full-page state for "this cannot be shown". Plain styles with fallbacks, so it works even when
// no stylesheet or provider made it.
const button = {
  height: 60, width: '100%', border: 0, borderRadius: 30, fontSize: 16, fontWeight: 700, cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', fontFamily: 'inherit',
};

export default function CrashScreen({ title, body, action, onAction, link }) {
  return (
    <div role="alert" style={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, background: 'var(--bg-subtle, Canvas)', color: 'var(--text-primary, CanvasText)', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 12, textAlign: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>{title}</h1>
        {body && <p style={{ margin: '0 0 12px', fontSize: 15, lineHeight: 1.5 }}>{body}</p>}
        {action && <button type="button" onClick={onAction} style={{ ...button, background: 'var(--text-primary, CanvasText)', color: 'var(--bg-card, Canvas)' }}>{action}</button>}
        {link && <a href={link.href} onClick={link.onClick} style={{ ...button, color: 'inherit' }}>{link.label}</a>}
      </div>
    </div>
  );
}
