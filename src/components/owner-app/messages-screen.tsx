'use client';

import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Plus, MessageCircle, Inbox, Search, Sparkles, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAppStore } from '@/store/use-app-store';

interface MessageItem {
  id: string;
  recipientName: string;
  recipientAvatar: string;
  lastMessage: string;
  time: string;
  channel: 'whatsapp' | 'in-app';
  read: boolean;
  recipientId: string;
  recipientPhone: string;
}

// Demo data fallback
const DEMO_MESSAGES: MessageItem[] = [
  { id: 'm1', recipientName: 'Vikram Singh', recipientAvatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Vikram', lastMessage: 'Hi, I will pay the rent by tomorrow.', time: '10:30 AM', channel: 'whatsapp', read: true, recipientId: 't1', recipientPhone: '+919123456789' },
  { id: 'm2', recipientName: 'Ananya Reddy', recipientAvatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Ananya', lastMessage: 'Rent reminder: ₹14,000 is due.', time: '9:15 AM', channel: 'whatsapp', read: false, recipientId: 't2', recipientPhone: '+919123456790' },
  { id: 'm3', recipientName: 'Rohan Mehta', recipientAvatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Rohan', lastMessage: 'WiFi issue has been resolved.', time: 'Yesterday', channel: 'in-app', read: true, recipientId: 't3', recipientPhone: '+919123456791' },
  { id: 'm4', recipientName: 'Sneha Joshi', recipientAvatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Sneha', lastMessage: 'Thank you for the welcome!', time: 'Yesterday', channel: 'whatsapp', read: true, recipientId: 't4', recipientPhone: '+919123456792' },
  { id: 'm5', recipientName: 'Karthik Nair', recipientAvatar: 'https://api.dicebear.com/9.x/avataaars/svg?seed=Karthik', lastMessage: 'Maintenance visit scheduled for Monday.', time: '2 days ago', channel: 'in-app', read: false, recipientId: 't5', recipientPhone: '+919123456793' },
  { id: 'm6', recipientName: 'All Tenants', recipientAvatar: '', lastMessage: 'House rules reminder sent to 8 tenants.', time: '3 days ago', channel: 'whatsapp', read: true, recipientId: '', recipientPhone: '' },
];

export default function MessagesScreen() {
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const { currentUser, setCurrentView, setNewMessageContext } = useAppStore();
  const senderId = currentUser?.id || 'owner-1';

  // Fetch messages from API
  const { data: apiMessages, isLoading } = useQuery({
    queryKey: ['messages', senderId],
    queryFn: async () => {
      const res = await fetch(`/api/messages?senderId=${encodeURIComponent(senderId)}`);
      if (!res.ok) throw new Error('Failed to fetch messages');
      const json = await res.json();
      if (json.data && Array.isArray(json.data) && json.data.length > 0) {
        return json.data.map((m: Record<string, unknown>) => ({
          id: m.id,
          recipientName: m.recipientName || m.recipientId || 'Unknown',
          recipientAvatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(String(m.recipientName || m.id))}`,
          lastMessage: m.message || m.content || m.title || 'No message content',
          time: m.createdAt ? new Date(m.createdAt as string).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Recently',
          channel: m.channel === 'WHATSAPP' ? 'whatsapp' : 'in-app',
          read: m.status === 'READ',
          recipientId: m.recipientId || '',
          recipientPhone: m.recipientPhone || '',
        })) as MessageItem[];
      }
      return null;
    },
  });

  // Use API data or fall back to demo
  const allMessages: MessageItem[] = apiMessages || DEMO_MESSAGES;

  const filtered = useMemo(() => {
    let result = allMessages;
    if (filter === 'whatsapp') result = result.filter((m) => m.channel === 'whatsapp');
    if (filter === 'in-app') result = result.filter((m) => m.channel === 'in-app');
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter((m) => m.recipientName.toLowerCase().includes(q) || m.lastMessage.toLowerCase().includes(q));
    }
    return result;
  }, [filter, search, allMessages]);

  const unreadCount = allMessages.filter(m => !m.read).length;

  const handleNewMessage = () => {
    setNewMessageContext(null);
    setCurrentView('NEW_MESSAGE');
  };

  const handleAIDraft = () => {
    setCurrentView('AI_CHAT');
  };

  const handleMessageClick = (msg: MessageItem) => {
    if (msg.recipientId) {
      setNewMessageContext({
        recipientId: msg.recipientId,
        recipientName: msg.recipientName,
        recipientPhone: msg.recipientPhone,
      });
      setCurrentView('NEW_MESSAGE');
    }
  };

  return (
    <div className="px-4 py-4 space-y-3">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          placeholder="Search messages..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10 h-10 rounded-xl text-sm"
        />
      </div>

      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {isLoading ? 'Loading...' : `${filtered.length} messages`}
          {unreadCount > 0 && (
            <Badge className="ml-1.5 bg-red-500 text-white text-[10px] px-1.5 h-4 border-0">{unreadCount} new</Badge>
          )}
        </p>
        <div className="flex gap-2">
          <button
            onClick={handleAIDraft}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-violet-500/10 text-violet-600 text-sm font-medium min-h-[44px] hover:bg-violet-500/15 transition-colors"
          >
            <Sparkles className="size-4" />
            AI Draft
          </button>
          <button
            onClick={handleNewMessage}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-teal text-white text-sm font-medium min-h-[44px] hover:bg-brand-teal/90 transition-colors"
          >
            <Plus className="size-4" />
            New
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <Tabs value={filter} onValueChange={setFilter}>
        <TabsList className="w-full h-9 rounded-xl">
          <TabsTrigger value="all" className="flex-1 text-xs rounded-lg">All</TabsTrigger>
          <TabsTrigger value="whatsapp" className="flex-1 text-xs rounded-lg">
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-green-500" />
              WhatsApp
            </span>
          </TabsTrigger>
          <TabsTrigger value="in-app" className="flex-1 text-xs rounded-lg">
            <span className="flex items-center gap-1">
              <Inbox className="size-3" />
              In-App
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 text-brand-teal animate-spin" />
          <span className="ml-2 text-sm text-muted-foreground">Loading messages...</span>
        </div>
      )}

      {/* Message List */}
      {!isLoading && (
        <div className="space-y-2">
          {filtered.map((msg, i) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03, duration: 0.2 }}
            >
              <Card
                className="border-0 shadow-sm cursor-pointer hover:shadow-md transition-all active:scale-[0.99]"
                onClick={() => handleMessageClick(msg)}
              >
                <CardContent className="p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="relative shrink-0">
                      <Avatar className="size-11">
                        <AvatarImage src={msg.recipientAvatar} alt={msg.recipientName} />
                        <AvatarFallback className="bg-brand-teal/10 text-brand-teal text-xs font-semibold">
                          {msg.recipientName.charAt(0)}
                        </AvatarFallback>
                      </Avatar>
                      {!msg.read && (
                        <div className="absolute -top-0.5 -right-0.5 size-3 bg-brand-teal rounded-full border-2 border-background" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <p className={`text-sm ${!msg.read ? 'font-semibold text-foreground' : 'font-medium text-foreground'} truncate`}>{msg.recipientName}</p>
                        <span className="text-[10px] text-muted-foreground shrink-0 ml-2">{msg.time}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <p className={`text-xs truncate ${!msg.read ? 'text-foreground' : 'text-muted-foreground'}`}>{msg.lastMessage}</p>
                      </div>
                    </div>
                    <div className="shrink-0 ml-1">
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 h-5 ${
                          msg.channel === 'whatsapp'
                            ? 'border-green-300 text-green-600 bg-green-50'
                            : 'border-blue-300 text-blue-600 bg-blue-50'
                        }`}
                      >
                        {msg.channel === 'whatsapp' ? (
                          <span className="flex items-center gap-0.5">
                            <span className="size-2 rounded-full bg-green-500" />
                            WA
                          </span>
                        ) : (
                          <span className="flex items-center gap-0.5">
                            <MessageCircle className="size-2.5" />
                            App
                          </span>
                        )}
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}

          {filtered.length === 0 && (
            <div className="text-center py-12">
              <Inbox className="size-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">No messages found</p>
            </div>
          )}
        </div>
      )}

      <div className="h-4" />
    </div>
  );
}
