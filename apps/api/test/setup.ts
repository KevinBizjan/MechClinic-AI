import { afterAll, beforeEach } from 'vitest';
import { closeDb } from '../src/db/client';
import { limpiarTablas } from './db';

beforeEach(limpiarTablas);
afterAll(closeDb);
