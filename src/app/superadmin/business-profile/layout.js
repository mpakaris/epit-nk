import Tabs from '@/components/superadmin/businessProfile/Tabs';

export default function BusinessProfileLayout({ children }) {
  return (
    <>
      <Tabs />
      {children}
    </>
  );
}
