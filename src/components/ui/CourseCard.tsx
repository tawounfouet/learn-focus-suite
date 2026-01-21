import { Clock, Users, Star, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Course } from '@/mock/data';
import { ProgressBar } from './ProgressBar';
import { Button } from './button';

interface CourseCardProps {
  course: Course;
  variant?: 'default' | 'compact' | 'progress';
  className?: string;
}

export function CourseCard({ course, variant = 'default', className }: CourseCardProps) {
  const hasProgress = course.progress !== undefined && course.progress > 0;

  if (variant === 'compact') {
    return (
      <Link
        to={`/course/${course.id}`}
        className={cn('card-elevated p-4 flex gap-4 group', className)}
      >
        <img
          src={course.thumbnail}
          alt={course.title}
          className="w-24 h-16 rounded-lg object-cover flex-shrink-0"
        />
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-foreground truncate group-hover:text-primary transition-colors">
            {course.title}
          </h3>
          <p className="text-sm text-muted-foreground mt-0.5">{course.instructor}</p>
          {hasProgress && (
            <div className="mt-2">
              <ProgressBar value={course.progress!} size="sm" />
            </div>
          )}
        </div>
      </Link>
    );
  }

  if (variant === 'progress') {
    return (
      <div className={cn('card-elevated overflow-hidden group', className)}>
        <div className="relative">
          <img
            src={course.thumbnail}
            alt={course.title}
            className="w-full h-40 object-cover"
          />
          <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/20 transition-colors flex items-center justify-center">
            <Link
              to={`/lesson/${course.id}`}
              className="opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center shadow-lg transform scale-90 group-hover:scale-100 transition-transform">
                <Play className="w-6 h-6 text-primary-foreground ml-1" />
              </div>
            </Link>
          </div>
          {hasProgress && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-secondary/50">
              <div
                className="h-full bg-primary"
                style={{ width: `${course.progress}%` }}
              />
            </div>
          )}
        </div>
        <div className="p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="badge-primary text-xs">{course.category}</span>
            <span className={cn(
              'text-xs px-2 py-0.5 rounded-full',
              course.level === 'Débutant' && 'bg-success/10 text-success',
              course.level === 'Intermédiaire' && 'bg-warning/10 text-warning',
              course.level === 'Avancé' && 'bg-destructive/10 text-destructive'
            )}>
              {course.level}
            </span>
          </div>
          <Link to={`/course/${course.id}`}>
            <h3 className="font-semibold text-foreground hover:text-primary transition-colors line-clamp-2">
              {course.title}
            </h3>
          </Link>
          <p className="text-sm text-muted-foreground mt-1">{course.instructor}</p>
          
          {hasProgress && (
            <div className="mt-4">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-muted-foreground">Progression</span>
                <span className="font-medium text-foreground">{course.progress}%</span>
              </div>
              <ProgressBar value={course.progress!} size="md" />
              <Link to={`/lesson/${course.id}`} className="block mt-4">
                <Button className="w-full btn-primary">
                  Continuer le cours
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Default variant
  return (
    <Link
      to={`/course/${course.id}`}
      className={cn('card-elevated overflow-hidden group', className)}
    >
      <div className="relative">
        <img
          src={course.thumbnail}
          alt={course.title}
          className="w-full h-44 object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {course.price && (
          <div className="absolute top-3 right-3 bg-card/95 backdrop-blur-sm px-3 py-1 rounded-full font-semibold text-foreground">
            {course.price}€
          </div>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-center gap-2 mb-2">
          <span className="badge-primary text-xs">{course.category}</span>
        </div>
        <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors line-clamp-2">
          {course.title}
        </h3>
        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
          {course.description}
        </p>
        
        <div className="flex items-center gap-2 mt-3">
          <img
            src={course.instructorAvatar}
            alt={course.instructor}
            className="w-6 h-6 rounded-full object-cover"
          />
          <span className="text-sm text-muted-foreground">{course.instructor}</span>
        </div>

        <div className="flex items-center justify-between mt-4 pt-4 border-t border-border">
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <Clock className="w-4 h-4" />
              {course.duration}
            </span>
            <span className="flex items-center gap-1">
              <Users className="w-4 h-4" />
              {course.students.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4 fill-warning text-warning" />
            <span className="text-sm font-medium text-foreground">{course.rating}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
