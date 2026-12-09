import ClassDetail from '@/components/hub/ClassDetail'
export default async function ClassPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  return <ClassDetail classId={sessionId} />
}
