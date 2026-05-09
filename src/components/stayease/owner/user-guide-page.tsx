'use client';

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import {
  UserCheck,
  Building2,
  BedDouble,
  Users,
  IndianRupee,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';

interface UserGuidePageProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const steps = [
  {
    step: 1,
    title: 'Get Started',
    description: 'Sign up as a PG owner and verify your account with your email and phone number to unlock all features.',
    icon: UserCheck,
  },
  {
    step: 2,
    title: 'Add Your PG',
    description: 'List your PG property with details like name, address, amenities, gender type, and photos to attract tenants.',
    icon: Building2,
  },
  {
    step: 3,
    title: 'Add Rooms & Beds',
    description: 'Configure room types (single, double, triple sharing) and set bed capacity with monthly rent for each.',
    icon: BedDouble,
  },
  {
    step: 4,
    title: 'Add Tenants',
    description: 'Register your tenants with their details, assign them to specific beds, and manage move-in/out dates.',
    icon: Users,
  },
  {
    step: 5,
    title: 'Track Rent',
    description: 'Monitor rent collection, view pending payments, send reminders, and track payment history for all tenants.',
    icon: IndianRupee,
  },
  {
    step: 6,
    title: 'Manage Complaints',
    description: 'View and resolve tenant issues, update complaint status, and keep your tenants happy with timely responses.',
    icon: MessageSquare,
  },
  {
    step: 7,
    title: 'View Analytics',
    description: 'Track occupancy rates, monthly revenue, gender distribution, and growth trends across all your PGs.',
    icon: TrendingUp,
  },
];

export default function UserGuidePage({ open, onOpenChange }: UserGuidePageProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <span className="size-8 rounded-lg bg-brand-teal/10 flex items-center justify-center">
              <TrendingUp className="size-4 text-brand-teal" />
            </span>
            How to Use This App
          </DialogTitle>
          <DialogDescription>
            Follow these steps to set up and manage your PG properties efficiently.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 mt-1">
          {steps.map((item) => {
            const IconComp = item.icon;
            return (
              <div
                key={item.step}
                className="flex items-start gap-3 p-3 rounded-xl border border-border/60 hover:border-brand-teal/30 hover:bg-brand-teal/[0.03] transition-colors"
              >
                <div className="shrink-0 flex flex-col items-center gap-1">
                  <div className="size-10 rounded-xl bg-brand-teal/10 flex items-center justify-center">
                    <IconComp className="size-5 text-brand-teal" />
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[10px] font-bold px-1.5 py-0 border-brand-teal/30 text-brand-teal"
                  >
                    {item.step}
                  </Badge>
                </div>
                <div className="pt-0.5">
                  <p className="text-sm font-semibold text-foreground">{item.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
