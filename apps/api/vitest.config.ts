import { defineConfig } from 'vitest/config';
import { envDeTests } from './test/entorno.ts';

export default defineConfig({
  test: {
    projects: [
      // Lógica pura: no necesita base de datos.
      { test: { name: 'unit', include: ['src/**/*.test.ts'] } },
      {
        test: {
          name: 'integration',
          include: ['test/**/*.test.ts'],
          env: envDeTests(),
          globalSetup: ['./test/global-setup.ts'],
          setupFiles: ['./test/setup.ts'],
          // Todos los archivos comparten una base: en serie para que un TRUNCATE no pise a otro test.
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
