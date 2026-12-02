import { spawn, spawnSync } from 'node:child_process';

type PlayCommand = {
  command: string;
  args: string[];
};

export type PlaySound = (soundFile: string, signal: AbortSignal) => Promise<void>;

const MPG123_FULL_VOLUME_SCALE = 32768;

const isInstalled = (command: string) => spawnSync('which', [command], { stdio: 'ignore' }).status === 0;

function getPlayCommand(soundFile: string, volumePercent: number): PlayCommand {
  const volumeFraction = volumePercent / 100;

  if (process.platform === 'darwin') {
    return { command: 'afplay', args: ['-v', String(volumeFraction), soundFile] };
  }

  if (process.platform !== 'linux') {
    throw new Error(`Unsupported platform "${process.platform}". Only macOS and Linux are supported`);
  }

  if (isInstalled('mpg123')) {
    const scale = Math.round(MPG123_FULL_VOLUME_SCALE * volumeFraction);
    // mpg123's default ALSA output plays on the built-in sound card. The PulseAudio/PipeWire server
    // plays on the output selected in the desktop's sound settings, so try it first.
    return { command: 'mpg123', args: ['-q', '-o', 'pulse,alsa', '-f', String(scale), soundFile] };
  }

  if (isInstalled('ffplay')) {
    const args = ['-nodisp', '-autoexit', '-loglevel', 'quiet', '-volume', String(Math.round(volumePercent)), soundFile];
    return { command: 'ffplay', args };
  }

  throw new Error('No MP3 player found. Install mpg123 (recommended) or ffmpeg, e.g. "sudo apt install mpg123"');
}

export function createSoundPlayer(volumePercent: number): PlaySound {
  return (soundFile, signal) => {
    const { command, args } = getPlayCommand(soundFile, volumePercent);

    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { stdio: 'ignore', signal });

      child.on('error', (error) => {
        if (signal.aborted) {
          resolve();
        } else {
          reject(new Error(`Could not start "${command}": ${error.message}`));
        }
      });

      child.on('exit', (code) => {
        if (code === 0 || signal.aborted) {
          resolve();
        } else {
          reject(new Error(`"${command}" exited with code ${code} while playing ${soundFile}`));
        }
      });
    });
  };
}
