import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery, useMutation } from '@tanstack/react-query';
import { trpc } from '../lib/trpc';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Link } from '@tanstack/react-router';

/**
 * DealCreatePage - Create a new escrow deal
 *
 * Importers: router.tsx (route definition)
 * Affected API: tRPC deals.createDeal, marketplace.getCategories
 * Data schemas: Zod validated form data, Prisma Deal/Agreement models
 */
export function DealCreatePage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    amount: '',
    currency: 'USD',
    counterpartyEmail: '',
    role: 'buyer' as 'buyer' | 'seller',
    agreementContent: '',
  });

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => trpc.marketplace.getCategories.query(),
  });

  const createDealMutation = useMutation({
    mutationFn: (data: typeof formData) => trpc.deals.createDeal.mutate(data),
    onSuccess: (deal) => {
      navigate({ to: `/deal/${deal.id}` });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      if (!formData.title || !formData.description || !formData.amount || !formData.counterpartyEmail) {
        alert('Please fill in all required fields');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!formData.agreementContent) {
        alert('Please add agreement terms');
        return;
      }
      createDealMutation.mutate({
        ...formData,
        amountCents: Math.round(parseFloat(formData.amount) * 100),
      });
    }
  };

  const handleBack = () => {
    if (step === 2) setStep(1);
    else if (step === 3) setStep(2);
    else navigate({ to: '/dashboard' });
  };

  const steps = [
    { number: 1, label: 'Deal Details', description: 'Basic info and counterparty' },
    { number: 2, label: 'Agreement', description: 'Terms and conditions' },
    { number: 3, label: 'Review', description: 'Confirm and create' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-40">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <Link to="/dashboard" className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Create Deal</h1>
            <div className="w-10" />
          </div>
        </div>
      </header>

      {/* Progress Steps */}
      <div className="bg-white dark:bg-gray-950 border-b border-gray-200 dark:border-gray-800">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center">
            {steps.map((s, i) => (
              <div key={s.number} className="flex items-center">
                <div className={`flex items-center gap-2 ${i < steps.length - 1 ? 'w-40' : ''}`}>
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-all ${
                      step > s.number
                        ? 'bg-success text-white'
                        : step === s.number
                        ? 'bg-primary text-white'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-500'
                    }`}
                  >
                    {step > s.number ? <span className="text-xs">✓</span> : s.number}
                  </div>
                  {i < steps.length - 1 && (
                    <div
                      className={`h-0.5 flex-1 ${
                        step > s.number ? 'bg-success' : 'bg-gray-200 dark:bg-gray-700'
                      }`}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
            {steps.map((s) => (
              <div key={s.number} className="text-center w-1/3">
                <p className={`font-medium ${step >= s.number ? 'text-gray-900 dark:text-white' : ''}`}>
                  {s.label}
                </p>
                <p className="hidden sm:block">{s.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Step 1: Deal Details */}
          {step === 1 && (
            <div className="space-y-6 animate-fade-in">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Deal Details</h2>

                <div>
                  <label htmlFor="title" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    Deal Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="title"
                    type="text"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g., Website redesign for Acme Corp"
                    className="input w-full"
                    required
                  />
                </div>

                <div>
                  <label htmlFor="description" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    Description <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Describe what this deal is about..."
                    rows={4}
                    className="input w-full"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="amount" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                      Amount <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">${'</span>}
                      <input
                        id="amount"
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={formData.amount}
                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                        placeholder="0.00"
                        className="input w-full pl-7"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="currency" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                      Currency
                    </label>
                    <select
                      id="currency"
                      value={formData.currency}
                      onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                      className="input w-full"
                    >
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="counterpartyEmail" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    Counterparty Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="counterpartyEmail"
                    type="email"
                    value={formData.counterpartyEmail}
                    onChange={(e) => setFormData({ ...formData, counterpartyEmail: e.target.value })}
                    placeholder="counterparty@example.com"
                    className="input w-full"
                    required
                  />
                  <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    We'll send them an invitation to accept this deal
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    Your Role <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-4">
                    {['buyer', 'seller'].map((r) => (
                      <label key={r} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="role"
                          value={r}
                          checked={formData.role === r}
                          onChange={(e) => setFormData({ ...formData, role: e.target.value as 'buyer' | 'seller' })}
                          className="h-4 w-4 text-primary border-gray-300 focus:ring-primary"
                        />
                        <span className="capitalize text-gray-900 dark:text-white">{r}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Agreement */}
          {step === 2 && (
            <div className="space-y-6 animate-fade-in">
              <div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Agreement Terms</h2>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  Define the terms and conditions for this deal. Both parties must accept before payment.
                </p>

                <div>
                  <label htmlFor="agreementContent" className="block text-sm font-medium text-gray-900 dark:text-white mb-1">
                    Agreement Content <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="agreementContent"
                    value={formData.agreementContent}
                    onChange={(e) => setFormData({ ...formData, agreementContent: e.target.value })}
                    placeholder="Enter the agreement terms...&#10;&#10;Example:&#10;1. Seller will deliver [deliverable] by [date]&#10;2. Buyer will pay [amount] upon delivery&#10;3. Revisions: [number] rounds included&#10;4. Acceptance criteria: [criteria]"
                    rows={12}
                    className="input w-full font-mono text-sm"
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Review */}
          {step === 3 && (
            <div className="space-y-6 animate-fade-in">
              <div className="card p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">Review Deal</h3>
                <dl className="space-y-4 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-gray-600 dark:text-gray-400">Title</dt>
                    <dd className="font-medium text-gray-900 dark:text-white">{formData.title}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-600 dark:text-gray-400">Amount</dt>
                    <dd className="font-medium text-gray-900 dark:text-white">${parseFloat(formData.amount).toLocaleString()} {formData.currency}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-600 dark:text-gray-400">Counterparty</dt>
                    <dd className="font-medium text-gray-900 dark:text-white">{formData.counterpartyEmail}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-gray-600 dark:text-gray-400">Your Role</dt>
                    <dd className="font-medium text-gray-900 dark:text-white capitalize">{formData.role}</dd>
                  </div>
                </dl>
              </div>
              <div className="card p-6">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">Agreement Preview</h3>
                <pre className="whitespace-pre-wrap text-sm text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-gray-800 p-4 rounded-lg max-h-60 overflow-auto">
                  {formData.agreementContent}
                </pre>
              </div>
            </div>
          )}

          {/* Navigation Buttons */}
          <div className="flex justify-between pt-4 border-t border-gray-200 dark:border-gray-800">
            <button
              type="button"
              onClick={handleBack}
              disabled={createDealMutation.isPending}
              className="btn-outline"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </button>
            <div className="flex gap-3">
              {step < 3 && (
                <button
                  type="submit"
                  disabled={createDealMutation.isPending}
                  className="btn-primary"
                >
                  {createDealMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      Next
                      <ArrowLeft className="h-4 w-4 ml-2 rotate-180" />
                    </>
                  )}
                </button>
              )}
              {step === 3 && (
                <button
                  type="submit"
                  disabled={createDealMutation.isPending}
                  className="btn-success"
                >
                  {createDealMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    'Create Deal'
                  )}
                </button>
              )}
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}