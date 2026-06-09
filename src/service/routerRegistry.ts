import {
	routesPath as astroRoutesPath,
	buildTree as buildAstroTree,
} from './routers/astro'
import {
	buildTree as buildNextjsAppTree,
	routesPath as nextjsAppRoutesPath,
} from './routers/nextjs-app'
import {
	buildTree as buildNextjsPagesTree,
	routesPath as nextjsPagesRoutesPath,
} from './routers/nextjs-pages'
import {
	buildTree as buildReactRouterTree,
	routesPath as reactRouterRoutesPath,
} from './routers/react-router'
import {
	buildTree as buildRemixTree,
	routesPath as remixRoutesPath,
} from './routers/remix'

export type RouterName =
	| 'astro'
	| 'nextjs-app'
	| 'nextjs-pages'
	| 'react-router'
	| 'remix'

type RouterAdapter = {
	routesPath: string[]
	buildTree: (searchParamsMap: SearchParamsMap, routesDir: string) => Tree
}

export const DEFAULT_ROUTER: RouterName = 'nextjs-app'

const routerAdapters: Record<RouterName, RouterAdapter> = {
	astro: {
		buildTree: buildAstroTree,
		routesPath: astroRoutesPath,
	},
	'nextjs-app': {
		buildTree: buildNextjsAppTree,
		routesPath: nextjsAppRoutesPath,
	},
	'nextjs-pages': {
		buildTree: buildNextjsPagesTree,
		routesPath: nextjsPagesRoutesPath,
	},
	'react-router': {
		buildTree: buildReactRouterTree,
		routesPath: reactRouterRoutesPath,
	},
	remix: {
		buildTree: buildRemixTree,
		routesPath: remixRoutesPath,
	},
}

export function getRouterAdapter(routerName: string) {
	if (!isRouterName(routerName)) return null
	return routerAdapters[routerName]
}

export function getAvailableRouterNames() {
	return Object.keys(routerAdapters) as RouterName[]
}

function isRouterName(routerName: string): routerName is RouterName {
	return routerName in routerAdapters
}
