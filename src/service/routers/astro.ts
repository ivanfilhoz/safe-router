import * as fs from 'node:fs'
import * as path from 'node:path'
import { addRoute, type RouteSegment } from '../routeTree'

export const routesPath = ['src/pages']

const ROUTE_FILE = /\.(astro|md|mdx|js|ts)$/

export function buildTree(
	searchParamsMap: SearchParamsMap,
	dir: string,
): Tree {
	const tree: Tree = {}
	visitAstroDirectory(tree, searchParamsMap, dir, [])
	return tree
}

function visitAstroDirectory(
	tree: Tree,
	searchParamsMap: SearchParamsMap,
	dir: string,
	segments: RouteSegment[],
) {
	const entries = fs.readdirSync(dir, { withFileTypes: true })

	for (const entry of entries) {
		const entryPath = path.join(dir, entry.name)

		if (entry.isFile() && ROUTE_FILE.test(entry.name)) {
			const fileSegment = path.basename(entry.name, path.extname(entry.name))
			const routeSegments =
				fileSegment === 'index'
					? segments
					: [...segments, parseAstroSegment(fileSegment)]

			addRoute(tree, routeSegments, searchParamsMap[entryPath])
			continue
		}

		if (entry.isDirectory()) {
			visitAstroDirectory(tree, searchParamsMap, entryPath, [
				...segments,
				parseAstroSegment(entry.name),
			])
		}
	}
}

function parseAstroSegment(segment: string): RouteSegment {
	const restMatch = segment.match(/^\[\.\.\.(.+)\]$/)
	if (restMatch) {
		return {
			name: restMatch[1],
			type: 'optionalCatchAll',
			optional: true,
		}
	}

	const dynamicMatch = segment.match(/^\[(.+)\]$/)
	if (dynamicMatch) {
		return { name: dynamicMatch[1], type: 'dynamic' }
	}

	return { name: segment, type: 'static' }
}
