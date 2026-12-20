import type { Metadata } from 'next';
import { InviteView } from '../../../components/auth/invite-view';
import { ptBR } from '../../../i18n';

export const metadata: Metadata = { title: ptBR.brand.name, referrer: 'no-referrer' };

export default async function ConvitePage({ params }: { params: Promise<{ token: string }> }) {
  return <InviteView token={(await params).token} />;
}
