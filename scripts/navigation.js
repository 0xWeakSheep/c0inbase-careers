'use strict';

const header = document.querySelector('header');
const mainToggle = document.querySelector('button[aria-label="打开导航菜单"]');
const languageToggle = document.querySelector('button[aria-label="打开语言选择器"]');
const careersToggle = document.querySelector('button[aria-label="caretDown"]');
const preferencesToggle = document.querySelector('button[aria-label="打开全局偏好设置"]');
const careersLinks = [
  ['概览', './index.html', '●'],
  ['使命与文化', '/zh-cn/blog/culture-at-coinbase-2021', '☆'],
  ['产品组', '/zh-cn/product-groups', '◎'],
  ['实习', '/zh-cn/internships', '↗'],
  ['访谈', '/zh-cn/blog/how-to-interview-at-coinbase', '♬'],
  ['非凡能力', '/zh-cn/careers/extraordinary-ability', '◇'],
];
const companyLinks = [
  ['关于', '/zh-cn/about', '推动加密货币经济'],
  ['职业机会', './index.html', '加入我们'],
  ['支持', 'https://help.coinbase.com/', '查找问题答案'],
  ['博客', '/zh-cn/blog', '阅读 Coinbase 最新动态'],
  ['安全', '/zh-cn/security', '安全可靠，值得信赖'],
];
const locales = [
  ['简体中文', '全球', 'zh-cn'],
  ['Español', 'United States', 'es-us'], ['English', 'United States', ''],
  ['Deutsch', 'Germany', 'de-de'], ['English', 'Germany', 'en-de'],
  ['English', 'United Kingdom', 'en-gb'],
  ['English', 'France', 'en-fr'], ['Français', 'France', 'fr-fr'],
  ['English', 'Canada', 'en-ca'], ['Français', 'Canada', 'fr-ca'],
  ['Español', 'Spain', 'es-es'], ['English', 'Spain', 'en-es'],
  ['Português', 'Brazil', 'pt-br'], ['English', 'Brazil', 'en-br'],
  ['Português', 'Portugal', 'pt-pt'], ['English', 'Portugal', 'en-pt'],
  ['English', 'Australia', 'en-au'],
  ['English', 'Singapore', 'en-sg'], ['中文', 'Singapore', 'zh-sg'],
  ['Italiano', 'Italy', 'it-it'], ['English', 'Italy', 'en-it'],
  ['Nederlands', 'Netherlands', 'nl-nl'], ['English', 'Netherlands', 'en-nl'],
  ['Español', 'Argentina', 'es-ar'], ['English', 'Argentina', 'en-ar'],
  ['English', 'India', 'en-in'],
  ['Español', 'Mexico', 'es-mx'], ['English', 'Mexico', 'en-mx'],
  ['English', '全球', 'en'], ['Español - América Latina', '全球', 'es'],
  ['Français', '全球', 'fr'], ['Polski', '全球', 'pl'],
  ['Русский', '全球', 'ru'], ['ไทย', '全球', 'th'],
  ['繁體中文', '全球', 'zh-tw'],
];

const panel = document.createElement('section');
panel.className = 'offline-panel';
panel.id = 'offline-navigation';
panel.hidden = true;
(header || document.body).append(panel);
let activeTrigger;
let view;

function makeLink(label, href) {
  const link = document.createElement('a');
  link.href = href.startsWith('/') ? 'https://www.coinbase.com' + href : href;
  link.textContent = label;
  return link;
}

function closePanel(restoreFocus = true) {
  panel.hidden = true;
  panel.replaceChildren();
  document.body.classList.remove('offline-menu-open');
  mainToggle.setAttribute('aria-label', '打开导航菜单');
  careersToggle.setAttribute('aria-label', 'caretDown');
  for (const button of [mainToggle, careersToggle, languageToggle, preferencesToggle].filter(Boolean)) {
    button.setAttribute('aria-expanded', 'false');
  }
  activeTrigger?.setAttribute('aria-expanded', 'false');
  if (restoreFocus) activeTrigger?.focus();
  activeTrigger = undefined;
  view = undefined;
}

function showPanel(kind, trigger) {
  if (view === kind) {
    closePanel();
    return;
  }
  closePanel(false);
  view = kind;
  activeTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  panel.hidden = false;
  panel.dataset.view = kind;
  panel.setAttribute('aria-label', { careers: '职业机会', company: '导航菜单', languages: '语言和地区' }[kind]);
  const edge = (kind === 'careers' ? careersToggle : mainToggle).getBoundingClientRect().bottom;
  panel.style.top = Math.max(0, edge + 12) + 'px';
  document.body.classList.add('offline-menu-open');

  if (kind === 'careers') {
    careersToggle.setAttribute('aria-label', 'caretUp');
    const grid = document.createElement('nav');
    grid.className = 'offline-careers-links';
    for (const [label, href, icon] of careersLinks) {
      const link = makeLink(label, href);
      const symbol = document.createElement('span');
      symbol.textContent = icon;
      symbol.setAttribute('aria-hidden', 'true');
      link.prepend(symbol);
      grid.append(link);
    }
    panel.append(grid);
    grid.querySelector('a').focus({ preventScroll: true });
    return;
  }

  mainToggle.setAttribute('aria-label', '关闭导航菜单');
  mainToggle.setAttribute('aria-expanded', 'true');
  if (kind === 'company') {
    const company = document.createElement('details');
    company.open = true;
    const label = document.createElement('summary');
    label.textContent = '公司';
    company.append(label);
    const list = document.createElement('nav');
    list.className = 'offline-company-links';
    for (const [name, href, description] of companyLinks) {
      const link = makeLink(name, href);
      const note = document.createElement('small');
      note.textContent = description;
      link.append(note);
      list.append(link);
    }
    company.append(list);
    panel.append(company);
    label.focus({ preventScroll: true });
    return;
  }

  const heading = document.createElement('div');
  heading.className = 'offline-panel-heading';
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = '‹';
  back.setAttribute('aria-label', '返回');
  back.addEventListener('click', () => showPanel('company', mainToggle));
  heading.append(back, '语言和地区');

  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = '搜索';
  search.setAttribute('aria-label', '搜索');
  const list = document.createElement('nav');
  list.className = 'offline-locales';
  for (const [language, region, code] of locales) {
    const href = code === 'zh-cn' ? './index.html' : (code ? '/' + code : '') + '/careers';
    const link = makeLink(language, href);
    const small = document.createElement('small');
    small.textContent = region;
    link.append(small);
    if (code === 'zh-cn') link.setAttribute('aria-current', 'page');
    list.append(link);
  }
  const empty = document.createElement('p');
  empty.textContent = '没有找到匹配的语言或地区。';
  empty.hidden = true;
  search.addEventListener('input', () => {
    const query = search.value.trim().toLocaleLowerCase();
    for (const [index, row] of [...list.children].entries()) {
      row.hidden = !locales[index].join(' ').toLocaleLowerCase().includes(query);
    }
    empty.hidden = Array.from(list.children).some(row => !row.hidden);
  });
  panel.append(heading, search, list, empty);
  search.focus({ preventScroll: true });
}

function bind(trigger, kind) {
  if (!trigger) return;
  trigger.setAttribute('aria-controls', panel.id);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.addEventListener('click', () => showPanel(kind, trigger));
}

bind(careersToggle, 'careers');
bind(languageToggle, 'languages');
bind(preferencesToggle, 'languages');
bind(mainToggle, 'company');
mainToggle.addEventListener('click', event => {
  if (view === 'languages') {
    event.stopImmediatePropagation();
    closePanel();
  }
}, { capture: true });

for (const button of document.querySelectorAll('#footer-site-index-inner button')) {
  if (['全球', '简体中文'].includes(button.textContent.trim())) bind(button, 'languages');
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && view) closePanel();
});
window.addEventListener('resize', () => { if (view) closePanel(false); });

const cookiePanel = document.querySelector('#onetrust-pc-sdk');
const cookieLink = [...document.querySelectorAll('a')].find(link => link.textContent.trim() === 'Cookie 偏好设置');
if (cookiePanel && cookieLink) {
  const backdrop = document.querySelector('.onetrust-pc-dark-filter');
  const toggles = [...cookiePanel.querySelectorAll('input[type="checkbox"]')];
  let preferences = {};
  try { preferences = JSON.parse(localStorage.getItem('offline-cookie-preferences')) || {}; } catch {}
  const display = open => {
    cookiePanel.classList.toggle('ot-hide', !open);
    cookiePanel.style.display = open ? 'block' : 'none';
    cookiePanel.setAttribute('aria-hidden', String(!open));
    if (backdrop) backdrop.style.display = open ? 'block' : 'none';
    if (open) cookiePanel.querySelector('button')?.focus();
    else cookieLink.focus();
  };
  cookieLink.addEventListener('click', event => {
    event.preventDefault();
    for (const toggle of toggles) toggle.checked = Boolean(preferences[toggle.id]);
    display(true);
  });
  for (const button of cookiePanel.querySelectorAll('button')) {
    if (!button.matches('.save-preference-btn-handler, .ot-pc-refuse-all-handler, #accept-recommended-btn-handler, #close-pc-btn-handler')) continue;
    button.addEventListener('click', () => {
      if (button.id !== 'close-pc-btn-handler') {
        for (const toggle of toggles) {
          preferences[toggle.id] = button.id === 'accept-recommended-btn-handler' ||
            (!button.matches('.ot-pc-refuse-all-handler') && toggle.checked);
        }
        try { localStorage.setItem('offline-cookie-preferences', JSON.stringify(preferences)); } catch {}
      }
      display(false);
    });
  }
  backdrop?.addEventListener('click', () => display(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && cookiePanel.style.display === 'block') display(false);
  });
}
