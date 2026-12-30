import { defineConfig } from "vite";

// Relative base so the built site works on GitHub Pages project URLs
// (https://<user>.github.io/afford-skincare-site/) and on any sub-path.
export default defineConfig({
  base: "./",
});
