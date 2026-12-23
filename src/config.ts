import profile from './data/profile.json';

export interface SiteLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface SiteConfig {
  name: string;
  footerName: string;
  role: string;
  bioHtml: string;
  avatar: string;
  siteTitle: string;
  siteDescription: string;
  pointsHtml: string[];
  links: SiteLink[];
}

export const SITE: SiteConfig = profile;
