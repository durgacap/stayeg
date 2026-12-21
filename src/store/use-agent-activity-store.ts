'use client';

/**
 * Agent Activity Store — the live feed behind the Workplace Action Window.
 *
 * Every real thing the AI team does in this browser session flows through
 * here: the founder's commands, the tools each agent actually ran (from the
 * chat API's toolCalls), and their replies. The founder SEES how the agents
 * work, step by step, and can discuss any of it right under the feed.
 *
 * Zero cost: in-memory zustand + sessionStorage persistence (survives
 * accidental refreshes, clears with the tab).
 */

import { create } from 'zustand';

export interface AgentAction {
  id: string;
  ts: number;
  agentId: string;
  agentName: string;
  /** command = founder asked; working = agent busy; tool = tool ran; reply = answer. */
  kind: 'command' | 'working' | 'tool' | 'reply';
  text: string;
  tools?: string[];
}

interface AgentActivityState {
  actions: AgentAction[];
  /** Agents with work in flight right now (id -> agent name). */
  working: Record<string, string>;
  push: (a: Omit<AgentAction, 'id' | 'ts'>) => string;
  /** Mark an agent done: drops the 'working' flag. */
  finish: (agentId: string) => void;
  clear: () => void;
}

const MAX_ACTIONS = 120;
const STORAGE_KEY = 'stayeg-agent-activity';

function loadInitial(): AgentAction[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AgentAction[];
    const list = Array.isArray(parsed) ? parsed.slice(-MAX_ACTIONS) : [];
    // A page reload mid-request leaves a dangling "is working…" line in the
    // persisted feed (its reply never arrived on the dead page). Drop every
    // trailing working entry that has no later tool/reply for that agent —
    // the founder must never see a work state that will never end.
    const lastReplyByAgent = new Map<string, number>();
    list.forEach((a, i) => {
      if (a.kind !== 'working') lastReplyByAgent.set(a.agentId, i);
    });
    return list.filter((a, i) => !(a.kind === 'working' && (lastReplyByAgent.get(a.agentId) ?? -1) < i));
  } catch {
    return [];
  }
}

function persist(actions: AgentAction[]) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(actions.slice(-MAX_ACTIONS)));
  } catch { /* storage full — non-critical */ }
}

let seq = 0;
function newId(): string {
  seq += 1;
  return `act-${Date.now()}-${seq}`;
}

export const useAgentActivity = create<AgentActivityState>((set) => ({
  // Hydrate straight from sessionStorage on the client ([] on the server —
  // loadInitial guards typeof window). NEVER call get() during creation.
  actions: loadInitial(),
  working: {},

  push: (a) => {
    const id = newId();
    const entry: AgentAction = { ...a, id, ts: Date.now() };
    set((s) => {
      const working = { ...s.working };
      if (a.kind === 'command' || a.kind === 'working') working[a.agentId] = a.agentName;
      if (a.kind === 'reply') delete working[a.agentId];
      const actions = [...s.actions, entry].slice(-MAX_ACTIONS);
      persist(actions);
      return { actions, working };
    });
    return id;
  },

  finish: (agentId) => {
    set((s) => {
      const working = { ...s.working };
      delete working[agentId];
      return { working };
    });
  },

  clear: () => {
    set({ actions: [], working: {} });
    try { window.sessionStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  },
}));

/** Turn tool names into human-readable action lines for the feed. */
export function toolActionText(tool: string): string {
  const map: Record<string, string> = {
    platform_stats: 'read live platform stats',
    system_health: 'checked system health',
    web_search: 'searched the web',
    social_research: 'researched social media',
    tasks_read: 'read the task board',
    tasks_create: 'created a task',
    tasks_update: 'updated a task',
    free_tools_catalog: 'read the free tools catalog',
    sops_read: 'read the founder\u2019s standing orders',
    projects_read: 'read the project board',
    project_create: 'created a project',
    project_update: 'updated a project',
    project_task_create: 'added a project task',
    project_task_update: 'updated a project task',
    github_overview: 'checked recent commits',
  };
  return map[tool] || `used ${tool.replace(/_/g, ' ')}`;
}
