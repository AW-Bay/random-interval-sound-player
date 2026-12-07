export type Key = 'space' | 'enter';

export type Keyboard = {
  /** Resolves with the next key pressed, or with `null` once `timeoutMs` passes. `null` timeout waits forever. */
  waitForKey: (timeoutMs: number | null, signal: AbortSignal) => Promise<Key | null>;
  close: () => void;
};

const KEYS_BY_INPUT: Record<string, Key> = { ' ': 'space', '\r': 'enter' };
const CTRL_C = '\u0003';

// Raw mode delivers each key press immediately, but it also stops the terminal from turning Ctrl+C
// into SIGINT, so Ctrl+C has to be handled here.
export function listenToKeyboard(onCtrlC: () => void): Keyboard {
  const { stdin } = process;
  let deliverKey: ((key: Key) => void) | undefined;

  const onInput = (input: string) => {
    if (input === CTRL_C) {
      onCtrlC();
      return;
    }

    const key = KEYS_BY_INPUT[input];
    if (key) {
      deliverKey?.(key);
    }
  };

  stdin.setRawMode(true);
  stdin.setEncoding('utf8');
  stdin.on('data', onInput);

  return {
    waitForKey: (timeoutMs, signal) =>
      new Promise((resolve, reject) => {
        if (signal.aborted) {
          reject(signal.reason);
          return;
        }

        const timer = timeoutMs === null ? undefined : setTimeout(() => finish(null), timeoutMs);
        const onAbort = () => {
          cleanUp();
          reject(signal.reason);
        };
        const cleanUp = () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', onAbort);
          deliverKey = undefined;
        };
        const finish = (key: Key | null) => {
          cleanUp();
          resolve(key);
        };

        deliverKey = finish;
        signal.addEventListener('abort', onAbort, { once: true });
      }),
    close: () => {
      stdin.off('data', onInput);
      stdin.setRawMode(false);
      stdin.pause();
    },
  };
}
