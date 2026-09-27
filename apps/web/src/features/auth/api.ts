import { type CambiarPasswordInput, type LoginInput, type RegistroInput, sesionSchema } from '@taller/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';
import { guardarSesion, limpiarSesion } from '@/lib/sesion';

// Hooks del módulo auth (docs/02 §10.2). Login y registro dejan la sesión iniciada; el guard redirige.

export function useLogin() {
  return useMutation({
    mutationFn: (datos: LoginInput) =>
      http('/auth/login', { method: 'POST', body: datos, publica: true, schema: sesionSchema }),
    onSuccess: guardarSesion,
  });
}

export function useRegistro() {
  return useMutation({
    mutationFn: (datos: RegistroInput) =>
      http('/auth/registro', { method: 'POST', body: datos, publica: true, schema: sesionSchema }),
    onSuccess: guardarSesion,
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => http('/auth/logout', { method: 'POST', publica: true }),
    // Aunque la API no responda, la sesión local se cierra igual y no quedan datos del usuario en cache.
    // No navega: el guard de la ruta actual lleva al ingreso; navegar acá competía con esa redirección.
    onSettled: () => {
      limpiarSesion({ porLogout: true });
      queryClient.clear();
    },
  });
}

export function useCambiarPassword() {
  return useMutation({
    mutationFn: (datos: CambiarPasswordInput) =>
      http('/auth/cambiar-password', { method: 'POST', body: datos }),
  });
}
