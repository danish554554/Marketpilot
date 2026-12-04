export interface ChannelFormatOption {
  id: string;
  label: string;
  shortLabel: string;
  platform: 'linkedin' | 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'email' | 'whatsapp';
  studioTab: 'linkedin' | 'fb_post' | 'youtube' | 'script' | 'organic' | 'paid' | 'email' | 'whatsapp';
  badgeColor: string;
  description: string;
}

export const MARKETING_CHANNEL_FORMATS: ChannelFormatOption[] = [
  {
    id: 'linkedin_post',
    label: 'LinkedIn Simple Post / Carousel',
    shortLabel: 'LinkedIn Post',
    platform: 'linkedin',
    studioTab: 'linkedin',
    badgeColor: '#0A66C2',
    description: 'B2B thought leadership, founder stories, SaaS product launches & industry case studies',
  },
  {
    id: 'fb_post',
    label: 'Facebook Simple Post',
    shortLabel: 'FB Simple Post',
    platform: 'facebook',
    studioTab: 'fb_post',
    badgeColor: '#1877F2',
    description: 'Community updates, local offers, social proof stories & shareable discussion posts',
  },
  {
    id: 'reels_tiktok',
    label: 'IG / TikTok / FB Reels Script',
    shortLabel: 'Reels & TikTok',
    platform: 'tiktok',
    studioTab: 'script',
    badgeColor: '#E1306C',
    description: '15–30s vertical hook-demo-CTA video scripts for maximum viral organic reach',
  },
  {
    id: 'youtube_video',
    label: 'YouTube Video & Shorts Script',
    shortLabel: 'YouTube Video',
    platform: 'youtube',
    studioTab: 'youtube',
    badgeColor: '#FF0000',
    description: 'Product walkthroughs, SaaS demos, deep-dive tutorials & 60s YouTube Shorts',
  },
  {
    id: 'ig_carousel',
    label: 'Instagram Carousel & Caption',
    shortLabel: 'IG Carousel',
    platform: 'instagram',
    studioTab: 'organic',
    badgeColor: '#833AB4',
    description: 'Multi-slide educational breakdowns, visual lookbooks & feature spotlights',
  },
  {
    id: 'paid_ad',
    label: 'Direct-Response Paid Ad Copy',
    shortLabel: 'Paid Ad Copy',
    platform: 'facebook',
    studioTab: 'paid',
    badgeColor: '#F59E0B',
    description: 'High-converting Meta, LinkedIn & Google paid acquisition ad creatives',
  },
  {
    id: 'email_newsletter',
    label: 'Email Drip & Newsletter',
    shortLabel: 'Email Sequence',
    platform: 'email',
    studioTab: 'email',
    badgeColor: '#10B981',
    description: 'Onboarding sequences, product release notes, weekly digests & VIP offers',
  },
  {
    id: 'whatsapp_broadcast',
    label: 'WhatsApp Direct Broadcast',
    shortLabel: 'WhatsApp VIP',
    platform: 'whatsapp',
    studioTab: 'whatsapp',
    badgeColor: '#25D366',
    description: '1-click conversational booking, restock alerts, deal vouchers & lead closing',
  },
];

export interface IndustryPreset {
  id: string;
  label: string;
  icon: string;
  isTech?: boolean;
  offeringSingular: string;
  offeringPlural: string;
  stockLabel: string;
  priceLabel: string;
  placeholderName: string;
  placeholderFeatures: string;
  placeholderPains: string;
  recommendedChannels: string[];
  defaultPromoMode: 'hybrid' | 'organic' | 'paid';
  organicRatio: number;
  paidRatio: number;
  audienceSummary: string;
  growthPlaybook: string;
}

/**
 * MarketPilot AI is specialized exclusively for E-Commerce & D2C Retail.
 * Always returns false for legacy SaaS/tech checks.
 */
export function isTechIndustry(_industryIdOrName?: string | null): boolean {
  return false;
}

export const PRESET_INDUSTRIES: IndustryPreset[] = [
  {
    id: 'E-Commerce & Retail',
    label: 'E-Commerce & D2C Retail',
    icon: '🛍️',
    isTech: false,
    offeringSingular: 'Product',
    offeringPlural: 'Product Catalog',
    stockLabel: 'Inventory Stock (Units)',
    priceLabel: 'Retail Price',
    placeholderName: 'e.g. Ionic Hair Dryer Brush / Electric Stove / Back Stretcher',
    placeholderFeatures: '3 heat settings, ceramic tourmaline barrel, 360 swivel cord',
    placeholderPains: 'Takes 45 mins to style hair, expensive salon visits, heat damage',
    recommendedChannels: ['reels_tiktok', 'ig_carousel', 'fb_post', 'paid_ad', 'whatsapp_broadcast'],
    defaultPromoMode: 'hybrid',
    organicRatio: 60,
    paidRatio: 40,
    audienceSummary: 'High-intent online shoppers looking for problem-solving products, fast delivery, and verified reviews.',
    growthPlaybook: 'Combine viral short-form UGC Reels/TikToks (Organic) with Meta Conversion Ads & WhatsApp COD retargeting (Paid).',
  },
  {
    id: 'Clothing & Fashion',
    label: 'E-Commerce · Fashion & Apparel',
    icon: '👗',
    isTech: false,
    offeringSingular: 'Product',
    offeringPlural: 'Apparel & Fashion Catalog',
    stockLabel: 'Inventory Stock (Units)',
    priceLabel: 'Retail Price',
    placeholderName: 'e.g. Embroidered Lawn 3-Piece / Minimalist Oversized Hoodie',
    placeholderFeatures: '100% breathable combed cotton, fade-resistant dye, tailored modern fit',
    placeholderPains: 'Fabric shrinks after one wash, uncomfortable stitching, limited sizing',
    recommendedChannels: ['reels_tiktok', 'ig_carousel', 'fb_post', 'paid_ad', 'whatsapp_broadcast'],
    defaultPromoMode: 'hybrid',
    organicRatio: 60,
    paidRatio: 40,
    audienceSummary: 'Style-conscious online shoppers looking for seasonal drops, styling inspiration, and verified fabric quality.',
    growthPlaybook: 'Showcase GRWM Reels & Instagram Lookbook Carousels (Organic) + Dynamic Catalog Retargeting Ads (Paid).',
  },
  {
    id: 'Beauty & Personal Care',
    label: 'E-Commerce · Beauty, Hair & Grooming',
    icon: '✨',
    isTech: false,
    offeringSingular: 'Product',
    offeringPlural: 'Beauty & Grooming Catalog',
    stockLabel: 'Inventory Stock (Units)',
    priceLabel: 'Retail Price',
    placeholderName: 'e.g. Cordless Electric Shaver / 3-in-1 Hair Dryer Brush',
    placeholderFeatures: 'Self-sharpening blades, USB fast charge, 7-day replacement warranty',
    placeholderPains: 'Painful razor cuts, frizzy unmanageable hair, expensive barber/salon trips',
    recommendedChannels: ['reels_tiktok', 'ig_carousel', 'fb_post', 'paid_ad', 'whatsapp_broadcast'],
    defaultPromoMode: 'hybrid',
    organicRatio: 65,
    paidRatio: 35,
    audienceSummary: 'Online buyers seeking fast at-home grooming, skincare, and hair styling transformations.',
    growthPlaybook: 'Post 30-second before/after transformation Reels (Organic) + Objection-crushing Meta/TikTok Ads & COD checkout (Paid).',
  },
  {
    id: 'Home, Kitchen & Gadgets',
    label: 'E-Commerce · Home, Kitchen & Gadgets',
    icon: '🏠',
    isTech: false,
    offeringSingular: 'Product',
    offeringPlural: 'Home & Gadgets Catalog',
    stockLabel: 'Inventory Stock (Units)',
    priceLabel: 'Retail Price',
    placeholderName: 'e.g. Portable Electric Hot Plate / Lumbar Back Stretcher',
    placeholderFeatures: 'Auto-cut thermostat, heavy-duty build, 7-day open-parcel check warranty',
    placeholderPains: 'Gas load-shedding delays, daily household friction, low-quality knockoffs',
    recommendedChannels: ['reels_tiktok', 'fb_post', 'ig_carousel', 'paid_ad', 'whatsapp_broadcast'],
    defaultPromoMode: 'hybrid',
    organicRatio: 60,
    paidRatio: 40,
    audienceSummary: 'Practical households and online shoppers buying problem-solving everyday gadgets with Cash on Delivery.',
    growthPlaybook: 'Hook scrollers with relatable daily problem demos (Organic) + Open-parcel warranty & COD conversion ads (Paid).',
  },
];

export const OTHER_INDUSTRY_OPTION = 'E-Commerce & Retail';

/**
 * Resolves any industry string strictly into an E-Commerce & D2C Retail profile.
 */
export function getIndustryProfile(rawIndustry?: string | null): IndustryPreset {
  const clean = (rawIndustry || 'E-Commerce & Retail').trim();
  const exact = PRESET_INDUSTRIES.find(
    (p) => p.id.toLowerCase() === clean.toLowerCase() || p.label.toLowerCase() === clean.toLowerCase()
  );
  if (exact) return exact;

  const lower = clean.toLowerCase();
  if (lower.includes('cloth') || lower.includes('fashion') || lower.includes('apparel')) {
    return PRESET_INDUSTRIES[1];
  }
  if (lower.includes('beauty') || lower.includes('hair') || lower.includes('groom') || lower.includes('skin')) {
    return PRESET_INDUSTRIES[2];
  }
  if (lower.includes('home') || lower.includes('kitchen') || lower.includes('gadget') || lower.includes('electronic')) {
    return PRESET_INDUSTRIES[3];
  }

  return PRESET_INDUSTRIES[0];
}
