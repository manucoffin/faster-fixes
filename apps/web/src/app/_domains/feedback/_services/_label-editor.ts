import { NotFoundError } from "@/server/errors/domain-errors";
import type { prisma } from "@workspace/db";

import { LabelsCoverageRequiredError } from "../_helpers/label-refusal";
import { readMembership } from "./_comment-writer";

/**
 * Who changes the Organization's one list of Labels: a Member of it, or an
 * API token of it, which must cover every Project since every Project shares
 * the list.
 */
export type LabelEditor =
  | { userId: string }
  | {
      apiToken: {
        organizationId: string;
        /** `false` when the token is restricted to a chosen list of Projects. */
        coversEveryProject: boolean;
      };
    };

function refuseRestrictedToken(editor: LabelEditor) {
  if ("apiToken" in editor && !editor.apiToken.coversEveryProject) {
    throw new LabelsCoverageRequiredError();
  }
}

/**
 * Checks the editor may change the Labels of `organizationId` and returns the
 * Role of a Member, `null` for a token. A token of another Organization reads
 * the Label as missing.
 */
export async function authorizeLabelEditor(
  db: typeof prisma,
  organizationId: string,
  editor: LabelEditor,
) {
  if ("userId" in editor) {
    const { role } = await readMembership(db, organizationId, editor.userId);
    return { role };
  }
  refuseRestrictedToken(editor);
  if (editor.apiToken.organizationId !== organizationId) {
    throw new NotFoundError("Label not found.");
  }
  return { role: null };
}

/**
 * The Organization of the Label the editor asks for. A restricted token is
 * refused before the Label is read, so it learns nothing of it.
 */
export async function findEditableLabel(
  db: typeof prisma,
  labelId: string,
  editor: LabelEditor,
) {
  refuseRestrictedToken(editor);
  const label = await db.label.findUnique({
    where: { id: labelId },
    select: { organizationId: true },
  });
  if (!label) {
    throw new NotFoundError("Label not found.");
  }
  const { role } = await authorizeLabelEditor(db, label.organizationId, editor);
  return { organizationId: label.organizationId, role };
}
