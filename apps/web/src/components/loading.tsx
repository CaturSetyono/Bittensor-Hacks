export function Loading({ rows = 3, label = "Loading subnet data" }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-3 px-4 pb-10 sm:px-6" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="sk h-24 rounded-xl" />
      ))}
    </div>
  );
}
