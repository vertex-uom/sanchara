// The taxes shown on the Rates page, in the order they apply.
// TODO(confirm): v8 leaves tax formulas, order and rates open; the platform
// sets them. Rates stay null until the team decides them.
export type TaxLine = {
  id: string;
  name: string;
  description: string;
  rate: string | null;
};

export const TAX_LINES: readonly TaxLine[] = [
  {
    id: 'service-charge',
    name: 'Service charge',
    description: 'Charged on the room rate.',
    rate: null,
  },
  {
    id: 'tdl',
    name: 'Tourism Development Levy (TDL)',
    description: 'Collected for the Sri Lanka Tourism Development Authority.',
    rate: null,
  },
  {
    id: 'sscl',
    name: 'Social Security Contribution Levy (SSCL)',
    description: 'Government levy on turnover.',
    rate: null,
  },
  {
    id: 'vat',
    name: 'VAT',
    description: 'Value added tax, for VAT-registered properties.',
    rate: null,
  },
];
