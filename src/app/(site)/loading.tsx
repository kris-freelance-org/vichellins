export default function SiteLoading() {
  return (
    <div role="status" aria-label="Loading page" className="store-container animate-pulse pb-16 pt-10 sm:pt-14">
      <span className="sr-only">Loading…</span>
      <div aria-hidden="true">
        <div className="space-y-3">
          <div className="h-3 w-24 rounded bg-line/60" />
          <div className="h-9 w-72 max-w-full rounded-lg bg-line/80" />
          <div className="h-3 w-80 max-w-full rounded bg-line/50" />
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => <div key={item} className="h-56 rounded-2xl border border-line bg-white/60" />)}
        </div>
      </div>
    </div>
  );
}
