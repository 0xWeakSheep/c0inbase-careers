'use strict';

(() => {
  const jobs = document.querySelector('#jobs');
  const list = jobs.querySelector('#jobList');
  const detail = jobs.querySelector('#jobDetail');
  const standalone = jobs.hasAttribute('data-standalone');
  const mobile = window.matchMedia('(max-width: 800px)');
  const headings = new Set([
    '关于这个机会',
    '岗位定位：',
    '主要职责',
    '主要职责：',
    '任职要求',
    '基本要求：',
    '加分项',
    '工作信息',
  ]);

  // 只把岗位描述当作文字。连续的项目符号共用一个列表。
  function renderDescription(lines) {
    const content = document.createDocumentFragment();
    let group = null;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;

      if (line.startsWith('•')) {
        if (!group) {
          group = document.createElement('ul');
          content.append(group);
        }
        const item = document.createElement('li');
        item.textContent = line.slice(1).trim();
        group.append(item);
        continue;
      }

      group = null;
      const heading = headings.has(line);
      const block = document.createElement(heading ? 'h3' : 'p');
      block.textContent = heading ? line.replace('：', '') : line;
      content.append(block);
    }
    detail.querySelector('.jd-block').replaceChildren(content);
  }

  function renderDetail(job) {
    detail.querySelector('.pill').textContent = job.family;
    detail.querySelector('[data-job-title]').textContent = job.cn;
    detail.querySelector('.meta').textContent = job.en + ' · ' + job.id;
    renderDescription(job.detail);
  }

  let current;
  let selectedButton;
  // 只有独立练习页包含预评估，首页只展示岗位说明。
  const assessment = standalone ? initAssessment(standalone) : null;
  if (assessment) {
    detail.querySelector('#continueBtn').addEventListener('click', () => assessment.start(current));
  }

  function selectJob(job, button) {
    if (selectedButton) {
      selectedButton.classList.remove('active');
      selectedButton.setAttribute('aria-pressed', 'false');
      assessment?.close();
    }
    selectedButton = button;
    selectedButton.classList.add('active');
    selectedButton.setAttribute('aria-pressed', 'true');
    current = job;
    renderDetail(job);
  }

  // 列表只创建一次，切换岗位时保留列表的滚动位置和键盘焦点。
  for (const job of careerJobs) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'job-item';
    button.dataset.id = job.id;
    button.setAttribute('aria-pressed', 'false');
    const title = document.createElement('b');
    const meta = document.createElement('small');
    title.textContent = job.cn;
    meta.textContent = job.family + ' · ' + job.id;
    button.append(title, meta);
    button.addEventListener('click', () => {
      if (job !== current) selectJob(job, button);
      if (!standalone && mobile.matches) detail.scrollIntoView({ block: 'start' });
    });
    list.append(button);
  }

  if (careerJobs.length) selectJob(careerJobs[0], list.firstElementChild);
})();
