import { useActiveOrganization } from "@/lib/auth";
import { useTRPC } from "@/lib/trpc/trpc-client";
import { useQuery } from "@tanstack/react-query";
import { parseAsString, useQueryStates } from "nuqs";
import * as React from "react";
import {
  type BoardFilters,
  NO_BOARD_FILTERS,
  parseBoardFilters,
  resolveBoardFilters,
  serializeBoardFilters,
} from "../../_helpers/board-filters";
import { useOrgMembers } from "../feedback-panel/use-org-members";

const boardFilterParsers = {
  awaitingReply: parseAsString,
  assignee: parseAsString,
  due: parseAsString,
  priority: parseAsString,
  label: parseAsString,
};

/**
 * The board's triage filters, read from the address and resolved against the
 * Organization's Members and Labels, with what the popover and the chips need
 * to name them.
 */
export function useBoardFilters() {
  const trpc = useTRPC();
  const { data: activeOrg } = useActiveOrganization();
  const organizationId = activeOrg?.id ?? "";
  const { members, currentMemberId, areMembersLoaded } = useOrgMembers();

  const labelsQuery = useQuery(
    trpc.authenticated.organization.label.list.queryOptions(
      { organizationId },
      { enabled: !!organizationId },
    ),
  );
  const labels = labelsQuery.data;

  const [params, setParams] = useQueryStates(boardFilterParsers);

  const filters = React.useMemo(
    () =>
      resolveBoardFilters(parseBoardFilters(params), {
        currentMemberId,
        memberIds: areMembersLoaded ? members.map((m) => m.id) : null,
        labelIds: labels ? labels.map((label) => label.id) : null,
      }),
    [params, currentMemberId, areMembersLoaded, members, labels],
  );

  const setFilters = React.useCallback(
    (next: BoardFilters) => void setParams(serializeBoardFilters(next)),
    [setParams],
  );
  const clearFilters = React.useCallback(
    () => setFilters(NO_BOARD_FILTERS),
    [setFilters],
  );

  return {
    filters,
    setFilters,
    clearFilters,
    members,
    currentMemberId,
    labels,
    labelsQuery,
  };
}

export type BoardFiltersState = ReturnType<typeof useBoardFilters>;
