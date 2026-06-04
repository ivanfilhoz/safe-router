import * as fs from 'node:fs'
import * as path from 'node:path'
import { addRoute, type RouteSegment } from '../routeTree'

export const routesPath = ['app/routes']

const ROUTE_FILE = /\.(js|jsx|ts|tsx)$/

export function buildTree(
	searchParamsMap: SearchParamsMap,
	dir: string,
): Tree {
	const tree: Tree = {}
	visitFlatRoutesDirectory(tree, searchParamsMap, dir, dir)
	return tree
}

function visitFlatRoutesDirectory(
	tree: Tree,
	searchParamsMap: SearchParamsMap,
	rootDir: string,
	dir: string,
) {
	const entries = fs.readdirSync(dir, { withFileTypes: true })

	for (const entry of entries) {
		const entryPath = path.join(dir, entry.name)

		if (entry.isDirectory()) {
			visitFlatRoutesDirectory(tree, searchParamsMap, rootDir, entryPath)
			continue
		}

		if (!entry.isFile() || !ROUTE_FILE.test(entry.name)) continue

		const routeId = getRouteId(rootDir, entryPath)
		const segments = parseFlatRouteId(routeId)
		addRoute(tree, segments, searchParamsMap[entryPath])
	}
}

function getRouteId(rootDir: string, filePath: string) {
	const relativePath = path.relative(rootDir, filePath)
	const parsedPath = path.parse(relativePath)
	const routePath =
		parsedPath.name === 'route' ? parsedPath.dir : path.join(parsedPath.dir, parsedPath.name)

	return routePath.split(path.sep).filter(Boolean).join('.')
}

function parseFlatRouteId(routeId: string) {
	const segments: RouteSegment[] = []

	for (const segment of routeId.split('.')) {
		const parsedSegment = parseFlatRouteSegment(segment)

		if (parsedSegment) {
			segments.push(parsedSegment)
		}
	}

	return segments
}

function parseFlatRouteSegment(segment: string): RouteSegment | null {
	if (segment === '_index') return null
	if (segment.startsWith('_')) return null

	const optionalMatch = segment.match(/^\((.+)\)$/)
	if (optionalMatch) {
		return {
			...parseRequiredFlatRouteSegment(optionalMatch[1]),
			optional: true,
		}
	}

	return parseRequiredFlatRouteSegment(segment)
}

function parseRequiredFlatRouteSegment(segment: string): RouteSegment {
	const urlSegment = segment.endsWith('_') ? segment.slice(0, -1) : segment

	if (urlSegment === '$') {
		return { name: 'splat', type: 'optionalCatchAll', optional: true }
	}

	if (urlSegment.startsWith('$')) {
		return { name: urlSegment.slice(1), type: 'dynamic' }
	}

	return { name: unescapeSegment(urlSegment), type: 'static' }
}

function unescapeSegment(segment: string) {
	return segment.replace(/\[(.+)\]/g, '$1')
}
