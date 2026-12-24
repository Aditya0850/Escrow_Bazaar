import { createTRPCReact, httpBatchLink } from '@trpc/react-query';
import { transformer } from './transformer';
import type { AppRouter } from '@escrow-pigeon/api';

export const trpc = createTRPCReact<AppRouter>();

// Get API URL from environment or default to localhost:3000
// Astro exposes client-safe env vars via the PUBLIC_ prefix
const getApiUrl = (): string => {
  if (typeof window !== 'undefined') {
    // Client-side: check PUBLIC_API_URL env var or meta tag override
    const publicUrl = (import.meta as any).env?.PUBLIC_API_URL;
    if (publicUrl) return publicUrl;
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