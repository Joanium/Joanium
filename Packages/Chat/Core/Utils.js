const WINDOW_SAMPLES = 1600; // 100 ms at 16 kHz
const MINIMUM_RMS = 0.005;

export function hasAudibleInput(samples) {
  // Pauses should not lower the measured level of a spoken phrase.
  for (let start = 0; start < samples.length; start += WINDOW_SAMPLES) {
    const end = Math.min(start + WINDOW_SAMPLES, samples.length);
    let energy = 0;
    for (let i = start; i < end; i++) {
      const sample = samples[i];
      energy += sample * sample;
    }
    if (Math.sqrt(energy / WINDOW_SAMPLES) >= MINIMUM_RMS) return true;
  }
  return false;
}
