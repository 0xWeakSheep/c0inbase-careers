'use strict';

const header = document.querySelector('header');
const mainToggle = document.querySelector('button[aria-label="打开导航菜单"]');
const languageToggle = document.querySelector('button[aria-label="打开语言选择器"]');
const careersToggle = document.querySelector('button[aria-label="caretDown"]');
const preferencesToggle = document.querySelector('button[aria-label="打开全局偏好设置"]');
const globalNav = header.querySelector('.global-links');
const careersNav = header.querySelector('.careers-links');
const account = header.querySelector('.nav-account');
const desktop = window.matchMedia('(min-width: 1280px)');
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

function closeDropdowns() {
  for (const group of globalNav.querySelectorAll('details[open]')) group.open = false;
}

function closePanel(restoreFocus = true) {
  closeDropdowns();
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
  activeTrigger = trigger.isConnected ? trigger : mainToggle;
  trigger.setAttribute('aria-expanded', 'true');
  panel.hidden = false;
  panel.dataset.view = kind;
  panel.setAttribute('aria-label', { careers: '职业机会', company: '导航菜单', languages: '语言和地区' }[kind]);
  document.body.classList.add('offline-menu-open');

  // Both layouts use the same destinations, icons and labels from the header.
  if (kind === 'careers') {
    careersToggle.setAttribute('aria-label', 'caretUp');
    const grid = careersNav.cloneNode(true);
    panel.append(grid);
    grid.querySelector('a').focus({ preventScroll: true });
    return;
  }

  if (!desktop.matches) {
    mainToggle.setAttribute('aria-label', '关闭导航菜单');
    mainToggle.setAttribute('aria-expanded', 'true');
  }
  if (kind === 'company') {
    const list = globalNav.cloneNode(true);
    for (const group of list.querySelectorAll('details')) group.name = 'mobile-sections';
    panel.append(list);
    if (account.offsetWidth === 0) {
      const actions = account.cloneNode(true);
      bind(actions.querySelector('button'), 'languages');
      panel.append(actions);
    }
    list.querySelector('summary').focus({ preventScroll: true });
    return;
  }

  const heading = document.createElement('div');
  heading.className = 'offline-panel-heading';
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = desktop.matches ? '×' : '‹';
  back.setAttribute('aria-label', desktop.matches ? '关闭语言选择器' : '返回');
  back.addEventListener('click', () => {
    if (desktop.matches) closePanel();
    else showPanel('company', mainToggle);
  });
  heading.append(back, '语言和地区');

  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = '搜索';
  search.setAttribute('aria-label', '搜索');
  const list = document.createElement('nav');
  list.className = 'offline-locales';
  for (const [language, region, code] of locales) {
    const href = (code ? '/' + code : '') + '/careers';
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

// 桌面配图随页面加载，避免久置后首次悬停才发起请求。移动菜单不展示配图。
function loadDesktopImages() {
  for (const image of globalNav.querySelectorAll('.nav-feature img')) image.loading = 'eager';
}
if (desktop.matches) loadDesktopImages();
else desktop.addEventListener('change', loadDesktopImages, { once: true });

// Native disclosures keep the menu usable with a keyboard and touch input.
for (const group of globalNav.querySelectorAll('details')) {
  let openedByHover = false;
  group.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse' || !desktop.matches) return;
    if (view) closePanel(false);
    openedByHover = !group.open;
    group.open = true;
  });
  group.querySelector('summary').addEventListener('click', event => {
    // Keep the first mouse click from undoing the preceding hover.
    if (event.detail && openedByHover && group.open) event.preventDefault();
    openedByHover = false;
  });
  group.addEventListener('pointerleave', event => {
    openedByHover = false;
    if (event.pointerType === 'mouse' && !group.querySelector(':focus-visible')) group.open = false;
  });
  group.addEventListener('focusout', event => {
    if (!group.contains(event.relatedTarget)) group.open = false;
  });
}
document.addEventListener('click', event => {
  // 在浏览器处理页内链接前收起移动菜单，恢复页面滚动。
  if (view && event.target.closest('a[href="#jobs"], a[href="#top"]')) closePanel(false);
  if (!globalNav.contains(event.target)) closeDropdowns();
  if (desktop.matches && view === 'languages' && !panel.contains(event.target) && !activeTrigger.contains(event.target)) {
    closePanel(false);
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (view) closePanel();
  const summary = globalNav.querySelector('details[open] > summary');
  if (summary) {
    closeDropdowns();
    summary.focus();
  }
});
window.addEventListener('resize', () => {
  if (view) closePanel(false);
  else closeDropdowns();
});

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
