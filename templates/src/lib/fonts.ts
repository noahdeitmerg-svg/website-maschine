// Fonts are self-hosted (no Google Fonts request = faster + LGPD-friendly).
// build-site.ts copies the listed files to dist/_fonts/.
export const FONT_FILES: Record<string, { family: string; files: { file: string; style: string; weight: string }[] }> = {
  fraunces: { family: 'Fraunces Variable', files: [
    { file: '@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2', style: 'normal', weight: '100 900' },
    { file: '@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2', style: 'italic', weight: '100 900' }] },
  inter: { family: 'Inter Variable', files: [
    { file: '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', style: 'normal', weight: '100 900' }] },
  'dm-serif-display': { family: 'DM Serif Display', files: [
    { file: '@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2', style: 'normal', weight: '400' },
    { file: '@fontsource/dm-serif-display/files/dm-serif-display-latin-400-italic.woff2', style: 'italic', weight: '400' }] },
  'dm-sans': { family: 'DM Sans Variable', files: [
    { file: '@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2', style: 'normal', weight: '100 1000' }] },
  'space-grotesk': { family: 'Space Grotesk Variable', files: [
    { file: '@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2', style: 'normal', weight: '300 700' }] },
  'playfair-display': { family: 'Playfair Display Variable', files: [
    { file: '@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2', style: 'normal', weight: '400 900' },
    { file: '@fontsource-variable/playfair-display/files/playfair-display-latin-wght-italic.woff2', style: 'italic', weight: '400 900' }] },
};

export const fontUrl = (file: string) => `/_fonts/${file.split('/').pop()}`;

export function fontFaceCss(keys: string[]): string {
  return keys.flatMap((k) => FONT_FILES[k]?.files.map((f) =>
    `@font-face{font-family:'${FONT_FILES[k].family}';font-style:${f.style};font-display:swap;font-weight:${f.weight};src:url(${fontUrl(f.file)}) format('woff2')}`) ?? []).join('');
}
