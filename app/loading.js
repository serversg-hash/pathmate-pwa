export default function Loading() {
  return (
    <div className="pm-loading" role="status" aria-live="polite">
      <img src="/logo.png" alt="PathMate" />
      <div className="pm-spinner" aria-hidden="true" />
      <div>PathMate load ho raha hai…</div>
    </div>
  );
}
