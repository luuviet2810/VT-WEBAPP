import { useParams } from 'react-router-dom'
import WebsiteBuilderWorkspace from './editor/WebsiteBuilderWorkspace'

export default function WebsiteBuilderPage() {
  const { siteId } = useParams<{ siteId?: string }>()
  return <WebsiteBuilderWorkspace mode="admin" initialSiteId={siteId} />
}
