import { getRealUrlFromPath } from '../service/getRealUrlFromPath'

describe('getRealUrlFromPath', () => {
	test('should get a static node', () => {
		const result = getRealUrlFromPath([['hello', 'static']])
		expect(result).toEqual("'/hello'")
	})

	test('should get a dynamic node', () => {
		const result = getRealUrlFromPath([['hello', 'dynamic']])
		expect(result).toEqual('`/${hello}`')
	})

	test('should get a nested catchAll node', () => {
		const result = getRealUrlFromPath([
			['foo', 'static'],
			['hello', 'catchAll'],
		])
		expect(result).toEqual("`/foo/${foo_hello.join('/')}`")
	})

	test('should get a nested optional catchAll node', () => {
		const result = getRealUrlFromPath([
			['docs', 'static'],
			['slug', 'optionalCatchAll'],
		])
		expect(result).toEqual(
			"docs_slug.length ? `/docs/${docs_slug.join('/')}` : '/docs'",
		)
	})
})
