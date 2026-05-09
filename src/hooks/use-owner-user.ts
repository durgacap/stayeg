'use client';

import { useQuery } from '@tanstack/react-query';

interface OwnerUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  avatar?: string;
  city?: string;
}

export function useOwnerUser() {
  const { data: ownerUser, isLoading: isLoadingOwner, isError: isErrorOwner, error: ownerError, refetch: refetchOwner } = useQuery<OwnerUser | null>({
    queryKey: ['owner-user'],
    queryFn: async () => {
      const res = await fetch('/api/auth?role=OWNER');
      if (!res.ok) throw new Error('Failed to fetch owner profile');
      const users = await res.json();
      return users[0] || null;
    },
    retry: 2,
    staleTime: 5 * 60 * 1000,
  });

  return {
    ownerUser,
    ownerId: ownerUser?.id || null,
    isLoadingOwner,
    isErrorOwner,
    ownerError,
    refetchOwner,
  };
}
