import type { CreateSearchParams } from '@/routes.generated'

export type LoaderData = {
	searchParams: CreateSearchParams<{ view: string; expand?: string[] }>
}

export default function ProjectRoute() {
	return null
}
