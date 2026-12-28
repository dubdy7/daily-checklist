const {test,expect}=require('@playwright/test');
const fs=require('node:fs/promises');
const {version}=require('../package.json');
async function add(page,title,repeat='daily',date){await page.getByRole('button',{name:'할 일 추가',exact:true}).click();await page.locator('input[name="title"]').fill(title);await page.locator('select[name="repeat"]').selectOption(repeat);if(date)await page.locator('input[name="date"]').fill(date);await page.getByRole('button',{name:'저장하기',exact:true}).click();await expect(page.locator('#task-dialog')).not.toBeVisible();}
async function ready(page){await page.goto('/');await expect(page.getByRole('heading',{name:'오늘',exact:true})).toBeVisible();}
async function nav(page,name){if(name==='설정'){if(!await page.locator('#settings-dialog').isVisible())await page.getByRole('button',{name:'설정',exact:true}).click();return;}if(await page.locator('#settings-dialog').isVisible())await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await page.getByRole('button',{name,exact:true}).click();}
test('task creation, completion, reload, and records',async({page})=>{await ready(page);await add(page,'매일 책 10쪽 읽기');const check=page.getByRole('button',{name:'매일 책 10쪽 읽기',exact:true});await check.click();await expect(check).toHaveAttribute('aria-pressed','true');await page.reload();await expect(check).toHaveAttribute('aria-pressed','true');await nav(page,'기록');await expect(page.locator('.history-row')).toContainText('매일 책 10쪽 읽기');await expect(page.locator('.record-summary')).toContainText('1 / 1 완료');});
test('selected weekdays require at least one selection',async({page})=>{await ready(page);await page.getByRole('button',{name:'할 일 추가',exact:true}).click();await page.locator('input[name="title"]').fill('주간 운동');await page.locator('select[name="repeat"]').selectOption('custom');await page.getByRole('button',{name:'저장하기',exact:true}).click();await expect(page.locator('#form-error')).toContainText('요일을 하나 이상');await page.locator('.day-options label').first().click();await page.getByRole('button',{name:'저장하기',exact:true}).click();await expect(page.locator('#task-dialog')).not.toBeVisible();});
test('future one-off task cannot be completed early',async({page})=>{await ready(page);const tomorrow=await page.evaluate(async()=>{const c=await import('/core.js');return c.shiftDay(c.dayKey(),1);});await add(page,'내일 서류 확인','once',tomorrow);await page.getByRole('button',{name:'다음 날짜',exact:true}).click();await expect(page.getByRole('button',{name:'내일 서류 확인',exact:true})).toBeDisabled();});
test('archive and restore an unfinished task',async({page})=>{await ready(page);await add(page,'물 한 잔');await page.getByRole('button',{name:'물 한 잔 수정',exact:true}).click();await page.getByRole('button',{name:'보관하기',exact:true}).click();await page.locator('#confirm-ok').click();await nav(page,'오늘');await expect(page.getByRole('button',{name:'물 한 잔',exact:true})).toHaveCount(0);await nav(page,'설정');await page.getByRole('button',{name:'다시 사용',exact:true}).click();await nav(page,'오늘');await expect(page.getByRole('button',{name:'물 한 잔',exact:true})).toBeVisible();});
test('download and restore backup preserves checks and replaces extra tasks',async({page})=>{await ready(page);await add(page,'백업할 기록');await page.getByRole('button',{name:'백업할 기록',exact:true}).click();await nav(page,'설정');const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'내보내기',exact:true}).click();const download=await downloadPromise;const buffer=await fs.readFile(await download.path());const backup=JSON.parse(buffer.toString());expect(backup.app).toBe('haru-checklist');await nav(page,'오늘');await add(page,'복원하면 없어질 항목');await nav(page,'설정');await page.locator('#backup-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer});await page.getByRole('button',{name:'기록 복원',exact:true}).click();await expect(page.locator('#toast')).toContainText('기록을 복원');await nav(page,'오늘');await expect(page.getByRole('button',{name:'백업할 기록',exact:true})).toHaveAttribute('aria-pressed','true');await expect(page.getByRole('button',{name:'복원하면 없어질 항목',exact:true})).toHaveCount(0);await page.reload();await expect(page.getByRole('button',{name:'백업할 기록',exact:true})).toHaveAttribute('aria-pressed','true');});
test('invalid backup is rejected without losing current data',async({page})=>{await ready(page);await add(page,'남아야 할 기록');await nav(page,'설정');await page.locator('#backup-file').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{broken')});await expect(page.locator('#toast')).toContainText('JSON 백업 파일을 읽을 수 없습니다');await nav(page,'오늘');await expect(page.getByRole('button',{name:'남아야 할 기록',exact:true})).toBeVisible();});
test('multiple tabs retain independent edits',async({page,context})=>{await ready(page);const other=await context.newPage();await ready(other);await add(page,'첫 번째 탭');await add(other,'두 번째 탭');await page.reload();await expect(page.getByRole('button',{name:'첫 번째 탭',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'두 번째 탭',exact:true})).toBeVisible();await other.close();});
test('fully offline reload, completion and new task persist',async({page,context})=>{await ready(page);await add(page,'오프라인에서도');await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);await context.setOffline(true);await page.reload();await page.getByRole('button',{name:'오프라인에서도',exact:true}).click();await add(page,'인터넷 없이 추가');await page.reload();await expect(page.getByRole('button',{name:'오프라인에서도',exact:true})).toHaveAttribute('aria-pressed','true');await expect(page.getByRole('button',{name:'인터넷 없이 추가',exact:true})).toBeVisible();await context.setOffline(false);});
test('task names render as text and the page fits narrow screens',async({page})=>{const errors=[];page.on('pageerror',e=>errors.push(e.message));await ready(page);await add(page,'<img src=x onerror=alert(1)>');await expect(page.locator('.task-title')).toHaveText('<img src=x onerror=alert(1)>');for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);}await nav(page,'설정');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);expect(errors).toEqual([]);});

test('weekday dialog fits a 320px screen',async({page})=>{await page.setViewportSize({width:320,height:740});await ready(page);await page.getByRole('button',{name:'할 일 추가',exact:true}).click();await page.locator('select[name="repeat"]').selectOption('custom');expect(await page.locator('#task-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.locator('.day-options label').first().click();await expect(page.locator('[name="days"][value="0"]')).toBeChecked();});

test('published GitHub Pages app starts, saves, and reloads offline',async({page,context})=>{
  test.skip(process.env.GITHUB_EVENT_NAME==='pull_request','Draft code is not published to GitHub Pages yet.');
  test.setTimeout(90000);
  await expect.poll(async()=>{const response=await page.request.get('https://dubdy7.github.io/daily-checklist/app.js',{headers:{'Cache-Control':'no-cache'}});return (await response.text()).includes(version);},{timeout:60000}).toBe(true);
  await page.goto('https://dubdy7.github.io/daily-checklist/');
  await expect(page.getByRole('heading',{name:'오늘',exact:true})).toBeVisible();
  await add(page,'배포 확인용 기록');
  await page.getByRole('button',{name:'배포 확인용 기록',exact:true}).click();
  await nav(page,'설정');
  await expect(page.locator('.app-version')).toHaveText(version);
  await page.evaluate(()=>navigator.serviceWorker.ready);
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await nav(page,'오늘');
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('button',{name:'배포 확인용 기록',exact:true})).toHaveAttribute('aria-pressed','true');
  await context.setOffline(false);
});

test('minimal blue and white interface has the correct name',async({page})=>{await ready(page);await expect(page).toHaveTitle('체크리스트');await expect(page.locator('.brand')).toHaveText('체크리스트');await expect(page.locator('.filters,.hero-plant,.eyebrow,.gentle-note,.private-label')).toHaveCount(0);expect(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');expect(await page.locator('#main .button.primary').evaluate(el=>getComputedStyle(el).backgroundColor)).toBe('rgb(37, 99, 235)');await page.getByRole('button',{name:'할 일 추가',exact:true}).click();await expect(page.locator('select[name="category"]')).toHaveCount(0);await expect(page.locator('input[name="title"]')).toHaveAttribute('placeholder','할 일 입력');});

test('daily streak increases once after all tasks are complete and survives reload',async({page})=>{
 await page.clock.install({time:new Date('2026-12-27T03:00:00Z')});
 await ready(page);await add(page,'독서');await add(page,'운동');
 await nav(page,'연속');await expect(page.locator('.streak-count')).toHaveText('0');
 await nav(page,'오늘');await page.getByRole('button',{name:'독서',exact:true}).click();
 await nav(page,'연속');await expect(page.locator('.streak-count')).toHaveText('0');
 await nav(page,'오늘');await page.getByRole('button',{name:'운동',exact:true}).click();
 await nav(page,'연속');await expect(page.locator('.streak-count')).toHaveText('1');
 await expect(page.locator('.today-complete')).toHaveText('오늘 완료');
 await page.reload();await nav(page,'연속');await expect(page.locator('.streak-count')).toHaveText('1');
 await nav(page,'오늘');await page.getByRole('button',{name:'운동',exact:true}).click();
 await nav(page,'연속');await expect(page.locator('.streak-count')).toHaveText('0');
});
test('evening reminder appears at 18 and disappears when done',async({page})=>{
 await page.clock.install({time:new Date('2026-12-27T08:59:00Z')});
 await ready(page);await add(page,'저녁 운동');await expect(page.locator('.reminder')).toHaveCount(0);
 await page.clock.fastForward(60000);
 await expect(page.locator('.reminder')).toHaveText('오늘 할 일 1개가 남았습니다.');
 await expect(page.locator('#toast')).toContainText('오늘 할 일 1개가 남았습니다.');
 await page.clock.fastForward(5000);await expect(page.locator('#toast')).not.toHaveClass('show');
 await page.clock.fastForward(5000);await expect(page.locator('#toast')).not.toHaveClass('show');
 await page.getByRole('button',{name:'저녁 운동',exact:true}).click();
 await expect(page.locator('.reminder')).toHaveCount(0);
 await nav(page,'연속');await expect(page.locator('.streak-count')).toHaveText('1');
});
test('daily streak remains tomorrow but breaks after an unfinished day ends',async({page})=>{
 await page.clock.install({time:new Date('2026-12-27T03:00:00Z')});
 await ready(page);await add(page,'매일 할 일');await page.getByRole('button',{name:'매일 할 일',exact:true}).click();
 await nav(page,'연속');await expect(page.locator('.streak-count')).toHaveText('1');
 await page.clock.fastForward(24*60*60*1000);
 await expect(page.locator('.streak-count')).toHaveText('1');
 await nav(page,'오늘');await expect(page.getByRole('button',{name:'매일 할 일',exact:true})).toHaveAttribute('aria-pressed','false');
 await nav(page,'연속');await page.clock.fastForward(24*60*60*1000);
 await expect(page.locator('.streak-count')).toHaveText('0');
});
test('streak tab has a blue flame and seven automatic weekday circles',async({page})=>{
 await page.clock.install({time:new Date('2026-12-27T03:00:00Z')});
 await ready(page);await add(page,'일요일 할 일');await page.getByRole('button',{name:'일요일 할 일',exact:true}).click();
 await nav(page,'연속');await expect(page.locator('[data-tab="streak"]')).toHaveAttribute('aria-current','page');
 await expect(page.locator('.flame.active svg')).toBeVisible();
 await expect(page.locator('.week-day')).toHaveCount(7);
 await expect(page.locator('.week-label')).toHaveText(['월','화','수','목','금','토','일']);
 await expect(page.locator('.week-day.today.complete .week-circle')).toHaveText('✓');
 await expect(page.locator('.week-day.complete')).toHaveCount(1);
 await page.locator('.week-day.today').click();
 await expect(page.getByRole('heading',{name:'오늘',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'일요일 할 일',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'일요일 할 일',exact:true}).click();
 await nav(page,'연속');await expect(page.locator('.week-day.complete')).toHaveCount(0);
 await expect(page.locator('.flame.active')).toHaveCount(0);
 expect(await page.locator('.flame-shape').evaluate(el=>getComputedStyle(el).animationName)).toBe('blue-flame');
 expect(await page.locator('.flame-inner').evaluate(el=>getComputedStyle(el).animationName)).toBe('blue-glow');
});
test('weekly streak screen fits narrow viewports and respects reduced motion',async({page})=>{
 await page.clock.install({time:new Date('2026-12-28T03:00:00Z')});
 await ready(page);await add(page,'월요일 할 일');await page.getByRole('button',{name:'월요일 할 일',exact:true}).click();
 await nav(page,'연속');await expect(page.locator('.week-day.future:disabled')).toHaveCount(6);
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);}
 await page.emulateMedia({reducedMotion:'reduce'});
 expect(await page.locator('.flame-shape').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
});

test('settings opens from the top right without changing the selected tab',async({page})=>{await ready(page);await nav(page,'연속');await expect(page.locator('.bottom-nav [data-tab]')).toHaveCount(4);await expect(page.locator('.bottom-nav')).not.toContainText('설정');await page.getByRole('button',{name:'설정',exact:true}).click();await expect(page.getByRole('dialog',{name:'설정',exact:true})).toBeVisible();await expect(page.locator('#settings-dialog')).toContainText('백업');await expect(page.locator('[data-tab="streak"]')).toHaveAttribute('aria-current','page');await page.getByRole('button',{name:'설정 닫기',exact:true}).click();await expect(page.locator('#settings-dialog')).not.toBeVisible();await expect(page.getByRole('heading',{name:'연속',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'설정',exact:true})).toBeFocused();await page.getByRole('button',{name:'설정',exact:true}).click();await page.keyboard.press('Escape');await expect(page.locator('#settings-dialog')).not.toBeVisible();});

async function mockPush(page,permission='granted'){
 const key=Buffer.concat([Buffer.from([4]),Buffer.alloc(64,1)]).toString('base64url'),requests=[];
 page.on('request',request=>{if(request.url().startsWith('http://127.0.0.1:4174/')&&request.method()==='POST')requests.push({operation:new URL(request.url()).searchParams.get('op'),body:request.postDataJSON(),auth:request.headers().authorization});});
 await page.addInitScript(({permission,key})=>{
  Object.defineProperty(window,'Notification',{configurable:true,value:{permission}});
  if(!window.PushManager)window.PushManager=class PushManager{};
  Object.defineProperty(navigator,'standalone',{configurable:true,value:true});
  let subscription=null;
  const manager={getSubscription:async()=>subscription,subscribe:async()=>{if(permission!=='granted')throw new Error('Permission denied');subscription={options:{applicationServerKey:new Uint8Array(65).buffer},toJSON:()=>({endpoint:'https://web.push.apple.com/test-only',keys:{p256dh:key,auth:'AgICAgICAgICAgICAgICAg'}}),unsubscribe:async()=>{subscription=null;return true;}};return subscription;}};
  Object.defineProperty(ServiceWorkerRegistration.prototype,'pushManager',{configurable:true,get:()=>manager});
 },{permission,key});
 await page.route('**/push-config.json',route=>route.fulfill({json:{api:'http://127.0.0.1:4174/.netlify/functions/push-api'}}));
 return requests;
}
test('push enrollment, completion sync, test send and disabling work without exporting credentials',async({page})=>{
 const requests=await mockPush(page);await ready(page);await add(page,'개인 할 일 이름');await nav(page,'설정');
 await page.locator('#push-code').fill('test-enrollment-code-1234');await page.getByRole('button',{name:'알림 켜기',exact:true}).click();
 await expect(page.locator('#push-status')).toHaveText('알림 켜짐');
 const registered=requests.find(r=>r.operation==='register');expect(registered.body.complete).toBe(false);expect(registered.auth).toMatch(/^Bearer [A-Za-z0-9_-]{43}$/);expect(JSON.stringify(registered.body)).not.toContain('개인 할 일 이름');
 await page.getByRole('button',{name:'테스트 알림',exact:true}).click();await expect.poll(()=>requests.some(r=>r.operation==='test')).toBe(true);
 const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'내보내기',exact:true}).click();const backup=await fs.readFile(await (await downloaded).path(),'utf8');expect(backup).not.toContain(registered.auth.slice(7));expect(backup).not.toContain('web.push.apple.com');
 await nav(page,'오늘');await page.getByRole('button',{name:'개인 할 일 이름',exact:true}).click();
 await expect.poll(()=>requests.some(r=>r.operation==='sync'&&r.body.complete===true)).toBe(true);
 await nav(page,'설정');await page.getByRole('button',{name:'알림 끄기',exact:true}).click();await expect(page.locator('#push-status')).toHaveText('알림 꺼짐');expect(requests.some(r=>r.operation==='unsubscribe')).toBe(true);
});
test('denied notification permission shows recovery instructions without pretending to enable push',async({page})=>{
 const requests=await mockPush(page,'denied');await ready(page);await nav(page,'설정');await expect(page.locator('.push-section')).toContainText('알림을 허용해 주세요.');await expect(page.getByRole('button',{name:'알림 켜기',exact:true})).toHaveCount(0);expect(requests.some(r=>r.operation==='register')).toBe(false);
});

test('period plan excludes dates, tracks progress, and shares completion with today',async({page})=>{
 await page.clock.install({time:new Date('2026-12-27T03:00:00Z')});await ready(page);await nav(page,'계획');
 await page.getByRole('button',{name:'계획 추가',exact:false}).first().click();
 await page.locator('[name="plan-title"]').fill('수학 계획');await page.locator('[name="plan-start"]').fill('2026-12-25');await page.locator('[name="plan-end"]').fill('2026-12-29');
 await page.getByRole('radio',{name:'보라',exact:true}).check();
 await page.getByRole('button',{name:'2026-12-26 포함됨',exact:true}).click();
 await expect(page.locator('#plan-date-summary')).toHaveText('4일 분량 · 기준 기간에서 1일 제외 · 미완료 시 종료일 자동 연장');
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();
 await expect(page.locator('#plan-dialog')).not.toBeVisible();
 await expect(page.locator('.plan-detail h1')).toHaveText('수학 계획');
 await expect(page.getByRole('button',{name:'2026-12-26 제외',exact:true})).toBeDisabled();
 await expect(page.getByRole('button',{name:'2026-12-28 예정',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'2026-12-25 미완료',exact:true}).click();
 await expect(page.getByRole('progressbar',{name:'계획 진행도',exact:true})).toHaveAttribute('aria-valuenow','25');
 await page.getByRole('button',{name:'2026-12-27 오늘 할 일',exact:true}).click();
 await expect(page.getByRole('progressbar',{name:'계획 진행도',exact:true})).toHaveAttribute('aria-valuenow','50');
 await nav(page,'오늘');await expect(page.getByRole('button',{name:'수학 계획',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'수학 계획',exact:true}).click();await nav(page,'계획');
 await expect(page.getByRole('progressbar',{name:'계획 진행도',exact:true})).toHaveAttribute('aria-valuenow','25');
 await page.getByRole('button',{name:'‹ 계획 목록',exact:true}).click();
 await expect(page.locator('.plan-card')).toContainText('25%');
 await page.reload();await nav(page,'계획');await expect(page.locator('.plan-card')).toContainText('25%');
 await expect(page.locator('.plan-card')).toHaveCSS('--plan-color','#7c3aed');
});

test('daily plans use Korean labels, support no end date, backup, edit, and offline use',async({page,context})=>{
 await page.clock.install({time:new Date('2026-12-27T03:00:00Z')});await ready(page);await nav(page,'계획');
 await page.getByRole('button',{name:'일일 0',exact:true}).click();await page.getByRole('button',{name:'계획 추가',exact:false}).first().click();
 await page.locator('[name="plan-title"]').fill('매일 독서');await expect(page.locator('[name="plan-kind"]')).toHaveValue('daily');await expect(page.locator('#plan-end-label')).not.toBeVisible();
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();await expect(page.locator('.plan-period')).toContainText('일일');
 await page.getByRole('button',{name:'2026-12-27 오늘 할 일',exact:true}).click();await expect(page.getByRole('progressbar',{name:'계획 진행도',exact:true})).toHaveAttribute('aria-valuenow','100');
 await page.getByRole('button',{name:'수정',exact:true}).click();await page.locator('[name="plan-title"]').fill('매일 책 읽기');await page.getByRole('button',{name:'계획 저장',exact:true}).click();
 await nav(page,'설정');const downloading=page.waitForEvent('download');await page.getByRole('button',{name:'내보내기',exact:true}).click();const bytes=await fs.readFile(await (await downloading).path());const backup=JSON.parse(bytes.toString());expect(backup.data.tasks[0].versions.at(-1).plan.kind).toBe('daily');
 await nav(page,'계획');await expect(page.locator('#main')).not.toContainText('Daily');
 await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);await context.setOffline(true);await page.reload();await nav(page,'계획');await page.getByRole('button',{name:'일일 1',exact:true}).click();await expect(page.locator('.plan-card')).toContainText('매일 책 읽기');await context.setOffline(false);
});

test('plan editor rejects an empty schedule and fits narrow screens',async({page})=>{
 await page.clock.install({time:new Date('2026-12-27T03:00:00Z')});await page.setViewportSize({width:320,height:740});await ready(page);await nav(page,'계획');await page.getByRole('button',{name:'계획 추가',exact:false}).first().click();
 await page.locator('[name="plan-title"]').fill('<img src=x onerror=alert(1)>');await page.locator('[name="plan-end"]').fill('2026-12-27');await page.getByRole('button',{name:'2026-12-27 포함됨',exact:true}).click();await page.getByRole('button',{name:'계획 저장',exact:true}).click();await expect(page.locator('#plan-form-error')).toContainText('하루 이상');
 expect(await page.locator('#plan-dialog').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await page.getByRole('button',{name:'2026-12-27 제외됨',exact:true}).click();await page.getByRole('button',{name:'계획 저장',exact:true}).click();await expect(page.locator('.plan-detail h1')).toHaveText('<img src=x onerror=alert(1)>');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('browser back returns from plan details and dismisses settings without losing records',async({page})=>{
 await ready(page);await add(page,'유지할 기록');await page.getByRole('button',{name:'유지할 기록',exact:true}).click();
 await nav(page,'계획');await page.getByRole('button',{name:'계획 추가',exact:false}).first().click();
 await page.locator('[name="plan-title"]').fill('직접 만든 계획');await page.getByRole('button',{name:'계획 저장',exact:true}).click();
 await page.getByRole('button',{name:'계획 목록',exact:false}).click();
 await page.locator('.plan-card').first().click();await expect(page.locator('.plan-detail')).toBeVisible();
 await page.goBack();await expect(page.locator('.plan-card')).toHaveCount(1);
 await nav(page,'설정');await expect(page.locator('#settings-dialog')).toBeVisible();await page.goBack();await expect(page.locator('#settings-dialog')).not.toBeVisible();
 await nav(page,'오늘');await expect(page.getByRole('button',{name:'유지할 기록',exact:true})).toHaveAttribute('aria-pressed','true');
});

test('home-screen edge swipe returns to previous screen and cancels editors safely',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{configurable:true,value:true}));
 await ready(page);await nav(page,'계획');
 const swipe=async(x,y,dx,dy)=>page.evaluate(({x,y,dx,dy})=>{
  const target=document.querySelector('#main');
  const emit=(type,cx,cy)=>{const point={identifier:1,clientX:cx,clientY:cy},event=new Event(type,{bubbles:true,cancelable:true});Object.defineProperties(event,{touches:{value:type==='touchend'?[]:[point]},changedTouches:{value:[point]}});target.dispatchEvent(event);};
  emit('touchstart',x,y);emit('touchmove',x+dx,y+dy);emit('touchend',x+dx,y+dy);
 },{x,y,dx,dy});
 await swipe(120,200,110,0);await expect(page.getByRole('heading',{name:'계획',exact:true})).toBeVisible();
 await swipe(4,200,90,100);await expect(page.getByRole('heading',{name:'계획',exact:true})).toBeVisible();
 await swipe(4,200,110,4);await expect(page.getByRole('heading',{name:'오늘',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'할 일 추가',exact:true}).click();await page.locator('[name="title"]').fill('저장하지 않은 내용');
 await swipe(4,200,110,0);await expect(page.locator('#task-dialog')).not.toBeVisible();await expect(page.locator('.task-row')).toHaveCount(0);
});

test('period workload stays fixed while missed days move the end, including after the original end and offline',async({page,context})=>{
 await page.clock.install({time:new Date('2026-12-28T03:00:00Z')});
 await ready(page);await nav(page,'계획');await page.getByRole('button',{name:'계획 추가',exact:false}).first().click();
 await page.locator('[name="plan-title"]').fill('자동 연장 수학');await page.locator('[name="plan-end"]').fill('2026-12-30');
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();
 await expect(page.locator('.plan-period')).toContainText('2026.12.30');
 await page.clock.fastForward(24*60*60*1000);
 await expect(page.locator('.plan-period')).toContainText('2026.12.31');await expect(page.locator('.plan-overview')).toContainText('총 3일 분량 중 0일 완료');
 await page.getByRole('button',{name:'2026-12-28 미완료',exact:true}).click();
 await expect(page.locator('.plan-period')).toContainText('2026.12.30');await expect(page.getByRole('progressbar',{name:'계획 진행도',exact:true})).toHaveAttribute('aria-valuenow','33');
 await page.getByRole('button',{name:'2026-12-28 완료',exact:true}).click();await expect(page.locator('.plan-period')).toContainText('2026.12.31');
 await page.clock.fastForward(4*24*60*60*1000);await expect(page.locator('.plan-period')).toContainText('2027.01.04');
 await nav(page,'오늘');await expect(page.getByRole('button',{name:'자동 연장 수학',exact:true})).toBeVisible();
 await page.evaluate(()=>navigator.serviceWorker.ready);await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 await context.setOffline(true);await page.reload();await nav(page,'계획');await expect(page.locator('.plan-card')).toContainText('2027.01.04');await expect(page.locator('.plan-card')).toContainText('0 / 3일 완료');
 await context.setOffline(false);
});


test('today shortcuts sit beside the heading and restore the current history month without changing records',async({page})=>{
 await page.clock.install({time:new Date('2026-12-27T03:00:00Z')});await page.setViewportSize({width:320,height:740});await ready(page);
 await add(page,'유지할 체크');await page.getByRole('button',{name:'유지할 체크',exact:true}).click();
 await page.getByRole('button',{name:'다음 날짜',exact:true}).click();
 await expect(page.locator('.heading-title h1')).toHaveText('할 일');await expect(page.locator('.heading-title').getByRole('button',{name:'오늘로',exact:true})).toBeVisible();
 await expect(page.locator('.date-bar').getByRole('button',{name:'오늘로',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'오늘로',exact:true}).click();await expect(page.locator('#jump-date')).toHaveValue('2026-12-27');
 await page.getByRole('button',{name:'이전 날짜',exact:true}).click();await page.getByRole('button',{name:'오늘로',exact:true}).click();
 await nav(page,'기록');await page.getByRole('button',{name:'이전 달',exact:true}).click();
 await expect(page.locator('.calendar-top h2')).toHaveText('2026년 11월');
 await page.getByRole('button',{name:'오늘로',exact:true}).click();await expect(page.locator('.calendar-top h2')).toHaveText('2026년 12월');
 await page.getByRole('button',{name:'12월 25일, 0개 중 0개 완료',exact:true}).click();
 await page.getByRole('button',{name:'오늘로',exact:true}).click();await expect(page.locator('.calendar-day.selected')).toHaveText('27');
 await expect(page.locator('.record-summary')).toContainText('1 / 1 완료');await expect(page.locator('.history-row')).toContainText('유지할 체크');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('plan color persists after edits and reloads, including a custom picker without change',async({page})=>{
 await ready(page);await nav(page,'계획');
 await page.getByRole('button',{name:'＋ 계획 추가',exact:true}).click();
 await page.locator('[name=plan-title]').fill('색상 저장 확인');
 await page.locator('[name=plan-kind]').selectOption('daily');
 await page.locator('.plan-colors label').filter({has:page.locator('[value="#15803d"]')}).click();
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();
 await nav(page,'오늘');
 const row=page.locator('.planned-task');
 await expect(row).toHaveAttribute('style',/--plan-color:#15803d/);
 await row.locator('.check-button').click();
 await row.locator('.edit-button').click();
 // Some native color pickers commit their value without firing change before submit.
 await page.locator('[name=plan-custom-color]').evaluate(el=>{el.value='#e8b427';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await expect(page.locator('[name=plan-color]:checked')).toHaveCount(0);
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();
 await nav(page,'오늘');
 await expect(row).toHaveAttribute('style',/--plan-color:#e8b427/);
 await expect(row.locator('.check-button')).toHaveAttribute('aria-pressed','true');
 expect(await row.evaluate(el=>getComputedStyle(el).backgroundImage)).toContain('232, 180, 39');
 await page.reload();
 await expect(row).toHaveAttribute('style',/--plan-color:#e8b427/);
 await row.locator('.edit-button').click();
 await expect(page.locator('[name=plan-custom-color]')).toHaveValue('#e8b427');
 // Submit also reads the current field value if no picker event arrived.
 await page.locator('[name=plan-custom-color]').evaluate(el=>{el.value='#db2777';});
 await page.getByRole('button',{name:'계획 저장',exact:true}).click();
 await nav(page,'오늘');await page.reload();
 await expect(row).toHaveAttribute('style',/--plan-color:#db2777/);
});

test('missed plan dates are visible in history and earlier streak weeks and update after correction',async({page})=>{
 await page.clock.install({time:new Date('2026-12-29T03:00:00Z')});await page.setViewportSize({width:320,height:740});await ready(page);
 await nav(page,'계획');await page.getByRole('button',{name:'계획 추가',exact:false}).first().click();
 await page.locator('[name="plan-title"]').fill('미완료 확인 계획');await page.locator('[name="plan-start"]').fill('2026-12-25');await page.locator('[name="plan-end"]').fill('2026-12-27');
 await page.getByRole('button',{name:'2026-12-26 포함됨',exact:true}).click();await page.getByRole('button',{name:'계획 저장',exact:true}).click();await expect(page.locator('#plan-dialog')).not.toBeVisible();
 await nav(page,'기록');await expect(page.locator('[data-day="2026-12-25"]')).toHaveClass(/\bmissed\b/);await expect(page.locator('[data-day="2026-12-26"]')).toHaveClass(/\brest\b/);await expect(page.locator('[data-day="2026-12-28"]')).toHaveClass(/\bmissed\b/);await expect(page.locator('[data-day="2026-12-29"]')).toHaveClass(/\bpending\b/);
 await page.locator('[data-day="2026-12-25"]').click();await expect(page.locator('.record-summary')).toContainText('1개 미완료');await expect(page.locator('.history-row')).toContainText('미완료 확인 계획');await expect(page.locator('.history-status')).toHaveText('미완료');
 await nav(page,'연속');await expect(page.locator('[data-streak-day="2026-12-28"] .week-circle')).toHaveText('×');await page.getByRole('button',{name:'이전 주',exact:true}).click();
 await expect(page.locator('[data-streak-day="2026-12-25"] .week-circle')).toHaveText('×');await expect(page.locator('[data-streak-day="2026-12-26"]')).toHaveClass(/\brest\b/);
 await page.locator('[data-streak-day="2026-12-25"]').click();await page.getByRole('button',{name:'미완료 확인 계획',exact:true}).click();
 await nav(page,'기록');await expect(page.locator('[data-day="2026-12-25"]')).toHaveClass(/\bcomplete\b/);await expect(page.locator('.history-status')).toHaveText('완료');
 await nav(page,'연속');await expect(page.locator('[data-streak-day="2026-12-25"] .week-circle')).toHaveText('✓');await page.getByRole('button',{name:'이번 주로',exact:true}).click();await expect(page.locator('[data-streak-day="2026-12-29"]')).toHaveClass(/\bpending\b/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('history uses increasing blue intensity for partial and complete checklists',async({page})=>{
 await page.clock.install({time:new Date('2026-12-29T03:00:00Z')});await page.setViewportSize({width:320,height:740});await ready(page);
 for(const title of ['체크 A','체크 B','체크 C','체크 D'])await add(page,title);
 const date=page.locator('[data-day="2026-12-29"]');
 for(const [i,level,color] of [[0,'open','rgb(255, 255, 255)'],[1,'low','rgb(219, 234, 254)'],[2,'medium','rgb(147, 197, 253)'],[3,'high','rgb(96, 165, 250)'],[4,'full','rgb(37, 99, 235)']]){
  if(i){await nav(page,'오늘');await page.getByRole('button',{name:`체크 ${'ABCD'[i-1]}`,exact:true}).click();}
  await nav(page,'기록');await expect(date).toHaveClass(new RegExp(`heat-${level}\\b`));await expect(date).toHaveCSS('background-color',color);
 }
 await expect(page.locator('.record-summary')).toContainText('100%');await expect(page.locator('[data-day="2026-12-28"]')).toHaveClass(/heat-rest/);await expect(page.locator('[data-day="2026-12-30"]')).toHaveClass(/heat-future/);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
