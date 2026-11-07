import { resolve } from 'node:path';
import { config as cargarDotenv } from 'dotenv';
import { z } from 'zod';

// Variables de la API (docs/01 §4). Fail fast; los mensajes nombran la variable, nunca su valor.

const ENTORNOS = ['development', 'test', 'production'] as const;
const NIVELES_LOG = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;
const PROVEEDORES_LLM = ['gemini', 'fake'] as const;

// Distingue "falta" de "está mal" para que el mensaje diga qué corregir.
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

// Opcionales fuera de production: desarrollo y CI usan LLM_PROVIDER=fake y RustFS.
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
    // Sin default: un NODE_ENV olvidado en producción no debe caer en development (habilitaría db:reset).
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
    // Origen del bucket de adjuntos para el img-src de la CSP (mismo valor que ORIGEN_ALMACENAMIENTO en
    // infra/Caddyfile). Sin ella, la CSP igual sirve: sólo no se ven las fotos si la API sirve la SPA.
    ORIGEN_ALMACENAMIENTO: z.string().optional(),
    // Sólo para un deploy sin Caddy de un único servicio (docs/02 §13 addendum "Deploy gratuito"): la API
    // sirve el build de la SPA desde este directorio. Vacía en el deploy normal (VPS + Caddy).
    WEB_DIST_DIR: z.string().optional(),
    // Solo las usa db:seed, que las exige al crear el admin.
    SEED_ADMIN_EMAIL: z.string().optional(),
    SEED_ADMIN_PASSWORD: z.string().optional(),
    SMTP_URL: url(/^smtps?$/, 'debe ser una URL smtp://host:puerto'),
    // Remitente de los correos; en producción tiene que ser una dirección que el proveedor SMTP acepte.
    MAIL_FROM: z
      .string(invalida('debe ser un texto como Taller <no-reply@dominio>'))
      .min(3)
      .default('MechClinic <no-reply@mechclinic.local>'),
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

/** Pura: no lee archivos ni termina el proceso. */
export function parseEnv(origen: Record<string, string | undefined>): Env {
  // `GEMINI_API_KEY=` (vacía) equivale a no definida.
  const definidas = Object.fromEntries(Object.entries(origen).filter(([, valor]) => valor));
  const resultado = envSchema.safeParse(definidas);
  if (!resultado.success) {
    throw new EnvError(resultado.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }
  return resultado.data;
}

function loadEnv(): Env {
  // Relativo al cwd y no a import.meta.url: drizzle-kit carga este archivo como CJS.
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
