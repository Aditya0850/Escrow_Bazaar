import { clsx } from 'clsx';
import React from 'react';

export interface AvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string;
  alt?: string;
  fallback?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const Avatar = ({ className, src, alt, fallback, size = 'md', ...props }: AvatarProps) => {
  const sizes = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-16 h-16 text-lg',
  };

  const [imageError, setImageError] = React.useState(false);

  if (src && !imageError) {
    return (
      <div
        className={clsx('relative inline-flex shrink-0 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800', sizes[size], className)}
        {...props}
      >
        <img
          src={src}
          alt={alt || 'Avatar'}
          className="w-full h-full object-cover"
          onError={() => setImageError(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={clsx(
        'inline-flex items-center justify-center rounded-full bg-primary/10 dark:bg-primary/20 text-primary font-medium',
        sizes[size],
        className
      )}
      {...props}
    >
      {fallback || alt?.charAt(0).toUpperCase() || '?'}
    </div>
  );
};

export interface AvatarGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  className?: string;
  max?: number;
  children?: React.ReactNode;
}

export const AvatarGroup = ({ className, children, max = 4, ...props }: AvatarGroupProps) => {
  const kids = React.Children.toArray(children).slice(0, max);
  return (
    <div className={clsx('flex -space-x-2', className)} {...props}>
      {kids.map((child, index) =>
        React.cloneElement(child as React.ReactElement<{ className?: string }>, {
          className: clsx('ring-2 ring-white dark:ring-gray-950', index === 0 && 'ring-0'),
        })
      )}
      {React.Children.count(children) > max && (
        <div className={clsx('w-10 h-10 text-sm', 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400')}>
          +{React.Children.count(children) - max}
        </div>
      )}
    </div>
  );
};