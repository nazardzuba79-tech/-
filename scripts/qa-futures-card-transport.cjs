// Compare two checkouts using the released browser reader and real PostgreSQL on loopback.
// The database must have been seeded by nativeDemo.integration.test.ts in a disposable cluster.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');

const dbUrl = new URL(process.env.DATABASE_URL || 'about:blank');
assert(dbUrl.protocol === 'postgresql:' && dbUrl.hostname === '127.0.0.1' &&
  dbUrl.pathname === '/voltex_private_qa' && process.env.PRIVATE_TRADING_DB_TESTS === '1', 'Disposable local QA database required');
const root = path.resolve(__dirname, '..');
const previous = process.env.CARD_BASELINE_ROOT;
assert(previous && previous !== root, 'Point CARD_BASELINE_ROOT to the compiled #737 checkout');
const baselineSha = execFileSync('git', ['-C',previous,'rev-parse','HEAD'], {encoding:'utf8'}).trim();
assert(['483e840ee17c416c3ba734768a2f93c735d68dc9','40f93050a1df3ffb74f004d0ee026b1e1b4e732f'].includes(baselineSha), 'Expected the released #737 source');
const { chromium } = require(process.env.PNL_QA_PLAYWRIGHT || 'playwright');
const express = require('express'), cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient({log:[{emit:'event',level:'query'}]});
const bearer = crypto.randomBytes(24).toString('hex');
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
const rtt = 160;
const quoteDelay = 40;
let recording;
db.$on('query', e => { if (recording) { recording.queries++; recording.sqlEngineMs += e.duration; } });

async function listen(app) {
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  return {origin:'http://127.0.0.1:' + server.address().port, close:() => new Promise(ok => server.close(ok))};
}

async function fixture() {
  const rows = await db.nativeDemoAccount.findMany();
  for (const row of rows) {
    const payload = structuredClone(row.payload);
    const pos = payload.snapshot.positions.find(p => p.status === 'OPEN');
    if (!pos) continue;
    const session = await db.session.findFirst({where:{userId:row.userId,revokedAt:null}});
    if (!session) continue;
    pos.symbol = 'ETHUSDT';
    pos.historical = true;
    payload.executionMode = 'HISTORICAL_DEMO';
    const sample = payload.snapshot.events.find(e => e.positionId === pos.id);
    assert(sample);
    for(let i=0;i<20000;i++) payload.snapshot.events.push({...sample,id:'bench-e-'+i,positionId:'unrelated-'+(i%500)});
    for(let i=0;i<500;i++) payload.snapshot.positions.push({...pos,id:'unrelated-'+i,status:'CLOSED'});
    payload.revision = row.revision+1;
    await db.$transaction([
      db.nativeDemoRevision.create({data:{userId:row.userId,revision:payload.revision,requestKey:'card-perf-'+payload.revision,requestHash:'fixture',payload}}),
      db.nativeDemoAccount.update({where:{userId:row.userId},data:{revision:payload.revision,payload}}),
    ]);
    return {position:pos,actor:{userId:row.userId,sessionId:session.id,expiresAt:Date.now()+600_000},bytes:Buffer.byteLength(JSON.stringify(payload))};
  }
  throw Error('Run nativeDemo.integration.test.ts against this local database first');
}

async function bundle(checkout, api, candidate) {
  const front = path.join(checkout,'frontend');
  const req = createRequire(path.join(front,'package.json'));
  const esbuild = req('esbuild');
  const built = await esbuild.build({absWorkingDir:front,bundle:true,write:false,platform:'browser',format:'iife',
    define:{'import.meta.env':JSON.stringify({VITE_API_URL:api+'/api/v1'}),'process.env.NODE_ENV':'"production"'},
    loader:{'.svg':'dataurl','.png':'dataurl','.woff2':'dataurl'},stdin:{sourcefile:'qa.tsx',loader:'tsx',resolveDir:front,contents:`
      import React,{useEffect} from 'react';
      import {createRoot} from 'react-dom/client';
      import {api,setToken} from './src/lib/api';
      import {nativeDemoApi} from './src/lib/nativeDemoApi';
      import {useResultCardExtras} from './src/lib/useResultCardExtras';
      import {buildReferralLink} from './src/lib/referralLinks';
      import {useReferralRegion} from './src/lib/useReferralRegion';
      ${candidate ? "import {loadFuturesProfile as loadProfile} from './src/lib/resultCardProfile';" : "const loadProfile=api.getMe;"}
      window.setup=async (token)=>{setToken(token);await loadProfile();};
      window.capture=id=>nativeDemoApi.card(id);
      window.extras=()=>new Promise(resolve=>{
        const el=document.createElement('div');document.body.appendChild(el);const root=createRoot(el);
        function Probe(){const {extras}=useResultCardExtras('ETHUSDT');const [region]=useReferralRegion();
          useEffect(()=>{if(!extras)return;const link=buildReferralLink(extras.referralCode,region);queueMicrotask(()=>{root.unmount();el.remove();resolve(link)});},[extras,region]);
          return null;}
        root.render(<Probe/>);
      });
    `},
  });
  return built.outputFiles.find(f=>f.path==='<stdout>' || f.path.endsWith('.js')).text;
}

async function option(browser, checkout, candidate, ctx) {
  const req = createRequire(path.join(checkout,'package.json'));
  const { PrismaNativeRepository } = req('./dist/private-trading/native/store');
  const { NativeDemoService } = req('./dist/private-trading/native/service');
  const { nativeDemoRoutes } = req('./dist/private-trading/native/routes');
  let source;
  const ui=await listen(express().get('/',(_q,res)=>res.type('html').send('<!doctype html><script defer src="/index.js"></script>'))
    .get('/index.js',(_q,res)=>res.type('js').send(source)));
  let preflights=0, posts=0, referrals=0, profile=0;
  const stages=[];
  const repository=new PrismaNativeRepository(db,()=>({enabled:true,ownerId:ctx.actor.userId}));
  for (const key of ['cardPosition','cardRevisionIsCurrent']) {
    const original=repository[key].bind(repository);
    repository[key]=async (...args)=>{ const t=performance.now();try{return await original(...args);}finally{recording.storeMs+=performance.now()-t;} };
  }
  let priceSequence=0;
  const Decimal=req('bignumber.js');
  const marks=async symbols=>{
    const t=performance.now();await delay(quoteDelay);const stamp=Date.now();
    const price=new Decimal(ctx.position.markPrice).plus(++priceSequence).toFixed();
    const result=new Map(symbols.map(s=>[s,{symbol:s,lastPrice:price,markPrice:price,markProviderTimestamp:stamp,receivedAt:stamp,fetchedAt:stamp}]));
    recording.quoteMs+=performance.now()-t;return result;
  };
  const service=new NativeDemoService(repository,{marks,historicalDemoPrices:marks});
  const app=express();
  app.use((q,_s,next)=>{if(q.path.endsWith('/native/cards')&&q.method==='OPTIONS')preflights++;setTimeout(next,rtt);});
  if(candidate)req('./dist/private-trading/native/cardTransport').mountCardTransport(app,[ui.origin]);
  app.use(cors({origin:[ui.origin]}),express.json());
  // Add timing visibility to the old checkout only for this measurement.
  if (!candidate) app.use((_q,s,next)=>{s.set('Timing-Allow-Origin',ui.origin);next();});
  app.use((q,s,next)=>{s.set('Cache-Control','private, no-store');if(q.get('Authorization')!=='Bearer '+bearer)return s.sendStatus(401);next();});
  app.get('/api/v1/me',(_q,s)=>{profile++;s.json({id:'local',...(candidate?{referralCode:'Qa8pL4'}:{})});});
  app.get('/api/v1/referral/me',(_q,s)=>{referrals++;s.json({referralCode:'Qa8pL4'});});
  app.post('/api/v1/private-trading/native/cards',(_q,s,next)=>{
    posts++;
    const sample={queries:0,sqlEngineMs:0,storeMs:0,quoteMs:0};
    recording=sample;
    const t=performance.now();s.once('finish',()=>{
      sample.serverMs=performance.now()-t;
      sample.computeMs=sample.serverMs-sample.storeMs-sample.quoteMs;
      sample.header=s.getHeader('Server-Timing')||null;
      stages.push(sample);recording=undefined;
    });
    next();
  });
  app.use('/api/v1/private-trading/native',nativeDemoRoutes(service,()=>ctx.actor));
  const api=await listen(app);
  try{
    source=await bundle(checkout,api.origin,candidate);
    const results=[];
    for(const width of [1440,390]){
      const context=await browser.newContext({viewport:{width,height:900},hasTouch:width===390});
      try{
        const page=await context.newPage();
        await page.goto(ui.origin);
        const profilesBefore=profile;
        await page.evaluate(token=>window.setup(token),bearer);
        const initialRef=referrals;
        const ref=await page.evaluate(async()=>{
          const now=performance.now();const link=await window.extras();const ms=performance.now()-now;
          localStorage.setItem('exchange_referral_region','ru');
          return {ms,link,ru:await window.extras()};
        });
        assert.equal(ref.link,'https://voltextech.net/Qa8pL4');assert.equal(ref.ru,'https://ru.voltextech.net/Qa8pL4');
        const timings=[];
        for(let i=0;i<5;i++){
          const n=preflights, reads=posts;
          const data=await page.evaluate(async id=>{
            const t=performance.now();const c=await window.capture(id);
            const ms=performance.now()-t;
            await new Promise(ok=>setTimeout(ok,0));
            const wire=performance.getEntriesByType('resource').filter(e=>e.name.endsWith('/native/cards')).at(-1);
            if(!wire?.requestStart||!wire.responseStart)throw Error('Resource timing unavailable');
            return {ms,symbol:c.symbol,origin:c.mode,roi:c.roiPercent,pnl:c.pnl,mark:c.valuationPrice,
              beforeRequestMs:wire.requestStart-wire.startTime,ttfbMs:wire.responseStart-wire.requestStart,bodyMs:wire.responseEnd-wire.responseStart};
          },ctx.position.id);
          assert.equal(data.symbol,'ETHUSDT');assert.equal(data.origin,'HISTORICAL_REPLAY');assert.equal(posts,reads+1);
          const d=stages.at(-1);assert(d.queries>0 && d.quoteMs>0);
          if(candidate)assert.match(d.header,/sql;dur=.*quote;dur=.*compute;dur=.*app;dur=/);
          timings.push({ms:data.ms,preflight:preflights-n,sqlReadMs:d.storeMs,sqlEngineMs:d.sqlEngineMs,queries:d.queries,
            quoteMs:d.quoteMs,computeMs:d.computeMs,networkAndBrowserMs:data.ms-d.serverMs,serverTiming:d.header,
            beforeRequestMs:data.beforeRequestMs,ttfbMs:data.ttfbMs,bodyMs:data.bodyMs,
            financialDigest:crypto.createHash('sha256').update(JSON.stringify([data.roi,data.pnl,data.mark,data.origin])).digest('hex')});
        }
        results.push({width,profileLoads:profile-profilesBefore,referralReads:referrals-initialRef,referralReadyMs:ref.ms,timings});
        assert.equal(profile-profilesBefore,1);
        assert.equal(referrals-initialRef,candidate?0:1);
        assert.deepEqual(timings.map(t=>t.preflight),candidate?[1,0,0,0,0]:[1,1,1,1,1]);
      }finally{await context.close();}
    }
    return results;
  }finally{await Promise.all([api.close(),ui.close()]);}
}

(async()=>{
  let browser;
  try{
    const ctx=await fixture();
    browser=await chromium.launch({headless:true});
    const before=await option(browser,previous,false,ctx),after=await option(browser,root,true,ctx);
    const financials=sets=>sets.flatMap(s=>s.timings.map(t=>t.financialDigest));
    assert.equal(new Set(financials(after)).size,10,'Every authenticated read must use the new observation');
    assert.deepEqual(financials(after),financials(before));
    const report={scope:'isolated loopback browser + PostgreSQL; same fixture and simulated transit',baselineSha,rttMs:rtt,
      quoteDelayMs:quoteDelay,revisionBytes:ctx.bytes,before,after};
    const json=JSON.stringify(report,(_key,v)=>typeof v==='number'?Math.round(v*100)/100:v,2);
    if(process.env.CARD_BENCH_OUTPUT)fs.writeFileSync(process.env.CARD_BENCH_OUTPUT,json+'\n');
    console.log(json);
  }finally{if(browser)await browser.close();await db.$disconnect();}
})().catch(error=>{console.error(error);process.exitCode=1;});
