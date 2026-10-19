import { useEffect, useState } from 'react';

/** El valor, pero recién `ms` después de que deja de cambiar: sirve para no pedir a la API con cada tecla. */
export function useValorDiferido<T>(valor: T, ms = 350): T {
  const [diferido, setDiferido] = useState(valor);
  useEffect(() => {
    const espera = setTimeout(() => setDiferido(valor), ms);
    return () => clearTimeout(espera);
  }, [valor, ms]);
  return diferido;
}
