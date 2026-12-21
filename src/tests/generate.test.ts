import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { generateRoutes, watchRoutes } from '../generate'
import * as helpers from '../helpers'

const rootDir = path.join(__dirname, '..', '..')

describe('generateRoutes', () => {
	let tempRoots: string[] = []

	afterEach(() => {
		for (const tempRoot of tempRoots) {
			fs.rmSync(tempRoot, { force: true, recursive: true })
		}
		tempRoots = []
	})

	test('generates routes for a Next.js App Router project with src/app config', () => {
		const project = createNextAppProject()
		const result = generateRoutes({ tsconfigPath: project.tsconfigPath })
		const generated = fs.readFileSync(project.outputFilePath, 'utf8')

		expect(result.routesDir).toBe('src/app')
		expect(result.outputFile).toBe('src/routes.generated.ts')
		expect(generated).toContain('export const routes =')
		expect(generated).toContain('"products.id": { id: string }')
		expect(generated).toContain('"auth.sign-in": { "sign-in"?: string[] }')
		expect(generated).toContain('"utm-source"?: string[]')
	})

	test('CLI generates typed routes when TypeScript only exposes its version', () => {
		const project = createNextAppProject()
		jest.doMock('typescript', () => ({ version: '7.0.2' }))
		const log = jest.spyOn(console, 'log').mockImplementation(() => {})

		try {
			jest.isolateModules(() => {
				const { runCli }: typeof import('../cli') = require('../cli')
				expect(runCli(['generate', '--config', project.tsconfigPath])).toBe(0)
			})
		} finally {
			log.mockRestore()
			jest.dontMock('typescript')
		}

		const generated = fs.readFileSync(project.outputFilePath, 'utf8')
		expect(generated).toContain('"products.id": { id: string }')
		expect(generated).toContain('"utm-source"?: string[]')
		const config = ts.readConfigFile(project.tsconfigPath, ts.sys.readFile)
		const parsed = ts.parseJsonConfigFileContent(
			config.config,
			ts.sys,
			project.root,
		)
		const program = ts.createProgram(parsed.fileNames, parsed.options)
		expect(ts.getPreEmitDiagnostics(program)).toEqual([])

		const { outputText } = ts.transpileModule(generated, {
			compilerOptions: { module: ts.ModuleKind.CommonJS },
		})
		const context = { exports: {}, require: () => helpers }
		runInNewContext(outputText, context)
		const { routes } = context.exports as {
			routes: { products: { id: (id: string) => { get: () => string } } }
		}
		expect(routes.products.id('123').get()).toBe('/products/123')
	})

	test('CLI generate writes routes in one shot without tsserver', () => {
		const project = createNextAppProject()
		for (const route of [
			"O'Brien",
			"O'Brien/[id]/[[...slug]]",
			"products/[id]/editor's-notes",
			"reader's-files/[...parts]",
			'[[...encodeURIComponent]]',
		]) {
			writeFile(
				project.root,
				`src/app/${route}/page.tsx`,
				'export default null',
			)
		}
		const cliPath = path.join(rootDir, 'src', 'cli.ts')
		const result = spawnSync(
			process.execPath,
			[
				'-r',
				'ts-node/register',
				cliPath,
				'generate',
				'--config',
				project.tsconfigPath,
			],
			{
				cwd: rootDir,
				encoding: 'utf8',
				env: {
					...process.env,
					TS_NODE_FILES: 'true',
				},
			},
		)

		expect(result.stderr).toBe('')
		expect(result.status).toBe(0)
		expect(result.stdout).toContain(
			'safe-router: generated src/routes.generated.ts',
		)
		expect(fs.existsSync(project.outputFilePath)).toBe(true)

		writeFile(
			project.root,
			'src/consumer.ts',
			`import { routes, type RouteParams } from './routes.generated'
const params: RouteParams["O'Brien.id.slug"] = { id: 'a/b' }
routes["O'Brien"].id(params.id).slug(...(params.slug ?? [])).get()
const fileParams: RouteParams["reader's-files.parts"] = { parts: ['user guides'] }
routes["reader's-files"].parts(...fileParams.parts).get()
const staticParams: RouteParams["O'Brien"] = undefined as never
`,
		)
		const config = ts.readConfigFile(project.tsconfigPath, ts.sys.readFile)
		expect(config.error).toBeUndefined()
		const parsed = ts.parseJsonConfigFileContent(
			config.config,
			ts.sys,
			project.root,
		)
		expect(parsed.errors).toEqual([])
		const program = ts.createProgram(parsed.fileNames, {
			...parsed.options,
			strict: true,
			types: [],
			noEmitOnError: true,
		})
		const diagnostics = ts.getPreEmitDiagnostics(program)
		expect(
			diagnostics.map((diagnostic) =>
				ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'),
			),
		).toEqual([])
		let generatedJs = ''
		const emitted = program.emit(undefined, (fileName, contents) => {
			if (fileName.endsWith('/routes.generated.js')) generatedJs = contents
		})
		expect(emitted.emitSkipped).toBe(false)
		expect(emitted.diagnostics).toEqual([])
		expect(generatedJs).not.toBe('')
		const context = {
			exports: {},
			require: (name: string) => {
				expect(name).toBe('safe-router/helpers')
				return helpers
			},
		}
		runInNewContext(generatedJs, context)
		// biome-ignore lint/suspicious/noExplicitAny: generated routes are typechecked above and exercised at runtime here.
		const { routes } = context.exports as { routes: any }
		expect(routes["O'Brien"].get()).toBe("/O'Brien")
		expect(routes["O'Brien"].id('a/b').slug().get()).toBe("/O'Brien/a%2Fb")
		expect(
			routes["O'Brien"].id('café').slug('first page', 'version?2#top').get(),
		).toBe("/O'Brien/caf%C3%A9/first%20page/version%3F2%23top")
		expect(routes.products.id('summer/sale')["editor's-notes"].get()).toBe(
			"/products/summer%2Fsale/editor's-notes",
		)
		expect(
			routes["reader's-files"].parts('user guides', 'café/intro', '100%').get(),
		).toBe("/reader's-files/user%20guides/caf%C3%A9%2Fintro/100%25")
		expect(routes.encodeURIComponent().get()).toBe('/')
		expect(routes.encodeURIComponent('user guides', 'a/b').get()).toBe(
			'/user%20guides/a%2Fb',
		)
		expect(
			routes.products.id('already%20encoded').get({
				q: 'café /?#%',
				tags: ['one two', 'a/b'],
			}),
		).toBe(
			'/products/already%2520encoded?q=caf%C3%A9+%2F%3F%23%25&tags=one+two&tags=a%2Fb',
		)
	})

	test('watchRoutes regenerates for new routes and subsequent edits', async () => {
		const project = createNextAppProject()
		const settingsDir = path.join(project.root, 'src', 'app', 'settings')
		fs.mkdirSync(settingsDir, { recursive: true })
		const pagePath = path.join(settingsDir, 'page.tsx')

		const watcher = watchRoutes({ tsconfigPath: project.tsconfigPath })

		try {
			fs.writeFileSync(
				pagePath,
				`
import type { CreateSearchParams } from '@/routes'

export type Props = {
  searchParams: CreateSearchParams<{ view: string }>
}

export default function Page(_props: Props) {
  return null
}
`,
			)

			await waitFor(() => {
				const generated = fs.readFileSync(project.outputFilePath, 'utf8')
				expect(generated).toContain('settings: {')
				expect(generated).toContain(
					'get: buildRoute<{ view: string }>("/settings")',
				)
			})

			const page = fs.readFileSync(pagePath, 'utf8')
			fs.writeFileSync(pagePath, page.replace('view: string', 'tab: string'))
			await waitFor(() => {
				expect(fs.readFileSync(project.outputFilePath, 'utf8')).toContain(
					'get: buildRoute<{ tab: string }>("/settings")',
				)
			})
		} finally {
			watcher.close()
		}
	})

	describe('watchRoutes reconciliation and output events', () => {
		const chokidar: typeof import('chokidar') = require('chokidar')
		let events: InstanceType<typeof chokidar.FSWatcher>
		let watcher: ReturnType<typeof watchRoutes> | undefined

		beforeEach(() => {
			events = new chokidar.FSWatcher()
			jest.spyOn(chokidar, 'watch').mockReturnValue(events)
			jest.useFakeTimers()
		})

		afterEach(() => {
			watcher?.close()
			watcher = undefined
			jest.useRealTimers()
			jest.restoreAllMocks()
		})

		test('notifies when startup reconciliation restores the initial routes', () => {
			const project = createNextAppProject()
			const routePath = path.join(
				project.root,
				'src/app/auth/[[...sign-in]]/page.tsx',
			)
			const original = fs.readFileSync(routePath, 'utf8')
			const onGenerated = jest.fn()

			watcher = watchRoutes({ tsconfigPath: project.tsconfigPath, onGenerated })
			fs.writeFileSync(
				routePath,
				original.replace('tab: string', 'view: string'),
			)
			events.emit('all', 'change', routePath)
			jest.runOnlyPendingTimers()
			expect(onGenerated).toHaveBeenCalledTimes(2)
			expect(onGenerated.mock.lastCall?.[0].contents).toContain('view: string')

			fs.writeFileSync(routePath, original)
			events.emit('all', 'change', routePath)
			events.emit('ready')
			jest.runOnlyPendingTimers()

			expect(fs.readFileSync(project.outputFilePath, 'utf8')).toBe(
				watcher.initialResult.contents,
			)
			expect(onGenerated).toHaveBeenCalledTimes(3)
			expect(onGenerated).toHaveBeenLastCalledWith(watcher.initialResult)
		})

		test.each([false, 'biome'] as const)(
			'leaves unchanged output untouched during startup reconciliation with format %s',
			(format) => {
				const project = createNextAppProject()
				const onGenerated = jest.fn()
				const childProcess: typeof import('node:child_process') = require('node:child_process')
				const formatter = jest
					.spyOn(childProcess, 'spawnSync')
					.mockImplementation(() => {
						fs.appendFileSync(project.outputFilePath, '\n// Formatted\n')
						return {
							pid: 0,
							output: [],
							stdout: '',
							stderr: '',
							signal: null,
							status: 0,
						}
					})
				watcher = watchRoutes({
					tsconfigPath: project.tsconfigPath,
					format,
					onGenerated,
				})
				const timestamp = new Date('2020-01-01T00:00:00Z')
				fs.utimesSync(project.outputFilePath, timestamp, timestamp)

				events.emit('ready')
				jest.runOnlyPendingTimers()

				expect(fs.statSync(project.outputFilePath).mtime).toEqual(timestamp)
				expect(onGenerated).toHaveBeenCalledTimes(1)
				expect(formatter).toHaveBeenCalledTimes(format ? 1 : 0)
			},
		)

		test('ignores writes to a relocated output inside the routes directory', () => {
			const project = createNextAppProject()
			const onGenerated = jest.fn()
			watcher = watchRoutes({ tsconfigPath: project.tsconfigPath, onGenerated })
			events.emit('ready')
			jest.runOnlyPendingTimers()

			const config = fs.readFileSync(project.tsconfigPath, 'utf8')
			fs.writeFileSync(
				project.tsconfigPath,
				config.replace(
					'src/routes.generated.ts',
					'src/app/routes.generated.ts',
				),
			)
			const route = 'src/app/settings/page.tsx'
			writeFile(project.root, route, 'export default null')
			events.emit('all', 'add', path.join(project.root, route))
			jest.runOnlyPendingTimers()

			const outputFilePath = path.join(
				project.root,
				'src/app/routes.generated.ts',
			)
			expect(fs.readFileSync(outputFilePath, 'utf8')).toContain('settings: {')
			expect(onGenerated).toHaveBeenCalledTimes(2)

			events.emit('all', 'change', outputFilePath)
			jest.runOnlyPendingTimers()
			expect(onGenerated).toHaveBeenCalledTimes(2)

			const nextRoute = 'src/app/profile/page.tsx'
			writeFile(project.root, nextRoute, 'export default null')
			events.emit('all', 'add', path.join(project.root, nextRoute))
			jest.runOnlyPendingTimers()
			expect(fs.readFileSync(outputFilePath, 'utf8')).toContain('profile: {')
			expect(onGenerated).toHaveBeenCalledTimes(3)
		})
	})

	function createNextAppProject() {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-router-'))
		tempRoots.push(root)

		writeFile(root, 'src/app/page.tsx', 'export default null')
		writeFile(root, 'src/app/products/[id]/page.tsx', 'export default null')
		writeFile(
			root,
			'src/app/auth/[[...sign-in]]/page.tsx',
			`
import type { CreateSearchParams } from '@/routes'

export type Props = {
  searchParams: CreateSearchParams<{ tab: string; "utm-source"?: string[] }>
}

export default function Page(_props: Props) {
  return null
}
`,
		)
		writeFile(
			root,
			'src/routes.ts',
			`export type { CreateSearchParams } from './routes.generated'\n`,
		)

		const helpersPath = path.relative(
			root,
			path.join(rootDir, 'src', 'helpers'),
		)

		writeFile(
			root,
			'tsconfig.json',
			`${JSON.stringify(
				{
					compilerOptions: {
						jsx: 'preserve',
						module: 'nodenext',
						paths: {
							'@/*': ['./src/*'],
							'safe-router/helpers': [helpersPath],
						},
						plugins: [
							{
								name: 'safe-router',
								outputFile: 'src/routes.generated.ts',
								router: 'nextjs-app',
								routesDir: 'src/app',
								srcDir: 'src',
							},
						],
						skipLibCheck: true,
						target: 'es2020',
					},
					include: ['src/**/*.ts', 'src/**/*.tsx'],
				},
				null,
				2,
			)}\n`,
		)

		return {
			outputFilePath: path.join(root, 'src', 'routes.generated.ts'),
			root,
			tsconfigPath: path.join(root, 'tsconfig.json'),
		}
	}
})

function writeFile(root: string, relativePath: string, contents: string) {
	const filePath = path.join(root, relativePath)
	fs.mkdirSync(path.dirname(filePath), { recursive: true })
	fs.writeFileSync(filePath, contents)
}

async function waitFor(assertion: () => void, timeoutMs = 5000) {
	const start = Date.now()
	let lastError: unknown

	while (Date.now() - start < timeoutMs) {
		try {
			assertion()
			return
		} catch (err) {
			lastError = err
			await new Promise((resolve) => setTimeout(resolve, 100))
		}
	}

	throw lastError
}
