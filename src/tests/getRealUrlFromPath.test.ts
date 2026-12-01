import { runInNewContext } from 'node:vm'
import { getRealUrlFromPath } from '../service/getRealUrlFromPath'

describe('getRealUrlFromPath', () => {
	test('should get a static node', () => {
		const result = getRealUrlFromPath([['hello', 'static']])
		expect(result).toEqual('"/hello"')
	})

	test('should get a dynamic node', () => {
		const result = getRealUrlFromPath([['hello', 'dynamic']])
		expect(result).toEqual('"/" + [encodeURIComponent(hello)].join(\'/\')')
	})

	test('should get a nested catchAll node', () => {
		const result = getRealUrlFromPath([
			['foo', 'static'],
			['hello', 'catchAll'],
		])
		expect(result).toEqual(
			'"/" + ["foo", foo_hello.map(encodeURIComponent).join(\'/\')].join(\'/\')',
		)
	})

	test('should get a nested optional catchAll node', () => {
		const result = getRealUrlFromPath([
			['docs', 'static'],
			['slug', 'optionalCatchAll'],
		])
		expect(result).toEqual(
			'"/" + ["docs", ...docs_slug.map(encodeURIComponent)].join(\'/\')',
		)
	})

	test.each([
		['summer/sale', 'summer%2Fsale'],
		['size?large#details', 'size%3Flarge%23details'],
		['user guides', 'user%20guides'],
		['café', 'caf%C3%A9'],
		['100%', '100%25'],
		['already%20encoded', 'already%2520encoded'],
		["O'Brien", "O'Brien"],
		['', ''],
	])('encodes the raw parameter %j as one segment', (raw, encoded) => {
		const expression = getRealUrlFromPath([
			['products', 'static'],
			['id', 'dynamic'],
			['details', 'static'],
		])
		expect(runInNewContext(expression, { products_id: raw })).toBe(
			`/products/${encoded}/details`,
		)
	})

	test.each(['catchAll', 'optionalCatchAll'] as const)(
		'encodes each %s item without encoding structural separators',
		(type) => {
			const expression = getRealUrlFromPath([
				['docs', 'static'],
				['slug', type],
			])
			expect(
				runInNewContext(expression, {
					docs_slug: ['user guides', 'café/intro', 'version?2#top', '100%'],
				}),
			).toBe('/docs/user%20guides/caf%C3%A9%2Fintro/version%3F2%23top/100%25')
			expect(runInNewContext(expression, { docs_slug: [] })).toBe(
				type === 'catchAll' ? '/docs/' : '/docs',
			)
		},
	)

	test('keeps dynamic ancestors when optional catch-all is empty or populated', () => {
		const expression = getRealUrlFromPath([
			["team's docs", 'static'],
			['id', 'dynamic'],
			['slug', 'optionalCatchAll'],
		])
		for (const slug of [[], ['first page']]) {
			expect(
				runInNewContext(expression, {
					team_s_docs_id: 'a/b',
					team_s_docs_id_slug: slug,
				}),
			).toBe("/team's docs/a%2Fb" + (slug.length ? '/first%20page' : ''))
		}
	})

	test('keeps a root URL for an empty optional catch-all', () => {
		expect(
			runInNewContext(getRealUrlFromPath([['slug', 'optionalCatchAll']]), {
				slug: [],
			}),
		).toBe('/')
	})

	test.each(["O'Brien", 'say "hello"', 'team `notes`', 'files\\notes'])(
		'escapes the static segment %j in static and mixed paths',
		(name) => {
			expect(runInNewContext(getRealUrlFromPath([[name, 'static']]))).toBe(
				`/${name}`,
			)
			expect(
				runInNewContext(
					getRealUrlFromPath([
						['id', 'dynamic'],
						[name, 'static'],
					]),
					{ id: 'a/b' },
				),
			).toBe(`/a%2Fb/${name}`)
		},
	)
})
