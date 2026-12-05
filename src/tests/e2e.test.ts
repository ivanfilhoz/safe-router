import * as fs from 'node:fs'
import * as path from 'node:path'
import ts from 'typescript'
import { compile } from '../service/compile'

type E2ECase = {
	name: string
	router: string
	exampleDir: string
	routesDir: string
	// biome-ignore lint/suspicious/noExplicitAny: e2e assertions exercise generated modules with framework-specific dynamic shapes.
	assert: (routes: any) => void
}

const rootDir = path.join(__dirname, '..', '..')
const generatedDir = path.join(__dirname, '..', 'generated')

const cases: E2ECase[] = [
	{
		name: 'nextjs-app',
		router: 'nextjs-app',
		exampleDir: 'examples/e2e/nextjs-app',
		routesDir: 'examples/e2e/nextjs-app/app',
		assert: (routes) => {
			expect(routes.get()).toBe('/')
			expect(routes.about.get()).toBe('/about')
			expect(routes.login.get()).toBe('/login')
			expect(routes.blog.slug('hello-world').get()).toBe('/blog/hello-world')
			expect(routes.docs.get()).toBe('/docs')
			expect(routes.docs.slug().get()).toBe('/docs')
			expect(routes.docs.slug('guides', 'routing').get()).toBe(
				'/docs/guides/routing',
			)
			expect(routes.files.path('a', 'b').get()).toBe('/files/a/b')
			expect(
				routes.products.id('123').details.get({
					tab: 'specs',
					page: ['1', '2'],
				}),
			).toBe('/products/123/details?tab=specs&page=1&page=2')
			expect(routes._components).toBeUndefined()
		},
	},
	{
		name: 'nextjs-pages',
		router: 'nextjs-pages',
		exampleDir: 'examples/e2e/nextjs-pages',
		routesDir: 'examples/e2e/nextjs-pages/pages',
		assert: (routes) => {
			expect(routes.get()).toBe('/')
			expect(
				routes.about.get({
					ref: 'newsletter',
					tags: ['a', 'b'],
				}),
			).toBe('/about?ref=newsletter&tags=a&tags=b')
			expect(routes.blog.slug('release').get()).toBe('/blog/release')
			expect(routes.docs.path('a', 'b').get()).toBe('/docs/a/b')
			expect(routes.shop.get()).toBe('/shop')
			expect(routes.shop.slug().get()).toBe('/shop')
			expect(routes.shop.slug('sale', 'today').get()).toBe('/shop/sale/today')
			expect(routes._app).toBeUndefined()
		},
	},
	{
		name: 'astro',
		router: 'astro',
		exampleDir: 'examples/e2e/astro',
		routesDir: 'examples/e2e/astro/src/pages',
		assert: (routes) => {
			expect(routes.get()).toBe('/')
			expect(routes.about.get()).toBe('/about')
			expect(routes.blog.slug('hello').get()).toBe('/blog/hello')
			expect(routes.docs.get()).toBe('/docs')
			expect(routes.docs.slug('intro').get()).toBe('/docs/intro')
			expect(
				routes.sequences.id('42').get({
					filter: 'active',
					sort: 'desc',
				}),
			).toBe('/sequences/42?filter=active&sort=desc')
		},
	},
	{
		name: 'remix',
		router: 'remix',
		exampleDir: 'examples/e2e/remix',
		routesDir: 'examples/e2e/remix/app/routes',
		assert: (routes) => {
			expect(routes.get()).toBe('/')
			expect(routes.about.get()).toBe('/about')
			expect(
				routes.users.id('42').get({
					tab: 'profile',
					include: ['roles', 'teams'],
				}),
			).toBe('/users/42?tab=profile&include=roles&include=teams')
			expect(routes.categories.get()).toBe('/categories')
			expect(routes.lang('pt').categories.get()).toBe('/pt/categories')
			expect(routes.files.get()).toBe('/files')
			expect(routes.files.splat('a', 'b').get()).toBe('/files/a/b')
			expect(routes.admin.get()).toBe('/admin')
		},
	},
	{
		name: 'react-router',
		router: 'react-router',
		exampleDir: 'examples/e2e/react-router',
		routesDir: 'examples/e2e/react-router/app/routes',
		assert: (routes) => {
			expect(routes.get()).toBe('/')
			expect(
				routes.team.teamId('design').projects.projectId('roadmap').get({
					view: 'timeline',
					expand: ['tasks', 'owners'],
				}),
			).toBe('/team/design/projects/roadmap?view=timeline&expand=tasks&expand=owners')
			expect(routes.pricing.get()).toBe('/pricing')
			expect(routes.locale('en').pricing.get()).toBe('/en/pricing')
			expect(routes.docs.get()).toBe('/docs')
			expect(routes.docs.splat('api', 'v1').get()).toBe('/docs/api/v1')
			expect(routes.users.get()).toBe('/users')
		},
	},
]

describe('examples e2e', () => {
	test.each(cases)(
		'generates valid routes for $name',
		({ name, router, exampleDir, routesDir, assert }) => {
			const program = createExampleProgram(path.join(rootDir, exampleDir))
			const outputPath = path.join(generatedDir, `${name}.generated.ts`)
			const generated = compile(
				ts,
				program,
				router,
				path.join(rootDir, routesDir),
			)

			fs.mkdirSync(path.dirname(outputPath), { recursive: true })
			fs.writeFileSync(outputPath, generated, 'utf-8')

			try {
				delete require.cache[outputPath]
				const { routes } = require(outputPath)
				assert(routes)
			} finally {
				delete require.cache[outputPath]
				fs.rmSync(outputPath, { force: true })
			}
		},
	)
})

function createExampleProgram(exampleDir: string) {
	const rootNames = collectTypeScriptFiles(exampleDir)
	const compilerOptions: ts.CompilerOptions = {
		baseUrl: exampleDir,
		jsx: ts.JsxEmit.React,
		module: ts.ModuleKind.CommonJS,
		moduleResolution: ts.ModuleResolutionKind.NodeJs,
		noEmit: true,
		paths: {
			'@/*': ['*'],
			'safe-router/helpers': [
				path.join(rootDir, 'src', 'helpers', 'index.ts'),
			],
		},
		skipLibCheck: true,
		target: ts.ScriptTarget.ESNext,
	}

	return ts.createProgram({
		rootNames,
		options: compilerOptions,
	})
}

function collectTypeScriptFiles(dir: string) {
	const files: string[] = []

	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const entryPath = path.join(dir, entry.name)

		if (entry.isDirectory()) {
			collectTypeScriptFiles(entryPath).forEach((file) => {
				files.push(file)
			})
			continue
		}

		if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
			files.push(entryPath)
		}
	}

	return files
}
