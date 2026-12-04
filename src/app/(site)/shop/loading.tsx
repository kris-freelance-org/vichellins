export default function ShopLoading() {
  return (
    <div role="status" aria-label="Loading shop" className="animate-pulse">
      <span className="sr-only">Loading shop…</span>
      <div aria-hidden="true">
        <div className="store-container pb-16 pt-10 sm:pb-20 sm:pt-14">
          <div className="space-y-3">
            <div className="h-3 w-20 rounded bg-line/60" />
            <div className="h-10 w-80 max-w-full rounded-lg bg-line/80" />
            <div className="h-3 w-full max-w-xl rounded bg-line/50" />
            <div className="h-3 w-80 max-w-full rounded bg-line/50" />
          </div>
        </div>
        <div className="store-container mt-8 grid gap-8 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">
            <div className="h-4 w-24 rounded bg-line/70" />
            <div className="mt-4 space-y-2">{[1, 2, 3, 4, 5, 6].map((item) => <div key={item} className="h-8 rounded-lg bg-line/40" />)}</div>
            <div className="mt-8 h-4 w-20 rounded bg-line/70" />
            <div className="mt-4 space-y-2">{[1, 2, 3, 4].map((item) => <div key={item} className="h-6 rounded bg-line/40" />)}</div>
          </aside>
          <div>
            <div className="flex items-center justify-between gap-4">
              <div className="h-4 w-32 rounded bg-line/60" />
              <div className="h-9 w-44 rounded-lg bg-line/60" />
            </div>
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((item) => <div key={item} className="space-y-3">
                <div className="aspect-square rounded-2xl bg-line/60" />
                <div className="h-3 w-3/4 rounded bg-line/70" />
                <div className="h-3 w-1/2 rounded bg-line/50" />
                <div className="h-4 w-20 rounded bg-line/80" />
              </div>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
