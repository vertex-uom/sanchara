import { Injectable } from '@nestjs/common';

export type WebsiteTemplateView = {
  id: string;
  name: string;
  description: string;
  // Property kinds the template was designed for.
  suitedTo: string;
  pages: string[];
  // Companies whose site uses the template.
  companies: number;
  // The day the template last changed, "2026-09-28".
  updatedAt: string;
};

// What the platform team builds a company site from. A fixed list: nothing
// edits templates yet. PLACEHOLDER content from the admin design.
const TEMPLATES: readonly Omit<WebsiteTemplateView, 'companies'>[] = [
  {
    id: 'coast',
    name: 'Coast',
    description: 'Full-width photography, sea-facing hero and a booking bar that stays in view.',
    suitedTo: 'Beach villas and resorts',
    pages: ['Home', 'Rooms', 'Gallery', 'Location', 'Contact', 'Book'],
    updatedAt: '2026-09-28',
  },
  {
    id: 'hillside',
    name: 'Hillside',
    description: 'Warm tones and long-form storytelling for tea country and highland stays.',
    suitedTo: 'Lodges, cabins and homestays',
    pages: ['Home', 'Rooms', 'Experiences', 'Gallery', 'Contact', 'Book'],
    updatedAt: '2026-08-14',
  },
  {
    id: 'heritage',
    name: 'Heritage',
    description: 'Editorial layout with serif headings and room-by-room detail pages.',
    suitedTo: 'Boutique hotels and colonial houses',
    pages: ['Home', 'Rooms', 'Dining', 'Gallery', 'History', 'Contact', 'Book'],
    updatedAt: '2026-07-02',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'One page, fast to build: rooms, rates, map and a booking button.',
    suitedTo: 'Guest houses and small B&Bs',
    pages: ['Home', 'Book'],
    updatedAt: '2026-10-05',
  },
];

@Injectable()
export class WebsiteTemplatesService {
  // Company sites aren't stored yet, so no template is in use: count the
  // sites built from each one here once they are.
  list(): WebsiteTemplateView[] {
    return TEMPLATES.map((template) => ({ ...template, pages: [...template.pages], companies: 0 }));
  }
}
