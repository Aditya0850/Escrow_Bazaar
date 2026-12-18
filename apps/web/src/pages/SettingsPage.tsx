import { useQuery, useMutation } from '@tanstack/react-query';
import { trpc } from '../lib/trpc';
import { useState } from 'react';
import { User, Bell, Shield, Key, Moon, Sun, Loader2, Save, CheckCircle } from 'lucide-react';
import { format } from 'date-fns';

/**
 * SettingsPage - User settings for profile, notifications, security, appearance
 *
 * Importers: router.tsx (route definition)
 * Affected API: tRPC auth.getSession, user.updateProfile, notifications.getPreferences, notifications.updatePreferences, auth.changePassword
 * Data schemas: Zod validated form data, Prisma User/NotificationPreference models
 */
export function SettingsPage() {
  const { data: session } = useQuery({
    queryKey: ['session'],
    queryFn: async () => {
      const response = await trpc.auth.getSession.query();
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
          <User className="h-16 w-16 text-gray-400 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Sign in Required</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">Please sign in to access settings</p>
        </div>
      </div>
    );
  }

  const { data: preferences } = useQuery({
    queryKey: ['notificationPreferences'],
    queryFn: () => trpc.notifications.getPreferences.query(),
    enabled: isAuthenticated,
  });

  const updateProfileMutation = useMutation({
    mutationFn: (data: { displayName: string; email: string }) => trpc.user.updateProfile.mutate(data),
    onSuccess: () => {
      showToast('Profile updated successfully');
    },
  });

  const updatePreferencesMutation = useMutation({
    mutationFn: (data: { email: boolean; inApp: boolean; push: boolean }) =>
      trpc.notifications.updatePreferences.mutate(data),
    onSuccess: () => {
      showToast('Notification preferences saved');
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      trpc.auth.changePassword.mutate(data),
    onSuccess: () => {
      showToast('Password changed successfully');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    },
  });

  const [activeTab, setActiveTab] = useState<'profile' | 'notifications' | 'security' | 'appearance'>('profile');
  const [toast, setToast] = useState<string | null>(null);
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [profileForm, setProfileForm] = useState({
    displayName: user?.displayName || '',
    email: user?.email || '',
  });
  const [notificationPrefs, setNotificationPrefs] = useState({
    email: preferences?.email ?? true,
    inApp: preferences?.inApp ?? true,
    push: preferences?.push ?? true,
  });

  const showToast = (message: string) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const tabs = [
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'appearance', label: 'Appearance', icon: Moon },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-40">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Settings</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8">
        {/* Tabs */}
        <div className="mb-8 border-b border-gray-200 dark:border-gray-800">
          <nav className="flex gap-8" aria-label="Settings tabs">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`flex items-center gap-2 px-1 py-4 text-sm font-medium border-b-2 transition-colors ${
                    isActive
                      ? 'border-primary text-primary dark:text-primary'
                      : 'border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Tab Panels */}
        {activeTab === 'profile' && (
          <div className="card p-6 space-y-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Profile</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateProfileMutation.mutate(profileForm);
              }}
              className="space-y-6"
            >
              <div>
                <label htmlFor="displayName" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                  Display Name
                </label>
                <input
                  id="displayName"
                  type="text"
                  value={profileForm.displayName}
                  onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                  className="input w-full"
                  maxLength={50}
                />
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={profileForm.email}
                  onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                  className="input w-full"
                  disabled
                />
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Email cannot be changed</p>
              </div>
              <div className="flex items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
                <span>Verification: <span className="badge-primary">{user?.verificationTier || 'Basic'}</span></span>
                <span>Member since {format(new Date(user?.createdAt || Date.now()), 'MMMM yyyy')}</span>
              </div>
              <button
                type="submit"
                disabled={updateProfileMutation.isPending}
                className="btn-primary"
              >
                {updateProfileMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Save Changes
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'notifications' && (
          <div className="card p-6 space-y-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Notifications</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Choose how you want to be notified about important updates
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updatePreferencesMutation.mutate({
                  email: notificationPrefs.email,
                  inApp: notificationPrefs.inApp,
                  push: notificationPrefs.push,
                });
              }}
              className="space-y-6"
            >
              {[
                { key: 'email', label: 'Email Notifications', description: 'Receive notifications via email' },
                { key: 'inApp', label: 'In-App Notifications', description: 'Show notifications in the app' },
                { key: 'push', label: 'Push Notifications', description: 'Receive push notifications on your device' },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900 dark:text-white">{item.label}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">{item.description}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notificationPrefs[item.key as keyof typeof notificationPrefs] ?? true}
                    onChange={(e) =>
                      setNotificationPrefs({ ...notificationPrefs, [item.key]: e.target.checked })
                    }
                    className="h-5 w-5 rounded border-gray-300 text-primary focus:ring-primary"
                  />
                </div>
              ))}
              <button
                type="submit"
                disabled={updatePreferencesMutation.isPending}
                className="btn-primary"
              >
                {updatePreferencesMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-2" />
                    Save Preferences
                  </>
                )}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'security' && (
          <div className="card p-6 space-y-8">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Security</h2>

            {/* Two-Factor Authentication */}
            <div className="border-t border-gray-200 dark:border-gray-800 pt-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-medium text-gray-900 dark:text-white">Two-Factor Authentication</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Add an extra layer of security to your account</p>
                </div>
                <button className="btn-primary" disabled>
                  <Shield className="h-4 w-4 mr-2" />
                  Enable 2FA
                </button>
              </div>
            </div>

            {/* Change Password */}
            <div className="border-t border-gray-200 dark:border-gray-800 pt-6">
              <h3 className="font-medium text-gray-900 dark:text-white mb-4">Change Password</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
                    alert('Passwords do not match');
                    return;
                  }
                  if (passwordForm.newPassword.length < 8) {
                    alert('Password must be at least 8 characters');
                    return;
                  }
                  changePasswordMutation.mutate({
                    currentPassword: passwordForm.currentPassword,
                    newPassword: passwordForm.newPassword,
                  });
                }}
                className="space-y-4"
              >
                <div>
                  <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    Current Password
                  </label>
                  <input
                    id="currentPassword"
                    type="password"
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                    className="input w-full"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="newPassword" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    New Password
                  </label>
                  <input
                    id="newPassword"
                    type="password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    className="input w-full"
                    required
                    minLength={8}
                  />
                </div>
                <div>
                  <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    Confirm New Password
                  </label>
                  <input
                    id="confirmPassword"
                    type="password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    className="input w-full"
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={changePasswordMutation.isPending}
                  className="btn-primary"
                >
                  {changePasswordMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Changing...
                    </>
                  ) : (
                    'Change Password'
                  )}
                </button>
              </form>
            </div>

            {/* Active Sessions */}
            <div className="border-t border-gray-200 dark:border-gray-800 pt-6">
              <h3 className="font-medium text-gray-900 dark:text-white mb-4">Active Sessions</h3>
              <div className="space-y-2">
                <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center text-primary font-medium">
                      Current
                    </div>
                    <div>
                      <p className="font-medium text-gray-900 dark:text-white">Current Session</p>
                      <p className="text-sm text-gray-500 dark:text-gray-400">This device · Active now</p>
                    </div>
                  </div>
                  <span className="badge-success">Active</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'appearance' && (
          <div className="card p-6 space-y-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Appearance</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">Choose your preferred theme</p>
            <div className="grid grid-cols-3 gap-4">
              {[
                { id: 'system', label: 'System', icon: <Moon className="h-6 w-6" /> },
                { id: 'light', label: 'Light', icon: <Sun className="h-6 w-6" /> },
                { id: 'dark', label: 'Dark', icon: <Moon className="h-6 w-6" /> },
              ].map((theme) => (
                <button
                  key={theme.id}
                  className={`p-4 border-2 rounded-xl transition-all text-left ${
                    theme.id === 'system'
                      ? 'border-primary bg-primary/5 dark:bg-primary/10'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  <div className="flex items-center justify-center mb-2">{theme.icon}</div>
                  <p className="font-medium text-gray-900 dark:text-white text-center">{theme.label}</p>
                </button>
              ))}
            </div>
          </div>
        )}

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