import { clsx } from 'clsx';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'primary' | 'success' | 'warning' | 'error' | 'gray';
}

export const Badge = ({ className, variant = 'primary', children, ...props }: BadgeProps) => {
  const variants = {
    primary: 'bg-primary-light text-primary dark:bg-primary/20 dark:text-primary',
    success: 'bg-success-light text-success dark:bg-success/20 dark:text-success',
    warning: 'bg-warning-light text-warning dark:bg-warning/20 dark:text-warning',
    error: 'bg-error-light text-error dark:bg-error/20 dark:text-error',
    gray: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  };

  return (
    <span
      className={clsx(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
        variants[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
};