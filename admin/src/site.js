// Central website settings registry. Every value here is PUBLIC. Empty means "keep the website as it is".
// [key, group, label, type, live (the website applies it today), advanced]
export const FIELDS = [
  ['maintenance', 'Maintenance', 'Show maintenance screen on website pages', 'bool', true],
  ['maintenanceMessage', 'Maintenance', 'Maintenance message', 'text', true],
  ['maintenanceFrom', 'Maintenance', 'Schedule: start (your local time)', 'datetime', true], ['maintenanceUntil', 'Maintenance', 'Schedule: end (your local time)', 'datetime', true],
  ['notice', 'Notice bar', 'Notice text at the top of pages', 'text', true],
  ['noticeLink', 'Notice bar', 'Notice link (/page or https://)', 'url', true],
  ['heroTitle', 'Homepage', 'Main heading', 'text', true], ['heroText', 'Homepage', 'Text under the heading', 'text', true],
  ['hideCategories', 'Homepage', 'Hide the category tabs', 'bool', true], ['hideArticle', 'Homepage', 'Hide the text section under the tools', 'bool', true],
  ['articleFirst', 'Homepage', 'Show the text section above the tools', 'bool', true],
  ['headerMenu', 'Header', 'Header menu, one per line: Label | /page (replaces the menu)', 'menu', true],
  ['footer1', 'Footer', 'Column 1: heading, then Label | /page lines', 'menu', true], ['footer2', 'Footer', 'Column 2', 'menu', true],
  ['footer3', 'Footer', 'Column 3', 'menu', true], ['footer4', 'Footer', 'Column 4', 'menu', true],
  ['headerLabel', 'Header', 'Extra menu link: label', 'text', true], ['headerLink', 'Header', 'Extra menu link: address', 'url', true],
  ['copyright', 'Footer', 'Copyright line', 'text', true], ['facebook', 'Footer', 'Facebook address', 'url', true],
  ['youtube', 'Footer', 'YouTube address', 'url', true], ['twitter', 'Footer', 'X (Twitter) address', 'url', true],
  ['favicon', 'Branding', 'Favicon address', 'url', true, true],
  ['siteName', 'General', 'Website name', 'text', true], ['tagline', 'General', 'Tagline (shown in footer)', 'text', true], ['description', 'General', 'Description', 'text'],
  ['contactEmail', 'General', 'Contact email', 'email', true], ['supportEmail', 'General', 'Support email', 'email', true],
  ['primaryColor', 'Branding', 'Primary colour (#rrggbb)', 'color', true], ['textColor', 'Branding', 'Text colour (#rrggbb)', 'color', true],
  ['bgColor', 'Branding', 'Background colour (#rrggbb)', 'color', true], ['secondaryColor', 'Branding', 'Secondary colour (#rrggbb)', 'color', true], ['font', 'Branding', 'Font: system, serif or mono', 'font', true, true],
  ['bannerText', 'Homepage', 'Promotional banner: text', 'text', true], ['bannerLink', 'Homepage', 'Promotional banner: link', 'url', true],
  ['footerLogo', 'Footer', 'Footer logo address', 'url', true, true], ['sectionOrder', 'Homepage', 'Section order, e.g. tools, categories, text', 'order', true, true],
  ['radius', 'Branding', 'Corner roundness (0-24)', 'radius', true], ['logo', 'Branding', 'Logo address', 'url', true],
  ['heroButtonLabel', 'Homepage', 'Button under the heading: label', 'text', true], ['heroButtonLink', 'Homepage', 'Button under the heading: address', 'url', true],
  ['seoTitle', 'SEO', 'Homepage browser title', 'text', true, true], ['seoDescription', 'SEO', 'Homepage meta description', 'text', true, true]
].map(([key, group, label, type, live = false, advanced = false]) => ({ key, group, label, type, live, advanced }));

const CHECK = { url: /^(\/(?![\/\\])|https:\/\/)[^\s"'<>\\]*$/, email: /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/, color: /^#[0-9a-f]{6}$/i, radius: /^(1?\d|2[0-4])$/, font: /^(system|serif|mono)$/,
  order: /^(?!.*\b(categories|tools|text)\b.*\b\1\b)(categories|tools|text)(, ?(categories|tools|text)){2}$/ };
export function cleanSite(v) {
  const out = Object.fromEntries(FIELDS.map(({ key, label, type }) => {
    if (type === 'bool') return [key, v?.[key] === true];
    const x = String(v?.[key] ?? '').trim().slice(0, type === 'menu' ? 1000 : 300);
    if (type === 'menu') {
      // Footer menus start with a heading line. Every other line is "Label | address".
      const lines = x.split('\n').map(l => l.trim()).filter(Boolean);
      for (const l of lines.slice(key.startsWith('footer') ? 1 : 0)) {
        const [name, url, extra] = l.split('|').map(p => p.trim());
        if (!name || !url || extra !== undefined || !CHECK.url.test(url)) throw Error(`${label}: "${l.slice(0, 40)}" must be Label | /page or https://`);
      }
      return [key, lines.join('\n')];
    }
    if (type === 'datetime') {
      if (x && Number.isNaN(Date.parse(x))) throw Error(`${label}: not a valid time`);
      return [key, x && new Date(x).toISOString()];
    }
    if (x && CHECK[type] && !CHECK[type].test(x)) throw Error(`${label}: not a valid ${type === 'url' ? 'address' : type === 'radius' ? 'number from 0 to 24' : type}`);
    return [key, x];
  }));
  const { maintenanceFrom: from, maintenanceUntil: until } = out;
  if (!from !== !until) throw Error('A schedule needs both a start and an end');
  if (from && until <= from) throw Error('The schedule must end after it starts');
  return out;
}
