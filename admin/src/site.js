// Central website settings registry. Every value here is PUBLIC. Empty means "keep the website as it is".
// [key, group, label, type, live (the website applies it today), advanced]
export const FIELDS = [
  ['maintenance', 'Maintenance', 'Show maintenance screen on website pages', 'bool', true],
  ['maintenanceMessage', 'Maintenance', 'Maintenance message', 'text', true],
  ['maintenanceFrom', 'Maintenance', 'Schedule: start (your local time)', 'datetime', true], ['maintenanceUntil', 'Maintenance', 'Schedule: end (your local time)', 'datetime', true],
  ['notice', 'Notice bar', 'Notice text at the top of pages', 'text', true],
  ['noticeLink', 'Notice bar', 'Notice link (/page or https://)', 'url', true],
  ['heroTitle', 'Homepage', 'Main heading', 'text', true], ['heroText', 'Homepage', 'Text under the heading', 'text', true],
  ['headerLabel', 'Header', 'Extra menu link: label', 'text', true], ['headerLink', 'Header', 'Extra menu link: address', 'url', true],
  ['copyright', 'Footer', 'Copyright line', 'text', true], ['facebook', 'Footer', 'Facebook address', 'url', true],
  ['youtube', 'Footer', 'YouTube address', 'url', true], ['twitter', 'Footer', 'X (Twitter) address', 'url', true],
  ['favicon', 'Branding', 'Favicon address', 'url', true, true],
  ['siteName', 'General', 'Website name', 'text'], ['tagline', 'General', 'Tagline', 'text'], ['description', 'General', 'Description', 'text'],
  ['contactEmail', 'General', 'Contact email', 'email'], ['supportEmail', 'General', 'Support email', 'email'],
  ['primaryColor', 'Branding', 'Primary colour (#rrggbb)', 'color'], ['logo', 'Branding', 'Logo address', 'url', false, true],
  ['seoTitle', 'SEO', 'Default page title', 'text', false, true], ['seoDescription', 'SEO', 'Default meta description', 'text', false, true]
].map(([key, group, label, type, live = false, advanced = false]) => ({ key, group, label, type, live, advanced }));

const CHECK = { url: /^(\/(?![\/\\])|https:\/\/)[^\s"'<>\\]*$/, email: /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/, color: /^#[0-9a-f]{6}$/i };
export function cleanSite(v) {
  const out = Object.fromEntries(FIELDS.map(({ key, label, type }) => {
    if (type === 'bool') return [key, v?.[key] === true];
    const x = String(v?.[key] ?? '').trim().slice(0, 300);
    if (type === 'datetime') {
      if (x && Number.isNaN(Date.parse(x))) throw Error(`${label}: not a valid time`);
      return [key, x && new Date(x).toISOString()];
    }
    if (x && CHECK[type] && !CHECK[type].test(x)) throw Error(`${label}: not a valid ${type === 'url' ? 'address' : type}`);
    return [key, x];
  }));
  const { maintenanceFrom: from, maintenanceUntil: until } = out;
  if (!from !== !until) throw Error('A schedule needs both a start and an end');
  if (from && until <= from) throw Error('The schedule must end after it starts');
  return out;
}
