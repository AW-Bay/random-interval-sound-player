FROM node:24-trixie-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends mpg123 libpulse0 \
  && rm -rf /var/lib/apt/lists/*

# The host's PulseAudio/PipeWire socket is the only audio output the container can reach,
# so mpg123 must not fall back to ALSA or another output it would pick by itself.
RUN printf '#!/bin/sh\nexec /usr/bin/mpg123.bin -o pulse "$@"\n' > /usr/local/bin/mpg123 \
  && chmod +x /usr/local/bin/mpg123

WORKDIR /app
COPY package.json tsconfig.json config.json ./
COPY src ./src
COPY sounds ./sounds

USER node
CMD ["node", "src/index.ts"]
