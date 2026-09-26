import { resolve } from 'node:path';
import { config as cargarDotenv } from 'dotenv';
import { z } from 'zod';

// Variables de entorno de la API (docs/01-stack-tecnologico.md §4). Fail fast: si falta o es inválida
// alguna, el proceso no inicia y el mensaje nombra la variable, nunca su valor (pueden ser secretos).

const ENTORNOS = ['development', 'test', 'production'] as const;
const NIVELES_LOG = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const PROVEEDORES_LLM = ['gemini', 'fake'] as const;

// Zod informa "expected string, received undefined" para una variable ausente; acá se distingue "falta"
// de "está mal" para que el mensaje diga qué corregir.
const invalida = (esperado: string) => ({
  error: (iss: z.core.$ZodRawIssue) => (iss.input === undefined ? 'falta la variable' : esperado),
});

const texto = (esperado = 'debe ser un texto') => z.string(invalida(esperado)).min(1, esperado);

const url = (protocolo: RegExp, esperado: string) => z.url({ ...invalida(esperado), protocol: protocolo });

const entero = (min: number, max: number) =>
  z
    .string(invalida('debe ser un número entero'))
    .regex(/^\d+$/, 'debe ser un número entero')
    .transform(Number)
    .pipe(z.number().min(min, `debe ser ≥ ${min}`).max(max, `debe ser ≤ ${max}`));

// Gemini y S3 son opcionales salvo en production (ver `superRefine`): en desarrollo y en CI se trabaja
// con `LLM_PROVIDER=fake` y RustFS local.
const OBLIGATORIAS_EN_PRODUCTION = [
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'S3_ENDPOINT',
  'S3_REGION',
  'S3_BUCKET',
  'S3_ACCESS_KEY',
  'S3_SECRET_KEY',
] as const;

const envSchema = z
  .object({
    // Sin default a propósito: un NODE_ENV olvidado en producción no debe caer en `development`
    // (habilitaría `db:reset` y los datos demo del seed).
    NODE_ENV: z.enum(ENTORNOS, invalida(`debe ser ${ENTORNOS.join(' | ')}`)),
    PORT: entero(1, 65535),
    APP_URL: url(/^https?$/, 'debe ser una URL http(s)://…'),
    DATABASE_URL: url(/^postgres(ql)?$/, 'debe ser una URL postgres://usuario:clave@host:puerto/base'),
    JWT_ACCESS_SECRET: texto().min(32, 'debe tener al menos 32 caracteres'),
    JWT_ACCESS_TTL: z.string(invalida('debe ser una duración como 15m, 1h o 7d')).regex(/^\d+[smhd]$/),
    REFRESH_TTL_DAYS: entero(1, 365),
    LOG_LEVEL: z.enum(NIVELES_LOG, invalida(`debe ser ${NIVELES_LOG.join(' | ')}`)).default('info'),
    LLM_PROVIDER: z.enum(PROVEEDORES_LLM, invalida(`debe ser ${PROVEEDORES_LLM.join(' | ')}`)),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().optional(),
    S3_ENDPOINT: url(/^https?$/, 'debe ser una URL http(s)://…').optional(),
    S3_REGION: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_ACCESS_KEY: z.string().optional(),
    S3_SECRET_KEY: z.string().optional(),
    // Solo las usa `db:seed` al crear el administrador; por eso son opcionales acá y el seed las exige
    // cuando hace falta. Así se pueden sacar del entorno de producción una vez creado el admin.
    SEED_ADMIN_EMAIL: z.string().optional(),
    SEED_ADMIN_PASSWORD: z.string().optional(),
    SMTP_URL: url(/^smtps?$/, 'debe ser una URL smtp://host:puerto'),
  })
  .superRefine((valores, ctx) => {
    if (valores.NODE_ENV !== 'production') return;
    for (const clave of OBLIGATORIAS_EN_PRODUCTION) {
      if (!valores[clave])
        ctx.addIssue({ code: 'custom', path: [clave], message: 'obligatoria en production' });
    }
  });

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(readonly problemas: readonly string[]) {
    super(`Variables de entorno inválidas:\n${problemas.map((problema) => `  - ${problema}`).join('\n')}`);
    this.name = 'EnvError';
  }
}

/** Valida un origen de variables (por defecto `process.env`). Pura: no lee archivos ni termina el proceso. */
export function parseEnv(origen: Record<string, string | undefined>): Env {
  // Una variable vacía (`GEMINI_API_KEY=` en el .env.example) equivale a no definida.
  const definidas = Object.fromEntries(Object.entries(origen).filter(([, valor]) => valor));
  const resultado = envSchema.safeParse(definidas);
  if (!resultado.success) {
    throw new EnvError(resultado.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }
  return resultado.data;
}

/** Carga el `.env` (raíz del monorepo o del paquete) sin pisar variables ya definidas y valida. */
function loadEnv(): Env {
  // Rutas relativas al cwd y no a `import.meta.url`: `drizzle.config.ts` también importa este archivo y
  // drizzle-kit lo carga como CJS. Los scripts corren con `pnpm --filter api`, o sea con cwd = apps/api.
  cargarDotenv({ path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')], quiet: true });
  try {
    return parseEnv(process.env);
  } catch (error) {
    if (!(error instanceof EnvError)) throw error;
    console.error(
      `${error.message}\nRevisá tu .env (plantilla: .env.example) y docs/01-stack-tecnologico.md §4.`,
    );
    process.exit(1);
  }
}

let cache: Env | undefined;

export function getEnv(): Env {
  cache ??= loadEnv();
  return cache;
}
