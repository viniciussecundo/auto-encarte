import Approve from './approve';

export const metadata = {
  title: 'Aprovação do encarte',
  robots: { index: false, follow: false },
};
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Approve token={token} />;
}
