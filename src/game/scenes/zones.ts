// The three zones: one per Firegroup app in the CV. `achievement` is what a cleared zone unlocks
// and must stay in line with the CV.
import type { ZoneId } from '../engine/types.ts';

export interface ZoneInfo {
  id: ZoneId;
  name: string;
  subtitle: string;
  color: string;
  howTo: string[];
  achievement: string[];
}

export const ZONES: readonly ZoneInfo[] = [
  {
    id: 'swift',
    name: 'Swift',
    subtitle: 'Speed up the store',
    color: '#f59e0b',
    howTo: [
      'A merchant store loads slowly. Bugs keep popping up on the page.',
      'Walk into a bug to fix it: heavy images (Liquid responsive images), blocking scripts (defer) and layout shifts (reserve space).',
      'Clear every fix before time runs out. Unfixed bugs drag the live score down.',
    ],
    achievement: [
      'Architected the admin SPA and storefront app extensions.',
      'Merchant sites scored over 80 on PageSpeed and passed LCP, INP and CLS.',
      'Liquid image rendering for faster LCP; server-rendered SEO meta and product rating snippets.',
    ],
  },
  {
    id: 'onemobile',
    name: 'OneMobile',
    subtitle: 'Assemble the app',
    color: '#8b5cf6',
    howTo: [
      'A merchant ordered a mobile app screen. Blocks arrive on two conveyors: Team A builds layout blocks, Team B builds catalog blocks.',
      'Walk into a block to pick it up, then bring it to the phone. Blocks must go in the order shown.',
      'A wrong block is a merge conflict and costs time. Finish three screens.',
    ],
    achievement: [
      'Micro front-end architecture for the admin dashboard.',
      'Split feature modules and a shared state layer, so 2 Scrum teams worked independently with fewer code conflicts.',
    ],
  },
  {
    id: 'oneloyalty',
    name: 'OneLoyalty',
    subtitle: 'Deliver the vouchers',
    color: '#ec4899',
    howTo: [
      'Collect points on the storefront. Every 100 points becomes a voucher.',
      'Bring vouchers to customers who show a star.',
      'Theme CSS flies across the street and breaks your widget. Grab the Shadow DOM shield to block it. Deliver six vouchers.',
    ],
    achievement: [
      'Web Components with Shadow DOM cut style conflicts with merchant themes by over 90%.',
      'Monorepo with shared UI between storefront and admin; GraphQL on the Admin and Storefront APIs.',
      'Build-time scripts to automate translations.',
    ],
  },
];

export const zone = (id: ZoneId) => ZONES.find((z) => z.id === id) as ZoneInfo;
