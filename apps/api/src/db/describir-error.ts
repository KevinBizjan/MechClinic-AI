// Traduce los errores de conexión y de migración a un mensaje accionable. Nunca incluye la contraseña de la URL.

interface ErrorConCodigo extends Error {
  code?: string;
  cause?: unknown;
}

/** `host:puerto/base` de una URL de conexión, sin usuario ni contraseña. */
export function describirDestino(databaseUrl: string): string {
  try {
    const { hostname, port, pathname } = new URL(databaseUrl);
    return `${hostname}:${port || '5432'}${pathname}`;
  } catch {
    return '(DATABASE_URL no es una URL válida)';
  }
}

export function describirErrorDb(error: unknown, databaseUrl: string): string {
  const destino = describirDestino(databaseUrl);
  const { code, message, cause } = error as ErrorConCodigo;

  switch (code) {
    // Con `localhost`, Node prueba IPv6 e IPv4 y agrupa los fallos en un AggregateError sin mensaje.
    case 'ECONNREFUSED':
      return `No se pudo conectar a ${destino}: conexión rechazada. ¿Está levantado Postgres (docker compose up -d) y coincide el puerto de DATABASE_URL con POSTGRES_PORT?`;
    case 'ENOTFOUND':
      return `No se pudo conectar a ${destino}: el host no existe. Revisá el host de DATABASE_URL.`;
    case 'ETIMEDOUT':
      return `No se pudo conectar a ${destino}: se agotó el tiempo de espera.`;
    case '28P01':
    case '28000':
      return `Postgres rechazó el usuario o la contraseña de DATABASE_URL (${destino}).`;
    case '3D000':
      return `La base de datos no existe en ${destino}. Crearla o corregir el nombre en DATABASE_URL.`;
    default: {
      // Drizzle envuelve el error de pg en `cause`: el mensaje útil (constraint, SQL) está ahí.
      const detalle = cause instanceof Error ? ` — ${cause.message}` : '';
      return `${message || 'Error desconocido'}${detalle}`;
    }
  }
}
