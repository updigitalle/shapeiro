import { AcademyDetailView } from '../../../../components/platform/academy-detail-view';

export default async function AcademyPage({ params }: { params: Promise<{ id: string }> }) {
  return <AcademyDetailView id={(await params).id} />;
}
