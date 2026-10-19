import { afterAll, afterEach, beforeEach } from 'vitest';
import { closeDb } from '../src/db/client';
import { esperarAvisosPendientes } from './app';
import { limpiarTablas } from './db';

beforeEach(limpiarTablas);
afterEach(esperarAvisosPendientes);
afterAll(closeDb);
