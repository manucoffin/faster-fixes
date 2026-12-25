import { defineEnvVars } from "@sveltejs/kit/env";

// Named like the web app's variables, so Playwright configures both servers alike.
export const variables = defineEnvVars({
  NEXT_PUBLIC_FF_API_KEY: {
    public: true,
    description: "The Project ID the Widget submits Feedback to.",
    schema: (value) => {
      if (value === undefined || value === "") {
        throw new Error(
          "Set NEXT_PUBLIC_FF_API_KEY to a Project ID, in examples/svelte/.env.local or the environment.",
        );
      }
      return value;
    },
  },
  NEXT_PUBLIC_FF_API_ORIGIN: {
    public: true,
    description: "The Faster Fixes origin, when it is not the hosted one.",
    schema: (value) => (value === "" ? undefined : value),
  },
});
