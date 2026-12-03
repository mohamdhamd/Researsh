export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="h-24 rounded-2xl border border-[#E5E7EB] bg-white p-5 dark:border-[#262B38] dark:bg-[#12151C] animate-pulse" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-24 rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C] animate-pulse"
          />
        ))}
      </div>
      <div className="space-y-3">
        {[1, 2, 3].map((n) => (
          <div
            key={n}
            className="h-28 rounded-2xl border border-[#E5E7EB] bg-white dark:border-[#262B38] dark:bg-[#12151C] animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}
