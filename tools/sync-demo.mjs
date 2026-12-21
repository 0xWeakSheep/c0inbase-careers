// 将共享逻辑同步到独立演示页，保留双击单个 HTML 即可使用的方式。
import { readFileSync, writeFileSync } from 'node:fs';

const page = new URL('../APAC_华语岗位招聘页面.html', import.meta.url);
const original = readFileSync(page, 'utf8');
const start = '    <!-- shared:start -->';
const end = '    <!-- shared:end -->';
const left = original.indexOf(start);
const right = original.indexOf(end);
if (left < 0 || right <= left) throw new Error('找不到独立页中的共享脚本标记');

const scripts = ['job-data.js', 'assessment.js', 'jobs.js'].map((name) => {
  const source = readFileSync(new URL('../scripts/' + name, import.meta.url), 'utf8');
  const code = source
    .trimEnd()
    .replace(/<\/script/gi, '<\\/script')
    .replace(/^(.+)$/gm, '      $1');
  return `    <!-- scripts/${name} -->\n    <script>\n${code}\n    </script>`;
});
const html = [
  original.slice(0, left + start.length),
  '    <!-- 此处由 node tools/sync-demo.mjs 生成，请编辑 scripts 目录中的源文件。 -->',
  ...scripts,
  original.slice(right),
].join('\n');

if (html !== original) {
  if (process.argv.includes('--check')) throw new Error('请运行 node tools/sync-demo.mjs 同步独立页');
  writeFileSync(page, html);
}
