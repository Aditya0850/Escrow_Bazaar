import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { trpcClient } from '../lib/trpc';
import { Plus, Filter, Shield, Clock, CheckCircle, AlertTriangle, DollarSign } from 'lucide-react';
import { format } from 'date-fns';

export function DashboardPage() {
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
          <Shield className="h-16 w-16 text-gray-400 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Sign in Required</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">Please sign in to access your dashboard</p>
          <Link to="/login" className="btn-primary btn-block">Sign In</Link>
        </div>
      </div>
    );
  }

  const { data: deals } = useQuery({
    queryKey: ['myDeals'],
    queryFn: async () => {
      const response = await trpcClient.deals.getMyDeals.query({ limit: 20 });
      return response;
    },
    enabled: isAuthenticated,
  });

  const stats = {
    active: deals?.items.filter(d => ['ACCEPTED', 'PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED'].includes(d.state)).length || 0,
    completed: deals?.items.filter(d => d.state === 'COMPLETED').length || 0,
    pending: deals?.items.filter(d => ['DRAFT', 'INVITED'].includes(d.state)).length || 0,
    disputed: deals?.items.filter(d => ['DISPUTED', 'RESOLVED'].includes(d.state)).length || 0,
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
              <p className="text-gray-600 dark:text-gray-400">Welcome back, {user?.email?.split('@')[0]}</p>
            </div>
            <Link to="/deal/new" className="btn-primary">
              <Plus className="h-4 w-4 mr-2" />
              Create Deal
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard title="Active Deals" value={stats.active} icon={Shield} color="blue" />
          <StatCard title="Completed" value={stats.completed} icon={CheckCircle} color="green" />
          <StatCard title="Pending" value={stats.pending} icon={Clock} color="yellow" />
          <StatCard title="Disputed" value={stats.disputed} icon={AlertTriangle} color="red" />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-12">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">Your Deals</h2>
          <div className="flex items-center gap-2">
            <Filter className="h-5 w-5 text-gray-400" />
            <select className="input py-1.5 w-auto" defaultValue="all">
              <option value="all">All Deals</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="pending">Pending</option>
              <option value="disputed">Disputed</option>
            </select>
          </div>
        </div>

        {deals?.items.length === 0 ? (
          <div className="card p-12 text-center">
            <Shield className="h-16 w-16 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">No deals yet</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-6">Create your first protected deal or browse the marketplace to get started.</p>
            <Link to="/deal/new" className="btn-primary inline-flex">
              <Plus className="h-4 w-4 mr-2" />
              Create Deal
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {deals?.items.map((deal) => (
              <DealCard key={deal.id} deal={deal} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color }: { title: string; value: number; icon: React.ComponentType<{ className?: string }>; color: string }) {
  const colorClasses = {
    blue: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400',
    green: 'bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400',
    yellow: 'bg-yellow-50 dark:bg-yellow-900/20 text-yellow-600 dark:text-yellow-400',
    red: 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400',
  };

  return (
    <div className="card p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600 dark:text-gray-400">{title}</p>
          <p className="text-3xl font-bold text-gray-900 dark:text-white mt-1">{value}</p>
        </div>
        <div className={`p-3 rounded-xl ${colorClasses[color as keyof typeof colorClasses]}`}>
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </div>
  );
}

function DealCard({ deal }: { deal: any }) {
  const role = deal.role;
  const counterparty = deal.counterparty;
  const amount = (deal.amountCents / 100).toLocaleString();

  const getStateConfig = (state: string) => {
    const configs: Record<string, { label: string; className: string; icon: React.ComponentType<{ className?: string }> }> = {
      DRAFT: { label: 'Draft', className: 'badge-gray', icon: Shield },
      INVITED: { label: 'Invited', className: 'badge-primary', icon: Clock },
      ACCEPTED: { label: 'Accepted', className: 'badge-primary', icon: CheckCircle },
      PAYMENT_PENDING: { label: 'Payment Pending', className: 'badge-warning', icon: DollarSign },
      PAYMENT_AUTHORIZED: { label: 'Funds Secured', className: 'badge-primary', icon: Shield },
      IN_PROGRESS: { label: 'In Progress', className: 'badge-primary', icon: Shield },
      DELIVERED: { label: 'Delivered', className: 'badge-warning', icon: CheckCircle },
      DISPUTED: { label: 'Disputed', className: 'badge-error', icon: AlertTriangle },
      RESOLVED: { label: 'Resolved', className: 'badge-primary', icon: CheckCircle },
      RELEASED: { label: 'Released', className: 'badge-success', icon: CheckCircle },
      COMPLETED: { label: 'Completed', className: 'badge-success', icon: CheckCircle },
      CANCELLED: { label: 'Cancelled', className: 'badge-gray', icon: AlertTriangle },
      EXPIRED: { label: 'Expired', className: 'badge-gray', icon: Clock },
      REFUNDED: { label: 'Refunded', className: 'badge-warning', icon: DollarSign },
    };
    return configs[state] || { label: state, className: 'badge-gray', icon: Shield };
  };

  const stateConfig = getStateConfig(deal.state);

  return (
    <Link to={`/deal/${deal.id}` as never} className="card-hover block">
      <div className="p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <div className="p-3 rounded-xl bg-primary/10 dark:bg-primary/20">
              <stateConfig.icon className="h-6 w-6 text-primary dark:text-primary" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-gray-900 dark:text-white truncate">{deal.title}</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 truncate">
                {role === 'buyer' ? 'Buying from' : 'Selling to'} {counterparty?.displayName || counterparty?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 sm:ml-auto">
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900 dark:text-white">${amount}</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">{deal.currency}</p>
            </div>
            <span className={stateConfig.className}>{stateConfig.label}</span>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-800 flex flex-wrap items-center justify-between gap-4 text-sm text-gray-500 dark:text-gray-400">
          <span>Created {format(new Date(deal.createdAt), 'MMM d, yyyy')}</span>
          <span>Updated {format(new Date(deal.updatedAt), 'MMM d, yyyy')}</span>
        </div>
      </div>
    </Link>
  );
}