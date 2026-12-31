import { Injectable } from '@nestjs/common';
import { notFound } from '../../common/errors/api-exception.js';
import { CompanyContext } from '../../common/tenant-context/company-context.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly company: CompanyContext,
  ) {}

  // The database id of the property in the URL (e.g. "palm-breeze"), only if the
  // current company owns it. Another company's property looks like a missing one.
  async requireOwnId(slug: string): Promise<string> {
    const property = await this.prisma.property.findFirst({
      where: { slug, companyId: this.company.companyId },
      select: { id: true },
    });
    if (!property) throw notFound('property_not_found', "This property doesn't exist.");
    return property.id;
  }
}
