import UserDetail from '@/components/superadmin/UserDetail';

export default async function UserPage({ params }) {
  const { id } = await params;
  return <UserDetail key={id} id={id} />;
}
