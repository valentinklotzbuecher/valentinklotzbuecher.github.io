// Pictures of the rendered example paper for the tour's panels: the web page
// as it is (v1), with the years from 2020 only (v2) and with the table the
// agent adds in the tour's task (v3). In v2 and v3 the parts that
// changed are framed. Called by make-example.sh:
//   node shots.js <folder with v1/, v2/ and v3/, each holding paper.html>
// Needs Playwright with Chromium. Writes shots/v1.png, v2.png and v3.png.
const { chromium } = require('playwright');
const S = process.argv[2];
const DSF = 2.6;                 // 500 px wide pages give pictures 1300 px wide
(async () => {
  const browser = await chromium.launch();
  for (const v of ['v1', 'v2', 'v3']) {
    const ctx = await browser.newContext({ viewport: { width: 500, height: 700 }, deviceScaleFactor: DSF });
    const page = await ctx.newPage();
    await page.goto('file://' + S + '/' + v + '/paper.html', { waitUntil: 'load' });
    await page.addStyleTag({ content: `body { background: #fff !important; } #quarto-content { padding-top: 0 !important; }` });
    const box = await page.evaluate((v) => {
      // a frame in the site's mauve around an element
      const mark = (el, pad) => {
        const r = el.getBoundingClientRect();
        const d = document.createElement('div');
        d.style.cssText = `position:absolute; left:${r.left + scrollX - pad}px; top:${r.top + scrollY - pad}px; width:${r.width + 2 * pad}px; height:${r.height + 2 * pad}px; border:2px solid #5A317E; background:rgba(90,49,126,0.07); pointer-events:none; box-sizing:border-box;`;
        document.body.appendChild(d);
      };
      const main = document.querySelector('main').getBoundingClientRect();
      let top = 0;
      if (v === 'v2') {
        // the number, the figure and the table have followed the new sample
        const p = [...document.querySelectorAll('main p')].find(e => e.textContent.includes('The data contain'));
        p.innerHTML = p.innerHTML.replace(/(\d+) hours/, '<span id="num">$1</span> hours');
        mark(document.getElementById('num'), 3);
        mark(document.querySelector('.cell-output-display img'), 2);
        mark(document.querySelector('table'), 3);
      }
      if (v === 'v3') {
        // from the first table down: the part the agent added is in view
        const t1 = document.querySelector('#tbl-kind') || document.querySelector('table');
        top = Math.max(0, Math.round(t1.getBoundingClientRect().top + scrollY - 14));
        mark(document.querySelector('#tbl-years'), 4);
        mark([...document.querySelectorAll('main p')].find(e => e.textContent.includes('the number of days with data')), 4);
      }
      return { top, bottom: Math.round(main.bottom + scrollY + 14) };
    }, v);
    await page.screenshot({ path: `${S}/shots/${v}.png`, fullPage: true, clip: { x: 0, y: box.top, width: 500, height: box.bottom - box.top } });
    console.log(v, JSON.stringify(box));
    await ctx.close();
  }
  await browser.close();
})().catch(e => { console.error('SCRIPT ERROR', e); process.exit(1); });
