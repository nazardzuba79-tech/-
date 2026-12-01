const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const markets = ['BTCUSDT','ETHUSDT','XRPUSDT'];

async function positions(page) {
  const tab = page.locator('#mobile-futures-positions');
  if (await tab.isVisible() && await tab.getAttribute('aria-selected') !== 'true') await tab.click();
}
const triggerFor = (page,symbol) => page.getByRole('button',{name:new RegExp('P&L Card.*'+symbol.replace('USDT','/?USDT'),'i')}).first();
const dialogFor = page => page.getByRole('dialog',{name:'Карточка результата VOLTEX'});

async function measure(page,trigger,touch) {
  await trigger.scrollIntoViewIfNeeded();
  await page.evaluate(() => {
    window.cardTiming = new Promise((resolve,reject) => {
      document.addEventListener('pointerdown', () => {
        const start = performance.now();
        let modalMs;
        const sample = async () => {
          try {
            const modal = document.querySelector('.private-card-dialog[open]');
            if (modal?.getBoundingClientRect().width && modalMs === undefined) modalMs = performance.now()-start;
            const img = modal?.querySelector('img'), button = modal?.querySelector('button.primary');
            if (img && button && !button.disabled) {
              const src = img.src;
              await img.decode().catch(()=>{});
              if (img.src === src && img.complete && img.naturalWidth && src.startsWith('blob:')) {
                const svg = await (await fetch(src)).text();
                // The second fully decorated SVG must have been decoded. A
                // placeholder, local PnL guess or missing QR never stops this clock.
                if (img.src === src && svg.includes('Qa8pL4') && svg.includes('shape-rendering="crispEdges"')) {
                  const doc = new DOMParser().parseFromString(svg,'image/svg+xml');
                  const field = n => doc.querySelector('[data-field="'+n+'"]')?.textContent;
                  return resolve({modalMs:Math.round(modalMs),readyMs:Math.round(performance.now()-start),
                    symbol:field('symbol'),roi:field('roi-number'),pnl:field('profit-number'),
                    href:modal.querySelector('footer a').getAttribute('href')});
                }
              }
            }
          } catch { /* A placeholder blob may have been replaced during decode. */ }
          if (performance.now()-start>6000) return reject(Error('Full decoded card or personal QR missing'));
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      },{once:true,capture:true});
    });
  });
  if (touch) await trigger.tap(); else await trigger.click();
  return page.evaluate(()=>window.cardTiming);
}

async function physicalRepeat(page,trigger,touch,coverWithClose=false) {
  await trigger.scrollIntoViewIfNeeded();
  const b = await trigger.boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2;
  // Exercise the layout reported on mobile even when fixture rows have a
  // different height. Only the hit-test overlay is positioned for this case.
  const css=coverWithClose?await page.addStyleTag({content:
    '.private-card-dialog header button[aria-label="Закрыть"]{position:fixed!important;left:'+(x-16)+'px!important;top:'+(y-16)+'px!important;width:32px!important;height:32px!important;z-index:10}'}):null;
  const hit = () => touch ? page.touchscreen.tap(x,y) : page.mouse.click(x,y);
  await page.evaluate(() => {
    window.cardHits=[];
    function record(e) {
      window.cardHits.push({trusted:e.isTrusted,tag:e.target.closest('button')?.getAttribute('aria-label') || e.target.tagName});
      if(window.cardHits.length===2)document.removeEventListener('click',record,true);
    }
    document.addEventListener('click',record,true);
  });
  await hit(); await dialogFor(page).waitFor(); await delay(55); await hit();
  assert(await dialogFor(page).isVisible(),'second physical hit dismissed the dialog');
  const hits=await page.evaluate(()=>window.cardHits);
  assert.equal(hits.length,2);assert(hits.every(h=>h.trusted));
  if(coverWithClose){
    assert.equal(hits[1].tag,'Закрыть','second physical hit did not reach the close button');
    await delay(520);await hit();await css.evaluate(el=>el.remove());
  }else await page.keyboard.press('Escape');
  await dialogFor(page).waitFor({state:'detached'});
  return hits;
}

async function performanceMatrix({page,api},width,origin) {
  const touch = width===390, samples=[], requests=[];
  const record = req => {
    const p = new URL(req.url()).pathname;
    if (/\/native\/(cards|commands|live|state)(\/|$)/.test(p)) requests.push([req.method(),p]);
  };
  page.on('request',record);
  const slow = async route => { await delay(80); await route.continue(); };
  await page.route('**/api/v1/private-trading/native/cards',slow);
  const reload = async () => {
    const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/native/live')&&r.status()===200);
    await page.reload();const live=await (await response).json();
    await positions(page);await triggerFor(page,markets[0]).waitFor();
    return live;
  };
  const format=n=>{
    const magnitude=Math.abs(Number(n)).toFixed(2);
    if(magnitude==='0.00')return magnitude;
    return (Number(n)<0?'-':'+')+Number(magnitude).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  };
  let double;
  for(const path of ['loaded','server']) {
    for(let run=0;run<3;run++) {
      const live=await reload();
      if(path==='server')await delay(5100);
      for(const symbol of markets) {
        const row=live.positions.find(p=>p.symbol===symbol);
        assert(row?.cardSnapshot,symbol+' has no complete authorized live receipt');
        const trigger=triggerFor(page,symbol);
        const begin=requests.length;
        const timing=await measure(page,trigger,touch);
        const reads=requests.slice(begin);
        assert.deepEqual(reads,path==='loaded'?[]:[['POST','/api/v1/private-trading/native/cards']]);
        assert.equal(timing.symbol,symbol);
        const key=new URL(timing.href,origin).searchParams.get('nativeCard');
        const [,revision,segment]=key.split(':');
        const frozen=await api('cards/'+revision+'/'+segment);
        assert.equal(frozen.id,key);assert.equal(timing.roi,format(frozen.roiPercent));assert.equal(timing.pnl,format(frozen.pnl));
        if(path==='loaded')assert.equal(key,row.cardSnapshot.id);
        samples.push({path,symbol,run:run+1,modalMs:timing.modalMs,readyMs:timing.readyMs,positionReads:reads.length});
        // Close at the distinct close control immediately, then switch symbols.
        const close=dialogFor(page).getByRole('button',{name:'Закрыть'});
        const [a,b]=await Promise.all([trigger.boundingBox(),close.boundingBox()]);
        if(a && b && Math.hypot((a.x+a.width/2)-(b.x+b.width/2),(a.y+a.height/2)-(b.y+b.height/2))<=24) await delay(510);
        if(touch)await close.tap();else await close.click();
        await dialogFor(page).waitFor({state:'detached'});
      }
    }
  }
  await reload();
  double={natural:await physicalRepeat(page,triggerFor(page,markets[0]),touch),
    close:await physicalRepeat(page,triggerFor(page,markets[0]),touch,true)};
  const trigger=triggerFor(page,markets[1]); if(touch)await trigger.tap();else await trigger.click();
  await dialogFor(page).waitFor();
  if(touch)await page.touchscreen.tap(2,2);else await page.mouse.click(2,2);
  await dialogFor(page).waitFor({state:'detached'});
  for(const s of samples){
    assert(s.modalMs<=150,JSON.stringify(s)+' exceeded modal budget 150ms');
    assert(s.readyMs<=(s.path==='loaded'?500:1000),JSON.stringify(s)+' exceeded complete-card budget');
  }
  return {width,touch,serverAddedLatencyMs:80,physicalClicks:double,samples};
}
module.exports={performanceMatrix};
