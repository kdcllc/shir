// Package boundaries (design/adr/0001-architecture.md). Workspace imports resolve through the
// pnpm symlinks to packages/*/src; an import of a workspace package that is not a declared
// dependency stays unresolved, so the bare package names are matched too.
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "core-not-to-render-or-apps",
      severity: "error",
      comment: "chord-core is the innermost layer.",
      from: { path: "^packages/chord-core/src" },
      to: {
        path: "^packages/chord-render|^apps/|^(chord-render|desktop|site)(/|$)",
      },
    },
    {
      name: "render-not-to-apps",
      severity: "error",
      comment: "The renderer is shared by the apps and never imports them.",
      from: { path: "^packages/chord-render/src" },
      to: { path: "^apps/|^(desktop|site)(/|$)" },
    },
    {
      name: "packages-not-to-e2e",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^e2e(/|$)" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: {
      path: "(^|/)(node_modules|dist|target|_memory|\\.agents|\\.claude|coverage|playwright-report|test-results)(/|$)",
    },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
  },
};
