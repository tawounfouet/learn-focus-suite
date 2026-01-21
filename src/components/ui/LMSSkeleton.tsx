import { cn } from '@/lib/utils';

interface LMSSkeletonProps {
  className?: string;
}

export function LMSSkeleton({ className }: LMSSkeletonProps) {
  return <div className={cn('skeleton', className)} />;
}

export function CourseCardSkeleton() {
  return (
    <div className="card-flat overflow-hidden">
      <LMSSkeleton className="w-full h-44" />
      <div className="p-4 space-y-3">
        <LMSSkeleton className="h-4 w-20" />
        <LMSSkeleton className="h-5 w-full" />
        <LMSSkeleton className="h-4 w-3/4" />
        <div className="flex items-center gap-2 pt-2">
          <LMSSkeleton className="w-6 h-6 rounded-full" />
          <LMSSkeleton className="h-4 w-24" />
        </div>
        <div className="flex items-center justify-between pt-4 border-t border-border">
          <LMSSkeleton className="h-4 w-20" />
          <LMSSkeleton className="h-4 w-12" />
        </div>
      </div>
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="stat-card">
      <div className="flex items-start justify-between">
        <div className="flex-1 space-y-2">
          <LMSSkeleton className="h-4 w-24" />
          <LMSSkeleton className="h-8 w-16" />
          <LMSSkeleton className="h-4 w-32" />
        </div>
        <LMSSkeleton className="w-12 h-12 rounded-xl" />
      </div>
    </div>
  );
}
