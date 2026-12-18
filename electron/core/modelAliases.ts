import type { RoleBinding } from './types.ts';

export const ASTRA_MODEL_ID = 'gpt-6.3-astra';
const retiredModelIds = new Set(['gpt-6.2-sol', 'gpt-6.1-terra', 'gpt-6.2-astra']);

export function canonicalModelId(id: string): string {
  return id === 'sol' || id === 'terra' || retiredModelIds.has(id) ? 'astra' : id;
}

export function normalizeModelBinding<Binding extends Partial<RoleBinding> & { finalAuditorModelSpecId?: string }>(binding: Binding): Binding {
  const next = { ...binding };
  for (const key of ['modelSpecId', 'fallbackModelSpecId', 'finalAuditorModelSpecId'] as const) {
    const id = binding[key];
    if (id) next[key] = canonicalModelId(id);
  }
  if ((next.modelSpecId ?? next.finalAuditorModelSpecId) === 'astra' && next.customModelOverride && retiredModelIds.has(next.customModelOverride)) {
    delete next.customModelOverride;
  }
  return next;
}
