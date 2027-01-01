import { Persona } from './types';

export interface PersonaLabels {
  name: string;
  tierLabel: string;
  shortDescription: string;
}

export const PERSONA_LABELS: Record<Persona, PersonaLabels> = {
  [Persona.SENPAI]: {
    name: 'Senpai',
    tierLabel: 'Gentle',
    shortDescription: 'Warm nudge before and at time-up via banner and notification.',
  },
  [Persona.SENSEI]: {
    name: 'Sensei',
    tierLabel: 'Firm',
    shortDescription: 'Full-screen overlay and Home exit. One extension up to 5 min with a reason.',
  },
  [Persona.SHIFU]: {
    name: 'Shifu',
    tierLabel: 'Strict',
    shortDescription: '15-minute cooldown lock. Emergency unlock needs a full sentence + 30s wait (max 2/day).',
  },
};

export const SHIFU_COMMITMENT_SENTENCE =
  'I am choosing to bypass Shifu for a genuine urgent need.';
export const EMERGENCY_UNLOCK_MAX_PER_DAY = 2;
export const EMERGENCY_UNLOCK_WAIT_SECONDS = 30;

export function checkInPrompt(persona: Persona, appLabel: string): string {
  switch (persona) {
    case Persona.SENPAI:
      return `Quick check—what's the mission in ${appLabel}, and how long?`;
    case Persona.SENSEI:
      return `State your purpose in ${appLabel}, and set your clock.`;
    case Persona.SHIFU:
      return `Strict hours. Name your task and your limit—no drift.`;
  }
}

export function warningPrompt(persona: Persona): string {
  switch (persona) {
    case Persona.SENPAI:
      return 'One minute left. Wrap up what you started.';
    case Persona.SENSEI:
      return 'Sixty seconds left. Finish what you came for.';
    case Persona.SHIFU:
      return 'One minute remaining. Close it before cooldown begins.';
  }
}

export function expiredPrompt(persona: Persona, appLabel: string, minutes: number): string {
  switch (persona) {
    case Persona.SENPAI:
      return `Time's up on ${appLabel}. Good call if you head back now.`;
    case Persona.SENSEI:
      return `Sensei says time's up. ${minutes} minutes on ${appLabel}—back to your day.`;
    case Persona.SHIFU:
      return `Session over. ${appLabel} is resting for 15 minutes.`;
  }
}

export function cooldownPrompt(remainingLabel: string): string {
  return `Still on cooldown (${remainingLabel} left). Your next task is waiting.`;
}

export function formatDurationMs(ms: number): string {
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
