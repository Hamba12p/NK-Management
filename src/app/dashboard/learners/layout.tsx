import { requireHubRole } from '@/lib/hub/server'
export default async function LearnersLayout({ children }: { children: React.ReactNode }) {
  await requireHubRole(['admin','manager','dpo'])
  return children
}
