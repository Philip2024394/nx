/**
 * HQ not-found — opaque 404 body with no branded content.
 *
 * Reached when any /hq/* page calls notFound() (i.e. the admin gate
 * denied). The surrounding layout also collapses to a bare passthrough
 * for unauthorised callers, so the composite response is a plain 404
 * page with no "NEX HQ" signal.
 */
export default function HqNotFound() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'system-ui, sans-serif',
        color: '#111',
      }}
    >
      <p style={{ fontSize: 14 }}>404 — not found</p>
    </div>
  );
}
