// `postgres` es el servicio dentro de la red de Docker Compose.
export const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]', 'postgres']);

export const esHostLocal = (databaseUrl: string): boolean => HOSTS_LOCALES.has(new URL(databaseUrl).hostname);
