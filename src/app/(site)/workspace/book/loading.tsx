export default function BookWorkspaceLoading() {
  return (
    <div role="status" aria-label="Loading booking form" className="mx-auto max-w-2xl animate-pulse px-4 py-12 sm:px-6 sm:py-16">
      <span className="sr-only">Loading booking form…</span>
      <div aria-hidden="true">
        <div className="h-4 w-36 rounded bg-line/60" />
        <div className="mt-6 space-y-3">
          <div className="h-9 w-72 max-w-full rounded-lg bg-line/80" />
          <div className="h-3 w-full max-w-md rounded bg-line/50" />
          <div className="h-3 w-40 rounded bg-line/70" />
        </div>
        <div className="mt-8 rounded-3xl border border-line bg-white p-5 sm:p-7">
          <div className="space-y-5">
            {[1, 2, 3, 4].map((item) => <div key={item} className="space-y-2">
              <div className="h-3 w-24 rounded bg-line/60" />
              <div className="h-11 rounded-xl bg-line/40" />
            </div>)}
            <div className="space-y-2">
              <div className="h-3 w-32 rounded bg-line/60" />
              <div className="h-24 rounded-xl bg-line/40" />
            </div>
            <div className="h-12 rounded-xl bg-line/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
