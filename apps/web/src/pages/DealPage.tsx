import { useSearch, useNavigate, Link } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { trpc } from '../lib/trpc';
import { useState } from 'react';
import { Shield, CheckCircle, AlertTriangle, Clock, DollarSign, MessageSquare, FileText, ArrowLeft, MoreHorizontal } from 'lucide-react';
import { format } from 'date-fns';

export function DealPage() {
  const { dealId } = useSearch({ dealId: (val) => val as string });
  const search = useSearch({ token: (val) => val as string | undefined });
  const navigate = useNavigate();

  const { data: deal } = useQuery({
    queryKey: ['deal', dealId],
    queryFn: async () => {
      const response = await trpc.deals.getDeal.query({ dealId });
      return response;
    },
    enabled: !!dealId,
  });

  const acceptMutation = useMutation({
    mutationFn: () => trpc.deals.acceptInvitation.mutate({ dealId, invitationToken: search.token || '' }),
    onSuccess: () => {
      navigate({ to: `/deal/${dealId}` });
    },
  });

  const declineMutation = useMutation({
    mutationFn: () => trpc.deals.declineInvitation.mutate({ dealId, invitationToken: search.token || '' }),
    onSuccess: () => {
      navigate({ to: '/dashboard' });
    },
  });

  if (!deal) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center py-12 px-4">
        <div className="max-w-md w-full text-center">
          <Shield className="h-16 w-16 text-gray-400 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Loading deal...</h2>
        </div>
      </div>
    );
  }

  const isInvited = deal.state === 'INVITED' && search.token;
  const isAccepted = deal.state === 'ACCEPTED';
  const isPaymentPending = deal.state === 'PAYMENT_PENDING';
  const isFundsSecured = deal.state === 'PAYMENT_AUTHORIZED';
  const isInProgress = deal.state === 'IN_PROGRESS';
  const isDelivered = deal.state === 'DELIVERED';
  const isDisputed = ['DISPUTED', 'RESOLVED'].includes(deal.state);
  const isCompleted = deal.state === 'COMPLETED';

  const getStateConfig = (state: string) => {
    const configs: Record<string, { label: string; className: string; icon: React.ComponentType<{ className?: string }>; description: string }> = {
      DRAFT: { label: 'Draft', className: 'badge-gray', icon: Shield, description: 'Deal created, awaiting invitation acceptance' },
      INVITED: { label: 'Invited', className: 'badge-primary', icon: Clock, description: 'Waiting for counterparty to accept' },
      ACCEPTED: { label: 'Accepted', className: 'badge-primary', icon: CheckCircle, description: 'Both parties accepted, ready for payment' },
      PAYMENT_PENDING: { label: 'Payment Pending', className: 'badge-warning', icon: DollarSign, description: 'Buyer needs to initiate payment' },
      PAYMENT_AUTHORIZED: { label: 'Funds Secured', className: 'badge-primary', icon: Shield, description: 'Payment authorized, funds held in escrow' },
      IN_PROGRESS: { label: 'In Progress', className: 'badge-primary', icon: Shield, description: 'Seller is working on deliverables' },
      DELIVERED: { label: 'Delivered', className: 'badge-warning', icon: CheckCircle, description: 'Seller delivered, awaiting buyer acceptance' },
      DISPUTED: { label: 'Disputed', className: 'badge-error', icon: AlertTriangle, description: 'Dispute opened, evidence being reviewed' },
      RESOLVED: { label: 'Resolved', className: 'badge-primary', icon: CheckCircle, description: 'Dispute resolved, executing decision' },
      RELEASED: { label: 'Released', className: 'badge-success', icon: CheckCircle, description: 'Funds released to seller' },
      COMPLETED: { label: 'Completed', className: 'badge-success', icon: CheckCircle, description: 'Deal completed successfully' },
      CANCELLED: { label: 'Cancelled', className: 'badge-gray', icon: AlertTriangle, description: 'Deal cancelled by a party' },
      EXPIRED: { label: 'Expired', className: 'badge-gray', icon: Clock, description: 'Deal expired due to inactivity' },
      REFUNDED: { label: 'Refunded', className: 'badge-warning', icon: DollarSign, description: 'Funds refunded to buyer' },
    };
    return configs[state] || { label: state, className: 'badge-gray', icon: Shield, description: '' };
  };

  const stateConfig = getStateConfig(deal.state);
  const amount = (deal.amountCents / 100).toLocaleString();

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to="/dashboard" className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <div>
                <h1 className="font-semibold text-gray-900 dark:text-white truncate max-w-md">{deal.title}</h1>
                <span className={stateConfig.className}>{stateConfig.label}</span>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-lg font-bold text-gray-900 dark:text-white">${amount} {deal.currency}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        {/* Progress Timeline */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Progress</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">{stateConfig.description}</p>
          </div>
          <div className="flex items-center">
            {['DRAFT', 'INVITED', 'ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED', 'COMPLETED'].map((step, index) => {
              const isActive = ['DRAFT', 'INVITED', 'ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED', 'COMPLETED'].indexOf(deal.state) >= index;
              const isCurrent = ['DRAFT', 'INVITED', 'ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED', 'COMPLETED'].indexOf(deal.state) === index;
              return (
                <div key={step} className="flex items-center">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium transition-all ${isActive ? 'bg-primary text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-500'} ${isCurrent ? 'ring-2 ring-primary ring-offset-2 dark:ring-offset-gray-900' : ''}`}>
                    {isActive && index < ['DRAFT', 'INVITED', 'ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED', 'COMPLETED'].indexOf(deal.state) ? <CheckCircle className="h-5 w-5" /> : index + 1}
                  </div>
                  {index < 7 && (
                    <div className={`w-20 h-0.5 ${isActive && index < ['DRAFT', 'INVITED', 'ACCEPTED', 'PAYMENT_PENDING', 'PAYMENT_AUTHORIZED', 'IN_PROGRESS', 'DELIVERED', 'COMPLETED'].indexOf(deal.state) ? 'bg-primary' : 'bg-gray-200 dark:bg-gray-700'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Panel - Deal Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Agreement */}
            {deal.agreement && (
              <div className="card p-6">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Agreement v{deal.agreement.version}</h3>
                  <div className="flex items-center gap-2">
                    <Link to={`/deal/${dealId}/agreement`} className="text-sm text-primary hover:underline">View Agreement</Link>
                  </div>
                </div>
                <div className="space-y-3 text-sm">
                  <p className="text-gray-600 dark:text-gray-400">{deal.agreement.content?.description || deal.description}</p>
                  <div className="flex items-center gap-4 text-gray-500 dark:text-gray-400">
                    <span className={`${deal.agreement.buyerAccepted ? 'text-success' : 'text-gray-400'} flex items-center gap-1`}>
                      <CheckCircle className="h-4 w-4" />
                      Buyer: {deal.agreement.buyerAccepted ? 'Accepted' : 'Pending'}
                    </span>
                    <span className={`${deal.agreement.sellerAccepted ? 'text-success' : 'text-gray-400'} flex items-center gap-1`}>
                      <CheckCircle className="h-4 w-4" />
                      Seller: {deal.agreement.sellerAccepted ? 'Accepted' : 'Pending'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Milestones */}
            {deal.milestones && deal.milestones.length > 0 && (
              <div className="card p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Milestones</h3>
                <div className="space-y-4">
                  {deal.milestones.map((milestone: any) => (
                    <div key={milestone.id} className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${milestone.state === 'COMPLETED' ? 'bg-success-light text-success' : milestone.state === 'DELIVERED' ? 'bg-warning-light text-warning' : 'bg-gray-200 dark:bg-gray-700 text-gray-500'}`}>
                          {milestone.state === 'COMPLETED' ? <CheckCircle className="h-5 w-5" /> : milestone.sequence}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 dark:text-white">{milestone.title}</p>
                          <p className="text-sm text-gray-500 dark:text-gray-400">${(milestone.amountCents / 100).toLocaleString()} • Due {format(new Date(milestone.dueAt), 'MMM d, yyyy')}</p>
                        </div>
                      </div>
                      <span className={`badge-gray ${milestone.state === 'COMPLETED' ? 'badge-success' : milestone.state === 'DELIVERED' ? 'badge-warning' : ''}`}>
                        {milestone.state}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Actions</h3>
              <div className="flex flex-wrap gap-3">
                {isInvited && (
                  <>
                    <button onClick={() => acceptMutation.mutate()} disabled={acceptMutation.isPending} className="btn-primary">
                      <CheckCircle className="h-4 w-4 mr-2" />
                      {acceptMutation.isPending ? 'Accepting...' : 'Accept Agreement'}
                    </button>
                    <button onClick={() => declineMutation.mutate()} disabled={declineMutation.isPending} className="btn-outline">
                      <AlertTriangle className="h-4 w-4 mr-2" />
                      Decline
                    </button>
                  </>
                )}
                {isAccepted && deal.role === 'buyer' && (
                  <button className="btn-primary" disabled>
                    <DollarSign className="h-4 w-4 mr-2" />
                    Initiate Payment
                  </button>
                )}
                {isInProgress && deal.role === 'seller' && (
                  <button className="btn-primary" disabled>
                    <FileText className="h-4 w-4 mr-2" />
                    Submit Delivery
                  </button>
                )}
                {isDelivered && deal.role === 'buyer' && (
                  <>
                    <button className="btn-success">
                      <CheckCircle className="h-4 w-4 mr-2" />
                      Accept Delivery
                    </button>
                    <button className="btn-outline">
                      <MessageSquare className="h-4 w-4 mr-2" />
                      Request Revision
                    </button>
                    <button className="btn-destructive" disabled>
                      <AlertTriangle className="h-4 w-4 mr-2" />
                      Open Dispute
                    </button>
                  </>
                )}
                {isDisputed && (
                  <button className="btn-outline" disabled>
                    <MessageSquare className="h-4 w-4 mr-2" />
                    View Dispute
                  </button>
                )}
                {isCompleted && (
                  <button className="btn-outline" disabled>
                    <FileText className="h-4 w-4 mr-2" />
                    Leave Review
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Panel - Counterparty & Timeline */}
          <div className="space-y-6">
            {/* Counterparty */}
            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Counterparty</h3>
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-primary-light dark:bg-primary/20 flex items-center justify-center text-2xl font-bold text-primary">
                  {deal.counterparty?.displayName?.charAt(0)?.toUpperCase() || deal.counterparty?.email?.charAt(0)?.toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900 dark:text-white truncate">{deal.counterparty?.displayName || deal.counterparty?.email}</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{deal.counterparty?.email}</p>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="badge-primary">{deal.counterparty?.verificationTier || 'Basic'}</span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">Joined {format(new Date(deal.counterparty?.createdAt || Date.now()), 'MMM yyyy')}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Timeline */}
            <div className="card p-6">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Timeline</h3>
              <div className="space-y-4">
                {deal.timeline?.map((event: any) => (
                  <div key={event.id} className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 dark:bg-primary/20 flex items-center justify-center">
                      <Shield className="h-4 w-4 text-primary" />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{event.eventType.replace(/_/g, ' ')}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{format(new Date(event.createdAt), 'MMM d, yyyy HH:mm')}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}