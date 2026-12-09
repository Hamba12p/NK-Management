import { requireHubRole } from '@/lib/hub/server'
export default async function VolunteersLayout({ children }: { children: React.ReactNode }) {
  await requireHubRole(['admin','manager'])
  return children
}
