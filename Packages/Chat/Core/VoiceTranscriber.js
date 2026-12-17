import { mkdir } from 'node:fs/promises';
import { hasAudibleInput } from './Utils.js';

const VOICE_MODEL = 'Xenova/whisper-base.en';

function createVoiceTranscriptionError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

export function createVoiceTranscriber({ cacheDirectory }) {
  let transcriberPromise = null;

  async function getTranscriber(onProgress) {
    if (!transcriberPromise) {
      transcriberPromise = (async () => {
        await mkdir(cacheDirectory, { recursive: true });
        const { env, pipeline } = await import('@huggingface/transformers');
        env.cacheDir = cacheDirectory;
        return pipeline('automatic-speech-recognition', VOICE_MODEL, {
          dtype: 'q8',
          progress_callback: onProgress,
        });
      })();
    }

    try {
      return await transcriberPromise;
    } catch (error) {
      transcriberPromise = null;
      throw createVoiceTranscriptionError(
        'model',
        error?.message ?? 'Failed to load speech model.',
      );
    }
  }

  async function transcribe(samples, onProgress) {
    if (!(samples instanceof Float32Array) || samples.length < 1600) {
      throw createVoiceTranscriptionError('no-speech', 'No speech was detected.');
    }
    if (!hasAudibleInput(samples)) {
      throw createVoiceTranscriptionError('silent', 'Microphone signal is too low.');
    }

    const transcriber = await getTranscriber(onProgress);
    try {
      const result = await transcriber(samples);
      return String(result?.text ?? '').trim();
    } catch (error) {
      throw createVoiceTranscriptionError(
        'transcription',
        error?.message ?? 'Failed to transcribe speech.',
      );
    }
  }

  return { transcribe };
}
