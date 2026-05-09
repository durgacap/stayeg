'use client';

import { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Send, Sparkles, User, Bot, ArrowUp, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { useAppStore } from '@/store/use-app-store';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

const QUICK_QUESTIONS = [
  'Draft a rent reminder',
  'How to handle late payments?',
  'Welcome message for new tenant',
];

export default function AIChatScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'Hi! I\'m your StayEg AI assistant. I can help you draft messages, manage tenants, and handle common PG situations. Ask me anything!',
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const { showToast } = useAppStore();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (text?: string) => {
    const messageText = text || input.trim();
    if (!messageText || loading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: messageText,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMsg].map((m) => ({
            role: m.role,
            content: m.content,
          })),
          userId: 'owner-1',
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const aiMsg: ChatMessage = {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          content: data.response || 'Sorry, I couldn\'t generate a response. Please try again.',
          timestamp: new Date(),
        };
        setMessages((prev) => [...prev, aiMsg]);
      } else {
        // Fallback response
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            role: 'assistant',
            content: 'I\'m having trouble connecting right now. Please try again in a moment.',
            timestamp: new Date(),
          },
        ]);
      }
    } catch {
      // Offline fallback
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-${Date.now()}`,
          role: 'assistant',
          content: 'I\'m currently offline. Here\'s a helpful template for your request:\n\n' + getOfflineResponse(messageText),
          timestamp: new Date(),
        },
      ]);
    }

    setLoading(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-3.5rem)]">
      {/* Chat Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.map((msg) => (
          <motion.div
            key={msg.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex gap-2 ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
          >
            {/* Avatar */}
            <div className={`size-8 rounded-full flex items-center justify-center shrink-0 mt-1 ${
              msg.role === 'user' ? 'bg-brand-teal' : 'bg-muted'
            }`}>
              {msg.role === 'user' ? (
                <User className="size-4 text-white" />
              ) : (
                <Sparkles className="size-4 text-brand-teal" />
              )}
            </div>

            {/* Bubble */}
            <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${
              msg.role === 'user'
                ? 'bg-brand-teal text-white rounded-tr-sm'
                : 'bg-muted text-foreground rounded-tl-sm'
            }`}>
              <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              <p className={`text-[10px] mt-1 ${msg.role === 'user' ? 'text-white/60' : 'text-muted-foreground'}`}>
                {msg.timestamp.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </motion.div>
        ))}

        {/* Loading indicator */}
        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex gap-2 items-start"
          >
            <div className="size-8 rounded-full bg-muted flex items-center justify-center shrink-0">
              <Sparkles className="size-4 text-brand-teal" />
            </div>
            <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-3">
              <div className="flex gap-1">
                <div className="size-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0ms' }} />
                <div className="size-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '150ms' }} />
                <div className="size-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Quick Questions */}
      {messages.length <= 2 && (
        <div className="px-4 pb-2">
          <div className="flex gap-2 overflow-x-auto pb-2">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => handleSend(q)}
                disabled={loading}
                className="px-3 py-2 rounded-xl bg-muted text-xs font-medium text-foreground whitespace-nowrap hover:bg-muted/80 transition-colors min-h-[44px] disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input Area */}
      <div className="px-4 pb-4 pt-2">
        <Card className="border-0 shadow-sm">
          <div className="flex items-center gap-2 p-2">
            <Input
              ref={inputRef}
              type="text"
              placeholder="Ask AI anything..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
              className="flex-1 h-10 border-0 focus-visible:ring-0 text-sm rounded-lg"
            />
            <Button
              onClick={() => handleSend()}
              disabled={!input.trim() || loading}
              size="icon"
              className="h-10 w-10 rounded-xl bg-brand-teal hover:bg-brand-teal/90 shrink-0"
            >
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Send className="size-4" />
              )}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

// Offline fallback responses
function getOfflineResponse(query: string): string {
  const q = query.toLowerCase();
  if (q.includes('rent') && q.includes('reminder')) {
    return `Hi {{name}},\n\nThis is a reminder that your rent of ₹{{amount}} for {{pgName}} is due on {{date}}.\n\nPlease make the payment at your earliest convenience. You can pay via UPI to the number provided or hand over the cash to the manager.\n\nIf you have already paid, please share the screenshot.\n\nThank you!\n- StayEg`;
  }
  if (q.includes('late payment') || q.includes('late rent')) {
    return `Here are tips for handling late payments:\n\n1. Send a gentle reminder first (WhatsApp or in-app)\n2. Follow up with a call after 2 days\n3. Apply a late fee if mentioned in the agreement\n4. For recurring issues, have a direct conversation\n5. As a last resort, serve a notice per rental agreement\n\nWould you like me to draft a reminder message?`;
  }
  if (q.includes('welcome')) {
    return `Hi {{name}},\n\nWelcome to {{pgName}}! 🎉\n\nWe're excited to have you. Here are some quick details:\n- Your Room: {{room}}\- Check-in Date: {{date}}\- Rent: ₹{{amount}}/month\n- Mess Timing: Breakfast 7-9 AM, Lunch 12-2 PM, Dinner 7-9 PM\n- WiFi Password: Available at reception\n- Emergency Contact: {{phone}}\n\nRules:\n- No visitors after 10 PM\n- Keep common areas clean\n- Report maintenance issues immediately\n\nFeel free to reach out for anything. Welcome aboard! 🏠\n\n- StayEg`;
  }
  return `I'd be happy to help with that! Here's a general template you can use:\n\nHi {{name}},\n\n[Your message here]\n\nRegards,\n[Your PG Name]\n- StayEg\n\nTip: Use {{name}}, {{amount}}, {{pgName}}, {{room}} as placeholders.`;
}
