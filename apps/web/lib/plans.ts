// One place for the plans: the website, portal, admin, emails and lead delivery all read from here.

export type PlanId = 'starter' | 'pro' | 'agency';

export interface Plan {
  id: PlanId;
  name: string;
  price: number;
  niches: number;
  leadsPerMonth: number;
  /** New leads emailed every morning instead of only on Mondays. */
  daily: boolean;
  /** First line written per brand by the LLM; Starter gets the ready-made template line. */
  aiFirstLine: boolean;
  who: string;
  /** One line for plain-text emails. */
  summary: string;
  items: string[];
  popular?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: 49,
    niches: 1,
    leadsPerMonth: 250,
    daily: false,
    aiFirstLine: false,
    who: 'For a freelancer or a new agency testing one niche.',
    summary: '1 niche, up to 250 brands a month, a fresh list every Monday',
    items: [
      '1 niche',
      'Up to 250 new brands a month',
      'Fresh list every Monday',
      'A ready-to-send first line for every brand',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 129,
    niches: 3,
    leadsPerMonth: 1000,
    daily: false,
    aiFirstLine: true,
    popular: true,
    who: 'For an agency that prospects every week.',
    summary: 'up to 3 niches, up to 1,000 brands a month, a first line written for each brand',
    items: [
      'Up to 3 niches',
      'Up to 1,000 new brands a month',
      'Fresh list every Monday',
      'A first line written for each brand from its own ads and store',
    ],
  },
  {
    id: 'agency',
    name: 'Agency',
    price: 299,
    niches: 10,
    leadsPerMonth: 3000,
    daily: true,
    aiFirstLine: true,
    who: 'For a team that wants to reach new advertisers first.',
    summary: 'up to 10 niches, up to 3,000 brands a month, new brands every morning',
    items: [
      'Up to 10 niches',
      'Up to 3,000 new brands a month',
      'New brands in your inbox every morning, not just Mondays',
      'A first line written for each brand from its own ads and store',
      'Ask for any new niche and it is added within 48 hours',
      'Priority support: a reply within one business day',
    ],
  },
];

/** What every plan gets, shown under the plan cards. */
export const EVERY_PLAN = [
  'Shopify brands paying for Meta ads right now, with a link to their live ads',
  'A contact email for each brand. Only leads with an email count toward your monthly number',
  'What each store is missing: email marketing, SMS, reviews or live chat',
  'Store facts: number of products, price range and how new the store is',
  'Instagram and TikTok links where the brand has them',
  'A brand is never sent to you twice',
  'Your full list online, with search and CSV download',
  'Change your niches whenever you like',
];

export const planOf = (id: string | null | undefined): Plan => PLANS.find((p) => p.id === id) ?? PLANS[0];
export const planLabel = (id: string | null | undefined) => { const p = planOf(id); return `${p.name}, $${p.price}`; };
export const perLead = (p: Plan) => `about $${(p.price / p.leadsPerMonth).toFixed(2)} a lead`;
