---
name: safe-router
description: Configure and operate safe-router in application repositories. Use when adding safe-router to a file-based routing app, generating routes outside tsserver or an IDE, wiring CLI/CI/agent workflows, debugging route generation, or working with typed route params and CreateSearchParams wrappers.
allowed-tools: Bash, Read, Glob, Grep
argument-hint: [task]
---

# safe-router Skill

Use this skill for application repositories that consume `safe-router`.

`safe-router` generates a typed `routes` object and `RouteParams` map from file-based route directories. Prefer the official CLI for deterministic agent and CI workflows; do not hack the TypeScript language service plugin unless maintaining `safe-router` itself.

## Start with local checks

Inspect the project before changing files:

```bash
pwd
ls
test -f package.json && cat package.json
test -f tsconfig.json && cat tsconfig.json
```

Check whether `safe-router` is installed and which router convention the app uses:

```bash
npm ls safe-router typescript || true
find . -maxdepth 3 -type d \( -path './app' -o -path './src/app' -o -path './pages' -o -path './src/pages' -o -path './app/routes' \) 2>/dev/null
```

Use the repository's package manager. If it is not clear, infer from lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lockb`) before installing or editing scripts.

## Configure safe-router

Install safe-router in a project with TypeScript 5.x, 6.x, or 7.0:

```bash
npm install safe-router
```

Use `safe-router generate --watch` for automatic generation across supported versions. In VS Code, run it through a task with `runOptions.runOn` set to `folderOpen` in a trusted workspace with automatic tasks enabled. The CLI detects `app` or `src/app` for Next.js App Router by default. Use `--router` to select another adapter.

The `tsserver` plugin is an alternative for editors running TypeScript 5 or 6. Add a `safe-router` entry under `compilerOptions.plugins` to enable it. When using a watcher task, keep that entry out of the editor's `tsconfig.json` to avoid two generators. The CLI accepts the same entry in a separate config file selected with `--config`.

```jsonc
{
  "compilerOptions": {
    "plugins": [
      {
        "name": "safe-router",
        "router": "nextjs-app",
        "srcDir": "src",
        "routesDir": "src/app",
        "outputFile": "src/routes.generated.ts"
      }
    ]
  }
}
```

Supported router names:

- `nextjs-app`
- `nextjs-pages`
- `astro`
- `remix`
- `react-router`

With TypeScript 7.0, the CLI and programmatic generator load safe-router's bundled compiler API automatically.

## Generate routes outside the IDE

Use the CLI for agents and CI:

```bash
npx safe-router generate
npx safe-router generate --config tsconfig.json
npx safe-router generate --watch
```

When wiring scripts, generate before commands that need the generated file:

```jsonc
{
  "scripts": {
    "routes:generate": "safe-router generate",
    "dev": "npm run routes:generate && next dev",
    "build": "npm run routes:generate && next build",
    "typecheck": "npm run routes:generate && tsc --noEmit"
  }
}
```

In monorepos, run from the app package or pass the app config:

```bash
safe-router generate --config apps/web/tsconfig.json
```

Pass CLI options when they are needed for the project:

```bash
safe-router generate --router nextjs-app --routes-dir src/app --output-file src/routes.generated.ts
```

## Programmatic generation

Use `safe-router/generate` for custom tooling:

```ts
import { generateRoutes, watchRoutes } from 'safe-router/generate'

generateRoutes({ tsconfigPath: 'tsconfig.json' })

const watcher = watchRoutes({ tsconfigPath: 'tsconfig.json' })
watcher.close()
```

## Search params wrappers

Route files may import `CreateSearchParams` from the generated file, helpers, or a resolvable local wrapper:

```ts
// src/routes.ts
export { routes } from './routes.generated'
export type { CreateSearchParams, RouteParams } from './routes.generated'
```

```tsx
import type { CreateSearchParams } from '@/routes'

type Props = {
  searchParams: CreateSearchParams<{ tab: string; page?: string[] }>
}
```

The generator follows imports, re-exports, and simple type aliases. If search params are missing from generated `get(...)` types, first verify the wrapper resolves through TypeScript `baseUrl`/`paths`, then run `safe-router generate --config <tsconfig>`.

## Validation

After changing config, route files, scripts, or safe-router wiring, run the smallest relevant checks:

```bash
npx safe-router generate --config tsconfig.json
npm run typecheck
npm run build
```

For route shape bugs, inspect the generated file but do not edit it by hand. Change route files or safe-router config, regenerate, and rerun typecheck.
