import { useEffect, useState } from 'react';

/** La hora actual, renovada cada `cadaMs`: para mostrar vencimientos y no ofrecer huecos que ya pasaron. */
export function useAhora(cadaMs = 30_000): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const temporizador = setInterval(() => setAhora(new Date()), cadaMs);
    return () => clearInterval(temporizador);
  }, [cadaMs]);
  return ahora;
}
