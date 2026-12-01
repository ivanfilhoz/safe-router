import { exampleTree } from '../mocks/tree'
import { compileRoutes } from '../service/compileRoutes'

describe('compileRoutes', () => {
	test('should compile a static root tree', () => {
		const tree: Tree = {
			__type: 'static',
		}

		const result = compileRoutes(tree)
		expect(result).toEqual(
			`{
  /**
   * @returns /
   */
  get: buildRoute("/"),
}`,
		)
	})

	test('should compile the example tree', () => {
		const result = compileRoutes(exampleTree)
		expect(result).toEqual(
			`{
  /**
   * @returns /
   */
  get: buildRoute("/"),
  about: {
    /**
     * @returns /about
     */
    get: buildRoute("/about"),
  },
  products: {
    /**
     * @returns /products
     */
    get: buildRoute("/products"),
    summary: {
      /**
       * @returns /products/summary
       */
      get: buildRoute("/products/summary"),
    },
    id: (products_id: string) => ({
      /**
       * @returns /products/{id}
       */
      get: buildRoute("/" + ["products", encodeURIComponent(products_id)].join('/')),
      details: {
        /**
         * @returns /products/{id}/details
         */
        get: buildRoute<{ tab: string, page?: string[] }>("/" + ["products", encodeURIComponent(products_id), "details"].join('/')),
      },
    }),
  },
  hello: {
    params: (...hello_params: string[]) => ({
      /**
       * @returns /hello/{params[0]}/{params[1]}/...
       */
      get: buildRoute("/" + ["hello", hello_params.map(encodeURIComponent).join('/')].join('/')),
    }),
  },
  api: {
    /**
     * @returns /api
     */
    get: buildRoute("/api"),
    apiRoute: (...api_apiRoute: string[]) => ({
      /**
       * @returns /api/{apiRoute[0]}/{apiRoute[1]}/...
       */
      get: buildRoute("/" + ["api", api_apiRoute.map(encodeURIComponent).join('/')].join('/')),
    }),
  },
}`,
		)
	})

	test('should compile optional catch-all routes', () => {
		const tree: Tree = {
			docs: {
				__type: 'static',
				__route: true,
				slug: {
					__type: 'optionalCatchAll',
					__route: true,
				},
			},
		}

		const result = compileRoutes(tree)
		expect(result).toEqual(
			`{
  docs: {
    /**
     * @returns /docs
     */
    get: buildRoute("/docs"),
    slug: (...docs_slug: string[]) => ({
      /**
       * @returns /docs/{slug[0]}/{slug[1]}/...
       */
      get: buildRoute("/" + ["docs", ...docs_slug.map(encodeURIComponent)].join('/')),
    }),
  },
}`,
		)
	})

	test('should quote generated type properties for non-identifier names', () => {
		const tree: Tree = {
			auth: {
				__type: 'static',
				__route: true,
				'sign-in': {
					__type: 'optionalCatchAll',
					__route: true,
					__searchParams: {
						'utm-source': {
							type: 'string',
							optional: true,
						},
					},
				},
			},
		}

		const result = compileRoutes(tree)
		expect(result).toContain('"sign-in": (...auth_sign_in: string[]) => ({')
		expect(result).toContain('get: buildRoute<{ "utm-source"?: string }>(')
	})
})
