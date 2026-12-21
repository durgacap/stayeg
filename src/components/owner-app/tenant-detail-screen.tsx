'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Phone, Mail, MapPin, Calendar, BedDouble, IndianRupee, MessageCircle, Loader2 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';
import { getWhatsAppLink } from '@/lib/whatsapp';
import { DEMO_TENANTS } from './tenants-screen';

interface TenantItem {
  id: string;
  name: string;
  phone: string;
  email: string;
  pgName: string;
  room: string;
  bed: number;
  rent: number;
  status: string;
  checkIn: string;
  avatar: string;
}

export default function TenantDetailScreen() {
  const { currentUser, selectedTenantId, setNewMessageContext, setCurrentView, showToast } = useAppStore();
  const ownerId = currentUser?.id || 'owner-1';

  // Fetch the specific tenant from API
  const { data: apiTenant, isLoading } = useQuery({
    queryKey: ['tenant', selectedTenantId, ownerId],
    queryFn: async () => {
      if (!selectedTenantId) return null;
      const res = await fetch(`/api/tenants?id=${encodeURIComponent(selectedTenantId)}&ownerId=${encodeURIComponent(ownerId)}`);
      if (!res.ok) throw new Error('Failed to fetch tenant');
      const json = await res.json();
      if (json.success && json.data) {
        const t = json.data;
        return {
          id: t.id,
          name: t.name,
          phone: t.phone,
          email: t.email || '',
          pgName: t.pgId || 'StayEg PG',
          room: t.roomId || '-',
          bed: 1,
          rent: t.rentAmount || 0,
          status: t.status || 'ACTIVE',
          checkIn: t.checkInDate || new Date().toISOString(),
          avatar: `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(String(t.name))}`,
        } as TenantItem;
      }
      return null;
    },
    enabled: !!selectedTenantId,
  });

  // Use API data or fall back to demo data
  const tenant: TenantItem | undefined = useMemo(() => {
    if (apiTenant) return apiTenant;
    if (!selectedTenantId) return undefined;
    return DEMO_TENANTS.find((t) => t.id === selectedTenantId);
  }, [apiTenant, selectedTenantId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="size-6 text-brand-teal animate-spin" />
        <span className="ml-2 text-sm text-muted-foreground">Loading tenant details...</span>
      </div>
    );
  }

  if (!tenant) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-sm text-muted-foreground">Tenant not found</p>
        <Button variant="outline" onClick={() => setCurrentView('TENANTS')} className="mt-4 rounded-xl">
          Back to Tenants
        </Button>
      </div>
    );
  }

  const handleWhatsApp = () => {
    const link = getWhatsAppLink(tenant.phone, `Hi ${tenant.name.split(' ')[0]}, this is regarding your stay at ${tenant.pgName}.`);
    window.open(link, '_blank');
  };

  const handleMessage = () => {
    setNewMessageContext({
      recipientId: tenant.id,
      recipientName: tenant.name,
      recipientPhone: tenant.phone,
    });
    setCurrentView('NEW_MESSAGE');
  };

  const handleCall = () => {
    window.open(`tel:${tenant.phone}`, '_self');
  };

  const infoItems = [
    { icon: MapPin, label: 'PG', value: tenant.pgName },
    { icon: BedDouble, label: 'Room', value: `${tenant.room} · Bed ${tenant.bed}` },
    { icon: Calendar, label: 'Check-in', value: new Date(tenant.checkIn).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) },
    { icon: IndianRupee, label: 'Rent', value: `₹${tenant.rent.toLocaleString()}/mo` },
    { icon: Mail, label: 'Email', value: tenant.email },
    { icon: Phone, label: 'Phone', value: tenant.phone.replace('+91', '') },
  ];

  const recentMessages = [
    { text: 'Rent reminder sent', time: '2 days ago', channel: 'WhatsApp' },
    { text: 'Maintenance scheduled', time: '5 days ago', channel: 'In-App' },
    { text: 'Welcome message sent', time: '2 weeks ago', channel: 'WhatsApp' },
  ];

  return (
    <div className="px-4 py-4 space-y-4">
      {/* Profile Card */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <Card className="border-0 shadow-sm">
          <CardContent className="p-6 text-center">
            <Avatar className="size-20 mx-auto mb-3">
              <AvatarImage src={tenant.avatar} alt={tenant.name} />
              <AvatarFallback className="bg-brand-teal/10 text-brand-teal text-2xl font-bold">
                {tenant.name.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <h2 className="text-lg font-bold text-foreground">{tenant.name}</h2>
            <p className="text-sm text-muted-foreground">{tenant.pgName} · Room {tenant.room}</p>
            <Badge
              className={`mt-2 text-xs ${
                tenant.status === 'ACTIVE'
                  ? 'bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-600 hover:bg-amber-500/20'
              }`}
            >
              {tenant.status}
            </Badge>
          </CardContent>
        </Card>
      </motion.div>

      {/* Action Buttons */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.3 }}
        className="grid grid-cols-3 gap-3"
      >
        <Button
          onClick={handleCall}
          variant="outline"
          className="h-12 rounded-xl flex-col gap-1"
        >
          <Phone className="size-5 text-blue-500" />
          <span className="text-xs">Call</span>
        </Button>
        <Button
          onClick={handleWhatsApp}
          variant="outline"
          className="h-12 rounded-xl flex-col gap-1"
        >
          <svg viewBox="0 0 24 24" className="size-5 text-green-600" fill="currentColor">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
          <span className="text-xs">WhatsApp</span>
        </Button>
        <Button
          onClick={handleMessage}
          variant="outline"
          className="h-12 rounded-xl flex-col gap-1"
        >
          <MessageCircle className="size-5 text-brand-teal" />
          <span className="text-xs">Message</span>
        </Button>
      </motion.div>

      {/* Info Details */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.3 }}
      >
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-foreground mb-3">Details</h3>
            <div className="space-y-3">
              {infoItems.map((item) => (
                <div key={item.label} className="flex items-center gap-3">
                  <div className="size-8 rounded-lg bg-muted flex items-center justify-center shrink-0">
                    <item.icon className="size-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-muted-foreground">{item.label}</p>
                    <p className="text-sm font-medium text-foreground truncate">{item.value}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Recent Messages */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.3 }}
      >
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold text-foreground mb-3">Recent Messages</h3>
            <div className="space-y-3">
              {recentMessages.map((msg, i) => (
                <div key={i} className="flex items-center justify-between py-1">
                  <div>
                    <p className="text-sm text-foreground">{msg.text}</p>
                    <p className="text-xs text-muted-foreground">{msg.time}</p>
                  </div>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    {msg.channel}
                  </Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Rent Status */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.3 }}
      >
        <Card className="border-0 shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Monthly Rent</p>
                <p className="text-lg font-bold text-foreground">₹{tenant.rent.toLocaleString()}</p>
              </div>
              <Badge className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20">
                Paid
              </Badge>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
