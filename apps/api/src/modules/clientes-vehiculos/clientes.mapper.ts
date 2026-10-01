import type { ClienteDTO } from '@taller/shared';
import type { FilaCliente } from './clientes.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.
export function aClienteDTO(fila: FilaCliente): ClienteDTO {
  return {
    id: fila.id,
    usuarioId: fila.usuarioId,
    nombre: fila.nombre,
    apellido: fila.apellido,
    tipoDocumento: fila.tipoDocumento,
    nroDocumento: fila.nroDocumento,
    telefono: fila.telefono,
    email: fila.email,
    creadoEn: fila.creadoEn.toISOString(),
    actualizadoEn: fila.actualizadoEn.toISOString(),
  };
}
