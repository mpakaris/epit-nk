'use client';

import { useParams } from 'next/navigation';
import UserList from './UserList';

// Phone: the list, or the opened user. Desktop: both side by side.
export default function UsersSplit({ children }) {
  const { id } = useParams();
  return (
    <div className={`sa-split${id ? ' sa-split-open' : ''}`}>
      <div className="sa-split-list"><UserList /></div>
      <div className="sa-split-detail">{children}</div>
    </div>
  );
}
