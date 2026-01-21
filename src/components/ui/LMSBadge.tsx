import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface LMSBadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'destructive';
  icon?: LucideIcon;
  className?: string;
}

export function LMSBadge({ children, variant = 'default', icon: Icon, className }: LMSBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium',
        variant === 'default' && 'bg-secondary text-secondary-foreground',
        variant === 'primary' && 'bg-accent text-accent-foreground',
        variant === 'success' && 'bg-success/10 text-success',
        variant === 'warning' && 'bg-warning/10 text-warning',
        variant === 'destructive' && 'bg-destructive/10 text-destructive',
        className
      )}
    >
      {Icon && <Icon className="w-3 h-3" />}
      {children}
    </span>
  );
}
