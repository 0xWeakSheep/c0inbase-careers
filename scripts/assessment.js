'use strict';

// 预评估是本地演示。独立页沿用原来的浏览器存储键，主页面仅使用内存。
function initAssessment(standalone) {
  const section = document.querySelector('#assessment');
  const panel = section.querySelector('#assessmentPanel');
  const heading = panel.querySelector('#assessmentTitle');
  const body = panel.querySelector('#assessmentBody');
  const progress = panel.querySelector('.progress');
  const bar = panel.querySelector('#progressBar');
  const back = panel.querySelector('#backBtn');
  const next = panel.querySelector('#nextBtn');
  const technical = /后端|前端|测试/;
  let job;
  let stage;
  let answers;
  let saved;

  function question(title, prompt, options, multiple = false) {
    const subtitle = document.createElement('h3');
    const message = document.createElement('p');
    subtitle.textContent = title;
    message.textContent = prompt;
    body.append(subtitle, message);

    options.forEach((text, index) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      label.className = 'choice';
      input.type = multiple ? 'checkbox' : 'radio';
      input.name = multiple ? 'scenario' : 'next';
      input.value = String(index);
      input.checked = answers['stage' + stage]?.includes(input.value) ?? false;
      label.append(input, text);
      body.append(label);
    });
  }

  function scenario() {
    if (technical.test(job.family)) {
      question(
        '技术材料',
        '以下哪些内容适合作为面试材料？',
        [
          '个人Demo',
          '公开代码仓库',
          '通用架构设计说明',
          '当前公司的内部代码',
          '生产配置、日志或测试数据',
        ],
        true,
      );
    } else if (job.family.includes('销售')) {
      question(
        '机构业务案例',
        '以下哪些内容适合作为能力说明？',
        ['公开行业分析', '概括的销售方法和案例', 'CRM客户清单', '真实报价和联系人信息'],
        true,
      );
    } else if (job.family.includes('市场')) {
      question(
        '市场案例',
        '以下哪些内容适合作为过往案例？',
        ['公开活动链接', '个人作品或概括的策略总结', '未发布活动计划', '真实预算和渠道报价'],
        true,
      );
    } else {
      question(
        '经历说明',
        '以下哪些内容适合在岗位沟通中使用？',
        ['个人职责和通用方法', '公开项目成果', '内部系统截图', '客户或业务原始数据'],
        true,
      );
    }
  }

  function followUp() {
    if (technical.test(job.family)) {
      question('专业沟通', '请选择后续方式。', ['Google Meet技术沟通', '返回原沟通渠道确认', '暂不继续']);
      return;
    }
    question('后续面试', '下一轮可使用网页或专用面试客户端，请选择。', [
      '使用网页版',
      '查看专用面试客户端',
      '返回原沟通渠道确认',
      '暂不继续',
    ]);
    const notice = document.createElement('div');
    notice.id = 'downloadNotice';
    notice.className = 'notice warning';
    notice.innerHTML = '<b>此原型不提供任何安装文件。</b><br>招聘人员会通过原沟通渠道确认后续方式。';
    body.append(notice);
    updateNotice();
  }

  function updateNotice() {
    const notice = body.querySelector('#downloadNotice');
    const show = body.querySelector('input[name="next"][value="1"]:checked');
    notice?.classList.toggle('hidden', !show);
  }

  function complete() {
    if (standalone && saved) {
      body.innerHTML =
        '<div class="notice success"><b>已完成岗位预评估</b><br>招聘人员将通过原沟通渠道确认后续安排。</div><p>你的选择已保存在当前浏览器本地，不会发送到服务器。</p>';
    } else {
      body.innerHTML =
        '<div class="notice success"><b>已完成模拟预评估</b><br>本次选择仅用于当前页面演示。</div>';
    }
  }

  const steps = [
    ['岗位情景', scenario],
    ['后续沟通', followUp],
    ['完成', complete],
  ];

  function renderStage() {
    const [title, render] = steps[stage];
    heading.textContent = title;
    body.replaceChildren();
    render();
    bar.style.width = ((stage + 1) / steps.length) * 100 + '%';
    progress.setAttribute('aria-valuenow', String(stage + 1));
    next.textContent = stage === steps.length - 1 ? '关闭' : '下一步';
    if (standalone) {
      // 独立页第一步中的返回按钮仍需占位。
      back.style.visibility = stage === 0 ? 'hidden' : 'visible';
    } else {
      back.hidden = stage === 0;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  function saveStage() {
    answers['stage' + stage] = Array.from(body.querySelectorAll('input:checked'), (input) => input.value);
    if (!standalone) return;
    try {
      localStorage.setItem('apac-career-assessment', JSON.stringify(answers));
      saved = true;
    } catch {
      // 浏览器禁用本地存储时，仍可在内存中完成演示。
      saved = false;
    }
  }

  function start(selectedJob) {
    job = selectedJob;
    stage = 0;
    answers = { job: job.id, startedAt: new Date().toISOString() };
    saved = false;
    if (standalone) {
      panel.classList.remove('hidden');
      location.hash = 'assessment';
    } else {
      section.hidden = panel.hidden = false;
    }
    renderStage();
    if (!standalone) section.scrollIntoView({ block: 'start' });
  }

  function close() {
    if (standalone) panel.classList.add('hidden');
    else section.hidden = panel.hidden = true;
  }

  body.addEventListener('change', updateNotice);
  next.addEventListener('click', () => {
    if (stage === steps.length - 1) {
      close();
      if (!standalone) document.querySelector('#continueBtn').focus();
      return;
    }
    saveStage();
    stage++;
    renderStage();
  });
  back.addEventListener('click', () => {
    if (!stage) return;
    saveStage();
    stage--;
    renderStage();
  });
  return { start, close };
}
