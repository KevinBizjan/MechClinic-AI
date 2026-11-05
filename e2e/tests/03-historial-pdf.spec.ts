import { expect, test } from '@playwright/test';
import { iniciarSesion, VIEWPORT } from '../fixtures';

/**
 * Flujo 3 (docs/plan/M9-release.md): historial clínico por patente y descarga de PDF, del lado del cliente
 * (390px, su único vehículo) y del taller (1280px, buscado por patente). Corre después del flujo 2 y reusa el
 * mismo vehículo (HJK482): la fila OT-000004 que ese flujo entrega confirma que el historial quedó al día.
 */
test('historial clínico y descarga de PDF', async ({ browser }) => {
  const patente = 'HJK482';

  const contextoCliente = await browser.newContext({ viewport: VIEWPORT.cliente });
  const paginaCliente = await contextoCliente.newPage();
  await iniciarSesion(paginaCliente, 'cliente');

  await test.step('cliente: ve su historial clínico y descarga el PDF', async () => {
    await paginaCliente.goto('/cliente/historial');
    await expect(paginaCliente.getByText(patente, { exact: true }).first()).toBeVisible();
    await expect(paginaCliente.getByRole('heading', { name: 'Cronología de servicios' })).toBeVisible();

    const [descarga] = await Promise.all([
      paginaCliente.waitForEvent('download'),
      paginaCliente.getByRole('button', { name: 'Exportar PDF' }).click(),
    ]);
    expect(descarga.suggestedFilename()).toMatch(/\.pdf$/i);
  });

  const contextoAdmin = await browser.newContext({ viewport: VIEWPORT.taller });
  const paginaAdmin = await contextoAdmin.newPage();
  await iniciarSesion(paginaAdmin, 'admin');

  await test.step('admin: busca el vehículo por patente y descarga el mismo historial', async () => {
    await paginaAdmin.goto('/taller/historial');
    await paginaAdmin.getByLabel('Patente del vehículo').fill(patente);
    await paginaAdmin.getByRole('button', { name: 'Ver historial' }).click();
    await expect(paginaAdmin.getByRole('heading', { name: 'Cronología de servicios' })).toBeVisible();
    await expect(paginaAdmin.getByText('OT-000004')).toBeVisible();

    const [descarga] = await Promise.all([
      paginaAdmin.waitForEvent('download'),
      paginaAdmin.getByRole('button', { name: 'Exportar PDF' }).click(),
    ]);
    expect(descarga.suggestedFilename()).toMatch(/\.pdf$/i);
  });

  await contextoCliente.close();
  await contextoAdmin.close();
});
