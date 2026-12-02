import { resolve } from 'node:path';
import { clearLine, cursorTo } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { loadConfig } from './config.ts';
import { blockSystemSleep } from './keep-awake.ts';
import { createSoundPlayer } from './player.ts';

const log = (message: string) => console.log(`[${new Date().toLocaleString()}] ${message}`);

const randomDelayMs = (minMs: number, maxMs: number) => Math.round(minMs + Math.random() * (maxMs - minMs));

function formatDuration(durationMs: number) {
  const totalSeconds = Math.round(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  return `${hours}h ${minutes}m ${seconds}s`;
}

async function waitWithCountdown(delayMs: number, signal: AbortSignal) {
  if (!process.stdout.isTTY) {
    log(`Next play in ${formatDuration(delayMs)}`);
    await sleep(delayMs, undefined, { signal });
    return;
  }

  const endsAt = Date.now() + delayMs;
  try {
    for (let remainingMs = delayMs; remainingMs > 0; remainingMs = endsAt - Date.now()) {
      cursorTo(process.stdout, 0);
      clearLine(process.stdout, 0);
      const remainingMsShownAtLeastOneSecond = Math.max(1000, remainingMs);
      process.stdout.write(
        `[${new Date().toLocaleString()}] Next play in ${formatDuration(remainingMsShownAtLeastOneSecond)}`,
      );

      const msUntilNextWholeSecond = remainingMs % 1000 || 1000;
      await sleep(msUntilNextWholeSecond, undefined, { signal });
    }
  } finally {
    cursorTo(process.stdout, 0);
    clearLine(process.stdout, 0);
  }
}

async function main() {
  const { values } = parseArgs({
    options: { config: { type: 'string', short: 'c', default: 'config.json' } },
  });
  const config = await loadConfig(resolve(values.config));
  const playSound = createSoundPlayer(config.volumePercent);

  const stopController = new AbortController();
  const { signal } = stopController;
  process.once('SIGINT', () => stopController.abort());
  process.once('SIGTERM', () => stopController.abort());
  if (config.maxRunTimeMs !== null) {
    setTimeout(() => stopController.abort(), config.maxRunTimeMs).unref();
  }

  const delayRange = `${formatDuration(config.minDelayMs)} to ${formatDuration(config.maxDelayMs)}`;
  log(`Playing ${config.soundFile} every ${delayRange}. Press Ctrl+C to stop.`);

  let playCount = 0;
  const hasPlaysLeft = () => config.maxPlays === null || playCount < config.maxPlays;
  const sleepBlock = blockSystemSleep(log);

  try {
    while (hasPlaysLeft() && !signal.aborted) {
      try {
        await waitWithCountdown(randomDelayMs(config.minDelayMs, config.maxDelayMs), signal);
      } catch (error) {
        if (signal.aborted) break;
        throw error;
      }

      playCount += 1;
      const playsLabel = config.maxPlays === null ? `${playCount}` : `${playCount}/${config.maxPlays}`;
      log(`Playing (play ${playsLabel})`);
      await playSound(config.soundFile, signal);
    }
  } finally {
    sleepBlock.release();
  }

  log(`Stopped after ${playCount} play${playCount === 1 ? '' : 's'}`);
}

main().catch((error: Error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
