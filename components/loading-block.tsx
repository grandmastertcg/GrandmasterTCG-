export function LoadingBlock({ label }: { label: string }) {
  return (
    <div className="mk-skeleton-block" role="status" aria-live="polite" aria-busy="true">
      <span className="sr">{label}</span>
      <span className="mk-skeleton" />
      <span className="mk-skeleton" />
      <span className="mk-skeleton is-short" />
    </div>
  );
}
