import type { RolUsuario } from '@taller/shared';
import { and, asc, count, desc, eq, ilike, or, type SQL, sql } from 'drizzle-orm';
import { empleados, usuarios } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaUsuario = typeof usuarios.$inferSelect;

export interface NuevoUsuario {
  email: string;
  passwordHash: string;
  rol: RolUsuario;
}

export interface DatosEmpleado {
  nombre: string;
  apellido: string;
  telefono: string | null;
}

export interface FiltrosEmpleados {
  q?: string | undefined;
  rol?: RolUsuario | undefined;
  page: number;
  pageSize: number;
}

// Un empleado es su usuario más su perfil (docs/03: identidad separada del perfil).
const columnasEmpleado = {
  id: usuarios.id,
  empleadoId: empleados.id,
  email: usuarios.email,
  rol: usuarios.rol,
  activo: usuarios.activo,
  ultimoLoginEn: usuarios.ultimoLoginEn,
  creadoEn: usuarios.creadoEn,
  nombre: empleados.nombre,
  apellido: empleados.apellido,
  telefono: empleados.telefono,
};

export interface FilaEmpleado {
  id: number;
  empleadoId: number;
  email: string;
  rol: RolUsuario;
  activo: boolean;
  ultimoLoginEn: Date | null;
  creadoEn: Date;
  nombre: string;
  apellido: string;
  telefono: string | null;
}

// El texto del usuario va como parámetro; se escapan los comodines para que "%" o "_" se busquen literales.
const patronDeBusqueda = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export class UsuariosRepository {
  constructor(private readonly db: Db) {}

  async buscarPorEmail(email: string, ex: DbExecutor = this.db): Promise<FilaUsuario | null> {
    const [fila] = await ex.select().from(usuarios).where(eq(usuarios.email, email)).limit(1);
    return fila ?? null;
  }

  async listarActivosPorRol(rol: RolUsuario, ex: DbExecutor = this.db): Promise<FilaUsuario[]> {
    return ex
      .select()
      .from(usuarios)
      .where(and(eq(usuarios.rol, rol), eq(usuarios.activo, true)))
      .orderBy(asc(usuarios.id));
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

  async actualizarCuenta(
    id: number,
    cambios: Partial<Pick<FilaUsuario, 'email' | 'rol' | 'activo'>>,
    ex: DbExecutor = this.db,
  ): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex.update(usuarios).set(cambios).where(eq(usuarios.id, id));
  }

  async buscarEmpleadoPorUsuario(usuarioId: number, ex: DbExecutor = this.db) {
    const [fila] = await ex
      .select({ id: empleados.id, nombre: empleados.nombre, apellido: empleados.apellido })
      .from(empleados)
      .where(eq(empleados.usuarioId, usuarioId))
      .limit(1);
    return fila ?? null;
  }

  async crearEmpleado(usuarioId: number, datos: DatosEmpleado, ex: DbExecutor = this.db): Promise<void> {
    await ex.insert(empleados).values({ usuarioId, ...datos });
  }

  async actualizarEmpleado(
    usuarioId: number,
    cambios: Partial<DatosEmpleado>,
    ex: DbExecutor = this.db,
  ): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex.update(empleados).set(cambios).where(eq(empleados.usuarioId, usuarioId));
  }

  /** Empleado por id de usuario. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarEmpleado(
    usuarioId: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaEmpleado | null> {
    const consulta = ex
      .select(columnasEmpleado)
      .from(usuarios)
      .innerJoin(empleados, eq(empleados.usuarioId, usuarios.id))
      .where(eq(usuarios.id, usuarioId));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  /** Página de empleados (los clientes no tienen perfil de empleado y quedan fuera del JOIN). */
  async listarEmpleados(
    { q, rol, page, pageSize }: FiltrosEmpleados,
    ex: DbExecutor = this.db,
  ): Promise<{ filas: FilaEmpleado[]; total: number }> {
    const condiciones: (SQL | undefined)[] = [rol ? eq(usuarios.rol, rol) : undefined];
    if (q) {
      const patron = patronDeBusqueda(q);
      condiciones.push(
        or(
          ilike(sql`${empleados.nombre} || ' ' || ${empleados.apellido}`, patron),
          ilike(usuarios.email, patron),
        ),
      );
    }
    const filtro = and(...condiciones);

    const [filas, totales] = await Promise.all([
      ex
        .select(columnasEmpleado)
        .from(usuarios)
        .innerJoin(empleados, eq(empleados.usuarioId, usuarios.id))
        .where(filtro)
        .orderBy(desc(usuarios.activo), asc(usuarios.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      ex
        .select({ total: count() })
        .from(usuarios)
        .innerJoin(empleados, eq(empleados.usuarioId, usuarios.id))
        .where(filtro),
    ]);
    return { filas, total: totales[0]?.total ?? 0 };
  }
}
