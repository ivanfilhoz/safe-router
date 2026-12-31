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

### Automatic route generation

Check which **TypeScript language service** your editor runs. For example, your editor can run TypeScript 6 even when `tsc --version` reports 7.0.

| Editor language service | Recommended setup |
| --- | --- |
| TypeScript 5.x or 6.x `tsserver` with local plugins enabled | [Use the plugin](#typescript-5-and-6). It starts when the editor loads your project. |
| Native TypeScript 7.0 or any service that skips local plugins | [Start the CLI watcher](#typescript-7). It generates routes at startup and watches the routes directory. |

Use **one generator per output file**. Both workflows give you autocomplete from `routes.generated.ts`. For [CI and fresh checkouts](#cli--ci--agent-workflows), run `npx safe-router generate` with your app's [configuration](#configuration) before type checking. `tsc` alone does not generate routes.

#### TypeScript 5 and 6

Add `safe-router` to [`compilerOptions.plugins`](https://www.typescriptlang.org/tsconfig/plugins.html) in the app's `tsconfig.json`. Keep any existing plugins. This example uses the default Next.js App Router. See [router examples](#router-examples) for other frameworks.

```json
{
  "compilerOptions": {
    "plugins": [{ "name": "safe-router" }]
  }
}
```

Open a TypeScript file in the app to load the project. [Verify generation](#verify-route-generation). If your editor skips the plugin, use the watcher below.

#### TypeScript 7

The [native TypeScript 7.0 server](https://www.typescriptlang.org/tsconfig/plugins.html) cannot load JavaScript `tsserver` plugins. The watcher also works with TS 5 and 6. When switching, remove only the `safe-router` entry from the editor's `tsconfig.json` and restart the language service.

Add this script to the app's `package.json`. For other routers, append a flag such as `--router astro` or use a [separate config](#configuration).

```json
{
  "scripts": {
    "routes:watch": "safe-router generate --watch"
  }
}
```

Choose **one** of the editor setups below, or run `npm run routes:watch` in a terminal alongside your dev server. Stop the terminal watcher with Ctrl+C. In a monorepo, run one watcher from each app's directory.

#### Editor setup

<details>
<summary><strong>VS Code</strong></summary>

**TypeScript 5 and 6 · Plugin**

If the native server is active, disable it for this workspace. Run **TypeScript: Select TypeScript Version** → **Use Workspace Version** with TS 5 or 6 installed. For a separate install, point [`js/ts.tsdk.path`](https://code.visualstudio.com/docs/typescript/typescript-transpiling#_using-the-workspace-version-of-typescript) at its `lib` directory first.

**TypeScript 7 · Watcher**

Save this task in `.vscode/tasks.json` at the root of the folder you open in VS Code.

- **App folder open** — Use the task as shown.
- **Monorepo root open** — Put the task in the repository's root `.vscode/tasks.json`. For an app in `apps/web`, add `"options": { "cwd": "${workspaceFolder}/apps/web" }` to the task.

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

To reuse your script's options, set `command` to `npm run routes:watch`. In a trusted workspace, run [**Tasks: Manage Automatic Tasks**](https://code.visualstudio.com/docs/debugtest/tasks#_control-automatic-task-execution) → **Allow Automatic Tasks**, then reopen the folder.

</details>

<details>
<summary><strong>JetBrains (WebStorm and IntelliJ IDEA)</strong></summary>

**TypeScript 5 and 6 · Plugin**

In [WebStorm](https://www.jetbrains.com/help/webstorm/typescript-support.html) or [IntelliJ IDEA](https://www.jetbrains.com/help/idea/typescript-support.html), open **Settings → Languages & Frameworks → TypeScript**. Enable **TypeScript Language Service** and select the TS 5 or 6 package.

**TypeScript 7 · Watcher**

1. Create an [npm run configuration](https://www.jetbrains.com/help/webstorm/run-debug-configuration-npm.html) with the app's `package.json`, command `run-script` and script `routes:watch`.
2. Add it under **Settings → Tools → Startup Tasks** in [WebStorm](https://www.jetbrains.com/help/webstorm/settings-tools-startup-tasks.html) or [IntelliJ IDEA](https://www.jetbrains.com/help/idea/settings-tools-startup-tasks.html) with npm support. It starts when the project opens.

To start the watcher only with your dev server, run both configurations in parallel using **Compound** and skip the startup task.

</details>

<details>
<summary><strong>Neovim</strong></summary>

**TypeScript 5 and 6 · Plugin**

[`ts_ls`](https://github.com/neovim/nvim-lspconfig/blob/master/lsp/ts_ls.lua) wraps `tsserver` through `typescript-language-server`. For a separate TS 5 or 6 install, set [`init_options.tsserver.path`](https://github.com/typescript-language-server/typescript-language-server/blob/master/docs/configuration.md#tsserver-options) to its `lib/tsserver.js`.

**TypeScript 7 · Watcher**

With `nvim-lspconfig`, [`tsc`](https://github.com/neovim/nvim-lspconfig/blob/master/lsp/tsc.lua) runs the native TS 7 server. The watcher runs separately.

For one app per session, enable [project-local configuration](https://neovim.io/doc/user/options/#project-config) with `vim.o.exrc = true` in `init.lua`. Save this as `.nvim.lua` beside the app's `package.json`.

```lua
if vim.g.safe_router_job then return end
local app = vim.fs.dirname(debug.getinfo(1, 'S').source:sub(2))
vim.g.safe_router_job = vim.fn.jobstart({ 'npm', 'run', 'routes:watch' }, {
  cwd = app,
  detach = false,
  on_exit = function(_, code)
    vim.g.safe_router_job = nil
    if code ~= 0 then vim.notify('routes:watch stopped (exit ' .. code .. ')') end
  end,
})
```

Review the file and the npm script before trusting them. Open `.nvim.lua`, run `:trust`, then restart Neovim in the app directory. The [job](https://neovim.io/doc/user/vimfn/#jobstart-options) starts once per session and stops on exit. If you open the same app in multiple sessions, use one shared terminal watcher instead.

</details>

<details>
<summary><strong>Zed</strong></summary>

**TypeScript 5 and 6 · Plugin**

Check the [language server](https://zed.dev/docs/languages/typescript) for your file type. Zed defaults to `vtsls`. Use the plugin if the server loads local `tsserver` plugins.

**TypeScript 7 · Watcher**

Add this [Zed task](https://zed.dev/docs/tasks) to `.zed/tasks.json` at the app root. Start it manually once per session with **task: spawn** → **Watch safe-router routes**. Zed's `create_worktree` hook only runs when creating a Git worktree.

```json
[
  { "label": "Watch safe-router routes", "command": "npm run routes:watch" }
]
```

</details>

#### Verify route generation

For Next.js App Router, create an unused `app/routecheck/page.tsx` (or `src/app/routecheck/page.tsx`) and save `export default function RouteCheck() { return null }`. Check that `routes.generated.ts` contains `routecheck` and that typing `routes.` offers `routecheck`. Delete the temporary page and confirm the entry disappears.

If rapid edits leave stale routes with the TS 5/6 plugin, restart the TypeScript language service or run `npx safe-router generate --config tsconfig.json` once from the app directory after editing.

## Configuration

Use [CLI flags](#cli-options) or configure the `safe-router` entry for your generator.

- **Plugin** — Copy only the `safe-router` object below into `compilerOptions.plugins` in the app's `tsconfig.json`.
- **Watcher** — Save the full example as `tsconfig.safe-router.json` beside the app's `tsconfig.json`. Pass `--config tsconfig.safe-router.json` to both `generate` and `generate --watch`.

```jsonc
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "plugins": [{ "name": "safe-router", "router": "nextjs-app" }]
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

If both layouts exist or you want to be explicit, set `srcDir` or `routesDir` in the same config file.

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

For Next.js App Router, the CLI detects `app` or `src/app` by default. These scripts generate routes before each command. If the plugin or watcher is already running, set `dev` to `next dev`.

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

In a monorepo with `safe-router` installed at the root, pass the app's `tsconfig.json` for the default setup. If you created a [separate config](#configuration), pass its path instead. The CLI resolves `routesDir` and `outputFile` relative to the config directory unless you set `--project-root`.

```bash
npx safe-router generate --watch --config apps/web/tsconfig.json
```

The CLI and `safe-router/generate` use the project's TypeScript 5 or 6 compiler API when available. With TypeScript 7.0 they use the bundled `@typescript/typescript6` package for generation. The project's own `tsc` still checks your app.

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

Use the matching entry in the [configuration file](#configuration) for your generator.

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
