import { expect, type Locator, type Page, test } from '@playwright/test';
import { iniciarSesion, VIEWPORT } from '../fixtures';

/**
 * Flujo 2 (docs/plan/M9-release.md): recepción → presupuesto (3 renglones 🔴🟡🟢) → aprobación parcial del
 * cliente → la OT pasa sola a "en reparación" → el mecánico finaliza → el admin entrega.
 * Recepciona "Sin turno (por patente)" (DialogoRecepcion) en vez de agendar un turno: la acción de recibir un
 * turno confirmado sólo se habilita a la hora exacta del turno (PanelTurno.tsx), lo que haría el test
 * dependiente del reloj real. El kilometraje usa un valor muy alto a propósito para no chocar con el aviso de
 * "km menor al último registrado" del seed de demo.
 */

/** El RenglonCard de un renglón ya guardado: único contenedor con ese título, para no chocar con los otros
 * renglones (cada uno mantiene su propio formulario "Agregar ítem" visible, con las mismas aria-label). */
function renglon(pagina: Page, titulo: string): Locator {
  return pagina
    .getByRole('heading', { name: titulo })
    .locator('xpath=ancestor::div[contains(@class, "rounded-card")][1]');
}

/** El formulario de alta de FormularioRenglonNuevo.tsx (único visible a la vez): cada RenglonCard ya guardado
 * también trae su propio radiogroup "Criticidad" (para poder editarla), así que elegir la criticidad del
 * borrador necesita este scope — si no, `getByRole('radiogroup', { name: 'Criticidad' })` es ambiguo apenas
 * hay más de un renglón. */
function formularioRenglonNuevo(pagina: Page): Locator {
  return pagina
    .getByLabel('Descripción del renglón')
    .locator('xpath=ancestor::div[contains(@class, "rounded-card")][1]');
}

/** SelectorCriticidad.tsx: el input[type=radio] real va oculto (sr-only) junto a un label asociado — el
 * patrón accesible de CLAUDE.md §7. Un click de usuario cae en el label visible, no en el input de 1px; hay
 * que clickear el label por su texto en vez de `getByRole('radio', …).click()`, que si no queda esperando
 * para siempre a que el input (invisible) sea "accionable". */
function elegirCriticidad(
  formulario: Locator,
  etiqueta: 'Crítico' | 'Preventivo' | 'Recomendado',
): Promise<void> {
  return formulario.getByText(etiqueta, { exact: true }).click();
}

test('recepción → presupuesto → aprobación del cliente → entrega', async ({ browser }) => {
  const patente = 'HJK482';

  const contextoAdmin = await browser.newContext({ viewport: VIEWPORT.taller });
  const paginaAdmin = await contextoAdmin.newPage();
  await iniciarSesion(paginaAdmin, 'admin');

  await test.step('admin: recibe el vehículo en mostrador, sin turno', async () => {
    await paginaAdmin.goto('/taller/ordenes');
    await paginaAdmin.getByRole('button', { name: 'Recepción de vehículo' }).click();
    await paginaAdmin.getByRole('radio', { name: 'Sin turno (por patente)' }).click();
    await paginaAdmin.getByLabel('Patente', { exact: true }).fill(patente);
    await expect(paginaAdmin.getByText('Titular: Lucía Fernández')).toBeVisible();
    await paginaAdmin.getByLabel('Kilometraje de ingreso').fill('999999');
    await paginaAdmin.getByLabel('Motivo de ingreso').fill('Ruido al frenar y vibración en el volante');
    await paginaAdmin.getByRole('button', { name: 'Recibir vehículo' }).click();
    // El alta queda confirmada en el servidor apenas se dispara el pedido; en el cliente, una invalidación del
    // tablero remonta el diálogo (nuevo id de Radix, campos reseteados) en vez de cerrarlo solo, así que lo
    // cerramos a mano: mientras sigue abierto el tablero de atrás queda inerte (aria-hidden) para el resto de
    // la página.
    await paginaAdmin.keyboard.press('Escape');
    await expect(paginaAdmin.getByRole('button', { name: new RegExp(patente) })).toBeVisible();
  });

  const contextoMecanico = await browser.newContext({ viewport: VIEWPORT.taller });
  const paginaMecanico = await contextoMecanico.newPage();
  await iniciarSesion(paginaMecanico, 'mecanico');
  let urlPresupuesto = '';

  await test.step('mecánico: arma el presupuesto con 3 renglones (🔴🟡🟢) y lo emite', async () => {
    await paginaMecanico.goto('/taller/ordenes');
    await paginaMecanico.getByRole('button', { name: new RegExp(patente) }).click();
    await paginaMecanico.getByRole('button', { name: 'Crear presupuesto' }).click();
    await paginaMecanico.waitForURL(/\/taller\/presupuestos\/\d+/);
    urlPresupuesto = paginaMecanico.url();

    // Renglón 1: Crítico, ítem libre.
    await paginaMecanico.getByRole('button', { name: 'Agregar renglón' }).click();
    await paginaMecanico
      .getByLabel('Descripción del renglón')
      .fill('Cambio de pastillas y discos de freno delanteros');
    await paginaMecanico.getByLabel('Subsistema').click();
    await paginaMecanico.getByRole('option', { name: 'Frenos' }).click();
    await elegirCriticidad(formularioRenglonNuevo(paginaMecanico), 'Crítico');
    await paginaMecanico.getByRole('button', { name: 'Agregar renglón' }).click();

    const renglon1 = renglon(paginaMecanico, 'Cambio de pastillas y discos de freno delanteros');
    await renglon1.getByRole('tab', { name: 'Ítem libre' }).click();
    await renglon1.getByLabel('Descripción del ítem libre').fill('Juego de pastillas de freno delanteras');
    await renglon1.getByLabel('Precio unitario').fill('45000');
    await renglon1.getByRole('button', { name: 'Agregar' }).click();
    await expect(renglon1.getByText('1 ítem').or(renglon1.getByText('Repuesto')).first()).toBeVisible();

    // Renglón 2: Preventivo, mano de obra.
    await paginaMecanico.getByRole('button', { name: 'Agregar renglón' }).click();
    await paginaMecanico.getByLabel('Descripción del renglón').fill('Cambio de líquido de frenos');
    await paginaMecanico.getByLabel('Subsistema').click();
    await paginaMecanico.getByRole('option', { name: 'Frenos' }).click();
    await elegirCriticidad(formularioRenglonNuevo(paginaMecanico), 'Preventivo');
    await paginaMecanico.getByRole('button', { name: 'Agregar renglón' }).click();

    const renglon2 = renglon(paginaMecanico, 'Cambio de líquido de frenos');
    await renglon2.getByRole('tab', { name: 'Mano de obra' }).click();
    await renglon2.getByLabel('Horas').fill('1');
    await renglon2.getByRole('button', { name: 'Agregar' }).click();

    // Renglón 3: Recomendado, ítem libre.
    await paginaMecanico.getByRole('button', { name: 'Agregar renglón' }).click();
    await paginaMecanico.getByLabel('Descripción del renglón').fill('Rotación de neumáticos');
    await paginaMecanico.getByLabel('Subsistema').click();
    await paginaMecanico.getByRole('option', { name: 'Neumáticos y alineación' }).click();
    await elegirCriticidad(formularioRenglonNuevo(paginaMecanico), 'Recomendado');
    await paginaMecanico.getByRole('button', { name: 'Agregar renglón' }).click();

    const renglon3 = renglon(paginaMecanico, 'Rotación de neumáticos');
    await renglon3.getByRole('tab', { name: 'Ítem libre' }).click();
    await renglon3.getByLabel('Descripción del ítem libre').fill('Rotación y balanceo de neumáticos');
    await renglon3.getByLabel('Precio unitario').fill('15000');
    await renglon3.getByRole('button', { name: 'Agregar' }).click();

    await paginaMecanico.getByRole('button', { name: 'Emitir presupuesto' }).click();
    await expect(paginaMecanico.getByText('Presupuesto emitido.')).toBeVisible();
  });

  const contextoCliente = await browser.newContext({ viewport: VIEWPORT.cliente });
  const paginaCliente = await contextoCliente.newPage();
  await iniciarSesion(paginaCliente, 'cliente');

  await test.step('cliente: aprueba 2 de 3 trabajos y confirma', async () => {
    const idPresupuesto = new URL(urlPresupuesto).pathname.split('/').pop();
    await paginaCliente.goto(`/cliente/presupuestos/${idPresupuesto}`);

    // Aprobar/Rechazar son toggles puramente locales (TarjetaRenglon en PaginaPresupuestoCliente.tsx): no
    // desaparecen ni cambian de texto hasta "Confirmar respuesta", así que hay que apuntarle al renglón
    // correcto por su título, igual que al armar el presupuesto más arriba.
    await renglon(paginaCliente, 'Cambio de pastillas y discos de freno delanteros')
      .getByRole('button', { name: 'Aprobar' })
      .click();
    await renglon(paginaCliente, 'Cambio de líquido de frenos')
      .getByRole('button', { name: 'Aprobar' })
      .click();
    await renglon(paginaCliente, 'Rotación de neumáticos').getByRole('button', { name: 'Rechazar' }).click();

    await paginaCliente.getByRole('button', { name: 'Confirmar respuesta' }).click();
    await expect(paginaCliente.getByText('Enviaste tu respuesta.')).toBeVisible();
    await expect(paginaCliente.getByText('La orden pasó a en reparación.')).toBeVisible();
  });

  await test.step('mecánico: finaliza la orden', async () => {
    await paginaMecanico.goto('/taller/ordenes');
    await paginaMecanico.getByRole('button', { name: new RegExp(patente) }).click();
    await paginaMecanico.getByRole('button', { name: 'Finalizar orden' }).click();
    await expect(paginaMecanico.getByText('Orden finalizada.')).toBeVisible();
  });

  await test.step('admin: entrega el vehículo', async () => {
    await paginaAdmin.goto('/taller/ordenes');
    await paginaAdmin.getByRole('button', { name: new RegExp(patente) }).click();
    await paginaAdmin.getByRole('button', { name: 'Entregar vehículo' }).click();
    await expect(paginaAdmin.getByText('Vehículo entregado.')).toBeVisible();
  });

  await contextoAdmin.close();
  await contextoMecanico.close();
  await contextoCliente.close();
});
