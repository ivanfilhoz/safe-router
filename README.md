# safe-router

[![NPM Version][npm-image]][npm-url]
[![Github License][license-image]](LICENSE)
[![NPM Downloads][downloads-image]][npm-url]
[![Codecov][codecov-image]][codecov-url]

Automagic type-safe route generation for file-based routing frameworks.

## Why?

Maintaining URLs by hand is tedious and easy to get wrong. `safe-router` reads your route files and generates a typed `routes` object that you can use throughout your app.

Instead of writing a dynamic URL string by hand:

```tsx
<Link href="/products/[id]" />
```

you get autocomplete and route parameter types:

```tsx
<Link href={routes.products.id('123').get()} />
```

## Supported Frameworks

- [Next.js](https://nextjs.org/) App Router
- [Next.js](https://nextjs.org/) Pages Router
- [Astro 3+](https://astro.build/)
- [Remix 2+](https://remix.run/)
- [React Router 7+](https://reactrouter.com/)

## Requirements

- [TypeScript](https://www.typescriptlang.org/) 5.x, 6.x, or 7.0.

## Setup

Install `safe-router` in a project that uses a supported version of TypeScript.

```bash
npm install safe-router
```

`safe-router/helpers` ships as compiled JavaScript with TypeScript declarations, so application bundlers can consume the generated routes directly.

### Automatic route generation with a VS Code task

Use the same task with TypeScript 5.x, 6.x, or 7.0. Add it to `.vscode/tasks.json` and allow automatic tasks in the trusted workspace. When the folder opens, the watcher generates `routes.generated.ts` and keeps it up to date as route files are added, saved, or removed. [VS Code automatic tasks](https://code.visualstudio.com/docs/debugtest/tasks#_control-automatic-task-execution)

```json
{
  "version": "2.0.0",
  "tasks": [
    {
      "label": "Watch safe-router routes",
      "type": "shell",
      "command": "npx safe-router generate --watch",
      "isBackground": true,
      "problemMatcher": [],
      "runOptions": { "runOn": "folderOpen" }
    }
  ]
}
```

The command defaults to Next.js App Router. For other frameworks, pass `--router` in the task command, such as `npx safe-router generate --watch --router astro`. In other editors, run the same command in a terminal. Use `npx safe-router generate` for a single run in [build scripts and CI](#cli--ci--agent-workflows).

If the `tsconfig.json` used by the editor already lists `safe-router` under `compilerOptions.plugins`, remove that entry when switching to the task. The TypeScript 5.x and 6.x language servers would otherwise start the plugin and generate the same file alongside the watcher. To keep CLI settings in a file, use a [separate configuration](#configuration).

### Optional editor plugin for TypeScript 5.x and 6.x

Editors running `tsserver` from TypeScript 5.x or 6.x can generate routes through the plugin. Add the [safe-router entry](#configuration) to the editor's `tsconfig.json` and let the plugin generate routes when the editor loads the project.

In VS Code, disable the native TypeScript 7 language server for the workspace if it is active. Point `js/ts.tsdk.path` in `.vscode/settings.json` to the `lib` directory of your TypeScript 5 or 6 installation, usually `./node_modules/typescript/lib`. Open a TypeScript file, run **TypeScript: Select TypeScript Version**, and choose **Use Workspace Version**. You can also point this setting at a separate TypeScript 6 installation while using TypeScript 7 to build the project. [VS Code workspace TypeScript setup](https://code.visualstudio.com/docs/typescript/typescript-transpiling#_using-the-workspace-version-of-typescript)

### TypeScript 7 support

The native TypeScript 7.0 language server uses the generated file for type checking and autocomplete. Use the task to keep that file current while the editor runs the native server. [TypeScript 7.0 release announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)

The CLI and `safe-router/generate` look for `createProgram` in the project's `typescript` package. With TypeScript 5 or 6 they use the project's compiler API to read `tsconfig.json` and analyze types such as `CreateSearchParams`. With TypeScript 7.0 they load safe-router's bundled copy of Microsoft's `@typescript/typescript6` compatibility package. The project's ordinary TypeScript 7.0 installation provides `tsc` for checking the app and its generated routes.

## Configuration

Pass options through the [CLI flags](#cli-options) or a `safe-router` entry under `compilerOptions.plugins`. The editor plugin reads this entry from `tsconfig.json`. To configure the CLI watcher through a file, put the entry in a separate `tsconfig.safe-router.json` that extends the app's `tsconfig.json`, then add `--config tsconfig.safe-router.json` to the task command.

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

Options:

- `router` *(optional)*: Router adapter to use. Supported values are `"nextjs-app"`, `"nextjs-pages"`, `"astro"`, `"remix"`, and `"react-router"`. Defaults to `"nextjs-app"`.
- `srcDir` *(optional)*: Source directory to use when your project keeps application code under a folder such as `"src"`. This narrows route autodetection to that source directory.
- `routesDir` *(optional)*: Explicit route directory, relative to the project root. Use this when your project does not follow the adapter's default route locations.
- `outputFile` *(optional)*: Generated routes file, relative to the project root. When omitted, `safe-router` writes the file near the application source root.

Default route detection:

| Router | Default route directories | Default output |
| --- | --- | --- |
| `nextjs-app` | `app`, `src/app` | `routes.generated.ts`, or `src/routes.generated.ts` when `src/app` is detected |
| `nextjs-pages` | `pages`, `src/pages` | `routes.generated.ts`, or `src/routes.generated.ts` when `src/pages` is detected |
| `astro` | `src/pages` | `src/routes.generated.ts` |
| `remix` | `app/routes` | `app/routes.generated.ts` |
| `react-router` | `app/routes` | `app/routes.generated.ts` |

Supported route conventions:

| Router | Supported conventions |
| --- | --- |
| `nextjs-app` | `page` files, `route` files, static segments, `[param]`, `[...param]`, `[[...param]]`, route groups, private folders, parallel route folders, and intercepted route prefixes |
| `nextjs-pages` | `index` files, direct page files such as `about.tsx`, `[param]`, `[...param]`, and `[[...param]]` |
| `astro` | `.astro`, `.md`, `.mdx`, `.js`, and `.ts` route files, `index` files, `[param]`, and rest parameters such as `[...path]` |
| `remix` | Remix v2 flat routes: dot delimiters, `_index`, `$param`, `$` splats, optional segments, pathless `_` layout segments, and folder `route` files |
| `react-router` | React Router file routes: dot delimiters, `_index`, `$param`, `$` splats, optional segments, pathless `_` layout segments, and folder `route` files |

For example, both of these Next.js App Router layouts work without extra options:

```txt
app/
└── page.tsx
```

```txt
src/
└── app/
    └── page.tsx
```

If both layouts exist or you want to be explicit, set `srcDir` or `routesDir`:

```jsonc
{
  "compilerOptions": {
    "plugins": [
      {
        "name": "safe-router",
        "router": "nextjs-app",
        "srcDir": "src"
      }
    ]
  }
}
```

## CLI / CI / Agent Workflows

Use the CLI to generate routes independently of the editor in CI, build scripts, and agent workflows.

```bash
npx safe-router generate
npx safe-router generate --config tsconfig.json
npx safe-router generate --watch
```

For a Next.js App Router project, run the CLI from the project root. It detects `app` or `src/app` by default. Wire generation into commands that need the generated file:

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

### CLI options

- `--config <path>`: Path to a TypeScript configuration file. Defaults to the nearest `tsconfig.json` from the current directory.
- `--watch`: Watch the resolved routes directory and regenerate on changes.
- `--project-root <dir>`: Project root for resolving `routesDir` and `outputFile`. Defaults to the config directory.
- `--router <name>`, `--src-dir <dir>`, `--routes-dir <dir>`, and `--output-file <path>`: Override the matching `tsconfig` plugin option.
- `--format biome|prettier|false`: Run the project's local formatter after writing the file.

In monorepos, run the command from each app package or pass that package's config explicitly:

```bash
safe-router generate --config apps/web/tsconfig.json
```

Programmatic generation is also available:

```ts
import { generateRoutes, watchRoutes } from 'safe-router/generate'

generateRoutes({
  tsconfigPath: 'tsconfig.json',
})

const watcher = watchRoutes({
  tsconfigPath: 'tsconfig.json',
})

watcher.close()
```

This repository also ships a skills.sh-compatible agent skill in `skills/safe-router/`. Install it in agent harnesses that support skills.sh with:

```bash
npx skills add ivanfilhoz/safe-router
```

## Router Examples

Next.js App Router:

```jsonc
{
  "compilerOptions": {
    "plugins": [{ "name": "safe-router", "router": "nextjs-app" }]
  }
}
```

Next.js Pages Router:

```jsonc
{
  "compilerOptions": {
    "plugins": [{ "name": "safe-router", "router": "nextjs-pages" }]
  }
}
```

Astro:

```jsonc
{
  "compilerOptions": {
    "plugins": [{ "name": "safe-router", "router": "astro" }]
  }
}
```

Remix:

```jsonc
{
  "compilerOptions": {
    "plugins": [{ "name": "safe-router", "router": "remix" }]
  }
}
```

React Router:

```jsonc
{
  "compilerOptions": {
    "plugins": [{ "name": "safe-router", "router": "react-router" }]
  }
}
```

## Usage

Given this Next.js App Router structure:

```txt
app/
├── api/
│   ├── [[...apiRoute]]/
│   │   └── route.ts
│   └── route.ts
├── products/
│   ├── [id]/
│   │   ├── details/
│   │   │   └── page.tsx
│   │   └── page.tsx
│   └── page.tsx
├── settings/
│   └── page.tsx
└── page.tsx
```

`safe-router` generates a `routes` object:

```ts
import { routes } from '@/routes.generated'

routes.get() // -> /
routes.api.get() // -> /api
routes.api.apiRoute('hello', 'world').get() // -> /api/hello/world
routes.products.get() // -> /products
routes.products.id('123').get() // -> /products/123
routes.products.id('123').details.get() // -> /products/123/details
routes.settings.get() // -> /settings
```

Path helpers accept raw values, not pre-encoded strings. Each dynamic parameter and each item of a required or optional catch-all is encoded with `encodeURIComponent`. The `/` separators between segments are preserved. For example:

```ts
routes.products.id('summer/sale?size=large#details').get()
// -> /products/summer%2Fsale%3Fsize%3Dlarge%23details
routes.api.apiRoute('user guides', 'café').get()
// -> /api/user%20guides/caf%C3%A9
routes.products.id('already%20encoded').get()
// -> /products/already%2520encoded
```

Pass raw query values to `get` as before; query strings continue to use `URLSearchParams` encoding.

Use the generated `RouteParams` type for route params:

```tsx
import type { RouteParams } from '@/routes.generated'

type Props = {
  params: RouteParams['products.id.details']
}

export default function ProductDetailsPage({ params }: Props) {
  return <div>Details for product {params.id}</div>
}
```

## Search Parameters

Search parameters are supported by using the generated `CreateSearchParams` re-export in a route file:

```tsx
import type { CreateSearchParams, RouteParams } from '@/routes.generated'

export type Props = {
  params: RouteParams['products.id.details']
  searchParams: CreateSearchParams<{ tab: string }>
}

export default function ProductDetailsPage({ params, searchParams }: Props) {
  const currentTab = searchParams.tab ?? 'default'

  return (
    <div>
      Details for product {params.id}
      Current tab: {currentTab}
    </div>
  )
}
```

The typed search params become the typed argument to `get`:

```ts
routes.products.id('123').details.get({
  tab: 'specs',
  otherParam: 'hello',
})

// -> /products/123/details?tab=specs&otherParam=hello
```

Additional search params are still accepted so you can pass through values that are not part of the route file's declared search param type.

You may also import `CreateSearchParams` from a local wrapper, as long as the wrapper re-exports or aliases the generated/helper type:

```ts
// src/routes.ts
export { routes } from './routes.generated'
export type { CreateSearchParams, RouteParams } from './routes.generated'
```

```tsx
import type { CreateSearchParams } from '@/routes'
```

The generator follows resolvable imports, re-exports, and simple type aliases. A structurally similar custom type that is not connected to `CreateSearchParams` is intentionally ignored.

## License

[MIT](LICENSE)

[npm-image]: https://img.shields.io/npm/v/safe-router.svg
[license-image]: https://img.shields.io/github/license/ivanfilhoz/safe-router.svg
[downloads-image]: https://img.shields.io/npm/dm/safe-router.svg
[npm-url]: https://npmjs.org/package/safe-router
[codecov-image]: https://codecov.io/gh/ivanfilhoz/safe-router/branch/main/graph/badge.svg?token=A1ANWBUXNO
[codecov-url]: https://codecov.io/gh/ivanfilhoz/safe-router
