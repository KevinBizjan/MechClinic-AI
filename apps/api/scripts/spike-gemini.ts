import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { getEnv } from '../src/config/env';

// Spike de docs/05-planificacion-inicial.md §2 (tarea 0.11) y M7-P1: valida que Gemini devuelva JSON válido
// contra una versión simplificada del esquema de docs/04-agente-ia.md §6, con latencia y tokens medidos.
// No se integra nada a la API: esto corre aislado, a mano.

const CODIGOS_SUBSISTEMA = [
  'MOTOR',
  'REFRIGERACION',
  'LUBRICACION',
  'ALIMENTACION',
  'ENCENDIDO_ELECTRICO',
  'ELECTRONICA',
  'TRANSMISION',
  'FRENOS',
  'SUSPENSION',
  'DIRECCION',
  'NEUMATICOS',
  'ESCAPE',
  'CLIMATIZACION',
  'MANTENIMIENTO',
  'INDETERMINADO',
] as const;

// Versión simplificada de la salida de docs/04 §6: sin ficha de vehículo nuevo, síntomas estructurados ni
// señales de alerta — sólo lo que este spike necesita medir (JSON válido, subsistema, severidad).
const salidaSpikeSchema = z.object({
  mensaje: z.string().min(1).max(600),
  subsistema: z.enum(CODIGOS_SUBSISTEMA).nullable(),
  severidad: z.enum(['BAJA', 'MEDIA', 'ALTA', 'CRITICA']).nullable(),
  confianza: z.number().min(0).max(1).nullable(),
});

const SYSTEM_INSTRUCTION = `Sos el asistente de recepción de un taller mecánico argentino. Hablás en
español rioplatense, con "vos", en mensajes breves. Tu tarea: a partir de la descripción de una falla,
clasificar el subsistema del vehículo afectado y estimar la severidad.
Subsistemas válidos: ${CODIGOS_SUBSISTEMA.join(', ')}. Usá INDETERMINADO si no podés clasificar.
Severidad: BAJA, MEDIA, ALTA o CRITICA. Si hay riesgo para circular (frenos, dirección, incendio, humo,
pérdida de control), usá CRITICA. Respondé SÓLO con el JSON del esquema: "mensaje" es una respuesta breve
para el cliente (sin precios ni diagnósticos definitivos); "confianza" es tu certeza de 0 a 1.`;

// 10 frases de fallas reales en español rioplatense (docs/05 §2, tarea 0.11).
const FRASES_DE_PRUEBA = [
  'Che, el auto me hace un chirrido como metálico cuando freno, sobre todo frenando fuerte.',
  'Se me prendió la luz de check engine hace dos días y perdió un poco de potencia.',
  'Al arrancar en frío me cuesta bastante, tengo que darle varias vueltas de llave.',
  'Noto que pierde agua del radiador, encontré un charquito abajo del auto.',
  'El volante me tiembla fuerte a partir de los 80 km/h, antes no me pasaba.',
  'Se me fue el pedal de freno al fondo esta mañana, por poco no paro a tiempo.',
  'Hace un ruido como de rodamiento en la rueda delantera derecha, más fuerte en las curvas.',
  'El aire acondicionado no enfría nada, tira aire pero tibio.',
  'La caja cambia como a los tirones, sobre todo de primera a segunda.',
  'Siento olor a nafta fuerte dentro del auto cuando lo prendo, no sé si es normal.',
];

interface ResultadoFrase {
  frase: string;
  jsonValido: boolean;
  subsistema: string | null;
  severidad: string | null;
  tokensEntrada: number | null;
  tokensSalida: number | null;
  latenciaMs: number;
  error?: string;
}

async function clasificar(ai: GoogleGenAI, modelo: string, frase: string): Promise<ResultadoFrase> {
  const inicio = performance.now();
  try {
    const res = await ai.models.generateContent({
      model: modelo,
      contents: [{ role: 'user', parts: [{ text: frase }] }],
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.2,
        maxOutputTokens: 512,
        responseMimeType: 'application/json',
        responseJsonSchema: z.toJSONSchema(salidaSpikeSchema),
        abortSignal: AbortSignal.timeout(15_000),
        // El SDK reintenta 429/5xx por su cuenta (hasta 5 intentos): se desactiva para medir la latencia real
        // de UNA llamada y no ocultar la cuota gratuita agotándose en un reintento silencioso de minutos.
        httpOptions: { retryOptions: { attempts: 1 } },
      },
    });
    const latenciaMs = Math.round(performance.now() - inicio);
    const parseado = salidaSpikeSchema.safeParse(JSON.parse(res.text ?? ''));
    return {
      frase,
      jsonValido: parseado.success,
      subsistema: parseado.success ? parseado.data.subsistema : null,
      severidad: parseado.success ? parseado.data.severidad : null,
      tokensEntrada: res.usageMetadata?.promptTokenCount ?? null,
      tokensSalida: res.usageMetadata?.candidatesTokenCount ?? null,
      latenciaMs,
      ...(parseado.success ? {} : { error: JSON.stringify(parseado.error.issues) }),
    };
  } catch (error) {
    return {
      frase,
      jsonValido: false,
      subsistema: null,
      severidad: null,
      tokensEntrada: null,
      tokensSalida: null,
      latenciaMs: Math.round(performance.now() - inicio),
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main(): Promise<void> {
  const { GEMINI_API_KEY, GEMINI_MODEL } = getEnv();
  if (!GEMINI_API_KEY || !GEMINI_MODEL) {
    console.error('Faltan GEMINI_API_KEY y/o GEMINI_MODEL en el .env: no se puede correr el spike.');
    process.exitCode = 1;
    return;
  }

  const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  const resultados: ResultadoFrase[] = [];
  // La cuota gratuita es de 5 solicitudes por minuto: se espacian los llamados para no pisarla.
  const ESPERA_ENTRE_LLAMADOS_MS = 13_000;
  for (const [i, frase] of FRASES_DE_PRUEBA.entries()) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, ESPERA_ENTRE_LLAMADOS_MS));
    const resultado = await clasificar(ai, GEMINI_MODEL, frase);
    resultados.push(resultado);
    const estado = resultado.jsonValido ? 'OK ' : 'MAL';
    console.log(
      `[${estado}] (${resultado.latenciaMs} ms) ${resultado.subsistema ?? '—'} / ${resultado.severidad ?? '—'} ← "${frase.slice(0, 60)}…"`,
    );
    if (resultado.error) console.log(`       error: ${resultado.error}`);
  }

  const validos = resultados.filter((r) => r.jsonValido).length;
  const latencias = resultados.map((r) => r.latenciaMs);
  const promedioLatencia = Math.round(latencias.reduce((a, b) => a + b, 0) / latencias.length);
  const tokensEntrada = resultados.reduce((total, r) => total + (r.tokensEntrada ?? 0), 0);
  const tokensSalida = resultados.reduce((total, r) => total + (r.tokensSalida ?? 0), 0);

  console.log('\n--- Resumen ---');
  console.log(`Modelo: ${GEMINI_MODEL}`);
  console.log(`JSON válido: ${validos}/${resultados.length}`);
  console.log(`Latencia: promedio ${promedioLatencia} ms, máx ${Math.max(...latencias)} ms`);
  console.log(
    `Tokens: ${tokensEntrada} de entrada, ${tokensSalida} de salida (total ${resultados.length} llamadas)`,
  );
}

await main();
