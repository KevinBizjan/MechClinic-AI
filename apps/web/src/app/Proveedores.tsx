import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useEffect, useState } from 'react';
import { Toaster } from '@/components/ui/sonner';
import { refrescarSesion } from '@/lib/http';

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

  // Refresh silencioso al cargar (docs/02 §12): recupera la sesión desde la cookie antes de mostrar rutas
  // protegidas. Es single-flight, así que el doble montaje de StrictMode no manda dos refresh.
  useEffect(() => {
    void refrescarSesion();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}
