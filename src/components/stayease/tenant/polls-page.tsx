'use client';

/**
 * PollsPage — "What's Next" feature polls. StayEg asks users about upcoming
 * plans (community building, payment gateway benefits, app updates); members
 * vote and can add a comment. Results update live.
 */

import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BarChart3, CheckCircle2, MessageSquareQuote, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppStore } from '@/store/use-app-store';
import { authFetch, isDemoMode } from '@/lib/api-client';
import { toast } from '@/lib/toast';

interface PollOption { id: string; label: string; votes?: number }
interface FeaturePoll {
  id: string; title: string; description: string; category: string; emoji: string;
  options: PollOption[]; active: boolean; closesAt: string | null;
  totalResponses: number; myResponse?: { optionId: string; comment: string; at: string } | null;
}

export default function PollsPage() {
  const { goBack, setCurrentView, isLoggedIn } = useAppStore();
  const [polls, setPolls] = useState<FeaturePoll[] | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await authFetch('/api/feature-polls');
      if (!res.ok) throw new Error();
      const d = await res.json();
      setPolls(d.polls || []);
      // Pre-fill selections with existing responses
      const sel: Record<string, string> = {};
      const cmts: Record<string, string> = {};
      for (const p of d.polls || []) {
        if (p.myResponse) { sel[p.id] = p.myResponse.optionId; cmts[p.id] = p.myResponse.comment || ''; }
      }
      setSelected(sel);
      setComments(cmts);
    } catch {
      toast.error('Could not load polls');
      setPolls([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const vote = async (poll: FeaturePoll) => {
    const optionId = selected[poll.id];
    if (!optionId) { toast.error('Choose an option first'); return; }
    if (!isLoggedIn || isDemoMode()) {
      toast.info('Please login to vote — your response shapes the roadmap');
      setCurrentView('LOGIN');
      return;
    }
    setSubmitting(poll.id);
    try {
      const res = await authFetch('/api/feature-polls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pollId: poll.id, optionId, comment: comments[poll.id] || '' }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error || 'Failed to vote');
      toast.success(payload.updated ? 'Response updated — thank you!' : 'Vote recorded — thank you!');
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to vote');
    } finally {
      setSubmitting(null);
    }
  };

  return (
    <div className="@container max-w-3xl mx-auto px-4 md:px-6 py-4 md:py-6 space-y-5">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="icon" onClick={goBack} aria-label="Go back"><ArrowLeft className="size-4" /></Button>
        <div>
          <h1 className="text-lg md:text-xl font-bold flex items-center gap-2"><BarChart3 className="size-5 text-brand-teal" /> What&apos;s Next at StayEg</h1>
          <p className="text-xs text-muted-foreground">Vote on upcoming features — community, payments, updates. Your response decides the roadmap.</p>
        </div>
      </div>

      {polls === null ? (
        <div className="space-y-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}</div>
      ) : polls.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">No active polls right now.</div>
      ) : (
        polls.map((poll) => {
          const myOpt = poll.myResponse?.optionId || selected[poll.id];
          const hasVoted = !!poll.myResponse;
          return (
            <section key={poll.id} className="rounded-2xl border border-border/60 bg-card p-4 md:p-6 space-y-4" aria-label={poll.title}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold flex items-center gap-2"><span aria-hidden>{poll.emoji}</span> {poll.title}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{poll.description}</p>
                </div>
                <span className="shrink-0 flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground">
                  <Users className="size-3" /> {poll.totalResponses}
                </span>
              </div>

              <div className="space-y-2" role="radiogroup" aria-label={`Options for ${poll.title}`}>
                {poll.options.map((o) => {
                  const votes = o.votes || 0;
                  const pct = poll.totalResponses > 0 ? Math.round((votes / poll.totalResponses) * 100) : 0;
                  const isMine = myOpt === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      role="radio"
                      aria-checked={isMine}
                      onClick={() => setSelected((s) => ({ ...s, [poll.id]: o.id }))}
                      className={`w-full rounded-xl border p-3 text-left transition-colors relative overflow-hidden ${isMine ? 'border-brand-teal' : 'border-border/60 hover:border-brand-teal/50'}`}
                    >
                      {hasVoted && (
                        <div className="absolute inset-y-0 left-0 bg-brand-teal/8" style={{ width: `${pct}%` }} aria-hidden />
                      )}
                      <div className="relative flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-sm font-medium">
                          {isMine && <CheckCircle2 className="size-4 shrink-0 text-brand-teal" />}
                          {o.label}
                        </span>
                        {hasVoted && <span className="text-xs font-semibold text-brand-teal">{pct}%</span>}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor={`cmt-${poll.id}`} className="flex items-center gap-1.5 text-xs"><MessageSquareQuote className="size-3.5" /> Add a comment (optional)</Label>
                <Textarea
                  id={`cmt-${poll.id}`}
                  rows={2}
                  maxLength={500}
                  value={comments[poll.id] || ''}
                  onChange={(e) => setComments((c) => ({ ...c, [poll.id]: e.target.value }))}
                  placeholder="Tell us more about what you need…"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] text-muted-foreground">
                  {hasVoted ? `You responded ${new Date(poll.myResponse!.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}. You can change your response anytime.` : poll.closesAt ? `Open until ${new Date(poll.closesAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}` : 'Active poll'}
                </p>
                <Button size="sm" onClick={() => vote(poll)} disabled={submitting === poll.id}>
                  {submitting === poll.id ? 'Saving…' : hasVoted ? 'Update response' : 'Submit response'}
                </Button>
              </div>
            </section>
          );
        })
      )}

      <div className="rounded-2xl border border-border/60 bg-muted/30 p-4 text-center">
        <p className="text-xs text-muted-foreground">Have an idea that&apos;s not listed? <button onClick={() => setCurrentView('FEEDBACK')} className="font-semibold text-brand-teal hover:underline">Send us a suggestion</button> — popular ideas get built first.</p>
      </div>
    </div>
  );
}
