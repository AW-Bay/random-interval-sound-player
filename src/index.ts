import { resolve } from 'node:path';
import { clearLine, cursorTo } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { loadConfig } from './config.ts';
import { blockSystemSleep } from './keep-awake.ts';
import { listenToKeyboard, type Keyboard } from './keyboard.ts';
import { createSoundPlayer } from './player.ts';

const timestamp = () => new Date().toLocaleString(undefined, { hourCycle: 'h23' });

const log = (message: string) => console.log(`[${timestamp()}] ${message}`);

const randomDelayMs = (minMs: number, maxMs: number) => Math.round(minMs + Math.random() * (maxMs - minMs));

function formatDuration(durationMs: number) {
  const totalSeconds = Math.round(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  return `${hours}h ${minutes}m ${seconds}s`;
}

function clearCountdownLine() {
  cursorTo(process.stdout, 0);
  clearLine(process.stdout, 0);
}

function showCountdownLine(remainingMs: number, isPaused: boolean) {
  const remaining = formatDuration(Math.max(1000, remainingMs));
  const line = isPaused ? `Paused, next play in ${remaining} (Space resumes)` : `Next play in ${remaining}`;

  clearCountdownLine();
  process.stdout.write(`[${timestamp()}] ${line}`);
}

async function waitWithCountdown(
  delayMs: number,
  signal: AbortSignal,
  keyboard: Keyboard | null,
  play: (playSignal: AbortSignal) => Promise<void>,
) {
  if (!keyboard) {
    log(`Next play in ${formatDuration(delayMs)}`);
    await sleep(delayMs, undefined, { signal });
    return;
  }

  let remainingMs = delayMs;
  let isPaused = false;
  let playStartedWithEnter: { cancel: AbortController; finished: Promise<void> } | null = null;
  try {
    while (remainingMs > 0) {
      showCountdownLine(remainingMs, isPaused);

      const msUntilNextWholeSecond = remainingMs % 1000 || 1000;
      const waitStartedAt = Date.now();
      const key = await keyboard.waitForKey(isPaused ? null : msUntilNextWholeSecond, signal);
      if (!isPaused) {
        remainingMs -= Date.now() - waitStartedAt;
      }

      if (key === 'space') {
        isPaused = !isPaused;
      }
      if (key === 'enter') {
        playStartedWithEnter?.cancel.abort();
        clearCountdownLine();

        const cancel = new AbortController();
        const finished = play(AbortSignal.any([signal, cancel.signal])).catch((error: Error) => {
          clearCountdownLine();
          log(`Error: ${error.message}`);
        });
        playStartedWithEnter = { cancel, finished };
      }
    }

    await playStartedWithEnter?.finished;
  } finally {
    clearCountdownLine();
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
  const stop = () => stopController.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  const isInteractiveTerminal = process.stdin.isTTY && process.stdout.isTTY;
  const keyboard = isInteractiveTerminal ? listenToKeyboard(stop) : null;
  const keysHelp = keyboard ? ' Space pauses the countdown, Enter plays now, Ctrl+C stops.' : ' Press Ctrl+C to stop.';
  const delayRange = `${formatDuration(config.minDelayMs)} to ${formatDuration(config.maxDelayMs)}`;
  log(`Playing ${config.soundFile} every ${delayRange}.${keysHelp}`);

  let playCount = 0;
  const play = async (playSignal: AbortSignal) => {
    playCount += 1;
    log(`Playing (play ${playCount})`);
    await playSound(config.soundFile, playSignal);
  };
  const sleepBlock = blockSystemSleep(log);

  try {
    while (!signal.aborted) {
      try {
        await waitWithCountdown(randomDelayMs(config.minDelayMs, config.maxDelayMs), signal, keyboard, play);
      } catch (error) {
        if (signal.aborted) break;
        throw error;
      }

      await play(signal);
    }
  } finally {
    keyboard?.close();
    sleepBlock.release();
  }

  log(`Stopped after ${playCount} play${playCount === 1 ? '' : 's'}`);
}

main().catch((error: Error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
