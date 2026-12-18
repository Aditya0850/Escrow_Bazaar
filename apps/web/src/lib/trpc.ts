import { createTRPCReact, httpBatchLink } from '@trpc/react-query';
import type { AppRouter } from '@escrow-pigeon/api';

export const trpc = createTRPCReact<AppRouter>();

export const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: '/api/trpc',
      headers: () => ({
        'Content-Type': 'application/json',
      }),
    }),
  ],
});