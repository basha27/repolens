export function SkeletonBox({ className = '' }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-lg border border-[#2B3D54]/60 bg-[#1A283A] ${className}`}
      aria-hidden="true"
    />
  );
}

export function ReportSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="flex flex-col md:flex-row justify-between gap-6">
        <div className="space-y-3 flex-1">
          <SkeletonBox className="h-8 w-72" />
          <SkeletonBox className="h-4 w-full max-w-xl" />
          <div className="flex gap-3">
            <SkeletonBox className="h-6 w-24" />
            <SkeletonBox className="h-6 w-24" />
            <SkeletonBox className="h-6 w-32" />
          </div>
        </div>
        <div className="flex gap-2">
          <SkeletonBox className="h-10 w-28" />
          <SkeletonBox className="h-10 w-28" />
          <SkeletonBox className="h-10 w-28" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SkeletonBox className="h-64" />
        <SkeletonBox className="h-64 lg:col-span-2" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {Array.from({ length: 6 }).map((_, idx) => (
          <SkeletonBox key={idx} className="h-40" />
        ))}
      </div>
    </div>
  );
}
