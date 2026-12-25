<script lang="ts">
  import {
    NEXT_PUBLIC_FF_API_KEY,
    NEXT_PUBLIC_FF_API_ORIGIN,
  } from "$app/env/public";
  import { initFasterFixes } from "@fasterfixes/svelte";
  import ControlBar from "#lib/ControlBar.svelte";

  let { children } = $props();

  // Read at each submission, so a theme switched after init is the one reported.
  // The end-to-end suite flips the `dark` class to prove the value is fresh.
  function readCustomMetadata() {
    return {
      app: "svelte",
      colorScheme: document.documentElement.classList.contains("dark")
        ? "dark"
        : "light",
    };
  }

  initFasterFixes({
    projectId: NEXT_PUBLIC_FF_API_KEY,
    apiOrigin: NEXT_PUBLIC_FF_API_ORIGIN,
    customMetadata: readCustomMetadata,
  });
</script>

<nav>
  <a href="/">Home</a>
  <a href="/second">Second page</a>
</nav>
<ControlBar />
<main>
  {@render children()}
</main>
