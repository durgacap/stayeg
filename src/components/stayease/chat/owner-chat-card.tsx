'use client';

/**
 * StayEg — Tenant-side "Chat with PG Owner" card.
 * Resolves the tenant's PG owner via /api/chat?mode=my-owner and opens the
 * shared ChatThread. Rendered on the tenant Support page.
 */

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { authFetch } from '@/lib/api-client';
import ChatThread from '@/components/stayease/chat/chat-thread';

interface OwnerInfo {
  id: string;
  name: string;
  phone: string | null;
  avatar: string | null;
}

export default function OwnerChatCard({ currentUserId }: { currentUserId: string }) {
  const [open, setOpen] = useState(false);

  const { data: owner, isLoading } = useQuery({
    queryKey: ['tenant-my-owner', currentUserId],
    queryFn: async () => {
      const res = await authFetch('/api/chat?mode=my-owner');
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) return (json.data as OwnerInfo | null) || null;
      return null;
    },
    enabled: !!currentUserId,
  });

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-teal/10">
              <MessageCircle className="size-5 text-brand-teal" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">Chat with your PG Owner</p>
              <p className="text-xs text-muted-foreground truncate">
                {isLoading ? 'Finding your owner...' : owner ? owner.name : 'No PG owner connected yet'}
              </p>
            </div>
          </div>
          {owner && (
            <Button
              size="sm"
              variant={open ? 'outline' : 'default'}
              className="shrink-0 h-8 text-xs"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
            >
              {open ? (
                <>
                  Close <ChevronUp className="size-3.5 ml-1" aria-hidden="true" />
                </>
              ) : (
                <>
                  Open Chat <ChevronDown className="size-3.5 ml-1" aria-hidden="true" />
                </>
              )}
            </Button>
          )}
        </div>

        {open && owner && currentUserId && (
          <ChatThread
            selfId={currentUserId}
            otherUserId={owner.id}
            otherName={owner.name}
            otherSub="Your PG Owner"
            otherPhone={owner.phone}
            className="h-[320px] rounded-xl border border-border/60"
          />
        )}

        {!isLoading && !owner && (
          <p className="text-xs text-muted-foreground">
            Once your PG owner confirms your booking, you can message them right here.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
