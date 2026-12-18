import { Link } from '@tanstack/react-router';
import { ArrowRight, Shield, Users, Globe, Lock, Zap, CheckCircle } from 'lucide-react';

export function HomePage() {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <section className="relative overflow-hidden py-20 sm:py-32 lg:py-40">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <span className="inline-flex items-center gap-2 px-3 py-1 text-xs font-medium text-primary bg-primary-light rounded-full dark:bg-primary/20 dark:text-primary mb-6 animate-fade-in">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
              </span>
              Now in Private Beta
            </span>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-gray-900 dark:text-white mb-6 animate-slide-up">
              Secure Payments for <span className="text-primary">Digital Services</span>
            </h1>

            <p className="text-lg sm:text-xl text-gray-600 dark:text-gray-300 max-w-3xl mx-auto mb-10 animate-slide-up">
              Escrow Pigeon holds funds until work is delivered and accepted. No crypto, no complexity — just trusted payments for freelancers, agencies, and clients.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 animate-slide-up">
              <Link to="/register" className="btn-primary btn-lg">
                Join the Waitlist
                <ArrowRight className="h-5 w-5" />
              </Link>
              <Link to="#demo" className="btn-outline btn-lg">Watch Demo</Link>
            </div>

            <div className="mt-16 flex flex-wrap items-center justify-center gap-8 text-sm text-gray-500 dark:text-gray-400 animate-fade-in">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-primary" />
                <span>PCI SAQ A Compliant</span>
              </div>
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-primary" />
                <span>Bank-Grade Security</span>
              </div>
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                <span>Identity Verified</span>
              </div>
            </div>
          </div>
        </div>

        <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl" />
        </div>
      </section>

      <section className="py-20 sm:py-24 lg:py-32 bg-gray-50 dark:bg-gray-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-white mb-4">
              Built for Trust
            </h2>
            <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              Every feature designed to protect both parties in every transaction
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feature, index) => (
              <article key={feature.title} className="card-hover p-6 animate-fade-in" style={{ animationDelay: `${index * 100}ms` }}>
                <div className="w-12 h-12 rounded-xl bg-primary-light text-primary flex items-center justify-center mb-4 dark:bg-primary/20">
                  <feature.icon className="h-6 w-6" />
                </div>
                <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{feature.title}</h3>
                <p className="text-gray-600 dark:text-gray-300 mb-4">{feature.description}</p>
                <ul className="space-y-2">
                  {feature.benefits.map((benefit) => (
                    <li key={benefit} className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                      <CheckCircle className="h-4 w-4 text-success flex-shrink-0" />
                      {benefit}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="py-20 sm:py-24 lg:py-32">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-white mb-4">
              How It Works
            </h2>
            <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              Four simple steps from agreement to payout
            </p>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {steps.map((step, index) => (
              <li key={step.title} className="relative">
                <div className="absolute -left-6 top-0 hidden lg:block w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-2xl font-bold text-primary">
                  {index + 1}
                </div>
                <div className="card p-6 lg:pl-16 relative">
                  <div className="absolute -left-6 top-6 lg:hidden w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-xl font-bold text-primary">
                    {index + 1}
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{step.title}</h3>
                  <p className="text-gray-600 dark:text-gray-300 mb-6">{step.description}</p>
                  <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
                    {step.visual}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="pricing" className="py-20 sm:py-24 lg:py-32 bg-gray-50 dark:bg-gray-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-900 dark:text-white mb-4">
              Simple, Transparent Pricing
            </h2>
            <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto">
              No hidden fees. Platform fee collected at release. Stripe fees apply separately.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {pricingPlans.map((plan) => (
              <article key={plan.name} className={`card p-8 relative ${plan.popular ? 'ring-2 ring-primary' : ''}`}>
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="badge-primary">Most Popular</span>
                  </div>
                )}
                <header className="text-center mb-6 pb-6 border-b border-gray-200 dark:border-gray-800">
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-1">{plan.name}</h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">{plan.description}</p>
                </header>
                <div className="text-center mb-6">
                  <span className="text-4xl font-bold text-gray-900 dark:text-white">{plan.price}</span>
                  <span className="text-gray-600 dark:text-gray-400">{plan.detail}</span>
                </div>
                <ul className="space-y-3 mb-8">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                      <CheckCircle className="h-5 w-5 text-success flex-shrink-0 mt-0.5" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Link
                  to={plan.cta.href}
                  className={`btn-block ${plan.popular ? 'btn-primary' : 'btn-outline'}`}
                >
                  {plan.cta.text}
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 sm:py-24 lg:py-32 bg-gray-900 dark:bg-gray-950">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-4">
            Ready for Safer Payments?
          </h2>
          <p className="text-lg text-gray-300 mb-8 max-w-2xl mx-auto">
            Join 500+ freelancers and agencies in the private beta. No credit card required to start.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link to="/register" className="btn-primary btn-lg bg-blue-500 hover:bg-blue-600">
              Join Waitlist
            </Link>
            <Link to="#demo" className="btn-ghost btn-lg border-gray-700 text-gray-300 hover:bg-gray-800 hover:text-white">
              Book a Demo
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

const features = [
  { title: 'Managed Escrow', description: 'Funds held securely via Stripe Connect. Released only when both parties confirm delivery and acceptance — or through structured dispute resolution.', icon: Shield, benefits: ['Manual capture (up to 90 days)', 'Platform-controlled release', 'Automatic refund on timeout'] },
  { title: 'Progressive Verification', description: 'Three-tier identity system builds trust incrementally. From email-only to government ID + selfie to full business KYB.', icon: Users, benefits: ['Basic: Email verified', 'Verified: ID + selfie (Stripe Identity)', 'Business: Docs + KYB'] },
  { title: 'Structured Disputes', description: 'Evidence-based resolution with platform reviewers. Auto-compiled chargeback representment using deal room artifacts.', icon: Shield, benefits: ['Evidence submission portal', '5-day SLA for decisions', 'Auto-representment to Stripe'] },
  { title: 'Multi-Currency', description: 'Deal in USD, EUR, or GBP. Sellers choose settlement currency. Transparent FX with 1% buffer.', icon: Globe, benefits: ['USD, EUR, GBP at launch', 'Seller picks payout currency', 'Real-time Stripe FX rates'] },
  { title: 'Legal Agreements', description: 'Auto-generated agreements with dual e-signatures, SHA-256 content hashing, and PDF audit trail.', icon: Lock, benefits: ['Template-based generation', 'Dual acceptance required', 'Immutable audit log'] },
  { title: 'Marketplace Ready', description: 'Service listings with search, categories, reviews, and seller analytics — all integrated with escrow.', icon: Zap, benefits: ['Full-text search', 'Reviews & ratings', 'Seller dashboard'] },
];

const steps = [
  { title: 'Create Deal', description: 'Buyer defines scope, milestones, and timeline. Auto-generates agreement with terms.', visual: <div className="space-y-2"><div className="h-8 bg-gray-200 dark:bg-gray-700 rounded animate-pulse" /><div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-3/4 animate-pulse" /><div className="h-8 bg-gray-200 dark:bg-gray-700 rounded w-1/2 animate-pulse" /></div> },
  { title: 'Invite & Pay', description: 'Seller accepts invite, completes Stripe Connect onboarding. Buyer pays — funds held in escrow.', visual: <div className="bg-primary-light dark:bg-primary/20 rounded-lg p-4 text-center"><div className="text-xs font-medium text-primary dark:text-primary uppercase tracking-wide mb-2">Payment</div><div className="text-3xl font-bold text-primary dark:text-primary">$3,200.00</div><div className="h-4 bg-gray-200 dark:bg-gray-700 rounded mt-2 animate-pulse" /></div> },
  { title: 'Deliver Work', description: 'Seller submits deliverables with evidence (files, links, screenshots). Buyer reviews.', visual: <div className="space-y-2"><div className="h-10 bg-primary-light dark:bg-primary/20 rounded animate-pulse" /><div className="h-10 bg-primary-light dark:bg-primary/20 rounded animate-pulse" /><div className="h-10 bg-primary-light dark:bg-primary/20 rounded animate-pulse" /></div> },
  { title: 'Accept & Release', description: 'Buyer accepts → funds released to seller. Auto-refund if no action within deadline.', visual: <div className="bg-success-light dark:bg-success/20 rounded-lg p-4 text-center"><Zap className="h-12 w-12 text-success mx-auto" /></div> },
];

const pricingPlans = [
  { name: 'Standard', description: 'For occasional deals', price: '4%', detail: '+ $0.30 per deal', popular: false, features: ['Full escrow protection', 'Dispute resolution', 'Agreement templates', 'Email support'], cta: { text: 'Start Free', href: '/register' } },
  { name: 'Pro', description: 'For regular freelancers & agencies', price: '3.5%', detail: '+ $0.30 per deal', popular: true, features: ['Everything in Standard', 'Priority dispute review', 'Custom agreements', 'API access (beta)', 'Dedicated support'], cta: { text: 'Get Started', href: '/register' } },
  { name: 'Enterprise', description: 'For high-volume platforms', price: 'Custom', detail: 'Volume pricing', popular: false, features: ['Everything in Pro', 'White-label option', 'SLA guarantees', 'SSO & SCIM', 'Custom integrations', 'Account manager'], cta: { text: 'Contact Sales', href: '/contact' } },
];