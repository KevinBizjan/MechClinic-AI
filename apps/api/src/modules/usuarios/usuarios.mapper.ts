import type { EmpleadoDTO } from '@taller/shared';
import type { FilaEmpleado } from './usuarios.repository';

// Campos elegidos uno por uno: el hash de la contraseña nunca sale de la API.
export function aEmpleadoDTO(fila: FilaEmpleado): EmpleadoDTO {
  if (fila.rol === 'CLIENTE')
    throw new Error(`S7: el usuario ${fila.id} tiene perfil de empleado y rol CLIENTE.`);
  return {
    id: fila.id,
    empleadoId: fila.empleadoId,
    email: fila.email,
    rol: fila.rol,
    nombre: fila.nombre,
    apellido: fila.apellido,
    telefono: fila.telefono,
    activo: fila.activo,
    ultimoLoginEn: fila.ultimoLoginEn?.toISOString() ?? null,
    creadoEn: fila.creadoEn.toISOString(),
  };
}
