import { useQuery, useMutation } from '@tanstack/react-query';
import { trpcClient } from '../lib/trpc';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Bell, CheckCircle, X, Loader2, Mail, MessageSquare, Send } from 'lucide-react';
import { format } from 'date-fns';

/**
 * NotificationsPage - User notification inbox
 *
 * Importers: router.tsx (route definition)
 * Affected API: tRPC notifications.getNotifications, notifications.getUnreadCount,
 *   notifications.markAsRead, notifications.markAllAsRead
 * Data schemas: Prisma Notification model, Zod validated query params
 */
type NotificationSearch = {
  page: number;
  unread: boolean;
};

function parseNotificationSearch(): NotificationSearch {
  const params = new URLSearchParams(window.location.search);
  return {
    page: params.get('page') ? Number(params.get('page')) : 1,
    unread: params.get('unread') === 'true',
  };
}

export function NotificationsPage() {
  const [search, setSearch] = useState<NotificationSearch>(parseNotificationSearch());
  const navigate = useNavigate();

  const { data: session } = useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      const response = await trpcClient.auth.getSession.query(undefined);
      return response;
    },
    staleTime: 1000 * 60 * 5,
  });

  const user = session?.user;
  const isAuthenticated = !!user;

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-white dark:bg-gray-950 flex items-center justify-center py-12 px-4">
        <div className="max-w-md w-full text-center">
          <Bell className="h-16 w-16 text-gray-400 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Sign in Required</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">Please sign in to view notifications</p>
        </div>
      </div>
    );
  }

  const { data: notifications, isLoading } = useQuery({
    queryKey: ['notifications', search.page, search.unread],
    queryFn: () =>
      trpcClient.notifications.getNotifications.query({
        page: search.page,
        limit: 20,
        unreadOnly: search.unread,
      }),
    enabled: isAuthenticated,
  });

  const { data: unreadCount } = useQuery({
    queryKey: ['unreadCount'],
    queryFn: () => trpcClient.notifications.getUnreadCount.query(undefined),
    enabled: isAuthenticated,
    refetchInterval: 30000,
  });

  const markAsReadMutation = useMutation({
    mutationFn: (notificationId: string) => trpcClient.notifications.markAsRead.mutate({ notificationId }),
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: () => trpcClient.notifications.markAllAsRead.mutate(undefined),
    onSuccess: () => {
      showToast('All notifications marked as read');
    },
  });

  const [toast, setToast] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'DEAL_CREATED':
      case 'DEAL_INVITED':
      case 'DEAL_ACCEPTED':
        return <Bell className="h-5 w-5 text-primary" />;
      case 'PAYMENT_REQUIRED':
      case 'PAYMENT_RECEIVED':
      case 'FUNDS_RELEASED':
        return <Send className="h-5 w-5 text-success" />;
      case 'DELIVERY_SUBMITTED':
        return <MessageSquare className="h-5 w-5 text-warning" />;
      case 'DISPUTE_OPENED':
      case 'DISPUTE_RESOLVED':
        return <MessageSquare className="h-5 w-5 text-error" />;
      case 'REVIEW_RECEIVED':
        return <CheckCircle className="h-5 w-5 text-warning" />;
      default:
        return <Bell className="h-5 w-5 text-gray-500" />;
    }
  };

  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'DEAL_CREATED':
      case 'DEAL_INVITED':
      case 'DEAL_ACCEPTED':
        return 'bg-primary/10 text-primary dark:bg-primary/20';
      case 'PAYMENT_REQUIRED':
      case 'PAYMENT_RECEIVED':
      case 'FUNDS_RELEASED':
        return 'bg-success/10 text-success dark:bg-success/20';
      case 'DELIVERY_SUBMITTED':
        return 'bg-warning/10 text-warning dark:bg-warning/20';
      case 'DISPUTE_OPENED':
      case 'DISPUTE_RESOLVED':
        return 'bg-error/10 text-error dark:bg-error/20';
      case 'REVIEW_RECEIVED':
        return 'bg-warning/10 text-warning dark:bg-warning/20';
      default:
        return 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';
    }
  };

  const handleMarkAsRead = (notificationId: string) => {
    markAsReadMutation.mutate(notificationId);
  };

  const handleMarkAllAsRead = () => {
    markAllAsReadMutation.mutate();
  };

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return format(date, 'MMM d, yyyy');
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center py-12 px-4">
        <Loader2 className="h-12 w-12 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-40">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Bell className="h-6 w-6" />
              Notifications
              {unreadCount && unreadCount.count > 0 && (
                <span className="badge-primary">{unreadCount.count}</span>
              )}
            </h1>
            {unreadCount && unreadCount.count > 0 && (
              <button
                onClick={handleMarkAllAsRead}
                disabled={markAllAsReadMutation.isPending}
                className="btn-outline text-sm"
              >
                <CheckCircle className="h-4 w-4 mr-1" />
                Mark all as read
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="card overflow-hidden">
          {notifications?.items.length === 0 ? (
            <div className="p-12 text-center">
              <Bell className="h-16 w-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No notifications</h3>
              <p className="text-gray-600 dark:text-gray-400">
                {search.unread ? "You're all caught up!" : 'No notifications yet'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200 dark:divide-gray-800">
              {notifications?.items.map((notification) => (
                <div
                  key={notification.id}
                  className={`p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${
                    !notification.readAt ? 'bg-primary/5 dark:bg-primary/10' : ''
                  }`}
                >
                  <div className="flex gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${getNotificationColor(notification.type)}`}>
                      {getNotificationIcon(notification.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className={`font-medium ${!notification.readAt ? 'text-gray-900 dark:text-white' : 'text-gray-700 dark:text-gray-300'}`}>
                          {notification.title}
                        </h4>
                        <span className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          {formatTimeAgo(notification.createdAt.toISOString())}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                        {notification.body}
                      </p>
                      {notification.dataJson?.actionUrl && !notification.readAt && (
                        <button
                          onClick={() => handleMarkAsRead(notification.id)}
                          className="mt-2 text-sm text-primary hover:underline flex items-center gap-1"
                        >
                          Mark as read
                          <CheckCircle className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {notifications && notifications.totalPages > 1 && (
            <div className="px-4 py-4 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between">
              <span className="text-sm text-gray-600 dark:text-gray-400">
                Page {notifications.page} of {notifications.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    navigate({
                      to: '/notifications',
                      search: () => ({
                        page: notifications.page - 1,
                        unread: search.unread,
                      }),
                    });
                  }}
                  disabled={notifications.page === 1}
                  className="btn-outline btn-sm"
                >
                  Previous
                </button>
                <button
                  onClick={() => {
                    navigate({
                      to: '/notifications',
                      search: () => ({
                        page: notifications.page + 1,
                        unread: search.unread,
                      }),
                    });
                  }}
                  disabled={notifications.page === notifications.totalPages}
                  className="btn-outline btn-sm"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-4 right-4 z-50 animate-slide-up">
            <div className="bg-green-600 text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2">
              <CheckCircle className="h-5 w-5" />
              {toast}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
