import * as fs from 'node:fs'
import * as path from 'node:path'
import { addRoute, type RouteSegment } from '../routeTree'

export const routesPath = ['app', 'src/app']

const PAGE_FILE = /^page\.(js|jsx|ts|tsx)$/
const ROUTE_FILE = /^route\.(js|ts)$/

export function buildTree(
	searchParamsMap: SearchParamsMap,
	dir: string,
): Tree {
	const tree: Tree = {}
	visitAppDirectory(tree, searchParamsMap, dir, [])
	return tree
}

function visitAppDirectory(
	tree: Tree,
	searchParamsMap: SearchParamsMap,
	dir: string,
	segments: RouteSegment[],
) {
	const entries = fs.readdirSync(dir, { withFileTypes: true })

	for (const entry of entries) {
		const entryPath = path.join(dir, entry.name)

		if (entry.isFile() && isRouteFile(entry.name)) {
			addRoute(tree, segments, searchParamsMap[entryPath])
			continue
		}

		if (!entry.isDirectory()) continue

		const parsedSegment = parseAppSegment(entry.name)
		if (parsedSegment === 'ignored') continue

		visitAppDirectory(
			tree,
			searchParamsMap,
			entryPath,
			parsedSegment ? [...segments, parsedSegment] : segments,
		)
	}
}

function isRouteFile(fileName: string) {
	return PAGE_FILE.test(fileName) || ROUTE_FILE.test(fileName)
}

function parseAppSegment(segment: string): RouteSegment | null | 'ignored' {
	if (segment.startsWith('_')) return 'ignored'
	if (segment.startsWith('@')) return null
	if (/^\(.+\)$/.test(segment)) return null

	const intercepted = segment.match(/^\((?:\.\.\.|\.\.|\.)\)(.*)$/)
	if (intercepted) {
		return parseUrlSegment(intercepted[1])
	}

	const nestedIntercepted = segment.match(/^(?:\(\.\.\))*\((?:\.\.\.|\.)\)(.*)$/)
	if (nestedIntercepted) {
		return parseUrlSegment(nestedIntercepted[1])
	}

	return parseUrlSegment(segment)
}

function parseUrlSegment(segment: string): RouteSegment {
	const optionalCatchAllMatch = segment.match(/^\[\[\.\.\.(.+)\]\]$/)
	if (optionalCatchAllMatch) {
		return {
			name: optionalCatchAllMatch[1],
			type: 'optionalCatchAll',
			optional: true,
		}
	}

	const catchAllMatch = segment.match(/^\[\.\.\.(.+)\]$/)
	if (catchAllMatch) {
		return { name: catchAllMatch[1], type: 'catchAll' }
	}

	const dynamicMatch = segment.match(/^\[(.+)\]$/)
	if (dynamicMatch) {
		return { name: dynamicMatch[1], type: 'dynamic' }
	}

	return { name: segment, type: 'static' }
}
