'use client';

import { HelpCircle } from 'lucide-react';
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover';

interface FieldTooltipProps {
  text: string;
}

export function FieldTooltip({ text }: FieldTooltipProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center justify-center size-4 rounded-full bg-muted text-muted-foreground hover:bg-brand-teal/10 hover:text-brand-teal transition-colors shrink-0 ml-1"
          aria-label={text}
        >
          <HelpCircle className="size-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" className="w-56 text-xs p-2.5">
        <p className="text-muted-foreground">{text}</p>
      </PopoverContent>
    </Popover>
  );
}
