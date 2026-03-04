import { Injectable, OnModuleInit } from '@nestjs/common';
import { I18nContext, I18nService } from 'nestjs-i18n';

/**
 * TranslateService — singleton lưu I18nService để dùng ở bất kỳ đâu.
 *
 * ## Cơ chế hoạt động
 * nestjs-i18n dùng TÊN FILE làm namespace đầu tiên của key:
 *   i18n/en/auth.json       → key prefix: "auth"
 *   i18n/en/validation.json → key prefix: "validation"
 *   i18n/en/user.json       → key prefix: "user"
 *
 * ## Usage
 *   __('auth.loginSuccess')          → auth.json → key "loginSuccess"
 *   __('validation.email.invalid')   → validation.json → key "email.invalid"
 *   __('user.notFound', { lang: 'vi' })
 */
@Injectable()
export class TranslateService implements OnModuleInit {
  private static instance: TranslateService;

  constructor(private readonly i18n: I18nService) {}

  onModuleInit() {
    TranslateService.instance = this;
  }

  /**
   * Translate key, tự động detect ngôn ngữ từ request context.
   * Key phải có format: "{filename}.{nested.path}"
   * Ví dụ: "auth.loginSuccess", "validation.email.invalid"
   */
  static translate(
    key: string,
    options?: { lang?: string; args?: Record<string, any> },
  ): string {
    if (!TranslateService.instance) return key;

    // Detect language: option → request context → fallback 'en'
    const lang = options?.lang ?? I18nContext.current()?.lang ?? 'en';

    try {
      const result = (TranslateService.instance.i18n as any).t(key, {
        lang,
        args: options?.args,
        defaultValue: key,
      });
      return result ?? key;
    } catch {
      return key;
    }
  }
}
