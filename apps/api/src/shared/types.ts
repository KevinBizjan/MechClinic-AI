import type { RolUsuario } from '@taller/shared';
import type { db } from '../db/client';

// Derivados de `db` para que sigan su tipo cuando se le pase el schema (docs/02 §7.4).
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Lo que reciben los repositorios: la conexión normal o la transacción en curso que abrió el servicio. */
export type DbExecutor = Db | Tx;

/**
 * Quién hace la request, según su access token. Cada rol trae su perfil (S7 de docs/03 §5.2): los servicios
 * filtran por `clienteId` para la autorización por propiedad (CLAUDE.md §6).
 */
export type Actor =
  | { usuarioId: number; rol: 'CLIENTE'; clienteId: number }
  | { usuarioId: number; rol: Exclude<RolUsuario, 'CLIENTE'>; empleadoId: number };

export type ActorCliente = Extract<Actor, { rol: 'CLIENTE' }>;
