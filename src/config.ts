import { access, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export type Config = {
  soundFile: string;
  minDelayMs: number;
  maxDelayMs: number;
  volumePercent: number;
};

const DEFAULT_VOLUME_PERCENT = 100;

function requireNumber(value: unknown, name: string, { min, max = Infinity }: { min: number; max?: number }): number {
  const isInRange = typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
  if (!isInRange) {
    const range = max === Infinity ? `>= ${min}` : `between ${min} and ${max}`;
    throw new Error(`Config "${name}" must be a number ${range}, got ${JSON.stringify(value)}`);
  }

  return value;
}

export async function loadConfig(configPath: string): Promise<Config> {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(await readFile(configPath, 'utf8'));
  } catch (error) {
    throw new Error(`Could not read config file ${configPath}: ${(error as Error).message}`);
  }

  if (typeof raw.soundFile !== 'string' || raw.soundFile === '') {
    throw new Error('Config "soundFile" must be a path to an MP3 file');
  }

  const soundFile = resolve(dirname(configPath), raw.soundFile);
  try {
    await access(soundFile);
  } catch {
    throw new Error(`Sound file not found: ${soundFile}`);
  }

  const minDelaySeconds = requireNumber(raw.minDelaySeconds, 'minDelaySeconds', { min: 0 });
  const maxDelaySeconds = requireNumber(raw.maxDelaySeconds, 'maxDelaySeconds', { min: minDelaySeconds });

  return {
    soundFile,
    minDelayMs: minDelaySeconds * 1000,
    maxDelayMs: maxDelaySeconds * 1000,
    volumePercent: requireNumber(raw.volume ?? DEFAULT_VOLUME_PERCENT, 'volume', { min: 0, max: 100 }),
  };
}
