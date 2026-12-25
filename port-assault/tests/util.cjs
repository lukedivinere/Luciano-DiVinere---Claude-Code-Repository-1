const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.json': 'application/json', '.glb': 'model/gltf-binary' };
exports.serve = () => new Promise(ok => { const s = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : path.normalize(q.url)); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(d); }); }).listen(0, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })); });
exports.open = async (url, width, height, opt = {}) => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), ctx = await browser.newContext({ viewport: { width, height }, ...opt }), page = await ctx.newPage(), errors = [];
  await page.route(/googleapis|gstatic/, r => r.abort()); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  await page.goto(url); await page.waitForFunction(() => !document.getElementById('bPlay').disabled || /did not load|needs WebGL/.test(document.getElementById('loadt').textContent), null, { timeout: 90000 }).catch(e => errors.push('load: ' + e.message)); return { browser, page, errors };
};
