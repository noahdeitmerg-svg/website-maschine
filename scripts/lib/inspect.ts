// Opens a business website with Playwright and collects signals, screenshots and text.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { playwright, extractEmails } from './util.ts';
import type { Signals } from './score.ts';

export type PageInfo = { url: string; title: string; text: string; links: { href: string; text: string }[]; html: string };

export type Inspection = {
  signals: Partial<Signals>;
  finalUrl?: string;
  emails: string[];
  emailSources: Record<string, string>;
  socials: string[];
  pages: PageInfo[];
  screenshots: { mobile?: string; desktop?: string };
};

const SOCIAL_RE = /(instagram\.com|facebook\.com|tiktok\.com|wa\.me|api\.whatsapp\.com|ifood\.com\.br|tripadvisor\.)/i;
const SUBPAGE_RE = /(contat|contact|sobre|about|quem-somos|privacidade|privacy|impressum|kontakt|cardapio|card%C3%A1pio|menu|reserva)/i;

export async function inspectSite(url: string, outDir: string, opts: { maxPages?: number } = {}): Promise<Inspection> {
  const { chromium } = playwright();
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const result: Inspection = { signals: { websiteKind: 'own' }, emails: [], emailSources: {}, socials: [], pages: [], screenshots: {} };
  try {
    // --- mobile pass (390px) ---
    const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'pt-BR' });
    const mp = await mctx.newPage();
    const resp = await mp.goto(url, { waitUntil: 'load', timeout: 30000 }).catch(() => null);
    if (!resp || resp.status() >= 400) {
      result.signals.reachable = false;
      return result;
    }
    result.signals.reachable = true;
    result.finalUrl = mp.url();
    result.signals.https = mp.url().startsWith('https://');
    await mp.waitForTimeout(800);
    result.screenshots.mobile = join(outDir, 'current-mobile.png');
    await mp.screenshot({ path: result.screenshots.mobile });
    const m = await mp.evaluate(() => ({
      viewport: !!document.querySelector('meta[name="viewport"]'),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 8,
    }));
    result.signals.viewport = m.viewport;
    result.signals.mobileOverflow = m.overflow;
    await mctx.close();

    // --- desktop pass (1440px) + content ---
    const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'pt-BR' });
    const dp = await dctx.newPage();
    await dp.goto(url, { waitUntil: 'load', timeout: 30000 });
    await dp.waitForTimeout(800);
    result.screenshots.desktop = join(outDir, 'current-desktop.png');
    await dp.screenshot({ path: result.screenshots.desktop });

    const home = await readPage(dp);
    result.pages.push(home);
    const origin = new URL(dp.url()).origin;
    const sub = home.links
      .map((l) => l.href)
      .filter((h) => h.startsWith(origin) && SUBPAGE_RE.test(h) && !/\.(pdf|jpe?g|png)$/i.test(h))
      .filter((h, i, a) => a.indexOf(h) === i)
      .slice(0, opts.maxPages ?? 4);
    for (const href of sub) {
      try {
        await dp.goto(href, { waitUntil: 'load', timeout: 20000 });
        result.pages.push(await readPage(dp));
      } catch { /* skip broken subpage */ }
    }
    await dctx.close();

    // --- derive signals ---
    const allHtml = result.pages.map((p) => p.html).join('\n');
    const allText = result.pages.map((p) => p.text).join('\n');
    const allLinks = result.pages.flatMap((p) => p.links);
    for (const p of result.pages) {
      for (const e of extractEmails(p.html)) {
        if (!result.emails.includes(e)) { result.emails.push(e); result.emailSources[e] = p.url; }
      }
    }
    result.socials = [...new Set(allLinks.map((l) => l.href).filter((h) => SOCIAL_RE.test(h)))];
    const menuPdf = allLinks.some((l) => /card[aá]pio|menu/i.test(l.text + l.href) && /\.pdf($|\?)/i.test(l.href));
    const menuHtml = /card[aá]pio|menu|pratos|servi[cç]os/i.test(allText) && /R\$\s?\d|\$\s?\d/.test(allText);
    result.signals.hasMenuOrServices = menuHtml;
    result.signals.menuOnlyPdf = menuPdf && !menuHtml;
    result.signals.hasContact = /href=["'](tel:|https?:\/\/(wa\.me|api\.whatsapp\.com))/i.test(allHtml) || /<form/i.test(allHtml);
    result.signals.hasPrivacyOrImprint = /privacidade|privacy|impressum|datenschutz|lgpd/i.test(allText + allLinks.map((l) => l.href).join(' '));
    const years = [...allText.matchAll(/(?:©|copyright|\(c\))\s*(?:\d{4}\s*[-–]\s*)?((?:19|20)\d{2})/gi)].map((x) => Number(x[1]));
    result.signals.copyrightYear = years.length ? Math.max(...years) : null;
    result.signals.legacyMarkup = /<(marquee|font|center|frameset|blink)\b|bgcolor=|<table[^>]+width=["']?\d{3,}/i.test(allHtml);
    return result;
  } finally {
    await browser.close();
  }
}

async function readPage(page: import('playwright').Page): Promise<PageInfo> {
  return {
    url: page.url(),
    title: await page.title(),
    html: await page.content(),
    text: (await page.evaluate(() => document.body?.innerText ?? '')).slice(0, 20000),
    links: await page.$$eval('a[href]', (as: Element[]) => as.map((a: Element) => ({ href: (a as HTMLAnchorElement).href, text: (a.textContent ?? '').trim().slice(0, 80) }))),
  };
}

/** Lighthouse mobile run. Returns 0..100 scores or nulls if it fails. */
export async function runLighthouse(url: string): Promise<{ perf: number | null; seo: number | null; a11y: number | null; bp: number | null }> {
  const { default: lighthouse } = await import('lighthouse');
  const chromeLauncher = await import('chrome-launcher');
  const chrome = await chromeLauncher.launch({
    chromePath: playwright().chromium.executablePath(),
    chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu'],
  });
  try {
    const r = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'seo', 'accessibility', 'best-practices'] });
    const c = r?.lhr.categories;
    const pct = (x?: { score: number | null }) => (x?.score == null ? null : Math.round(x.score * 100));
    return { perf: pct(c?.performance), seo: pct(c?.seo), a11y: pct(c?.accessibility), bp: pct(c?.['best-practices']) };
  } catch (e) {
    console.error(`Lighthouse fehlgeschlagen: ${(e as Error).message}`);
    return { perf: null, seo: null, a11y: null, bp: null };
  } finally {
    await chrome.kill();
  }
}
