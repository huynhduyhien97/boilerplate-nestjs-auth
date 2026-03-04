import {
  ExceptionFilter, Catch, ArgumentsHost,
  HttpException, HttpStatus, Logger, Injectable,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { I18nValidationException } from 'nestjs-i18n';
import { TranslateService } from '../services/translate.service';

@Injectable()
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const lang = this.detectLanguage(req);

    if (exception instanceof I18nValidationException) {
      // Gom lỗi theo field: { email: [...], password: [...] }
      const errorsMap: Record<string, string[]> = {};
      let firstMessage = 'Validation failed';
      let isFirst = true;

      for (const e of exception.errors) {
        const field = e.property;
        const messages = Object.values(e.constraints || {}).map((rawMsg) =>
          this.translateConstraint(rawMsg, lang),
        );
        if (messages.length > 0) {
          errorsMap[field] = messages;
          if (isFirst) {
            firstMessage = messages[0];
            isFirst = false;
          }
        }
      }

      const payload = {
        statusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        message: firstMessage,
        errors: errorsMap,
        data: null,
      };

      const cleanPayload = Object.fromEntries(
        Object.entries(payload).filter(([_, v]) => v != null),
      );

      return res.status(HttpStatus.UNPROCESSABLE_ENTITY).json(cleanPayload);
    }

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string = 'Internal server error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object') {
        const b = body as any;
        message = Array.isArray(b.message) ? b.message[0] : b.message || exception.message;
      } else {
        message = body as string;
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    }

    const payload = {
      statusCode: status,
      message,
      data: null,
    };

    const cleanPayload = Object.fromEntries(
      Object.entries(payload).filter(([_, v]) => v != null),
    );

    res.status(status).json(cleanPayload);
  }

  /**
   * Parse raw i18n constraint string: "validation.key|{args_json}"
   * Key đã có namespace đúng (tên file làm prefix): "validation.email.invalid"
   */
  private translateConstraint(raw: string, lang: string): string {
    const pipeIdx = raw.indexOf('|');
    const key = pipeIdx === -1 ? raw : raw.substring(0, pipeIdx);

    let args: Record<string, any> = {};
    if (pipeIdx !== -1) {
      try {
        const parsed = JSON.parse(raw.substring(pipeIdx + 1));
        args = Array.isArray(parsed) ? (parsed[0] ?? {}) : parsed;
      } catch {
        // không phải JSON hợp lệ, bỏ qua
      }
    }

    return TranslateService.translate(key, { lang, args });
  }

  private detectLanguage(req: Request): string {
    const query = (req.query?.lang as string) || '';
    const header = req.headers['accept-language'] || '';
    const supported = ['en', 'vi'];

    if (query && supported.includes(query)) return query;

    const headerLang = header.split(',')[0]?.split('-')[0]?.trim();
    if (headerLang && supported.includes(headerLang)) return headerLang;

    return 'en';
  }
}
