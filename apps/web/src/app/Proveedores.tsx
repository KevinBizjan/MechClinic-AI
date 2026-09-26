import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Toaster } from '@/components/ui/sonner';

function crearQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // Un reintento automático; después, el estado de error ofrece "Reintentar" (CLAUDE.md §7).
      queries: { retry: 1, refetchOnWindowFocus: false },
    },
  });
}

export function Proveedores({ children }: { children: ReactNode }) {
  const [queryClient] = useState(crearQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}
