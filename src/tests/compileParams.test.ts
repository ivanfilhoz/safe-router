import { exampleTree } from '../mocks/tree'
import { compileParams } from '../service/compileParams'

describe('compileParams', () => {
	test('serializes route keys containing apostrophes', () => {
		const result = compileParams({
			"O'Brien": {
				__type: 'static',
				id: { __type: 'dynamic' },
			},
		})
		expect(result).toContain(`"O'Brien": never`)
		expect(result).toContain(`"O'Brien.id": { id: string }`)
	})

	test('should compile a static root tree', () => {
		const tree: Tree = {
			__type: 'static',
		}

		const result = compileParams(tree)
		expect(result).toEqual(
			`{
  '.': never
}`,
		)
	})

	test('should compile the example tree', () => {
		const result = compileParams(exampleTree)
		expect(result).toEqual(
			`{
  '.': never
  "about": never
  "products": never
  "products.summary": never
  "products.id": { id: string }
  "products.id.details": { id: string }
  "hello.params": { params: string[] }
  "api": never
  "api.apiRoute": { apiRoute: string[] }
}`,
		)
	})

	test('should skip non-routable intermediate nodes and type optional catch-all params', () => {
		const tree: Tree = {
			blog: {
				__type: 'static',
				__route: false,
				slug: {
					__type: 'dynamic',
					__route: true,
				},
			},
			docs: {
				__type: 'static',
				__route: true,
				slug: {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
		}

		const result = compileParams(tree)
		expect(result).toEqual(
			`{
  '.': never
  "blog.slug": { slug: string }
  "docs": never
  "docs.slug": { slug?: string[] }
}`,
		)
	})

	test('should quote route param names that are not valid TypeScript identifiers', () => {
		const tree: Tree = {
			auth: {
				__type: 'static',
				__route: true,
				'sign-in': {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
		}

		const result = compileParams(tree)
		expect(result).toEqual(
			`{
  '.': never
  "auth": never
  "auth.sign-in": { "sign-in"?: string[] }
}`,
		)
	})
})
