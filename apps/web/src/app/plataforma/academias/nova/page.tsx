import type { Metadata } from 'next';
import { NewAcademyView } from '../../../../components/platform/new-academy-view';
import { ptBR } from '../../../../i18n';

export const metadata: Metadata = { title: `${ptBR.platform.newAcademy} | ${ptBR.brand.name}` };

export default function Page() {
  return <NewAcademyView />;
}
