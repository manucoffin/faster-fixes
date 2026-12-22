import { DEFAULT_LABELS } from "@fasterfixes/core";
import type { Labels } from "@fasterfixes/core";
import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

// The host only: a Screenshot in progress adds an iframe marked the same way.
const HOST = "div[data-ff-widget]";

type FunctionLabelKey = {
  [K in keyof Labels]: Labels[K] extends (...args: never[]) => string
    ? K
    : never;
}[keyof Labels];
type TextLabels = Omit<Labels, FunctionLabelKey>;

// None contains a default label, so any default found on screen is a leak.
export const LABEL_OVERRIDES: TextLabels = {
  submitButton: "Envoyer",
  cancelButton: "Annuler",
  textareaPlaceholder: "Décrivez le problème",
  successMessage: "Retour envoyé",
  closeButton: "Fermer",
  retryButton: "Réessayer",
  errorMessage: "Une erreur est survenue",
  deleteConfirm: "Supprimer ce retour ?",
  deleteButton: "Supprimer",
  editButton: "Modifier",
  saveButton: "Enregistrer",
  showResolved: "Afficher les résolus",
  hideResolved: "Masquer les résolus",
  feedbackListTitle: "Retours",
  emptyList: "Aucun retour sur cette page",
  startFeedback: "Commencer un retour",
  exitFeedbackMode: "Quitter le mode retour",
  showFeedbackList: "Afficher la liste",
  hideFeedbackList: "Masquer la liste",
  showMarkers: "Afficher les repères",
  hideMarkers: "Masquer les repères",
  annotationHint: "Cliquez sur un élément, ou glissez pour choisir une zone.",
  brandingLink: "Propulsé par FasterFixes",
  visitorName: "Votre nom",
  visibleToEveryone: "Visible par l’équipe et par les visiteurs du site.",
  visibleToTeam: "Visible par l’équipe uniquement.",
  openFeedbackRefused: "Envoi impossible pour le moment. Réessayez plus tard.",
  narratedStart: "Enregistrer avec votre voix",
  narratedConsent: "La page affichée et votre voix sont enregistrées.",
  narratedStartButton: "Démarrer l'enregistrement",
  narratedMicrophonePromptTitle: "Autorisez le micro",
  narratedMicrophonePrompt: "Votre navigateur vous le demande.",
  narratedStatus: "Enregistrement de la page et de votre voix",
  narratedStop: "Arrêter l'enregistrement",
  narratedDiscard: "Abandonner l'enregistrement",
  narratedDiscardConfirm: "Abandonner ?",
  narratedResumed: "Enregistrement repris.",
  narratedMicrophonePaused: "Micro en pause.",
  narratedReadyTitle: "Enregistrement prêt",
  narratedStoppedTitle: "Enregistrement arrêté",
  narratedUnsentTitle: "Un enregistrement n'a pas été envoyé",
  narratedStoppedAtLimit: "Arrêté à la limite.",
  narratedStoppedOnPageLoad: "Arrêté au changement de page.",
  narratedNotePlaceholder: "Ajoutez une note (facultatif)",
  narratedSendButton: "Transmettre",
  narratedSendCapturedButton: "Transmettre ce qui a été capté",
  narratedDiscardButton: "Abandonner",
  narratedRecordAgain: "Recommencer",
  narratedKeepPageOpen: "Gardez cette page ouverte.",
  narratedSent: "Enregistrement transmis.",
  narratedSendFailedTitle: "L'enregistrement n'a pas pu partir",
  narratedKeptLocally: "Il est gardé sur cet appareil 24 heures.",
  narratedPlanRefused: "Ce site ne reçoit plus d'enregistrements.",
  narratedMicrophoneRefusedTitle: "Le micro est coupé",
  narratedMicrophoneRefused: "Un enregistrement a besoin de votre voix.",
  narratedUnavailableTitle: "Enregistrement indisponible ici",
  narratedUnavailable: "Ce site n'autorise pas le micro.",
  narratedCommentInstead: "Commenter un élément",
  attachFiles: "Joindre des fichiers",
  attachmentUploading: "Envoi du fichier…",
  attachmentLimitReached: "Vous pouvez joindre jusqu'à 5 fichiers.",
  attachmentResizing: "Redimensionnement…",
  conversationTitle: "Votre retour",
  statusNew: "Nouveau",
  statusInProgress: "En cours",
  statusResolved: "Résolu",
  statusArchived: "Archivé",
  repliesTitle: "Réponses",
  noReplies: "Pas encore de réponse.",
  repliesLoading: "Chargement des réponses…",
  repliesFailed: "Les réponses n'ont pas pu être chargées.",
  replyPlaceholder: "Écrire une réponse",
  sendReply: "Envoyer la réponse",
  replyFailed: "Votre réponse n'est pas partie. Réessayez.",
  downloadAttachment: "Télécharger",
  feedbackUnavailable: "Ce retour n'est plus disponible.",
};

/**
 * Each function label is overridden by one that prefixes its argument, so a
 * test can tell the value it was given from the words around it.
 */
export const FUNCTION_LABEL_PREFIXES: Record<FunctionLabelKey, string> = {
  pinAriaLabel: "Retour : ",
  recordingIncluded: "Inclut les dernières secondes : ",
  narratedLimits: "Jusqu'à, en minutes : ",
  narratedTimeLeft: "Restant : ",
  narratedDuration: "Durée : ",
  narratedFallbackTitle: "Enregistrement vocal, ",
  narratedSending: "Envoi : ",
  removeAttachment: "Retirer : ",
  attachmentTypeRefused: "Type refusé : ",
  attachmentTooLarge: "Trop lourd : ",
  attachmentFailed: "Non ajouté : ",
  attachmentResized: "Redimensionné : ",
  attachmentGifTooLarge: "GIF trop lourd : ",
  attachmentResizeFailed: "Non redimensionné : ",
  replyTime: "Écrit : ",
  openAttachmentImage: "Ouvrir : ",
};
const prefix = FUNCTION_LABEL_PREFIXES;

/**
 * Sets `window.__ffE2eOptions` to `{ labels }` with every override above, before
 * any script of the page runs: each Embed merges it into its own options.
 */
export function seedLabelOverrides(page: Page) {
  return page.addInitScript(
    ([text, prefixes]) => {
      const labels: Record<string, unknown> = { ...text };
      for (const [key, start] of Object.entries(prefixes)) {
        labels[key] = (value: unknown) => `${start}${String(value)}`;
      }
      Object.assign(window, { __ffE2eOptions: { labels } });
    },
    [LABEL_OVERRIDES, FUNCTION_LABEL_PREFIXES] as const,
  );
}

const {
  pinAriaLabel,
  recordingIncluded,
  narratedLimits,
  narratedTimeLeft,
  narratedFallbackTitle,
  narratedSending,
} = DEFAULT_LABELS;
// The fixed words of a function label, around a sample argument.
const around = (rendered: string, sample: string) =>
  rendered
    .split(sample)
    .map((part) => part.trim())
    // A lone `%` or `s` would match any number on screen.
    .filter((part) => part.length > 2);
const DEFAULT_STRINGS = [
  ...(Object.keys(LABEL_OVERRIDES) as (keyof TextLabels)[]).map(
    (key) => DEFAULT_LABELS[key],
  ),
  pinAriaLabel("").trim(),
  // The words every default Recording line starts with, whatever its duration.
  recordingIncluded(2).split("2")[0]?.trim() ?? "",
  ...around(narratedLimits(7), "7"),
  ...around(narratedTimeLeft(7), "7"),
  ...around(narratedFallbackTitle("7"), "7"),
  ...around(narratedSending(7), "7"),
];
// `narratedDuration`'s default, `42 s` or `1 min 42 s`, has no fixed words.
const DEFAULT_DURATION = /\b\d+ (s|min)\b/;

// Everything a Reviewer can read or hear: the text of every node, hidden panes
// included, the attributes that name or describe a control, and the
// accessibility tree as a screen reader gets it.
async function widgetStrings(page: Page) {
  const rendered = await page.evaluate((selector) => {
    const root = document.querySelector(selector)?.shadowRoot;
    if (!root) return [];
    const strings = [root.textContent ?? ""];
    for (const element of root.querySelectorAll("*")) {
      for (const name of ["aria-label", "placeholder", "title", "alt"]) {
        const value = element.getAttribute(name);
        if (value) strings.push(value);
      }
    }
    return strings;
  }, HOST);
  const accessible = await page.locator(HOST).ariaSnapshot();
  return [...rendered, accessible].join("\n");
}

export async function expectNoDefaultLabel(page: Page) {
  const strings = await widgetStrings(page);
  for (const label of DEFAULT_STRINGS) {
    expect(strings, `default label "${label}" is rendered`).not.toContain(
      label,
    );
  }
  expect(strings, "default duration is rendered").not.toMatch(DEFAULT_DURATION);
}

/**
 * Walks every Widget surface of a page whose Widget was initialised with the
 * options `seedLabelOverrides` sets, and fails on any default label.
 */
export async function expectLabelsEverywhere(page: Page) {
  const start = page.getByRole("button", {
    name: LABEL_OVERRIDES.startFeedback,
  });
  await expect(start).toBeVisible();
  await expectNoDefaultLabel(page);

  await start.click();
  await expect(
    page.getByRole("button", { name: LABEL_OVERRIDES.exitFeedbackMode }),
  ).toBeVisible();
  await page.locator("h1").hover();
  await expect(page.locator('[part="hint"]')).toHaveText(
    LABEL_OVERRIDES.annotationHint,
  );
  await expectNoDefaultLabel(page);

  await page.locator("h1").click();
  const textarea = page.getByPlaceholder(LABEL_OVERRIDES.textareaPlaceholder);
  await expect(textarea).toBeFocused();
  await expectNoDefaultLabel(page);

  await textarea.fill("Titre mal aligné");
  await page
    .getByRole("button", { name: LABEL_OVERRIDES.submitButton })
    .click();
  const pin = page.getByRole("button", {
    name: `${prefix.pinAriaLabel}Titre mal aligné`,
  });
  await expect(pin).toBeVisible();
  await expectNoDefaultLabel(page);

  // A submit ends feedback mode once the popover has faded out.
  await start.click();
  await page.getByRole("button", { name: LABEL_OVERRIDES.hideMarkers }).click();
  await expect(
    page.getByRole("button", { name: LABEL_OVERRIDES.showMarkers }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);
  await page.getByRole("button", { name: LABEL_OVERRIDES.showMarkers }).click();

  await page
    .getByRole("button", { name: LABEL_OVERRIDES.showFeedbackList })
    .click();
  await expect(
    page.getByRole("region", { name: LABEL_OVERRIDES.feedbackListTitle }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: LABEL_OVERRIDES.brandingLink }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: LABEL_OVERRIDES.showResolved })
    .click();
  await expect(
    page.getByRole("button", { name: LABEL_OVERRIDES.hideResolved }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);
  await page
    .getByRole("button", { name: LABEL_OVERRIDES.hideFeedbackList })
    .click();

  await pin.click();
  await expect(
    page.getByRole("button", { name: LABEL_OVERRIDES.editButton }),
  ).toBeVisible();
  await expectNoDefaultLabel(page);

  await page
    .getByRole("button", { name: LABEL_OVERRIDES.deleteButton })
    .click();
  await expect(page.getByText(LABEL_OVERRIDES.deleteConfirm)).toBeVisible();
  await expectNoDefaultLabel(page);
}
