import { z } from 'zod';
import { router, protectedProcedure } from '../../shared/api/middleware';
import { notificationsService } from './index';
import { NotificationType } from '@prisma/client';

/**
 * notificationsRouter - tRPC procedures for notification management
 *
 * Importers: root API router (apps/api/src/shared/api/router.ts)
 * Affected API: tRPC procedures for notification inbox, preferences, read status
 * Data schemas: Zod input validation, Prisma models (Notification, NotificationPreference)
 */
export const notificationsRouter = router({
  /**
   * Get user notifications
   */
  getNotifications: protectedProcedure
    .input(
      z.object({
        page: z.number().min(1).default(1),
        limit: z.number().min(1).max(100).default(20),
        unreadOnly: z.boolean().default(false),
      })
    )
    .query(async ({ ctx, input }) => {
      return notificationsService.getNotifications(ctx.user.id, input.page, input.limit, input.unreadOnly);
    }),

  /**
   * Get unread notification count
   */
  getUnreadCount: protectedProcedure.query(async ({ ctx }) => {
    const result = await notificationsService.getNotifications(ctx.user.id, 1, 1, true);
    return { count: result.unreadCount };
  }),

  /**
   * Mark notification as read
   */
  markAsRead: protectedProcedure
    .input(z.object({ notificationId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      return notificationsService.markAsRead(ctx.user.id, input.notificationId);
    }),

  /**
   * Mark all notifications as read
   */
  markAllAsRead: protectedProcedure.mutation(async ({ ctx }) => {
    return notificationsService.markAllAsRead(ctx.user.id);
  }),

  /**
   * Delete notification
   */
  deleteNotification: protectedProcedure
    .input(z.object({ notificationId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      return notificationsService.deleteNotification(ctx.user.id, input.notificationId);
    }),

  /**
   * Get notification preferences
   */
  getPreferences: protectedProcedure.query(async ({ ctx }) => {
    return notificationsService.getPreferences(ctx.user.id);
  }),

  /**
   * Update notification preferences
   */
  updatePreferences: protectedProcedure
    .input(
      z.object({
        email: z.boolean().optional(),
        inApp: z.boolean().optional(),
        push: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return notificationsService.updatePreferences(ctx.user.id, input);
    }),
});