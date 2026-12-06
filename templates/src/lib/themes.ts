import type { Category } from '../../../scripts/lib/brief.ts';

export type Theme = {
  display: string; body: string;         // font-family stacks
  fontImports: string[];                 // fontsource modules
  bg: string; surface: string; ink: string; muted: string; line: string;
  accent: string; accentInk: string; deep: string; deepInk: string;
  radius: string; displayStyle: 'italic' | 'normal'; motif: 'waves' | 'steam' | 'grain' | 'grid' | 'arches';
  layout: 'editorial' | 'arch' | 'split' | 'bold';   // homepage structure per business type
};

const fraunces = "'Fraunces Variable', Georgia, serif";
const inter = "'Inter Variable', system-ui, sans-serif";
const dmSerif = "'DM Serif Display', Georgia, serif";
const dmSans = "'DM Sans Variable', system-ui, sans-serif";
const playfair = "'Playfair Display Variable', Georgia, serif";
const grotesk = "'Space Grotesk Variable', system-ui, sans-serif";

const T: Record<string, Theme> = {
  restaurant: {
    display: fraunces, body: inter, fontImports: ['fraunces', 'inter'],
    bg: '#f6f1e7', surface: '#fffaf0', ink: '#1d2a26', muted: '#5b6660', line: '#e2d8c4',
    accent: '#c8553d', accentInk: '#ffffff', deep: '#1f3a34', deepInk: '#f6f1e7',
    radius: '1.25rem', displayStyle: 'italic', motif: 'waves', layout: 'editorial',
  },
  cafe: {
    display: dmSerif, body: dmSans, fontImports: ['dm-serif-display', 'dm-sans'],
    bg: '#f4ede4', surface: '#fbf7f1', ink: '#2b1e16', muted: '#6e5d50', line: '#e4d6c5',
    accent: '#a0522d', accentInk: '#ffffff', deep: '#3b2a20', deepInk: '#f4ede4',
    radius: '1.5rem', displayStyle: 'normal', motif: 'steam', layout: 'arch',
  },
  bar: {
    display: playfair, body: inter, fontImports: ['playfair-display', 'inter'],
    bg: '#14110f', surface: '#1e1a17', ink: '#f3ead8', muted: '#b8ab95', line: '#3a322b',
    accent: '#e0a43a', accentInk: '#14110f', deep: '#2a211a', deepInk: '#f3ead8',
    radius: '0.75rem', displayStyle: 'italic', motif: 'grain', layout: 'editorial',
  },
  salon: {
    display: playfair, body: dmSans, fontImports: ['playfair-display', 'dm-sans'],
    bg: '#f8f1ee', surface: '#fffaf8', ink: '#2a2224', muted: '#73666a', line: '#ecdcd6',
    accent: '#b5656b', accentInk: '#ffffff', deep: '#3a2c30', deepInk: '#f8f1ee',
    radius: '2rem', displayStyle: 'italic', motif: 'arches', layout: 'split',
  },
  workshop: {
    display: grotesk, body: inter, fontImports: ['space-grotesk', 'inter'],
    bg: '#eef0f2', surface: '#ffffff', ink: '#14181c', muted: '#5a636c', line: '#d6dbe0',
    accent: '#f05a1a', accentInk: '#ffffff', deep: '#1b2229', deepInk: '#eef0f2',
    radius: '0.5rem', displayStyle: 'normal', motif: 'grid', layout: 'bold',
  },
  clinic: {
    display: fraunces, body: dmSans, fontImports: ['fraunces', 'dm-sans'],
    bg: '#f1f6f5', surface: '#ffffff', ink: '#13312e', muted: '#55706c', line: '#d5e4e1',
    accent: '#1f7a6d', accentInk: '#ffffff', deep: '#14403a', deepInk: '#f1f6f5',
    radius: '1.25rem', displayStyle: 'normal', motif: 'arches', layout: 'split',
  },
  shop: {
    display: fraunces, body: dmSans, fontImports: ['fraunces', 'dm-sans'],
    bg: '#f3f2ea', surface: '#fcfbf6', ink: '#23261c', muted: '#62665a', line: '#dcdacb',
    accent: '#5d6b2f', accentInk: '#ffffff', deep: '#2c3320', deepInk: '#f3f2ea',
    radius: '1rem', displayStyle: 'italic', motif: 'grain', layout: 'split',
  },
};
T.bakery = { ...T.cafe, accent: '#b8732e', motif: 'grain', layout: 'arch' };
T.trades = { ...T.workshop, accent: '#1f6feb', layout: 'bold' };

export function themeFor(c: Category): Theme {
  return T[c] ?? T.restaurant;
}
