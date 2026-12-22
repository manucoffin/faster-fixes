import { z } from "zod";

export const ORGANIZATION_ROLES = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
} as const;

// A Member's Role, as stored on it. The DB column is a free-form String, so
// this Zod enum is the only runtime validator.
export const MemberRoleEnum = z.enum(["owner", "admin", "member"]);

export function getRoleLabel(role: string): string {
  // Widened so an unknown role reads as `undefined` instead of being cast into a key.
  const labels: Record<string, string> = ORGANIZATION_ROLES;
  return labels[role] ?? role;
}

export function canManageMembers(role: string): boolean {
  return role === "owner" || role === "admin";
}

// Mirrors `authorizeBillingReference`, which refuses the billing portal to anyone else.
export function canManageBilling(role: string): boolean {
  return role === "owner";
}
