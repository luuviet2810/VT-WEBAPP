import { getDatabasePool } from '../database/index.js';
import { getEventDefinition } from './eventRegistry.js';
import type {
  DbQueryExecutor,
  EventSoundOverride,
  NotificationEventType,
  NotificationSettingsRecord,
} from './types.js';

function readRuntimeEnv(
  key: string,
  env?: Record<string, string | undefined>,
): string | undefined {
  if (env && env !== process.env) {
    return env[key];
  }
  const denoEnvGet = (globalThis as any)?.Deno?.env?.get;
  if (typeof denoEnvGet === 'function') {
    try {
      const val = denoEnvGet(key);
      if (val !== undefined) return val;
    } catch {
      // ignore if --allow-env is scoped
    }
  }
  return (env ?? process.env)[key];
}

export function isNotificationHubEnabled(
  env?: Record<string, string | undefined>,
): boolean {
  return readRuntimeEnv('ENABLE_TELEGRAM_NOTIFICATION_HUB', env) === 'true';
}

export function isEventAllowedByEnv(
  eventType: NotificationEventType,
  env?: Record<string, string | undefined>,
): boolean {
  const only = (readRuntimeEnv('NOTIFICATION_ONLY_EVENTS', env) || '').trim();
  if (!only) return true;
  const allowed = new Set(only.split(',').map((s) => s.trim()).filter(Boolean));
  return allowed.has(eventType);
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettingsRecord = {
  id: 1,
  enabled: true,
  silentHoursEnabled: false,
  silentStartHour: 22,
  silentEndHour: 7,
  defaultSoundMode: 'normal',
  timezone: 'Asia/Seoul',
  eventConfigs: {},
};

export async function getNotificationSettings(
  db: DbQueryExecutor = getDatabasePool(),
): Promise<NotificationSettingsRecord> {
  const res = await db.query<any>(
    `SELECT id, enabled, silent_hours_enabled, silent_start_hour, silent_end_hour,
            default_sound_mode, timezone, event_configs, updated_at
     FROM public.notification_settings
     WHERE id = 1`,
  );

  const row = res.rows[0];
  if (!row) {
    return { ...DEFAULT_NOTIFICATION_SETTINGS };
  }

  return {
    id: Number(row.id),
    enabled: Boolean(row.enabled),
    silentHoursEnabled: Boolean(row.silent_hours_enabled),
    silentStartHour: Number(row.silent_start_hour ?? 22),
    silentEndHour: Number(row.silent_end_hour ?? 7),
    defaultSoundMode: row.default_sound_mode || 'normal',
    timezone: row.timezone || 'Asia/Seoul',
    eventConfigs: (row.event_configs && typeof row.event_configs === 'object'
      ? row.event_configs
      : {}) as Partial<Record<NotificationEventType, EventSoundOverride>>,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  };
}

export function isEventEnabledInSettings(
  eventType: NotificationEventType,
  settings: NotificationSettingsRecord,
): boolean {
  if (!settings.enabled) return false;
  const override = settings.eventConfigs?.[eventType];
  if (override && typeof override.enabled === 'boolean') {
    return override.enabled;
  }
  return getEventDefinition(eventType).defaultEnabled;
}

function getHourInTimezone(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone,
    }).formatToParts(date);
    const hourStr = parts.find((p) => p.type === 'hour')?.value;
    const h = Number(hourStr);
    if (Number.isFinite(h)) return h === 24 ? 0 : h;
  } catch {
    // Fallback sang Asia/Seoul nếu timezone cấu hình sai
  }
  return (date.getUTCHours() + 9) % 24;
}

export function isWithinSilentHours(
  settings: NotificationSettingsRecord,
  now: Date = new Date(),
): boolean {
  if (!settings.silentHoursEnabled) return false;
  const hour = getHourInTimezone(now, settings.timezone || 'Asia/Seoul');
  const start = settings.silentStartHour;
  const end = settings.silentEndHour;
  if (start === end) return false;
  if (start < end) {
    return hour >= start && hour < end;
  }
  // Khoảng qua đêm (ví dụ 22h -> 07h)
  return hour >= start || hour < end;
}

export function resolveSilentDelivery(
  eventType: NotificationEventType,
  settings: NotificationSettingsRecord,
  now: Date = new Date(),
): { disableNotification: boolean; reason: string } {
  const def = getEventDefinition(eventType);
  const override = settings.eventConfigs?.[eventType];

  if (override?.soundMode === 'silent') {
    return { disableNotification: true, reason: 'event_silent_override' };
  }
  if (override?.soundMode === 'normal') {
    const useQuiet = override.respectQuietHours ?? def.respectsQuietHours;
    if (useQuiet && isWithinSilentHours(settings, now)) {
      return { disableNotification: true, reason: 'quiet_hours' };
    }
    return { disableNotification: false, reason: 'event_normal_override' };
  }

  if (settings.defaultSoundMode === 'silent' || def.defaultSoundMode === 'silent') {
    return { disableNotification: true, reason: 'default_silent' };
  }

  if (
    (settings.defaultSoundMode === 'respect_quiet_hours' || def.respectsQuietHours) &&
    isWithinSilentHours(settings, now)
  ) {
    return { disableNotification: true, reason: 'quiet_hours' };
  }

  return { disableNotification: false, reason: 'normal' };
}
