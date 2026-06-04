import * as fs from 'node:fs'
import * as path from 'node:path'
import { addRoute, type RouteSegment } from '../routeTree'

export const routesPath = ['pages', 'src/pages']

const PAGE_FILE = /\.(js|jsx|ts|tsx)$/
const RESERVED_PAGE_FILE = /^_(app|document|error)\.(js|jsx|ts|tsx)$/

export function buildTree(
	searchParamsMap: SearchParamsMap,
	dir: string,
): Tree {
	const tree: Tree = {}
	visitPagesDirectory(tree, searchParamsMap, dir, [])
	return tree
}

function visitPagesDirectory(
	tree: Tree,
	searchParamsMap: SearchParamsMap,
	dir: string,
	segments: RouteSegment[],
) {
	const entries = fs.readdirSync(dir, { withFileTypes: true })

	for (const entry of entries) {
		const entryPath = path.join(dir, entry.name)

		if (entry.isFile() && isPageFile(entry.name)) {
			const fileSegment = path.basename(entry.name, path.extname(entry.name))
			const routeSegments =
				fileSegment === 'index'
					? segments
					: [...segments, parsePagesSegment(fileSegment)]

			addRoute(tree, routeSegments, searchParamsMap[entryPath])
			continue
		}

		if (entry.isDirectory()) {
			visitPagesDirectory(tree, searchParamsMap, entryPath, [
				...segments,
				parsePagesSegment(entry.name),
			])
		}
	}
}

function isPageFile(fileName: string) {
	return PAGE_FILE.test(fileName) && !RESERVED_PAGE_FILE.test(fileName)
}

function parsePagesSegment(segment: string): RouteSegment {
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
