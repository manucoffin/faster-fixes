import { describe, expect, it } from "vitest";

import { resolveApiTokenCoverage } from "./resolve-api-token-coverage";

const organizationProjects = [
  { id: "project_1", publicId: "proj_public_1" },
  { id: "project_2", publicId: "proj_public_2" },
];

describe("resolveApiTokenCoverage", () => {
  it("reaches every Project of the Organization when the token covers all", () => {
    expect(
      resolveApiTokenCoverage({
        coversAllProjects: true,
        chosenProjectIds: [],
        organizationProjects,
      }),
    ).toEqual(organizationProjects);
  });

  it("reaches only the Projects of a chosen list", () => {
    expect(
      resolveApiTokenCoverage({
        coversAllProjects: false,
        chosenProjectIds: ["project_2"],
        organizationProjects,
      }),
    ).toEqual([{ id: "project_2", publicId: "proj_public_2" }]);
  });

  it("reaches nothing with an empty chosen list, never every Project", () => {
    expect(
      resolveApiTokenCoverage({
        coversAllProjects: false,
        chosenProjectIds: [],
        organizationProjects,
      }),
    ).toEqual([]);
  });

  it("ignores a chosen Project that is not the Organization's", () => {
    expect(
      resolveApiTokenCoverage({
        coversAllProjects: false,
        chosenProjectIds: ["someone-elses"],
        organizationProjects,
      }),
    ).toEqual([]);
  });
});
