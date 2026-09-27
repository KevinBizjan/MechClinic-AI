import type { SesionDTO, UsuarioSesionDTO } from '@taller/shared';
import type { SesionEmitida, UsuarioSesion } from './auth.service';

// Campos elegidos uno por uno: el refresh token y su id nunca salen en el JSON.

export const aUsuarioSesionDTO = (usuario: UsuarioSesion): UsuarioSesionDTO => ({
  id: usuario.id,
  email: usuario.email,
  rol: usuario.rol,
  nombre: usuario.nombre,
  apellido: usuario.apellido,
  clienteId: usuario.clienteId,
  empleadoId: usuario.empleadoId,
});

export const aSesionDTO = (sesion: SesionEmitida): SesionDTO => ({
  accessToken: sesion.accessToken,
  usuario: aUsuarioSesionDTO(sesion.usuario),
});
