/** Dice on wood, made of filtered noise: no recordings, so no licenses. Off unless turned on. */
let context: AudioContext | null = null;

export function playHits(hits: readonly { at: number; force: number }[], ms: number) {
  try {
    context ??= new AudioContext();
    const audio = context;
    const noise = audio.createBuffer(1, audio.sampleRate * 0.06, audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 6;
    }
    for (const [i, hit] of hits.slice(0, 18).entries()) {
      const source = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      const volume = audio.createGain();
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.frequency.value = 900 + ((i * 377) % 1400);
      volume.gain.value = Math.min(0.5, hit.force / 60);
      source.connect(filter).connect(volume).connect(audio.destination);
      source.start(audio.currentTime + (hit.at * ms) / 1000);
    }
  } catch {
    // No audio here: a roll never depends on its sound
  }
}
