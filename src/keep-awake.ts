import { spawn } from 'node:child_process';

export type SleepBlock = { release: () => void };

// systemd-inhibit holds the block only while its child command runs. `cat` exits as soon as its stdin
// pipe closes, so the block also goes away if this process crashes or is killed.
export function blockSystemSleep(log: (message: string) => void): SleepBlock {
  if (process.platform !== 'linux') {
    return { release: () => {} };
  }

  const inhibitor = spawn(
    'systemd-inhibit',
    ['--what=sleep', '--who=sound-randomizer', '--why=Playing sounds at random intervals', '--mode=block', 'cat'],
    { stdio: ['pipe', 'ignore', 'ignore'] },
  );
  let isReleased = false;

  inhibitor.on('error', (error) => log(`Warning: could not block system sleep: ${error.message}`));
  inhibitor.on('exit', (code) => {
    if (!isReleased && code !== 0) {
      log(`Warning: could not block system sleep (systemd-inhibit exited with code ${code})`);
    }
  });

  return {
    release: () => {
      isReleased = true;
      inhibitor.stdin.end();
    },
  };
}
