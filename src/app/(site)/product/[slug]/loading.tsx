export default function ProductLoading() {
  return (
    <div role="status" aria-label="Loading product" className="mx-auto max-w-7xl animate-pulse px-4 py-8 sm:px-6">
      <span className="sr-only">Loading product…</span>
      <div aria-hidden="true">
        <div className="mb-6 flex gap-2">
          <div className="h-3 w-16 rounded bg-line/50" />
          <div className="h-3 w-20 rounded bg-line/50" />
          <div className="h-3 w-24 rounded bg-line/50" />
          <div className="h-3 w-32 rounded bg-line/50" />
        </div>
        <div className="mb-6 space-y-3">
          <div className="h-3 w-20 rounded bg-line/60" />
          <div className="h-10 w-96 max-w-full rounded-lg bg-line/80" />
          <div className="mt-3 flex gap-2">{[1, 2, 3].map((item) => <div key={item} className="h-7 w-28 rounded-full bg-line/60" />)}</div>
        </div>
        <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <div className="aspect-square rounded-2xl bg-line/60" />
            <div className="grid grid-cols-4 gap-2">{[1, 2, 3, 4].map((item) => <div key={item} className="aspect-square rounded-lg bg-line/40" />)}</div>
          </div>
          <div className="space-y-5">
            <div className="h-9 w-40 rounded-lg bg-line/80" />
            <div className="space-y-2">{[1, 2, 3].map((item) => <div key={item} className="h-12 rounded-xl bg-line/40" />)}</div>
            <div className="h-12 rounded-xl bg-line/70" />
            <ul className="mt-6 space-y-2.5 border-t border-line pt-6">{[1, 2, 3, 4].map((item) => <li key={item} className="h-3 w-full rounded bg-line/50" />)}</ul>
          </div>
        </div>
        <div className="mt-14 grid gap-10 lg:grid-cols-[1fr_380px]">
          <div className="space-y-4">
            <div className="h-5 w-48 rounded bg-line/70" />
            <div className="space-y-2">{[1, 2, 3].map((item) => <div key={item} className="h-3 w-full rounded bg-line/50" />)}</div>
          </div>
          <div className="space-y-3">{[1, 2, 3].map((item) => <div key={item} className="h-24 rounded-2xl border border-line bg-white/60" />)}</div>
        </div>
      </div>
    </div>
  );
}
