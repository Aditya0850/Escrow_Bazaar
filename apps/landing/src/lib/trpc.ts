import { createTRPCReact, httpBatchLink } from '@trpc/react-query';
import { transformer } from './transformer';
import type { AppRouter } from '@escrow-pigeon/api';

export const trpc = createTRPCReact<AppRouter>();

// Get API URL from environment or default to localhost:3000
const getApiUrl = () => {
  // In Astro, import.meta.env is available at build time
  // For client-side, we need to use a different approach
  if (typeof window !== 'undefined') {
    // Client-side: use the API_URL from a meta tag or default
    const meta = document.querySelector('meta[name="api-url"]');
    if (meta) return meta.getAttribute('content') || 'http://localhost:3000';
    return 'http://localhost:3000';
  }
  // Server-side (SSR): use environment variable
  return import.meta.env.API_URL || 'http://localhost:3000';
};

export const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: `${getApiUrl()}/api/trpc`,
      transformer,
      headers: () => ({
        'Content-Type': 'application/json',
      }),
      // Include credentials for cookie-based auth
      fetch: (url, options) => {
        return fetch(url, {
          ...options,
          credentials: 'include',
        });
      },
    }),
  ],
});