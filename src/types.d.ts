type NodeType = 'static' | 'dynamic' | 'catchAll' | 'optionalCatchAll'
type NodeSearchParams = {
	[key: string]: {
		type: 'string' | 'array'
		optional: boolean
	}
}

type SearchParamsMap = {
	[key: string]: NodeSearchParams
}

type Tree = {
	__type?: NodeType
	__route?: boolean
	__searchParams?: NodeSearchParams
	[key: string]: key extends '__type'
		? NodeType
		: key extends '__route'
			? boolean
		: key extends '__searchParams'
			? NodeSearchParams
			: Tree
}

type Path = Array<[string, NodeType | undefined]>
