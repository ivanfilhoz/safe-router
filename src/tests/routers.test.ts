import mock from 'mock-fs'
import { buildTree as buildAstroTree } from '../service/routers/astro'
import { buildTree as buildNextjsAppTree } from '../service/routers/nextjs-app'
import { buildTree as buildNextjsPagesTree } from '../service/routers/nextjs-pages'
import { buildTree as buildReactRouterTree } from '../service/routers/react-router'
import { buildTree as buildRemixTree } from '../service/routers/remix'

describe('router adapters', () => {
	afterEach(() => {
		mock.restore()
	})

	test('nextjs-app supports route groups, private folders, parallel routes, and optional catch-all routes', () => {
		mock({
			'/app': {
				'page.tsx': '',
				'(marketing)': {
					about: {
						'page.tsx': '',
					},
				},
				_components: {
					card: {
						'page.tsx': '',
					},
				},
				'@modal': {
					'(.)login': {
						'page.tsx': '',
					},
				},
				docs: {
					'[[...slug]]': {
						'page.tsx': '',
					},
				},
			},
		})

		expect(buildNextjsAppTree({}, '/app')).toEqual({
			__type: 'static',
			__route: true,
			about: {
				__type: 'static',
				__route: true,
			},
			login: {
				__type: 'static',
				__route: true,
			},
			docs: {
				__type: 'static',
				__route: true,
				slug: {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
		})
	})

	test('nextjs-pages supports direct page files and optional catch-all routes', () => {
		mock({
			'/pages': {
				'index.tsx': '',
				'about.tsx': '',
				blog: {
					'[slug].tsx': '',
				},
				shop: {
					'[[...slug]].tsx': '',
				},
				'_app.tsx': '',
			},
		})

		expect(buildNextjsPagesTree({}, '/pages')).toEqual({
			__type: 'static',
			__route: true,
			about: {
				__type: 'static',
				__route: true,
			},
			blog: {
				__type: 'static',
				__route: false,
				slug: {
					__type: 'dynamic',
					__route: true,
				},
			},
			shop: {
				__type: 'static',
				__route: true,
				slug: {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
		})
	})

	test('astro supports route files, dynamic files, and rest parameters', () => {
		mock({
			'/src/pages': {
				'index.astro': '',
				'about.astro': '',
				blog: {
					'[slug].astro': '',
				},
				sequences: {
					'[...path].astro': '',
				},
			},
		})

		expect(buildAstroTree({}, '/src/pages')).toEqual({
			__type: 'static',
			__route: true,
			about: {
				__type: 'static',
				__route: true,
			},
			blog: {
				__type: 'static',
				__route: false,
				slug: {
					__type: 'dynamic',
					__route: true,
				},
			},
			sequences: {
				__type: 'static',
				__route: true,
				path: {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
		})
	})

	test('react-router supports flat routes, dynamic segments, optional segments, and splats', () => {
		mock({
			'/app/routes': {
				'_index.tsx': '',
				'about.tsx': '',
				'($lang).categories.tsx': '',
				'files.$.tsx': '',
				'users.$id.tsx': '',
			},
		})

		expect(buildReactRouterTree({}, '/app/routes')).toEqual({
			__type: 'static',
			__route: true,
			about: {
				__type: 'static',
				__route: true,
			},
			categories: {
				__type: 'static',
				__route: true,
			},
			lang: {
				__type: 'dynamic',
				__route: false,
				categories: {
					__type: 'static',
					__route: true,
				},
			},
			files: {
				__type: 'static',
				__route: true,
				splat: {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
			users: {
				__type: 'static',
				__route: false,
				id: {
					__type: 'dynamic',
					__route: true,
				},
			},
		})
	})

	test('remix uses the same flat route conventions as react-router', () => {
		mock({
			'/app/routes': {
				'files.$.tsx': '',
			},
		})

		expect(buildRemixTree({}, '/app/routes')).toEqual({
			files: {
				__type: 'static',
				__route: true,
				splat: {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
		})
	})
})
