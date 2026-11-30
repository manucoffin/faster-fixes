type PolicyReader = { allowsFeature: (feature: string) => boolean };

/** The parts of `Document` that expose the page's Permissions Policy. */
export type PolicyDocument = {
  permissionsPolicy?: PolicyReader;
  /** The older name Chromium still ships. */
  featurePolicy?: PolicyReader;
};

/**
 * Whether the site's `Permissions-Policy` denies the microphone. Read before
 * the request: Chromium rejects a blocked request with the same error as a
 * refusal. A browser that exposes no policy is taken as allowing it, and a
 * block it enforces anyway surfaces as a `SecurityError`.
 */
export function isMicrophoneBlocked(document: PolicyDocument) {
  const policy = document.permissionsPolicy ?? document.featurePolicy;
  if (!policy) return false;
  try {
    return !policy.allowsFeature("microphone");
  } catch {
    return false;
  }
}
