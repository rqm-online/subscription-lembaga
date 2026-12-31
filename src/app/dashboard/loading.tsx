export default function DashboardLoading() {
  return (
    <div className="p-4 md:p-8 space-y-6 animate-pulse">
      <div className="flex flex-col md:flex-row justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-lg bg-slate-200" />
          <div className="h-4 w-36 rounded-md bg-slate-100" />
        </div>
        <div className="h-9 w-64 rounded-lg bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className="h-32 rounded-2xl bg-slate-100 border border-slate-200/70" />
        ))}
      </div>
      <div className="h-48 rounded-2xl bg-slate-100 border border-slate-200/70" />
    </div>
  );
}
