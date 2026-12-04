import { describe, expect, it } from "vitest";
import { getWebhookEndpointCoverage } from "./get-webhook-endpoint-coverage";

const project = { id: "project_1", name: "Storefront" };

describe("getWebhookEndpointCoverage", () => {
  it("covers every Project when the flag is set, whatever the list holds", () => {
    expect(
      getWebhookEndpointCoverage({ coversAllProjects: true, projects: [] }),
    ).toEqual({ kind: "all" });
  });

  it("covers the chosen list", () => {
    expect(
      getWebhookEndpointCoverage({
        coversAllProjects: false,
        projects: [project],
      }),
    ).toEqual({ kind: "projects", projects: [project] });
  });

  it("covers nothing when the chosen list became empty, never every Project", () => {
    expect(
      getWebhookEndpointCoverage({ coversAllProjects: false, projects: [] }),
    ).toEqual({ kind: "none" });
  });
});
