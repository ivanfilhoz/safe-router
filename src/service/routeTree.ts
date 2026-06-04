export type RouteSegment = {
	name: string
	type?: NodeType
	optional?: boolean
}

export function addRoute(
	tree: Tree,
	segments: RouteSegment[],
	searchParams?: NodeSearchParams,
) {
	const variants = expandOptionalSegments(segments)

	for (const variant of variants) {
		addRouteVariant(tree, variant, searchParams)
	}
}

function expandOptionalSegments(segments: RouteSegment[]) {
	return segments.reduce<RouteSegment[][]>(
		(variants, segment) => {
			if (!segment.optional) {
				return variants.map((variant) => [...variant, segment])
			}

			return variants.flatMap((variant) => [
				variant,
				[...variant, { ...segment, optional: false }],
			])
		},
		[[]],
	)
}

function addRouteVariant(
	tree: Tree,
	segments: RouteSegment[],
	searchParams?: NodeSearchParams,
) {
	let node = tree

	if (segments.length === 0) {
		markRoute(node, 'static', searchParams)
		return
	}

	for (const [index, segment] of segments.entries()) {
		const isLeaf = index === segments.length - 1
		const type = segment.type ?? 'static'

		if (!node[segment.name]) {
			node[segment.name] = {}
		}

		node = node[segment.name] as Tree

		if (isLeaf) {
			markRoute(node, type, searchParams)
		} else if (!node.__type) {
			node.__type = type
			node.__route = false
		}
	}
}

function markRoute(
	node: Tree,
	type: NodeType,
	searchParams?: NodeSearchParams,
) {
	node.__type = type
	node.__route = true

	if (searchParams) {
		node.__searchParams = searchParams
	}
}
