# AGENTS.md

## Project Overview

`safe-router` is a TypeScript package that generates type-safe route helpers from file-based routing conventions. It runs as a TypeScript language service plugin or through the CLI/programmatic generator, and writes a generated `routes.generated.ts` file that exposes:

- a `routes` object for URL construction with autocomplete and type safety;
- a `RouteParams` type keyed by generated route names;
- typed search-parameter support through `CreateSearchParams` from `safe-router/helpers`.

The current code supports multiple router adapters: Next.js App Router, Next.js Pages Router, Astro, Remix, and React Router.

## Repository Layout

- `src/generate.ts` implements generation and watch mode for the CLI and programmatic API.
- `src/service/index.ts` is the TypeScript language service plugin entry point. It reads plugin config, resolves the router adapter, watches the routes directory, and calls generation.
- `src/service/generate.ts` coordinates TypeScript program access, readiness retries, compilation, and writing the generated file.
- `src/service/compile.ts` builds the generated file by combining route object output and route param types.
- `src/service/routers/*.ts` contains framework-specific route tree builders and route directory defaults.
- `src/service/buildSearchParamsMap.ts` scans source files for `CreateSearchParams` usage and extracts supported search param types.
- `src/helpers/` contains runtime/helper exports consumed by generated route files.
- `src/tests/` contains Jest tests for route tree building, compilation, URL generation, search params, and related helpers.
- `examples/nextjs/` is a sample Next.js app and should be treated as an example consumer, not the package implementation.

## Commands

Use npm for this repository.

```bash
npm test
npm run build
npm run lint
npm run coverage
```

Notes:

- `npm test` runs Jest through `ts-jest`.
- `npm run coverage` generates Jest's LCOV, JSON, and Clover reports in `coverage/`. The `Coverage` workflow uploads them to Codecov on pushes to `main` or `beta` and on pull requests targeting either branch.
- `npm run build` runs `tsc` and emits CommonJS output to `dist/`.
- `npm run lint` runs the version of Biome pinned in `package.json`. Keep `biome.json` compatible with that version and CodeRabbit. Use `npm run lint -- package.json` to check the manifest directly.
- The example app has its own `package.json` under `examples/nextjs/`.

## Coding Conventions

- Keep TypeScript strict and CommonJS-compatible; the published entry point is `dist/service/index.js`.
- Keep each `Program` and its compiler API paired. The TypeScript 5/6 editor plugin receives the compiler from `tsserver`. The CLI and programmatic generator use the installed compiler API or fall back to bundled `@typescript/typescript6` for TS 7.0 projects. The README recommends the CLI watcher across supported versions. Projects using the watcher should keep the plugin entry out of the editor's `tsconfig.json` to avoid two generators.
- Match Biome formatting: tabs for indentation, single quotes, and no required semicolons.
- Prefer small pure helpers in `src/service/` and cover behavior with focused Jest tests.
- Preserve existing router adapter boundaries. Framework-specific file-system rules belong in `src/service/routers/`.
- Do not edit generated route files by hand. Change the compiler/build-tree logic and update tests instead.
- Keep generated output stable unless the behavior change is intentional and covered by tests.
- Path helpers receive raw values: encode each dynamic/catch-all item with `encodeURIComponent`, preserving structural separators and query behavior. Serialize static URL literals and route type keys rather than placing names between raw quotes.
- The project uses ambient types in `src/types.d.ts` for internal tree/path/search-param shapes.

## Route Generation Model

The generation flow is:

1. The editor plugin reads its config from `tsconfig.json`. The CLI and programmatic API also accept explicit options.
2. The generator selects a router adapter from `src/service/routers/`.
3. The adapter builds a route `Tree` from file-system routes.
4. `buildSearchParamsMap` inspects TypeScript source files for `CreateSearchParams`.
5. `compileRoutes` emits the fluent `routes` object.
6. `compileParams` emits the route params type map.

When changing route semantics, update the relevant adapter and add or adjust tests for the expected tree, compiled routes, params, and URL output.

## Testing Guidance

- Add tests under `src/tests/` for new compiler behavior or route parsing rules.
- Use existing mocks in `src/mocks/` where possible.
- For router-specific behavior, prefer small fixture-like trees or mocked file systems over broad integration tests.
- Run at least `npm test` after behavior changes. Run `npm run build` when changing exported types, generated output, or TypeScript plugin code.
- For CLI generation changes, cover generated TypeScript compilation and runtime URLs in `src/tests/generate.test.ts`. Use benign URL values and ordinary route names in regressions.
- For automatic generation changes, run `npm run test:e2e:vscode` with Node 24.5+ (use `xvfb-run -a` on headless Linux). The test opens an isolated TypeScript 7 project using the README task. Keep the `folderOpen` trigger under test by letting VS Code start it. Set `VSCODE_EXECUTABLE_PATH` to a local VS Code executable to skip the download.
- For compiler dependency or packaging changes, install the `npm pack` tarball into a TypeScript 7 project and check `safe-router generate`, `safe-router generate --watch`, and `tsc --noEmit`. Confirm the project's `tsc --version` still reports its own compiler.

## Dependency And Release Notes

- Keep `package-lock.json` in sync when changing dependencies.
- Use `npm version patch --no-git-tag-version` for a patch release. Merging the bump into `main` triggers the `Publish to npm` workflow. Verify the published version in the npm registry after the workflow succeeds.
- Public package exports are defined in `package.json`; avoid adding new public paths without a deliberate API decision.
- The package publishes compiled CLI, generator, service, and helper files under `dist/`; helper changes may affect consumers directly.
