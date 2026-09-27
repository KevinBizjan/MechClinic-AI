import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { hashClave } from '../../shared/claves';
import type { Tx } from '../../shared/types';
import { empleados, usuarios } from '../schema';

const LARGO_MINIMO_CLAVE = 8;

export interface CredencialesAdmin {
  email?: string | undefined;
  password?: string | undefined;
}

/** Crea el administrador inicial solo si no existe. Devuelve `true` si lo creó. */
export async function asegurarAdmin(tx: Tx, { email, password }: CredencialesAdmin = {}): Promise<boolean> {
  if (!email) {
    // Sin credenciales solo se acepta que ya haya un admin (las variables pueden retirarse tras el primer arranque).
    const [existente] = await tx
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(eq(usuarios.rol, 'ADMIN'))
      .limit(1);
    if (existente) return false;
    throw new Error('No hay administrador: definí SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD.');
  }

  const emailNormalizado = z.email().parse(email.trim()).toLowerCase();
  const [existente] = await tx
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.email, emailNormalizado))
    .limit(1);
  if (existente) return false;

  if (!password || password.length < LARGO_MINIMO_CLAVE) {
    throw new Error(`SEED_ADMIN_PASSWORD debe tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`);
  }
  const [usuario] = await tx
    .insert(usuarios)
    .values({ email: emailNormalizado, passwordHash: await hashClave(password), rol: 'ADMIN' })
    .returning({ id: usuarios.id });
  if (!usuario) throw new Error('No se pudo crear el administrador.');

  await tx.insert(empleados).values({ usuarioId: usuario.id, nombre: 'Administrador', apellido: 'Inicial' });
  return true;
}
