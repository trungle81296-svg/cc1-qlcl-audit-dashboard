import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CloudConfig } from '../types/audit';

const STORAGE_KEY = 'cc1_qlcl_cloud_config_v1';

export function getStoredCloudConfig(): CloudConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

  if (envUrl && envKey) {
    return { supabaseUrl: envUrl, supabaseAnonKey: envKey };
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CloudConfig>;
        return {
          supabaseUrl: (parsed.supabaseUrl || '').trim(),
          supabaseAnonKey: (parsed.supabaseAnonKey || '').trim(),
        };
      }
    } catch {
      // Ignore malformed localStorage
    }
  }

  return { supabaseUrl: '', supabaseAnonKey: '' };
}

export function hasEnvCloudConfig(): boolean {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  return Boolean(envUrl && envKey);
}

export function saveStoredCloudConfig(config: CloudConfig): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      supabaseUrl: config.supabaseUrl.trim(),
      supabaseAnonKey: config.supabaseAnonKey.trim(),
    }),
  );
  cachedClient = null;
  cachedKey = '';
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getStoredCloudConfig();
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) return null;

  const key = `${cfg.supabaseUrl}::${cfg.supabaseAnonKey}`;
  if (!cachedClient || cachedKey !== key) {
    cachedClient = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { persistSession: false },
    });
    cachedKey = key;
  }
  return cachedClient;
}

export function isCloudConfigured(): boolean {
  const cfg = getStoredCloudConfig();
  return Boolean(cfg.supabaseUrl && cfg.supabaseAnonKey);
}

export async function testSupabaseConnection(config?: CloudConfig): Promise<{ ok: boolean; message: string }> {
  const target = config || getStoredCloudConfig();
  if (!target.supabaseUrl || !target.supabaseAnonKey) {
    return { ok: false, message: 'Chưa nhập Supabase URL và Anon Key.' };
  }

  try {
    const client = createClient(target.supabaseUrl.trim(), target.supabaseAnonKey.trim(), {
      auth: { persistSession: false },
    });
    const { error } = await client.from('audit_projects').select('id', { head: true, count: 'exact' });
    if (error) {
      return {
        ok: false,
        message: `Kết nối được Supabase nhưng chưa chạy SQL schema (bảng audit_projects): ${error.message}`,
      };
    }
    return { ok: true, message: 'Kết nối Supabase Cloud & bảng dữ liệu thành công!' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Không thể kết nối tới Supabase.',
    };
  }
}
