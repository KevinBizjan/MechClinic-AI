import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../../src/app';
import { db } from '../../src/db/client';
import { vehiculos } from '../../src/db/schema';
import { asegurarAdmin, sembrarBase, sembrarDemo } from '../../src/db/seeds';
import { contenedorDeTest } from '../app';
import { conSesion, login } from '../auth/cuentas';

// El vehículo demo del seed (docs/plan M6-P3): sus 3 OT entregadas salen en la cronología, con km y garantías, y el
// historial respeta la transferencia de 2023 (H-4). Usa los datos reales del seed, no una fábrica.

const clave = randomBytes(12).toString('hex');
const HOY = new Date('2024-10-01T15:00:00Z');

async function sesion(email: string, password: string) {
  const app = crearApp(contenedorDeTest(() => HOY));
  const res = await login(app, email, password);
  expect(res.status).toBe(200);
  return conSesion(app, res.body.accessToken, 'vehiculos');
}

describe('historial del vehículo demo', () => {
  let vehiculoId: number;

  // El hook global limpia las tablas antes de cada test: el seed se carga en cada uno.
  async function cargarDemo() {
    await db.transaction(sembrarBase);
    const claveAdmin = randomBytes(12).toString('hex');
    await db.transaction((tx) => asegurarAdmin(tx, { email: 'admin@taller.test', password: claveAdmin }));
    await db.transaction((tx) => sembrarDemo(tx, clave));
    const [vehiculo] = await db.select().from(vehiculos).where(eq(vehiculos.patente, 'HJK482'));
    if (!vehiculo) throw new Error('El seed demo no creó HJK482.');
    vehiculoId = vehiculo.id;
    return claveAdmin;
  }

  it('devuelve sus 3 servicios en orden cronológico, con km y garantías', async () => {
    await cargarDemo();
    const lucia = await sesion('lucia.fernandez@example.com', clave);

    const res = await lucia.get(`/${vehiculoId}/historial`);

    expect(res.status).toBe(200);
    expect(res.body.servicios).toHaveLength(3);
    expect(res.body.servicios.map((s: { kmIngreso: number }) => s.kmIngreso)).toEqual([
      74_800, 61_500, 48_200,
    ]);
    const fechas = res.body.servicios.map((s: { entregadoEn: string }) => s.entregadoEn);
    expect(fechas).toEqual([...fechas].sort().reverse());
    expect(res.body.kmActual).toBe(74_800);
    // Kit de embrague (jun. 2024) con garantía de 12 meses / 20.000 km: vigente al 01/10/2024.
    expect(res.body.servicios[0].garantia).toEqual({ estado: 'VIGENTE', venceEl: '2025-06-06' });
    // Kit de distribución (sep. 2023): venció el 20/09/2024.
    expect(res.body.servicios[1].garantia).toEqual({ estado: 'VENCIDA', venceEl: '2024-09-20' });
  });

  it('transferido en 2023: Lucía no ve el nombre del dueño anterior, el taller sí', async () => {
    const claveAdmin = await cargarDemo();
    const lucia = await sesion('lucia.fernandez@example.com', clave);
    const taller = await sesion('admin@taller.test', claveAdmin);

    const deLucia = await lucia.get(`/${vehiculoId}/historial`);
    const delTaller = await taller.get(`/${vehiculoId}/historial`);

    expect(deLucia.body.servicios.map((s: { responsable: unknown }) => s.responsable !== null)).toEqual([
      true,
      true,
      false,
    ]);
    expect(JSON.stringify(deLucia.body)).not.toContain('Benítez');
    expect(delTaller.body.servicios[2].responsable).toMatchObject({ nombre: 'Diego', apellido: 'Benítez' });
  });

  it('los intervalos del seed marcan la correa como próxima y el service como vencido', async () => {
    await cargarDemo();
    const lucia = await sesion('lucia.fernandez@example.com', clave);

    const res = await lucia.get(`/${vehiculoId}/proximos-servicios`);

    expect(res.status).toBe(200);
    const correa = res.body.servicios.find((s: { nombre: string }) => s.nombre === 'Correa de distribución');
    expect(correa).toMatchObject({ exacto: true, ultimoKm: 61_500, proximoKm: 121_500, vencido: false });
    const service = res.body.servicios.find(
      (s: { nombre: string }) => s.nombre === 'Service de aceite y filtro de aceite',
    );
    expect(service).toMatchObject({ exacto: false, ultimoKm: 48_200, vencido: true });
  });
});
