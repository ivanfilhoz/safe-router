import ts from 'typescript'
import { createMockProgram } from '../mocks/program'
import { buildSearchParamsMap } from '../service/buildSearchParamsMap'

// Paths to the files
const routeFileName = 'route.ts'

// Sample TypeScript code to parse (main file)
const routeSourceCode = `
import { CreateSearchParams } from 'safe-router/helpers'

type Props = {
  searchParams: CreateSearchParams<{ tab: string; page?: string[] }>
}

export default function ProductsPage({ searchParams }: Props) {
  // ...
}
`

describe('buildSearchParamsMap', () => {
	test('should generate a search params map', async () => {
		const program = createMockProgram({
			[routeFileName]: routeSourceCode,
		})

		const searchParamsMap = buildSearchParamsMap(ts, program)
		expect(searchParamsMap).toEqual({
			[routeFileName]: {
				tab: {
					type: 'string',
					optional: false,
				},
				page: {
					type: 'array',
					optional: true,
				},
			},
		} satisfies SearchParamsMap)
	})

	test('should support CreateSearchParams re-exported from generated routes', async () => {
		const program = createMockProgram({
			[routeFileName]: routeSourceCode.replace(
				"'safe-router/helpers'",
				"'@/routes.generated'",
			),
		})

		const searchParamsMap = buildSearchParamsMap(ts, program)
		expect(searchParamsMap).toEqual({
			[routeFileName]: {
				tab: {
					type: 'string',
					optional: false,
				},
				page: {
					type: 'array',
					optional: true,
				},
			},
		} satisfies SearchParamsMap)
	})

	test('should support CreateSearchParams re-exported from a wrapper module', async () => {
		const program = createMockProgram({
			[routeFileName]: routeSourceCode.replace(
				"import { CreateSearchParams } from 'safe-router/helpers'",
				"import { CreateSearchParams } from './routes'",
			),
			'routes.ts': `
export type { CreateSearchParams } from 'safe-router/helpers'
`,
		})

		const searchParamsMap = buildSearchParamsMap(ts, program)
		expect(searchParamsMap).toEqual({
			[routeFileName]: {
				tab: {
					type: 'string',
					optional: false,
				},
				page: {
					type: 'array',
					optional: true,
				},
			},
		} satisfies SearchParamsMap)
	})

	test('should support aliases that wrap CreateSearchParams', async () => {
		const program = createMockProgram({
			[routeFileName]: routeSourceCode
				.replace(
					"import { CreateSearchParams } from 'safe-router/helpers'",
					"import { AppSearchParams } from './routes'",
				)
				.replace(
					'CreateSearchParams<{ tab: string; page?: string[] }>',
					'LocalSearchParams<{ tab: string; page?: string[] }>',
				)
				.replace(
					'type Props = {',
					'type LocalSearchParams<T extends Record<string, string | string[] | undefined>> = AppSearchParams<T>\n\ntype Props = {',
				),
			'routes.ts': `
import type { CreateSearchParams } from 'safe-router/helpers'

export type AppSearchParams<T extends Record<string, string | string[] | undefined>> = CreateSearchParams<T>
`,
		})

		const searchParamsMap = buildSearchParamsMap(ts, program)
		expect(searchParamsMap).toEqual({
			[routeFileName]: {
				tab: {
					type: 'string',
					optional: false,
				},
				page: {
					type: 'array',
					optional: true,
				},
			},
		} satisfies SearchParamsMap)
	})
})
