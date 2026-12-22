import { expect, test } from "@playwright/test";

test.describe("docs", () => {
  test("a moved page redirects permanently to its new location", async ({
    request,
  }) => {
    const response = await request.get("/docs/widget/react", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe("/docs/widget/install/react");
  });

  test("the useFeedback hook page redirects permanently to Control the Widget", async ({
    request,
  }) => {
    const response = await request.get("/docs/widget/use-feedback-hook", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe(
      "/docs/widget/control-the-widget",
    );
  });

  test("the Other frameworks page redirects permanently into the Install folder", async ({
    request,
  }) => {
    const response = await request.get("/docs/widget/other-frameworks", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe(
      "/docs/widget/install/other-frameworks",
    );
  });

  test("the Agent API page redirects permanently to the REST API page", async ({
    request,
  }) => {
    const response = await request.get("/docs/api-reference/agent-api", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe("/docs/api-reference/rest-api");
  });

  test("the Agent Tokens page redirects permanently to the API Tokens page", async ({
    request,
  }) => {
    const response = await request.get("/docs/concepts/agent-tokens", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe("/docs/concepts/api-tokens");
  });

  test("the Feedback API page redirects permanently to the Widget API page", async ({
    request,
  }) => {
    const response = await request.get("/docs/api-reference/feedback-api", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(308);
    expect(response.headers()["location"]).toBe(
      "/docs/api-reference/widget-api",
    );
  });

  test("the REST API v1 page loads with its title and its deprecation notice", async ({
    page,
  }) => {
    await page.goto("/docs/api-reference/rest-api");

    await expect(
      page.getByRole("heading", { level: 1, name: "REST API v1 (legacy)" }),
    ).toBeVisible();
    await expect(
      page.getByRole("article").getByText("REST API v1 is deprecated"),
    ).toBeVisible();
  });

  test("the widget overview links to every install page", async ({ page }) => {
    await page.goto("/docs/widget/overview");

    // The sidebar links to the same pages, so target the cards in the page body.
    // Hrefs rather than clicks: on the CI dev server, a click can land before
    // hydration and never navigate.
    const cards = page.getByRole("article");
    for (const [name, href] of [
      [/^React/, "/docs/widget/install/react"],
      [/^Vue/, "/docs/widget/install/vue"],
      [/^Angular/, "/docs/widget/install/angular"],
      [/^Svelte/, "/docs/widget/install/svelte"],
      [/^Script embed/, "/docs/widget/install/script-embed"],
      [/^Other frameworks/, "/docs/widget/install/other-frameworks"],
    ] as const) {
      // `first`: the footer's next-page link also starts with "React".
      await expect(cards.getByRole("link", { name }).first()).toHaveAttribute(
        "href",
        href,
      );
    }
  });

  test("the widget overview links to the Vue install page", async ({
    page,
  }) => {
    await page.goto("/docs/widget/overview");

    await expect(
      page.getByRole("article").getByRole("link", { name: /^Vue/ }),
    ).toHaveAttribute("href", "/docs/widget/install/vue");

    await page.goto("/docs/widget/install/vue");
    await expect(
      page.getByRole("heading", { level: 1, name: "Vue" }),
    ).toBeVisible();
  });

  test("the overview and the quickstart link to the Angular install page", async ({
    page,
  }) => {
    await page.goto("/docs/widget/overview");

    await expect(
      page.getByRole("article").getByRole("link", { name: /^Angular/ }),
    ).toHaveAttribute("href", "/docs/widget/install/angular");

    await page.goto("/docs/getting-started/quickstart");
    await expect(
      page.getByRole("article").getByRole("link", { name: /^Angular/ }),
    ).toHaveAttribute("href", "/docs/widget/install/angular");

    await page.goto("/docs/widget/install/angular");
    await expect(
      page.getByRole("heading", { level: 1, name: "Angular" }),
    ).toBeVisible();
  });

  test("the overview and the quickstart link to the Svelte install page", async ({
    page,
  }) => {
    await page.goto("/docs/widget/overview");

    await expect(
      page.getByRole("article").getByRole("link", { name: /^Svelte/ }),
    ).toHaveAttribute("href", "/docs/widget/install/svelte");

    await page.goto("/docs/getting-started/quickstart");
    await expect(
      page.getByRole("article").getByRole("link", { name: /^Svelte/ }),
    ).toHaveAttribute("href", "/docs/widget/install/svelte");

    await page.goto("/docs/widget/install/svelte");
    await expect(
      page.getByRole("heading", { level: 1, name: "Svelte" }),
    ).toBeVisible();
  });

  test("the Webhooks Overview loads and its sidebar lists the Webhooks pages in order", async ({
    page,
  }) => {
    await page.goto("/docs/webhooks/overview");

    await expect(
      page.getByRole("heading", { level: 1, name: "Overview" }),
    ).toBeVisible();
    await expect(
      page.locator('#nd-sidebar a[href^="/docs/webhooks/"]'),
    ).toHaveText([
      "Overview",
      "Events",
      "Payload version 1",
      "Verify signatures",
      "Manage endpoints through the API",
      "Zapier, Make and n8n",
      "Troubleshooting",
    ]);
  });

  test("the header switches between the Documentation and the API reference, each with its own sidebar", async ({
    page,
  }) => {
    const header = page.getByRole("navigation", {
      name: "Documentation sections",
    });
    const sidebar = page.locator("#nd-sidebar");
    const apiLinks = sidebar.locator('a[href^="/docs/api-reference/"]');

    await page.goto("/docs");
    await expect(header.getByRole("link")).toHaveText([
      "Documentation",
      "API reference",
    ]);
    await expect(
      header.getByRole("link", { name: "Documentation" }),
    ).toHaveAttribute("aria-current", "true");
    await expect(sidebar.getByRole("button", { name: "Widget" })).toBeVisible();
    await expect(apiLinks).toHaveCount(0);

    await page.goto("/docs/api-reference/overview");
    await expect(
      header.getByRole("link", { name: "API reference" }),
    ).toHaveAttribute("aria-current", "true");
    await expect(
      sidebar.getByRole("button", { name: "API", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      sidebar.getByRole("button", { name: "Endpoints", exact: true }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(sidebar.locator('a[href^="/docs/widget/"]')).toHaveCount(0);
  });

  test("the header holds the search and the GitHub link, and the sidebar no search", async ({
    page,
  }) => {
    await page.goto("/docs");

    const header = page.getByRole("banner");
    await expect(
      header.getByRole("link", { name: "GitHub repository" }),
    ).toHaveAttribute("href", "https://github.com/manucoffin/faster-fixes");
    await expect(
      page.locator("#nd-sidebar").getByRole("button", { name: "Search" }),
    ).toHaveCount(0);

    await header.getByRole("button", { name: "Search" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("the API reference root redirects to its overview", async ({
    request,
  }) => {
    const response = await request.get("/docs/api-reference", {
      maxRedirects: 0,
    });

    expect(response.status()).toBe(307);
    expect(response.headers()["location"]).toBe("/docs/api-reference/overview");
  });

  test("an endpoint page opens its own group in the sidebar", async ({
    page,
  }) => {
    await page.goto("/docs/api-reference/v2/feedback/list-feedbacks");

    const sidebar = page.locator("#nd-sidebar");
    await expect(
      sidebar.getByRole("button", { name: "Feedback" }),
    ).toHaveAttribute("aria-expanded", "true");
    await expect(
      sidebar.getByRole("button", { name: "Label" }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  test("the sidebar scrolls to its last page without scrolling the document", async ({
    page,
  }) => {
    // Inside the launch banner's window, which once pushed the sidebar's
    // bottom below the fold.
    await page.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));
    await page.goto("/docs");

    const lastLink = page.locator("#nd-sidebar a").last();
    // Retried: on hydration, Fumadocs scrolls the sidebar back to the active page.
    await expect(async () => {
      await page
        .locator("#nd-sidebar [data-radix-scroll-area-viewport]")
        .evaluate((viewport) => {
          viewport.scrollTop = viewport.scrollHeight;
        });
      await expect(lastLink).toBeInViewport({ ratio: 1, timeout: 500 });
    }).toPass({ timeout: 10_000 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("the Comment object page loads", async ({ page }) => {
    await page.goto("/docs/api-reference/v2/comments");

    await expect(
      page.getByRole("heading", { level: 1, name: "The Comment object" }),
    ).toBeVisible();
  });

  test("the Conversation concept page loads", async ({ page }) => {
    await page.goto("/docs/concepts/conversation");

    await expect(
      page.getByRole("heading", { level: 1, name: "Conversation" }),
    ).toBeVisible();
  });
});
