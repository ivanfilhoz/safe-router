import type { CreateSearchParams } from '@/routes.generated'

export type Props = {
	searchParams: CreateSearchParams<{ ref: string; tags?: string[] }>
}

export default function AboutPage() {
	return null
}
