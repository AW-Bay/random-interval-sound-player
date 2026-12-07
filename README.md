# Random interval sound player

Plays one MP3 file over and over, waiting a random time between plays. Each wait is picked between a
minimum and a maximum delay and starts after the previous play has finished, so plays never overlap.

Runs on macOS and Linux. Has no npm dependencies.

## Requirements

- Node.js 22.18 or newer (it runs the TypeScript sources directly)
- An audio player:
  - **macOS:** nothing to install, it uses the built-in `afplay`
  - **Linux:** `mpg123` (recommended) or `ffplay` from ffmpeg

    ```bash
    sudo apt install mpg123
    ```

## Run

```bash
npm start                                  # uses ./config.json
node src/index.ts --config my-config.json  # or -c my-config.json
```

It runs until you stop it. Each play is logged with a 24-hour timestamp, and in a terminal the wait until
the next play counts down live, second by second, on a single line:

```text
[12/1/2026, 15:10:14] Playing /path/to/sounds/sound.mp3 every 0h 00m 05s to 0h 00m 30s. Space pauses the countdown, Enter plays now, Ctrl+C stops.
[12/1/2026, 15:10:15] Next play in 0h 00m 11s
```

Keys in a terminal:

| Key      | Action                                                                  |
| -------- | ----------------------------------------------------------------------- |
| `Space`  | Pause or resume the countdown                                           |
| `Enter`  | Play the sound now. The countdown keeps running, or stays paused, as is |
| `Ctrl+C` | Stop                                                                    |

Pressing `Enter` again while a sound started with `Enter` is playing stops it and plays it again from the
start. If the countdown reaches zero during a play started with `Enter`, the scheduled play waits for it to
finish, so plays never overlap. `Enter` does nothing while the scheduled play itself is playing.

When the app isn't attached to a terminal (for example under `docker compose up`, or with output
redirected to a file), keys don't work and each wait is logged once instead, like
`Next play in 0h 00m 12s`. `Ctrl+C` still stops it.

On Linux, `mpg123` plays through the PulseAudio/PipeWire sound server when one is running, so the sound
goes to the output selected in the desktop's sound settings (for example a USB DAC). Without a sound
server it falls back to ALSA, which plays on the default sound card.

## Configuration

`config.json`:

```json
{
  "soundFile": "./sounds/sound.mp3",
  "minDelaySeconds": 5,
  "maxDelaySeconds": 30,
  "volume": 100
}
```

| Option            | Required | Description                                                         |
| ----------------- | -------- | ------------------------------------------------------------------- |
| `soundFile`       | yes      | Path to the MP3, relative to the config file                        |
| `minDelaySeconds` | yes      | Shortest wait between plays, in seconds                             |
| `maxDelaySeconds` | yes      | Longest wait between plays, in seconds (at least `minDelaySeconds`) |
| `volume`          | no       | 0 to 100, defaults to 100                                           |

Invalid values stop the app with a message naming the option.

## Running with a locked screen on Linux

Locking the screen doesn't stop playback. To keep the machine from going to sleep while it runs, the
app blocks system sleep through `systemd-inhibit` and releases the block when it stops, including when
it crashes. Locking and the screen turning off still work as usual. To check that the block is active:

```bash
systemd-inhibit --list   # shows a "sound-randomizer" entry while the app runs
```

Playback still stops when:

- a laptop lid is closed, because that sleep is handled separately and isn't blocked
- another user logs in on the same machine, because the locked session loses access to the speakers

## Docker (Linux hosts only)

```bash
docker compose up --build   # Ctrl+C stops it
```

The container plays through the host's PulseAudio or PipeWire sound server (the default on Ubuntu) by
sharing its socket from `$XDG_RUNTIME_DIR/pulse/native`. `config.json` and `sounds/` are shared
read-only, so you can change them without rebuilding the image.

Limits:

- The container runs as user ID 1000, the first account on a standard Ubuntu install. If your
  account has a different ID (`id -u`), the sound server will probably refuse the connection.
- Sleep isn't blocked in Docker, so the app logs a warning about it at startup and the host can sleep
  while it runs.
- Docker Desktop on macOS can't reach the Mac's speakers. Use `npm start` there instead.

## Sound credit

`sounds/three-taps.mp3` is
["Bright ping" from Slap Alert](https://slapalert.com/sounds/bright-ping), released under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain).
