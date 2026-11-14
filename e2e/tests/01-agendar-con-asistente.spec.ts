import { expect, test } from '@playwright/test';
import { iniciarSesion, VIEWPORT } from '../fixtures';

/**
 * Flujo 1 (docs/plan/M9-release.md): el cliente agenda con el asistente IA y el admin confirma la pre-reserva.
 * El primer mensaje ("me chilla al frenar y vibra el volante") matchea el fixture /fren/i de FakeLlmClient
 * (apps/api/src/modules/asistente-ia/triaje/fixtures-triaje.ts): clasifica FRENOS pero el agente repregunta
 * "¿desde cuándo?" y NO ofrece horarios todavía (listaParaAgendar, docs/04 §7.5). Recién con el segundo mensaje
 * ("desde hace una semana") la ficha queda lista y aparecen los horarios.
 */
test('cliente agenda con el asistente IA y el admin confirma la pre-reserva', async ({ browser }) => {
  const patente = 'HJK482';

  const contextoCliente = await browser.newContext({ viewport: VIEWPORT.cliente });
  const paginaCliente = await contextoCliente.newPage();
  await iniciarSesion(paginaCliente, 'cliente');

  await test.step('cliente: triaje con el asistente hasta ofrecer horario', async () => {
    await paginaCliente.goto('/cliente/asistente');
    await paginaCliente.getByRole('button', { name: 'Empezar un triaje' }).click();
    await paginaCliente.getByRole('button', { name: new RegExp(patente) }).click();
    await paginaCliente
      .getByLabel('Mensaje para el asistente')
      .fill('me chilla al frenar y vibra el volante');
    await paginaCliente.getByRole('button', { name: 'Enviar' }).click();

    await expect(paginaCliente.getByText('¿Desde cuándo te pasa?')).toBeVisible();
    await expect(paginaCliente.getByText('Elegí un horario disponible')).toHaveCount(0);

    await paginaCliente.getByLabel('Mensaje para el asistente').fill('desde hace una semana');
    await paginaCliente.getByRole('button', { name: 'Enviar' }).click();

    const primerHorario = paginaCliente
      .getByRole('button', { name: /^(lun|mar|mié|jue|vie|sáb|dom) \d{2}:\d{2}$/ })
      .first();
    await expect(primerHorario).toBeVisible();
    await primerHorario.click();

    await expect(paginaCliente.getByRole('link', { name: 'Ver mis turnos' })).toBeVisible();
  });

  await test.step('cliente: ve la pre-reserva en "Mis turnos"', async () => {
    await paginaCliente.goto('/cliente/turnos');
    await expect(paginaCliente.getByText('Pre-reservado')).toBeVisible();
    await expect(paginaCliente.getByText(patente)).toBeVisible();
  });

  const contextoAdmin = await browser.newContext({ viewport: VIEWPORT.taller });
  const paginaAdmin = await contextoAdmin.newPage();
  await iniciarSesion(paginaAdmin, 'admin');

  await test.step('admin: confirma la pre-reserva desde la agenda', async () => {
    await paginaAdmin.goto('/taller/agenda');
    await expect(paginaAdmin.getByText('Pre-reservas por confirmar')).toBeVisible();
    await paginaAdmin.getByRole('button', { name: 'Confirmar' }).click();
    await expect(paginaAdmin.getByText(/confirmado/i)).toBeVisible();
  });

  await test.step('cliente: el turno pasa a confirmado', async () => {
    await paginaCliente.goto('/cliente/turnos');
    await expect(paginaCliente.getByText('Confirmado', { exact: true })).toBeVisible();
  });

  await contextoCliente.close();
  await contextoAdmin.close();
});
