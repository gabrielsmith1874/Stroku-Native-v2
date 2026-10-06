import path from 'node:path';

// The simulator is a sibling checkout; override with BRS_ENGINE_DIR when it lives elsewhere.
export const BRS_ENGINE_DIR = process.env.BRS_ENGINE_DIR ?? path.resolve('..', 'tools', 'brs-engine');
export const EMU_URL = process.env.EMU_URL ?? 'http://127.0.0.1:6502';
