import { ejecutarCli } from './cli';
import { aplicarMigraciones } from './migrator';

await ejecutarCli(aplicarMigraciones);
