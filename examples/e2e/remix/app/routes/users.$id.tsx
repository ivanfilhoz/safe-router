import type { CreateSearchParams } from '@/routes.generated'

export type LoaderData = {
	searchParams: CreateSearchParams<{ tab: string; include?: string[] }>
}

export default function UserRoute() {
	return null
}
