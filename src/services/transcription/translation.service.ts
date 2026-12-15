import type { TranscriptionLanguage } from './transcription.service';

export interface TranslationResult {
  translatedText: string;
  translated: boolean;
}

export async function translateToEnglish(
  text: string,
  sourceLanguage: TranscriptionLanguage = 'auto',
): Promise<TranslationResult> {
  if (!text.trim()) {
    return { translatedText: '', translated: false };
  }

  if (sourceLanguage === 'en') {
    return { translatedText: text, translated: false };
  }

  try {
    const apiBase =
      (typeof import.meta !== 'undefined' &&
        (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_BASE_URL?.replace(/\/$/, '')) ||
      '';
    const response = await fetch(`${apiBase}/api/translate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sourceLanguage }),
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(error.error ?? `Translation failed with HTTP ${response.status}`);
    }

    const data = (await response.json()) as TranslationResult;
    return data;
  } catch (err) {
    console.warn('Translation failed, returning original text:', err);
    return { translatedText: text, translated: false };
  }
}