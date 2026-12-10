import crypto from "crypto";

/** A new Reviewer token: `raw` goes to the Reviewer once, `hash` is stored. */
export function generateReviewerToken() {
  const raw = crypto.randomBytes(24).toString("hex");
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  return { raw, hash };
}
