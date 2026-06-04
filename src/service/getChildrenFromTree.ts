export const getChildrenFromTree = (node: Tree) => {
	const { __type, __route, __searchParams, ...children } = node
	return children as Record<string, Tree>
}
