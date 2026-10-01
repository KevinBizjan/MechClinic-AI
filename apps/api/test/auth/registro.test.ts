import { randomBytes } from 'node:crypto';
import { count, eq } from 'drizzle-orm';
import pino from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { clientes, usuarios } from '../../src/db/schema';
import { AccessTokens } from '../../src/modules/auth/access-tokens';
import { AuthService } from '../../src/modules/auth/auth.service';
import { RefreshTokensRepository } from '../../src/modules/auth/refresh-tokens.repository';
import { ClientesRepository } from '../../src/modules/clientes-vehiculos/clientes.repository';
import { ClientesVehiculosService } from '../../src/modules/clientes-vehiculos/clientes-vehiculos.service';
import { TitularidadesRepository } from '../../src/modules/clientes-vehiculos/titularidades.repository';
import { VehiculosRepository } from '../../src/modules/clientes-vehiculos/vehiculos.repository';
import { UsuariosRepository } from '../../src/modules/usuarios/usuarios.repository';
import { UsuariosService } from '../../src/modules/usuarios/usuarios.service';
import { appDeTest } from '../app';
import { crearCliente, crearUsuario } from '../factories';
import { cookieRefresh, login } from './cuentas';

const DATOS = {
  nombre: 'Marcos',
  apellido: 'Ledesma',
  nroDocumento: '33.482.910',
  telefono: '11 5555-0142',
  email: 'Marcos.Ledesma@Correo.ar',
  password: 'una-clave-segura',
};

const RECHAZO = {
  status: 409,
  code: 'REGISTRO_RECHAZADO',
  message:
    'No pudimos crear la cuenta con esos datos. Si ya sos cliente del taller, acercate al mostrador y te ayudamos.',
  details: null,
};

const registrar = (datos: Record<string, unknown> = DATOS, app = appDeTest()) =>
  request(app).post('/api/v1/auth/registro').send(datos);

const contar = async (tabla: typeof usuarios | typeof clientes) =>
  (await db.select({ n: count() }).from(tabla))[0]?.n ?? 0;

describe('POST /api/v1/auth/registro', () => {
  it('crea el usuario CLIENTE y su cliente normalizados, y deja la sesión iniciada', async () => {
    const res = await registrar();

    expect(res.status).toBe(201);
    expect(res.body.usuario).toMatchObject({
      email: 'marcos.ledesma@correo.ar',
      rol: 'CLIENTE',
      nombre: 'Marcos',
      apellido: 'Ledesma',
      empleadoId: null,
    });
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(cookieRefresh(res)).toMatch(/^refresh_token=/);

    const [cliente] = await db.select().from(clientes).where(eq(clientes.id, res.body.usuario.clienteId));
    expect(cliente).toMatchObject({
      usuarioId: res.body.usuario.id,
      tipoDocumento: 'DNI',
      nroDocumento: '33482910',
      telefono: '1155550142',
      email: 'marcos.ledesma@correo.ar',
    });
    const [usuario] = await db.select().from(usuarios).where(eq(usuarios.id, res.body.usuario.id));
    expect(usuario?.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('después se puede iniciar sesión con esa contraseña', async () => {
    await registrar();
    expect((await login(appDeTest(), 'marcos.ledesma@correo.ar', DATOS.password)).status).toBe(200);
  });

  it('si el DNI ya es de un cliente de mostrador, rechaza sin vincular y sin decir por qué', async () => {
    await crearCliente({ nroDocumento: '33482910' });
    const res = await registrar();
    expect(res.body).toEqual(RECHAZO);
    expect(await contar(usuarios)).toBe(0);
  });

  it('si el email ya tiene cuenta, rechaza con el mismo mensaje', async () => {
    await crearUsuario({ email: 'marcos.ledesma@correo.ar' });
    const res = await registrar();
    expect(res.body).toEqual(RECHAZO);
    expect(await contar(clientes)).toBe(0);
  });

  it('dos registros simultáneos con el mismo DNI: uno entra y el otro recibe el rechazo genérico', async () => {
    const app = appDeTest();
    const respuestas = await Promise.all([
      registrar({ ...DATOS, email: 'uno@correo.ar' }, app),
      registrar({ ...DATOS, email: 'dos@correo.ar' }, app),
    ]);
    expect(respuestas.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(respuestas.find((res) => res.status === 409)?.body).toEqual(RECHAZO);
    expect(await contar(usuarios)).toBe(1);
    expect(await contar(clientes)).toBe(1);
  });

  it('valida el body con los mensajes del formulario', async () => {
    const res = await registrar({ ...DATOS, nroDocumento: '123', password: 'corta' });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { campo: string }) => d.campo)).toEqual([
      'body.nroDocumento',
      'body.password',
    ]);
  });

  it('es atómico: si falla el alta del cliente no queda el usuario', async () => {
    const usuariosService = new UsuariosService(db, new UsuariosRepository(db), {
      cerrarSesionesDe: async () => undefined,
    });
    const clientesQueFallan = new ClientesVehiculosService(
      db,
      new ClientesRepository(db),
      usuariosService,
      new VehiculosRepository(db),
      new TitularidadesRepository(db),
    );
    clientesQueFallan.crearCliente = () => Promise.reject(new Error('falla simulada al crear el cliente'));
    const auth = new AuthService(
      db,
      usuariosService,
      clientesQueFallan,
      new RefreshTokensRepository(db),
      new AccessTokens(randomBytes(32).toString('hex'), '15m'),
      7,
      pino({ level: 'silent' }),
    );

    await expect(
      auth.registro({ ...DATOS, nroDocumento: '33482910', telefono: '1155550142', email: 'a@b.ar' }),
    ).rejects.toThrow('falla simulada');
    expect(await contar(usuarios)).toBe(0);
  });
});
