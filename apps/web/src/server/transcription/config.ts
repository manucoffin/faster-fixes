export const MISTRAL_EU_BASE_URL = "https://api.eu.mistral.ai";
// Confirmed on #565: the Voxtral Mini Transcribe model. `voxtral-mini-latest` is the general audio model and returns no segments.
export const MISTRAL_DEFAULT_MODEL = "voxtral-mini-transcribe-3-0";

const PROVIDERS = ["mistral", "openai-compatible"] as const;

type TranscriptionProvider = (typeof PROVIDERS)[number];

export type TranscriptionConfig = {
  provider: TranscriptionProvider;
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
};

export type TranscriptionEnv = {
  TRANSCRIPTION_PROVIDER?: string;
  TRANSCRIPTION_API_KEY?: string;
  TRANSCRIPTION_BASE_URL?: string;
  TRANSCRIPTION_MODEL?: string;
};

export class TranscriptionConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranscriptionConfigurationError";
  }
}

function isProvider(value: string): value is TranscriptionProvider {
  return (PROVIDERS as readonly string[]).includes(value);
}

// `.env.example` lists the variables with blank values, so blank reads as unset.
function readValue(value: string | undefined) {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

function requireValue(
  name: keyof TranscriptionEnv,
  value: string | undefined,
  provider: TranscriptionProvider,
) {
  if (!value) {
    throw new TranscriptionConfigurationError(
      `${name} is required when TRANSCRIPTION_PROVIDER is "${provider}".`,
    );
  }
  return value;
}

/** `null` means the instance does not transcribe. */
export function parseTranscriptionConfig(
  env: TranscriptionEnv,
): TranscriptionConfig | null {
  const provider = readValue(env.TRANSCRIPTION_PROVIDER);
  if (!provider) return null;

  if (!isProvider(provider)) {
    throw new TranscriptionConfigurationError(
      `TRANSCRIPTION_PROVIDER "${provider}" is not a known provider. Use one of: ${PROVIDERS.join(", ")}, or leave it unset to turn transcription off.`,
    );
  }

  const apiKey = readValue(env.TRANSCRIPTION_API_KEY);
  const baseUrl = readValue(env.TRANSCRIPTION_BASE_URL);
  const model = readValue(env.TRANSCRIPTION_MODEL);

  if (provider === "mistral") {
    return {
      provider,
      apiKey: requireValue("TRANSCRIPTION_API_KEY", apiKey, provider),
      baseUrl: baseUrl ?? MISTRAL_EU_BASE_URL,
      model: model ?? MISTRAL_DEFAULT_MODEL,
    };
  }

  return {
    provider,
    apiKey,
    baseUrl: requireValue("TRANSCRIPTION_BASE_URL", baseUrl, provider),
    model: requireValue("TRANSCRIPTION_MODEL", model, provider),
  };
}

/** Throws on an incomplete configuration: the startup hook calls it so the server refuses to start. */
export function getTranscriptionConfig() {
  // Static `process.env.X` reads, so Next.js and turbo's env lint see each variable.
  return parseTranscriptionConfig({
    TRANSCRIPTION_PROVIDER: process.env.TRANSCRIPTION_PROVIDER,
    TRANSCRIPTION_API_KEY: process.env.TRANSCRIPTION_API_KEY,
    TRANSCRIPTION_BASE_URL: process.env.TRANSCRIPTION_BASE_URL,
    TRANSCRIPTION_MODEL: process.env.TRANSCRIPTION_MODEL,
  });
}

/** Whether this instance transcribes the voice of a narrated Recording. */
export function isTranscriptionEnabled() {
  return getTranscriptionConfig() !== null;
}
