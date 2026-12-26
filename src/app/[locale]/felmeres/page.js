import { redirect } from 'next/navigation';

// No document lists: the project cards on the dashboard replace them
export default function Page() {
  redirect('/dashboard');
}
