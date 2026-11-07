import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RolUsuario } from '@taller/shared';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { entornoDeTest } from '../app';
import { crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';

// M9-P3 (docs/plan/M9-release.md, CLAUDE.md §6, docs/02 §8): recorre TODAS las rutas registradas (la tabla de
// abajo se verifica contra el propio código fuente en "inventario de rutas", más adelante en este archivo) ×
// los 3 roles + anónimo, y compara con esta tabla escrita a mano a partir de cada `*.routes.ts`. Nunca confía
// en lo que la ruta "debería" hacer: pega un HTTP real contra la app real.
//
// Qué NO prueba esto (ya cubierto en otro lado): la autorización por PROPIEDAD (un CLIENTE con su propio
// recurso vs. uno ajeno) es responsabilidad del SERVICIO, no de la ruta (CLAUDE.md §6) — eso ya lo verifica
// cada test de integración del módulo (los "404, nunca 403" repetidos en todo `apps/api/test/`). Esta matriz
// sólo verifica el único punto estructural: el middleware de rol en cada ruta.

const TODOS_LOS_ROLES: RolUsuario[] = ['ADMIN', 'MECANICO', 'CLIENTE'];
/** Valor fijo para cualquier `:id`/`:itemId`/`:renglonId`: no importa que no exista — eso es 404, no 401/403. */
const ID = '999999999';

type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

interface RutaEsperada {
  metodo: Metodo;
  /** Con los parámetros ya puestos (`:id` → `ID`), para pegarle directo. */
  ruta: string;
  /** Prefijo de montaje; todas menos salud.ts van bajo `/api/v1`. */
  prefijo?: string;
  /** Roles que SÍ pueden llegar al controlador. `'PUBLICO'`: ni siquiera pide `Authorization`. */
  permitidos: RolUsuario[] | 'PUBLICO';
  /**
   * Sólo para `/auth/refresh`: es pública (sin `authenticate`), pero sin la cookie de sesión su propia
   * lógica de negocio responde 401 igual — no es el gate de rol que esta matriz audita, y ya lo cubre
   * `apps/api/test/auth/*.test.ts`. No confundir con las demás rutas `PUBLICO`, donde un 401 sí sería una
   * regresión real (alguien le agregó `authenticate` sin querer).
   */
  el401DeAnonimoNoEsDelGateDeRol?: true;
}

const r = (
  metodo: Metodo,
  ruta: string,
  permitidos: RolUsuario[] | 'PUBLICO',
  prefijo?: string,
): RutaEsperada => ({ metodo, ruta, permitidos, ...(prefijo ? { prefijo } : {}) });

const AUTENTICADO = TODOS_LOS_ROLES;

// Tabla esperada: una fila por cada `router.<metodo>(...)` de cada `*.routes.ts` (docs/02 §10.2).
const TABLA: RutaEsperada[] = [
  // salud.ts — montada en /api, sin `authenticate` (docs/02 §7.7).
  r('GET', '/health', 'PUBLICO', '/api'),
  r('GET', '/ready', 'PUBLICO', '/api'),

  // auth.routes.ts (/auth)
  r('POST', '/auth/login', 'PUBLICO'),
  { ...r('POST', '/auth/refresh', 'PUBLICO'), el401DeAnonimoNoEsDelGateDeRol: true },
  r('POST', '/auth/logout', 'PUBLICO'),
  r('POST', '/auth/registro', 'PUBLICO'),
  r('GET', '/auth/me', AUTENTICADO),
  r('POST', '/auth/cambiar-password', AUTENTICADO),

  // usuarios.routes.ts (/usuarios) — RF7: gestión de empleados, sólo ADMIN.
  r('GET', '/usuarios', ['ADMIN']),
  r('POST', '/usuarios', ['ADMIN']),
  r('GET', `/usuarios/${ID}`, ['ADMIN']),
  r('PATCH', `/usuarios/${ID}`, ['ADMIN']),
  r('POST', `/usuarios/${ID}/desactivar`, ['ADMIN']),
  r('POST', `/usuarios/${ID}/reactivar`, ['ADMIN']),
  r('POST', `/usuarios/${ID}/restablecer-password`, ['ADMIN']),

  // clientes.routes.ts (/clientes)
  r('GET', `/clientes/${ID}`, AUTENTICADO),
  r('GET', `/clientes/${ID}/vehiculos`, AUTENTICADO),
  r('GET', '/clientes', ['ADMIN', 'MECANICO']),
  r('POST', '/clientes', ['ADMIN']),
  r('PATCH', `/clientes/${ID}`, ['ADMIN']),
  r('POST', `/clientes/${ID}/acceso-web`, ['ADMIN']),

  // vehiculos.routes.ts (/vehiculos)
  r('GET', '/vehiculos', AUTENTICADO),
  r('GET', `/vehiculos/${ID}`, AUTENTICADO),
  r('POST', '/vehiculos', ['ADMIN', 'CLIENTE']),
  r('PATCH', `/vehiculos/${ID}`, ['ADMIN']),
  r('POST', `/vehiculos/${ID}/transferir`, ['ADMIN']),

  // historial.routes.ts (/vehiculos, montada antes que vehiculos.routes.ts)
  r('GET', `/vehiculos/${ID}/historial`, AUTENTICADO),
  r('GET', `/vehiculos/${ID}/historial.pdf`, AUTENTICADO),
  r('GET', `/vehiculos/${ID}/proximos-servicios`, AUTENTICADO),

  // configuracion.routes.ts (/configuracion)
  r('GET', '/configuracion', AUTENTICADO),
  r('PATCH', '/configuracion', ['ADMIN']),

  // puestos.routes.ts (/puestos)
  r('GET', '/puestos', ['ADMIN', 'MECANICO']),
  r('POST', '/puestos', ['ADMIN']),
  r('PATCH', `/puestos/${ID}`, ['ADMIN']),

  // horarios-habiles.routes.ts (/horarios-habiles)
  r('GET', '/horarios-habiles', ['ADMIN', 'MECANICO']),
  r('POST', '/horarios-habiles', ['ADMIN']),
  r('DELETE', `/horarios-habiles/${ID}`, ['ADMIN']),

  // bloqueos.routes.ts (/bloqueos)
  r('GET', '/bloqueos', ['ADMIN', 'MECANICO']),
  r('POST', '/bloqueos/vista-previa', ['ADMIN']),
  r('POST', '/bloqueos', ['ADMIN']),
  r('DELETE', `/bloqueos/${ID}`, ['ADMIN']),

  // subsistemas.routes.ts (/subsistemas)
  r('GET', '/subsistemas', AUTENTICADO),

  // repuestos.routes.ts (/repuestos)
  r('GET', '/repuestos', AUTENTICADO),
  r('POST', '/repuestos', ['ADMIN']),
  r('PATCH', `/repuestos/${ID}`, ['ADMIN']),

  // intervalos.routes.ts (/intervalos-mantenimiento) — todo el router es sólo ADMIN, incluso la lectura.
  r('GET', '/intervalos-mantenimiento', ['ADMIN']),
  r('POST', '/intervalos-mantenimiento', ['ADMIN']),
  r('PATCH', `/intervalos-mantenimiento/${ID}`, ['ADMIN']),

  // disponibilidad.routes.ts (/disponibilidad)
  r('GET', '/disponibilidad', AUTENTICADO),

  // turnos.routes.ts (/turnos)
  r('GET', '/turnos', AUTENTICADO),
  r('GET', `/turnos/${ID}`, AUTENTICADO),
  r('POST', '/turnos', ['ADMIN', 'CLIENTE']),
  r('POST', `/turnos/${ID}/cancelar`, ['ADMIN', 'CLIENTE']),
  r('POST', `/turnos/${ID}/confirmar`, ['ADMIN']),
  r('POST', `/turnos/${ID}/marcar-ausente`, ['ADMIN']),
  r('POST', `/turnos/${ID}/reprogramar`, ['ADMIN']),

  // notificaciones.routes.ts (/notificaciones)
  r('GET', '/notificaciones', AUTENTICADO),
  r('POST', '/notificaciones/leer-todas', AUTENTICADO),
  r('POST', `/notificaciones/${ID}/leer`, AUTENTICADO),

  // ordenes-trabajo.routes.ts (/ordenes-trabajo)
  r('GET', `/ordenes-trabajo/${ID}`, AUTENTICADO),
  r('GET', `/ordenes-trabajo/${ID}/pdf`, AUTENTICADO),
  r('GET', '/ordenes-trabajo', AUTENTICADO),
  r('GET', `/ordenes-trabajo/${ID}/items`, AUTENTICADO),
  r('GET', `/ordenes-trabajo/${ID}/items/${ID}/adjuntos`, AUTENTICADO),
  r('POST', `/ordenes-trabajo/${ID}/items/${ID}/notas-correccion`, ['ADMIN']),
  r('PATCH', `/ordenes-trabajo/${ID}/items/${ID}`, ['ADMIN', 'MECANICO']),
  r('POST', `/ordenes-trabajo/${ID}/items/${ID}/adjuntos`, ['ADMIN', 'MECANICO']),
  r('PUT', `/ordenes-trabajo/${ID}/estado-motor`, ['ADMIN', 'MECANICO']),
  r('POST', `/ordenes-trabajo/${ID}/presupuestos`, ['MECANICO']),
  r('POST', `/ordenes-trabajo/${ID}/pausar-espera-repuestos`, ['MECANICO']),
  r('POST', `/ordenes-trabajo/${ID}/reanudar`, ['MECANICO']),
  r('POST', `/ordenes-trabajo/${ID}/finalizar`, ['MECANICO']),
  r('POST', `/ordenes-trabajo/${ID}/entregar`, ['ADMIN']),
  r('POST', `/ordenes-trabajo/${ID}/cancelar`, ['ADMIN']),
  r('POST', '/ordenes-trabajo', ['ADMIN']),

  // presupuestos.routes.ts (/presupuestos)
  r('POST', `/presupuestos/${ID}/renglones`, ['MECANICO']),
  r('PATCH', `/presupuestos/${ID}/renglones/${ID}`, ['MECANICO']),
  r('DELETE', `/presupuestos/${ID}/renglones/${ID}`, ['MECANICO']),
  r('POST', `/presupuestos/${ID}/renglones/${ID}/items`, ['MECANICO']),
  r('PATCH', `/presupuestos/${ID}/renglones/${ID}/items/${ID}`, ['MECANICO']),
  r('DELETE', `/presupuestos/${ID}/renglones/${ID}/items/${ID}`, ['MECANICO']),
  r('POST', `/presupuestos/${ID}/emitir`, ['MECANICO']),
  r('POST', `/presupuestos/${ID}/anular`, ['MECANICO', 'ADMIN']),
  r('POST', `/presupuestos/${ID}/respuesta`, ['CLIENTE', 'ADMIN']),
  r('GET', `/presupuestos/${ID}/pdf`, AUTENTICADO),
  r('GET', `/presupuestos/${ID}`, AUTENTICADO),

  // triaje.routes.ts (/triaje/conversaciones) — todo el router es sólo CLIENTE (docs/04 §8).
  r('POST', '/triaje/conversaciones', ['CLIENTE']),
  r('GET', `/triaje/conversaciones/${ID}`, ['CLIENTE']),
  r('POST', `/triaje/conversaciones/${ID}/mensajes`, ['CLIENTE']),
  r('POST', `/triaje/conversaciones/${ID}/reserva`, ['CLIENTE']),

  // consulta.routes.ts (/asistente/consultas) — todo el router es sólo CLIENTE (ADR-018, IA-1/IA-2).
  r('POST', '/asistente/consultas', ['CLIENTE']),
  r('GET', `/asistente/consultas/${ID}`, ['CLIENTE']),
  r('POST', `/asistente/consultas/${ID}/mensajes`, ['CLIENTE']),
];

let app: Express;

beforeEach(async () => {
  ({ app } = entornoDeTest());
});

async function pedir(metodo: Metodo, ruta: string, token: string | null) {
  const peticion = request(app)[metodo.toLowerCase() as Lowercase<Metodo>](ruta).send({});
  return token ? peticion.set('Authorization', `Bearer ${token}`) : peticion;
}

describe('matriz de autorización (M9-P3)', () => {
  describe.each(TABLA)(
    '$metodo $ruta',
    ({ metodo, ruta, prefijo = '/api/v1', permitidos, el401DeAnonimoNoEsDelGateDeRol }) => {
      const url = prefijo + ruta;

      it(
        permitidos === 'PUBLICO' ? 'anónimo: no se bloquea por falta de sesión' : 'anónimo: 401',
        async () => {
          const res = await pedir(metodo, url, null);
          if (el401DeAnonimoNoEsDelGateDeRol) {
            // nada que afirmar: el 401 de esta ruta sin cookie es de negocio, no del gate de rol.
          } else if (permitidos === 'PUBLICO') {
            expect(res.status).not.toBe(401);
          } else {
            expect(res.status).toBe(401);
          }
        },
      );

      it.each(TODOS_LOS_ROLES)('rol %s', async (rol) => {
        const cuenta =
          rol === 'CLIENTE'
            ? await crearCuentaCliente()
            : await crearCuentaEmpleado(rol as 'ADMIN' | 'MECANICO');
        const token = await tokenDe(app, cuenta.usuario.email);
        const res = await pedir(metodo, url, token);

        if (el401DeAnonimoNoEsDelGateDeRol) return;
        const permitido = permitidos === 'PUBLICO' || permitidos.includes(rol);
        if (permitido) {
          expect(res.status, `esperaba que ${rol} no fuera bloqueado por rol`).not.toBe(401);
          expect(res.status, `esperaba que ${rol} no fuera bloqueado por rol`).not.toBe(403);
        } else {
          expect(res.status, `esperaba 403 para ${rol}`).toBe(403);
        }
      });
    },
  );
});

// --- Inventario de rutas: que la tabla de arriba no quede desactualizada ---

const AQUI = dirname(fileURLToPath(import.meta.url));
const SRC_MODULOS = join(AQUI, '..', '..', 'src', 'modules');

/** Prefijo de montaje de cada `*.routes.ts`, copiado a mano de `app.ts` (docs/02 §10.2). */
const PREFIJO_POR_ARCHIVO: Record<string, string> = {
  'auth/auth.routes.ts': '/auth',
  'usuarios/usuarios.routes.ts': '/usuarios',
  'clientes-vehiculos/clientes.routes.ts': '/clientes',
  'historial/historial.routes.ts': '/vehiculos',
  'clientes-vehiculos/vehiculos.routes.ts': '/vehiculos',
  'catalogo/configuracion.routes.ts': '/configuracion',
  'agenda/puestos.routes.ts': '/puestos',
  'agenda/horarios-habiles.routes.ts': '/horarios-habiles',
  'agenda/bloqueos.routes.ts': '/bloqueos',
  'catalogo/subsistemas.routes.ts': '/subsistemas',
  'catalogo/repuestos.routes.ts': '/repuestos',
  'catalogo/intervalos.routes.ts': '/intervalos-mantenimiento',
  'agenda/disponibilidad.routes.ts': '/disponibilidad',
  'agenda/turnos.routes.ts': '/turnos',
  'notificaciones/notificaciones.routes.ts': '/notificaciones',
  'ordenes-trabajo/ordenes-trabajo.routes.ts': '/ordenes-trabajo',
  'presupuestos/presupuestos.routes.ts': '/presupuestos',
  'asistente-ia/triaje/triaje.routes.ts': '/triaje/conversaciones',
  'asistente-ia/consulta/consulta.routes.ts': '/asistente/consultas',
};

/**
 * Normaliza un path a la misma forma venga de donde venga: cualquier nombre de parámetro (`:id`, `:itemId`,
 * ...) o el `ID` fijo que usa TABLA para pedir de verdad, al mismo placeholder; y una barra final
 * (`router.post('/', ...)` sobre el prefijo "/puestos" da "/puestos/", igual a "/puestos").
 */
const normalizar = (ruta: string): string =>
  ruta
    .replace(/:[A-Za-z]+/g, ':param')
    .replace(new RegExp(`\\b${ID}\\b`, 'g'), ':param')
    .replace(/(.)\/$/, '$1');

/** Extrae `algo.metodo('/ruta', ...)` de un archivo de rutas: no distingue qué router lo declaró (no hace falta). */
function extraerRutasDeArchivo(ruta: string): { metodo: string; path: string }[] {
  const texto = readFileSync(ruta, 'utf-8');
  const regex = /\b[A-Za-z_][A-Za-z0-9_]*\.(get|post|put|patch|delete)\(\s*(['"])([^'"]*)\2/g;
  const encontradas: { metodo: string; path: string }[] = [];
  let m: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: patrón estándar de regex.exec en loop
  while ((m = regex.exec(texto))) {
    const [, metodo, , path] = m;
    if (metodo && path !== undefined) encontradas.push({ metodo: metodo.toUpperCase(), path });
  }
  return encontradas;
}

describe('inventario de rutas: la tabla de arriba cubre exactamente lo que declara cada *.routes.ts', () => {
  it('ninguna ruta registrada falta en TABLA, y TABLA no tiene ninguna de más', () => {
    const registradas = new Set<string>();
    for (const [archivo, prefijo] of Object.entries(PREFIJO_POR_ARCHIVO)) {
      for (const { metodo, path } of extraerRutasDeArchivo(join(SRC_MODULOS, archivo))) {
        registradas.add(`${metodo} ${normalizar(`/api/v1${prefijo}${path}`)}`);
      }
    }
    registradas.add('GET /api/health');
    registradas.add('GET /api/ready');

    const esperadas = new Set(
      TABLA.map(({ metodo, ruta, prefijo = '/api/v1' }) => `${metodo} ${normalizar(prefijo + ruta)}`),
    );

    expect([...registradas].sort()).toEqual([...esperadas].sort());
  });
});
