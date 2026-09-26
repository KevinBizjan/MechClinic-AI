import type { RolUsuario } from '@taller/shared';
import { eq, sql } from 'drizzle-orm';
import { empleados, usuarios } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaUsuario = typeof usuarios.$inferSelect;

export interface NuevoUsuario {
  email: string;
  passwordHash: string;
  rol: RolUsuario;
}

export class UsuariosRepository {
  constructor(private readonly db: Db) {}

  async buscarPorEmail(email: string, ex: DbExecutor = this.db): Promise<FilaUsuario | null> {
    const [fila] = await ex.select().from(usuarios).where(eq(usuarios.email, email)).limit(1);
    return fila ?? null;
  }

  async buscarPorId(id: number, ex: DbExecutor = this.db): Promise<FilaUsuario | null> {
    const [fila] = await ex.select().from(usuarios).where(eq(usuarios.id, id)).limit(1);
    return fila ?? null;
  }

  async crear(datos: NuevoUsuario, ex: DbExecutor = this.db): Promise<FilaUsuario> {
    const [fila] = await ex.insert(usuarios).values(datos).returning();
    if (!fila) throw new Error('El INSERT de usuarios no devolvió la fila.');
    return fila;
  }

  async registrarIngreso(id: number, ex: DbExecutor = this.db): Promise<void> {
    await ex.update(usuarios).set({ ultimoLoginEn: sql`now()` }).where(eq(usuarios.id, id));
  }

  async actualizarPasswordHash(id: number, passwordHash: string, ex: DbExecutor = this.db): Promise<void> {
    await ex.update(usuarios).set({ passwordHash }).where(eq(usuarios.id, id));
  }

  async buscarEmpleadoPorUsuario(usuarioId: number, ex: DbExecutor = this.db) {
    const [fila] = await ex
      .select({ id: empleados.id, nombre: empleados.nombre, apellido: empleados.apellido })
      .from(empleados)
      .where(eq(empleados.usuarioId, usuarioId))
      .limit(1);
    return fila ?? null;
  }
}
