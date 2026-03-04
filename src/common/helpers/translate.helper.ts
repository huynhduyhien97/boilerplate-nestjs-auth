import { TranslateService } from '../services/translate.service';

/**
 * Global translation helper — inspired by Laravel's __() helper.
 *
 * Dùng được ở bất kỳ đâu trong controllers/services mà không cần inject I18nContext:
 *   __('auth.loginSuccess')
 *   __('user.notFound', { lang: 'vi' })
 *   __('validation.email.invalid', { args: { field: 'email' } })
 *
 * Ngôn ngữ được tự động detect từ request context (Accept-Language header / ?lang=).
 * Fallback về key gốc nếu không tìm thấy bản dịch.
 */
export function __(
  key: string,
  options?: { lang?: string; args?: Record<string, any> },
): string {
  return TranslateService.translate(key, options);
}

/**
 * Async version — dùng khi không có request context (vd: seeders, jobs).
 */
export async function __async(
  service: { t: (key: string, opts?: any) => Promise<string> },
  key: string,
  lang = 'en',
): Promise<string> {
  try {
    return await service.t(key, { lang });
  } catch {
    return key;
  }
}
