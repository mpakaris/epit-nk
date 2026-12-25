/**
 * Shows a stored drawing. The SVG comes from the client and is not trusted: inside an <img>
 * the browser runs no scripts and loads no external files. Never insert it as HTML.
 */
export default function SvgImage({ svg, style }) {
  if (!svg) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      alt=""
      draggable={false}
      style={{ display: 'block', width: '100%', height: '100%', minWidth: 0, minHeight: 0, objectFit: 'contain', pointerEvents: 'none', ...style }}
    />
  );
}
