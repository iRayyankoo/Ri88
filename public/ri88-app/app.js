'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const links = [...document.querySelectorAll('.platform')];
  const platformMap = new Map(links.map(link => [link.dataset.key, { url: link.href, label: link.querySelector('strong').textContent }]));
  const reader = $('reader'), launch = $('launcher'), frame = $('site-frame'), state = $('frame-state'), dialog=$('install-dialog');
  let installPrompt = null, current = null, frameTimer, theme = 'system', last = null;
  const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const localRead = key => { try {return localStorage.getItem(key);} catch {return null;} };
  const localWrite = (key,value) => { try {localStorage.setItem(key,value);} catch {} };
  theme = localRead('ri88-app-theme') || 'system';
  if(!['system','light','dark'].includes(theme))theme='system';
  const paintTheme = () => {
    document.documentElement.dataset.theme = theme;
    const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name=theme-color]').content=dark?'#101319':'#f4f5f7';
    $('theme').setAttribute('aria-label',dark?'تفعيل المظهر الفاتح':'تفعيل المظهر الداكن');
  };
  paintTheme();
  $('theme').addEventListener('click', () => {theme = (theme === 'dark' || (theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches))?'light':'dark';localWrite('ri88-app-theme',theme);paintTheme();});
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',paintTheme);
  function updateInstall(){
    const installed=isInstalled();
    $('install-top').hidden=installed;
    $('install-footer').hidden=installed;
    $('install-caption').textContent=installed?'التطبيق مضاف إلى جهازك.':'أضف أيقونة التطبيق إلى شاشتك الرئيسية، بدون متجر.';
  }
  function chooseInstructions(){
    const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    const android=/Android/i.test(navigator.userAgent);
    $('guide-ios').hidden=!ios&&android;
    $('guide-android').hidden=ios;
    $('guide-desktop').hidden=ios||android;
  }
  async function install(){
    if(isInstalled())return;
    if(installPrompt){
      const prompt=installPrompt;installPrompt=null;
      try{await prompt.prompt();await prompt.userChoice;updateInstall();return;}catch{}
    }
    chooseInstructions();if(!dialog.open)dialog.showModal();
  }
  window.addEventListener('beforeinstallprompt', e => {e.preventDefault();installPrompt=e;updateInstall();});
  window.addEventListener('appinstalled',()=>{installPrompt=null;updateInstall();if(dialog.open)dialog.close();});
  matchMedia('(display-mode: standalone)').addEventListener?.('change',updateInstall);
  $('install-top').addEventListener('click',install);$('install-footer').addEventListener('click',install);
  $('close-dialog').addEventListener('click',()=>dialog.close());$('dialog-done').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  updateInstall();
  function setResume(){
    last=localRead('ri88-app-last');$('resume-slot').hidden=!platformMap.has(last);
    if(platformMap.has(last))$('resume').textContent='متابعة '+platformMap.get(last).label;
  }
  function setOffline(){
    const offline=!navigator.onLine;
    $('offline-frame').hidden=!offline;frame.hidden=offline;
    if(offline){state.hidden=true;}
  }
  function openPlatform(key,replace=false){
    const p=platformMap.get(key);if(!p)return;
    current=key;localWrite('ri88-app-last',key);setResume();
    launch.hidden=true;reader.hidden=false;$('reader-label').textContent=p.label;
    $('open-original').href=p.url;$('open-original').setAttribute('aria-label','فتح الصفحة الأصلية لمنصة '+p.label+' في المتصفح');frame.title=p.label;state.textContent='جارٍ فتح '+p.label+'…';state.hidden=false;
    frame.removeAttribute('src');frame.src=p.url;
    clearTimeout(frameTimer);frameTimer=setTimeout(()=>{if(current===key&&!state.hidden){state.textContent='إذا تعذر التحميل، اختر فتح الأصل.';}},9000);
    setOffline();window.scrollTo(0,0);
    if(!replace)history.pushState({platform:key},'', '#'+key);
  }
  frame.addEventListener('load',()=>{if(current){clearTimeout(frameTimer);state.hidden=true;}});
  function showLauncher(push=true){
    clearTimeout(frameTimer);current=null;frame.removeAttribute('src');reader.hidden=true;launch.hidden=false;setResume();
    if(push)history.pushState({},'',location.pathname+location.search);
    window.scrollTo(0,0);$('home-button').focus({preventScroll:true});
  }
  links.forEach(link=>link.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();openPlatform(link.dataset.key);}));
  $('resume').addEventListener('click',()=>{if(platformMap.has(last))openPlatform(last);});
  $('home-button').addEventListener('click',()=>showLauncher());$('back-home').addEventListener('click',()=>showLauncher());$('retry').addEventListener('click',()=>{if(current)openPlatform(current,true);});
  window.addEventListener('offline',()=>{if(current)setOffline();});window.addEventListener('online',()=>{if(current)openPlatform(current,true);});
  window.addEventListener('popstate',()=>{const key=location.hash.slice(1);if(platformMap.has(key))openPlatform(key,true);else showLauncher(false);});
  setResume();const initial=location.hash.slice(1);if(platformMap.has(initial))openPlatform(initial,true);
  if('serviceWorker' in navigator && (location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname))){
    navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>navigator.serviceWorker.ready).then(()=>{document.documentElement.dataset.serviceWorker='ready';}).catch(()=>{document.documentElement.dataset.serviceWorker='unavailable';});
  }
})();
