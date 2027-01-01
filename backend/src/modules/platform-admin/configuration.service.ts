import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app-exception.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { AdminProfile } from '../auth/admins/admins.service.js';
import { type DomainSettings, DomainsService } from '../domains/domains.service.js';
import { parsePlanPrice } from '../subscriptions/plan.rules.js';
import { type PlanView, SubscriptionsService } from '../subscriptions/subscriptions.service.js';
import { type WebsiteTemplateView, WebsiteTemplatesService } from '../website/website-templates.js';
import { PRICE_MESSAGE, type UpdatePlanDto } from './dto/configuration.dto.js';

export type PlatformConfiguration = {
  plans: PlanView[];
  domains: DomainSettings;
  websiteTemplates: WebsiteTemplateView[];
};

// Platform Configuration: the plans (subscriptions), the platform's domain
// rules (domains) and the website templates (website), read in one call.
// Plans are the only part an admin changes. Custom domains don't exist yet.
@Injectable()
export class ConfigurationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly subscriptions: SubscriptionsService,
    private readonly domains: DomainsService,
    private readonly templates: WebsiteTemplatesService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<PlatformConfiguration> {
    return { plans: await this.subscriptions.planCatalogue(), domains: this.domains.settings(), websiteTemplates: this.templates.list() };
  }

  // A plan's price and limits. Audited when something changed.
  async changePlan(admin: AdminProfile, code: string, { monthlyPrice, limits }: UpdatePlanDto): Promise<PlanView> {
    const monthlyPriceMinor = parsePlanPrice(monthlyPrice);
    if (monthlyPriceMinor === null) {
      throw new AppException(HttpStatus.BAD_REQUEST, 'VALIDATION_FAILED', 'Some fields are invalid.', { monthlyPrice: [PRICE_MESSAGE] });
    }
    await this.prisma.$transaction(async (tx) => {
      const terms = { monthlyPriceMinor, propertyLimit: limits.properties, unitLimit: limits.units, staffLimit: limits.staffAccounts };
      const { auditId, changes } = await this.subscriptions.changePlan(code, terms, tx);
      if (Object.keys(changes).length === 0) return;
      await this.audit.record({ actor: { type: 'PLATFORM_ADMIN', id: admin.id }, action: 'plan.updated', entity: { type: 'plan', id: auditId }, details: { plan: code, changes } }, tx);
    });
    const plan = (await this.subscriptions.planCatalogue()).find((item) => item.code === code);
    if (!plan) throw new AppException(HttpStatus.NOT_FOUND, 'NOT_FOUND', 'That plan does not exist.');
    return plan;
  }
}
