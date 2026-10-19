import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const origin = process.argv[2] || 'http://127.0.0.1:4323';
const out = 'artifacts/verification/mobile-inline';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [], errors = [];
const options = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
async function open(extra = {}, init) {
  const page = await browser.newPage({ ...options, ...extra });
  const frames = [], videos = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('request', req => {
    if (/\/media\/meet\/[dm]\/f\d+\.webp/.test(req.url())) frames.push(req.url());
    if (req.url().includes('/api/meet-film')) videos.push(req.url());
  });
  if (init) await init(page);
  await page.goto(origin, { waitUntil: 'load' });
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  return { page, frames, videos };
}
const film = page => page.locator('[data-inline-video]');
const enter = async page => {
  await page.evaluate(() => document.querySelector('[data-inline-video]').scrollIntoView({block:'center',behavior:'instant'}));
};
const waitPlaying = page => page.waitForFunction(() => {
  const v = document.querySelector('[data-inline-video]');
  return v.currentTime > 0.2 && !v.paused && v.videoWidth > 0;
}, { timeout: 15000 });
const pause = page => page.waitForFunction(() => document.querySelector('[data-inline-video]').paused);
const time = page => film(page).evaluate(v => v.currentTime);
try {
  for (const width of [390, 768]) {
    const {page, frames, videos} = await open({ viewport: {width,height:900} });
    assert.equal(await page.locator('[data-film]').getAttribute('data-mobile-inline'), 'true');
    assert.equal(videos.length, 0, 'lazy MP4 before section enters view');
    assert.equal(await page.locator('[data-film]').getAttribute('data-enhanced'), null);
    await enter(page);
    await waitPlaying(page);
    const decodedBefore = await film(page).evaluate(v => v.getVideoPlaybackQuality().totalVideoFrames);
    const a = await time(page);
    await page.waitForTimeout(850);
    assert.ok(await time(page) > a + 0.3, 'native playback progresses without scrolling');
    assert.ok(await film(page).evaluate(v => v.getVideoPlaybackQuality().totalVideoFrames) > decodedBefore + 5, 'video frames are decoded as playback advances');
    assert.equal(await film(page).evaluate(v=>v.playbackRate),1.5);
    assert.equal(await page.locator('[data-film-toggle]').count(),0);
    assert.equal(await page.getByText('Read the film story',{exact:true}).count(),0);
    const cdp=await page.context().newCDPSession(page);
    const box=await film(page).boundingBox();
    const point={x:box.x+box.width/2,y:box.y+box.height/2};
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await pause(page);
    const pausedAt=await time(page);
    await page.waitForTimeout(400);
    assert.ok(Math.abs(await time(page)-pausedAt)<0.05,'finger hold pauses playback');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await waitPlaying(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await pause(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    await waitPlaying(page);
    await page.locator('[data-film-surface]').focus();
    await page.keyboard.down('Space');
    await pause(page);
    await page.keyboard.up('Space');
    await waitPlaying(page);
    await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await pause(page);
    await enter(page);
    await waitPlaying(page);
    const response=await page.request.get(origin+'/api/meet-film',{headers:{Range:'bytes=0-1'}});
    assert.equal(response.status(),206);
    await film(page).evaluate(v=>{v.currentTime=9;});
    await page.waitForFunction(()=>{const v=document.querySelector('[data-inline-video]');return !v.seeking&&v.currentTime>=9&&v.currentTime<12;});
    await page.waitForFunction(()=>document.querySelector('[data-video-caption="5"]').dataset.active==='true');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    await pause(page);
    const layout = await page.locator('[data-film]').evaluate(el => ({
      height: el.offsetHeight, width: document.documentElement.scrollWidth,
      viewport: innerWidth, stage: getComputedStyle(el.querySelector('.story-stage')).position
    }));
    assert.ok(layout.height < 1800, 'no six-screen pinned mobile track');
    assert.equal(layout.width,layout.viewport,'no horizontal overflow');
    assert.equal(frames.length, 0, 'mobile must never request image sequence');
    await page.locator('[data-mobile-film]').screenshot({path:out+'/'+width+'.png'});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await film(page).evaluate(v=>{v.currentTime=v.duration-0.15;});
    await page.waitForFunction(()=>{const v=document.querySelector('[data-inline-video]');return v.loop&&!v.paused&&v.currentTime>0&&v.currentTime<2;});
    results.push({width, playback:true, rate:1.5, holdReleaseCancel:true, keyboardPause:true, looping:true, sequenceRequests:frames.length, videoRequests:videos.length, layout});
    await page.close();
  }
  const hoverSample=await open({viewport:{width:768,height:900},isMobile:false,hasTouch:false});
  await enter(hoverSample.page);
  await waitPlaying(hoverSample.page);
  const hoverBox=await film(hoverSample.page).boundingBox();
  await hoverSample.page.mouse.move(hoverBox.x+hoverBox.width/2,hoverBox.y+hoverBox.height/2);
  await pause(hoverSample.page);
  const hoverTime=await time(hoverSample.page);
  await hoverSample.page.waitForTimeout(300);
  assert.ok(Math.abs(await time(hoverSample.page)-hoverTime)<0.05);
  await hoverSample.page.mouse.move(0,0);
  await waitPlaying(hoverSample.page);
  results.push({mode:'mouse-hover',pauseAndResume:true});
  await hoverSample.page.close();
  const desktop = await open({ viewport:{width:1440,height:900}, isMobile:false, hasTouch:false, deviceScaleFactor:1 });
  await desktop.page.locator('[data-film]').scrollIntoViewIfNeeded();
  await desktop.page.waitForFunction(() => document.querySelector('[data-film]').dataset.ready === 'true');
  assert.equal(await desktop.page.locator('[data-film]').getAttribute('data-mobile-inline'),'false');
  assert.equal(desktop.videos.length,0);
  assert.ok(desktop.frames.length>0,'desktop keeps original sequence');
  await desktop.page.screenshot({path:out+'/1440.png'});
  results.push({width:1440, desktopSequence:true, inlineVideoRequests:desktop.videos.length});
  await desktop.page.close();

  for (const mode of ['reduced-motion','save-data','autoplay-blocked']) {
    const sample = await open(mode==='reduced-motion'?{reducedMotion:'reduce'}:{}, async page => {
      if (mode==='save-data') await page.addInitScript(() => Object.defineProperty(navigator,'connection',{value:{saveData:true}, configurable:true}));
      if (mode==='autoplay-blocked') await page.addInitScript(() => {
        const original = HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play = function() {
          if(this.matches('[data-inline-video]') && !window.allowTestPlay) return Promise.reject(new DOMException('Blocked for test','NotAllowedError'));
          return original.call(this);
        };
      });
    });
    await enter(sample.page);
    await sample.page.waitForTimeout(600);
    assert.ok(await film(sample.page).evaluate(v => v.paused));
    if(mode!=='autoplay-blocked') assert.equal(sample.videos.length,0);
    await sample.page.evaluate(() => {window.allowTestPlay=true;});
    await sample.page.locator('[data-film-surface]').tap();
    await waitPlaying(sample.page);
    assert.equal(sample.frames.length,0);
    results.push({mode, noAutoplay:true, tapToPlay:true});
    await sample.page.close();
  }
  const blocked = await open({}, page => page.route('**/api/meet-film', route => route.abort()));
  await enter(blocked.page);
  await blocked.page.locator('[data-film-error]').waitFor({state:'visible'});
  assert.equal(blocked.frames.length,0);
  results.push({mode:'video-failed', fallback:true});
  await blocked.page.close();

  const nojs = await open({javaScriptEnabled:false});
  assert.ok(await nojs.page.locator('[data-mobile-film]').isVisible());
  assert.ok(await nojs.page.getByRole('link',{name:'Watch the film',exact:true}).isVisible());
  assert.equal(nojs.frames.length,0);
  assert.equal(nojs.videos.length,0);
  results.push({mode:'no-js', posterAndWatchLink:true});
  await nojs.page.close();
  assert.deepEqual(errors,[]);
  fs.writeFileSync(out+'/results.json',JSON.stringify({origin,checkedAt:new Date().toISOString(),results,errors,physicalDeviceTested:false,nativeSafariTested:false},null,2));
  console.log(JSON.stringify(results,null,2));
} finally { await browser.close(); }
