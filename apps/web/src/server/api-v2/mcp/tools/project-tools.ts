import { z } from "zod";

import {
  createProjectRoute,
  postProject,
  ProjectDomainInput,
} from "../../routes/create-project-route";
import { serializeProject } from "../../routes/project-schema";
import {
  patchProject,
  updateProjectRoute,
} from "../../routes/update-project-route";
import { defineMcpTool } from "../define-mcp-tool";

/** The settings both tools write, each left unchanged when absent. */
const projectSettingsInput = {
  widget_enabled: z
    .boolean()
    .optional()
    .describe(
      "Whether the Widget collects Feedback on the site. `false` stops it, for instance at the end of a review.",
    ),
  shared_review: z
    .boolean()
    .optional()
    .describe(
      "Whether a Reviewer sees the Feedback of the Project's other Reviewers in the Widget.",
    ),
  notify_reviewer_on_reply: z
    .boolean()
    .optional()
    .describe("Whether a Reply of the team emails the Feedback's Reviewer."),
  notify_reviewer_on_resolved: z
    .boolean()
    .optional()
    .describe("Whether a Feedback becoming resolved emails its Reviewer."),
};

const nameInput = z
  .string()
  .trim()
  .min(1)
  .describe("The name the dashboard and the emails show. Not blank.");

const domainInput = ProjectDomainInput.describe(
  "The site the Widget is installed on, as a URL or a hostname. Stored lower case, without scheme, `www.`, port or path.",
);

const extraOriginsInput = z
  .array(z.string())
  .describe(
    "Other hosts of the same website the Widget answers on, such as a staging site or the previews of a pull request, each as a URL or a hostname. An entry may hold one `*`, standing for one or more characters other than a dot: `mysite-*.vercel.app` covers every preview of a site. `*.vercel.app` is refused, as the label directly under the public suffix keeps a literal part. An entry the domain or its subdomains already cover is refused. At most 3, stored normalised.",
  );

function projectResult(project: Parameters<typeof serializeProject>[0]) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(serializeProject(project)),
      },
    ],
  };
}

export const createProjectTool = defineMcpTool({
  name: "create_project",
  description: [
    "Creates a Project for a client site in the Organization. Only `name` and `domain` are required; each setting left out takes the dashboard's default.",
    "Set `extra_origins` for the staging or preview hosts where the Widget must answer as well.",
    "Open origins, where anyone can give Feedback without a link, are not set here: a Member opens them in the dashboard's Project settings.",
    "Answers the whole Project as JSON, with its `id`, which the other tools take, and its `public_id`, which the Widget's Embed is configured with.",
  ].join(" "),
  operation: createProjectRoute,
  hints: {},
  // REST refuses a token restricted to some Projects, so it never sees the tool.
  alsoRequires: (caller) => caller.coveredProjectIds === null,
  input: z
    .object({
      name: nameInput,
      domain: domainInput,
      extra_origins: extraOriginsInput
        .optional()
        .describe(`${extraOriginsInput.description} Empty when left out.`),
      ...projectSettingsInput,
    })
    .strict(),
  call: async (args, { caller }) =>
    projectResult(await postProject(args, caller)),
});

export const updateProjectTool = defineMcpTool({
  name: "update_project",
  description: [
    "Changes a Project's name, domain, Extra origins or settings. Only the arguments sent change; the others are left as they are.",
    "A new domain keeps the Project's Feedback and Reviewers, and no Reviewer link stops working.",
    "`open_origins` cannot be changed here: a Member opens or closes them in the dashboard's Project settings.",
    "Answers the whole Project as JSON.",
  ].join(" "),
  operation: updateProjectRoute,
  hints: {},
  input: z
    .object({
      project_id: z
        .string()
        .min(1)
        .describe("The Project `id`, from `list_projects`."),
      name: nameInput.optional(),
      domain: domainInput.optional(),
      extra_origins: extraOriginsInput
        .optional()
        .describe(
          `${extraOriginsInput.description} Replaces the list whole, and \`[]\` empties it. A new domain that covers a stored entry is refused on that entry unless the corrected list comes with it.`,
        ),
      ...projectSettingsInput,
    })
    .strict(),
  call: async ({ project_id, ...update }, { caller }) =>
    projectResult(await patchProject(project_id, update, caller)),
});
