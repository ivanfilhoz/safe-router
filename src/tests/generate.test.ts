import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { generateRoutes, watchRoutes } from '../generate'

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
		expect(generated).toContain("'products.id': { id: string }")
		expect(generated).toContain(`'auth.sign-in': { "sign-in"?: string[] }`)
		expect(generated).toContain('"utm-source"?: string[]')
	})

	test('CLI generate writes routes in one shot without tsserver', () => {
		const project = createNextAppProject()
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
	})

	test('watchRoutes regenerates when routes change', async () => {
		const project = createNextAppProject()
		const settingsDir = path.join(project.root, 'src', 'app', 'settings')
		fs.mkdirSync(settingsDir, { recursive: true })

		const watcher = watchRoutes({ tsconfigPath: project.tsconfigPath })

		try {
			fs.writeFileSync(
				path.join(settingsDir, 'page.tsx'),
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
					"get: buildRoute<{ view: string }>('/settings')",
				)
			})
		} finally {
			watcher.close()
		}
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
						baseUrl: '.',
						jsx: 'preserve',
						module: 'commonjs',
						moduleResolution: 'node',
						paths: {
							'@/*': ['src/*'],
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
