import { requireHubRole, TEACHING_ROLES } from '@/lib/hub/server'
export default async function ClassesLayout({ children }: { children: React.ReactNode }) {
  await requireHubRole(TEACHING_ROLES)
  return children
}
