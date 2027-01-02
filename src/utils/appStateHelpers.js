import { createEmptyEntry, loadDraftEntry, scaleStatusValue } from '@/utils/storage';
import {
  sanitizeAvatarsMap,
  sanitizeBroadcastsList,
  sanitizeEntriesMap,
} from '@/utils/schema';

export function buildInitialDraft(initialState, today) {
  const targetMax = initialState.theme === 'prts' ? 135 : 100;
  const existing = initialState.entries?.[today];
  const savedDraft = loadDraftEntry();

  if (savedDraft && savedDraft.date === today && savedDraft.entry) {
    const existingUpdatedAt = existing?.updatedAt ? Date.parse(existing.updatedAt) : 0;
    const draftSavedAt = Number(savedDraft.savedAt) || 0;
    if (!existing || (draftSavedAt > 0 && draftSavedAt > existingUpdatedAt)) {
      return {
        entry: {
          ...createEmptyEntry(today, initialState.theme),
          ...savedDraft.entry,
          date: today,
          statusValue: scaleStatusValue(
            savedDraft.entry.statusValue,
            savedDraft.entry.statusMax || 100,
            targetMax
          ),
          statusMax: targetMax,
        },
        restored: true,
      };
    }
  }

  if (existing) {
    return {
      entry: {
        ...existing,
        statusValue: scaleStatusValue(existing.statusValue, existing.statusMax || 100, targetMax),
        statusMax: targetMax,
      },
      restored: false,
    };
  }

  return { entry: createEmptyEntry(today, initialState.theme), restored: false };
}

export function toBroadcastSnapshot(record) {
  if (!record || !record.text?.trim()) return null;
  return {
    id: record.id || '',
    text: record.text,
    personaId: record.personaId || '',
    personaName: record.personaName || '',
    model: record.model || '',
    source: record.source || 'api',
    createdAt: record.createdAt || '',
    weatherSummary: record.weatherSummary || '',
  };
}

export function attachBroadcastForDate(entry, broadcasts, dateKey) {
  const latest = (broadcasts || []).find((b) => b && b.date === dateKey && b.text?.trim());
  const snapshot = toBroadcastSnapshot(latest);
  if (snapshot) {
    return { ...entry, savedBroadcast: snapshot };
  }
  return entry;
}

export function mergeHeavyRecords(idbData, legacyData) {
  const mergedEntries = { ...(idbData?.entries || {}) };
  for (const [dateKey, legacyEntry] of Object.entries(legacyData?.entries || {})) {
    const existing = mergedEntries[dateKey];
    if (!existing) {
      mergedEntries[dateKey] = legacyEntry;
      continue;
    }
    const idbTime = existing.updatedAt ? Date.parse(existing.updatedAt) || 0 : 0;
    const legacyTime = legacyEntry.updatedAt ? Date.parse(legacyEntry.updatedAt) || 0 : 0;
    if (legacyTime >= idbTime) {
      mergedEntries[dateKey] = legacyEntry;
    }
  }

  const seenBroadcasts = new Set();
  const mergedBroadcasts = [];
  for (const list of [legacyData?.broadcasts || [], idbData?.broadcasts || []]) {
    for (const item of list) {
      if (!item || !item.id || seenBroadcasts.has(item.id)) continue;
      seenBroadcasts.add(item.id);
      mergedBroadcasts.push(item);
    }
  }

  const mergedAvatars = {
    ...(idbData?.avatars || {}),
    ...(legacyData?.avatars || {}),
  };

  return {
    entries: sanitizeEntriesMap(mergedEntries),
    broadcasts: sanitizeBroadcastsList(mergedBroadcasts, [], { limit: 30 }),
    avatars: sanitizeAvatarsMap(mergedAvatars),
  };
}
