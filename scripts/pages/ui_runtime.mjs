export function buildTopChromeHtml({ includeReadProgress = false } = {}) {
  return `<a class="skip-link" href="#main-content">Skip to content</a>
  <div id="nav-progress-bar" class="nav-progress-bar" aria-hidden="true"></div>
  ${includeReadProgress ? '<div class="read-progress-track" aria-hidden="true"><div id="read-progress-fill" class="read-progress-fill"></div></div>' : ''}
  <div id="offline-banner" class="offline-banner" role="status" aria-live="polite" hidden>
    <div class="container offline-inner">
      <span>You appear to be offline — loaded articles remain readable.</span>
      <button type="button" id="offline-retry-btn" class="offline-retry-btn">Retry</button>
    </div>
  </div>`;
}

export const UI_OVERLAYS_BOTTOM_HTML = `<button type="button" id="back-to-top" class="back-to-top" aria-label="Back to top" title="Back to top" hidden>&uarr;</button>
  <div id="ui-toast" class="ui-toast" role="status" aria-live="polite"></div>`;

export const UI_CONTROLS_SCRIPT = `<script data-enrootone-ui="true">(function(){
  var toastTimer=null;
  function showToast(msg,isError){
    var el=document.getElementById('ui-toast');
    if(!el||!msg)return;
    el.textContent=msg;
    el.classList.toggle('is-error',Boolean(isError));
    el.classList.add('visible');
    if(toastTimer)clearTimeout(toastTimer);
    toastTimer=setTimeout(function(){el.classList.remove('visible');},2400);
  }
  window.showEnrootToast=showToast;

  var btn=document.getElementById('theme-toggle-btn');
  function syncTheme(){
    var d=document.documentElement.getAttribute('data-theme')==='dark';
    if(btn){btn.innerHTML=d?'&#9728;':'&#9790;';btn.setAttribute('aria-pressed',d?'true':'false');}
    var m=document.querySelector('meta[name="theme-color"]');
    if(m)m.setAttribute('content',d?'#09090b':'#f5f5f7');
  }
  syncTheme();
  if(btn){
    btn.addEventListener('click',function(){
      var next=document.documentElement.getAttribute('data-theme')==='dark'?'light':'dark';
      if(next==='dark')document.documentElement.setAttribute('data-theme','dark');
      else document.documentElement.removeAttribute('data-theme');
      try{localStorage.setItem('enrootone-theme',next);}catch(e){}
      syncTheme();
    });
  }

  var menuBtn=document.getElementById('menu-toggle-btn');
  var drawer=document.getElementById('mobile-nav-drawer');
  if(menuBtn&&drawer){
    var header=menuBtn.closest?menuBtn.closest('.site-header'):null;
    var prevBodyOverflow=null;
    function isDrawerOpen(){return !drawer.hasAttribute('hidden');}
    function setScrollLock(lock){
      if(!document.body)return;
      if(lock){
        if(prevBodyOverflow===null){prevBodyOverflow=document.body.style.overflow||'';}
        document.body.style.overflow='hidden';
      }else if(prevBodyOverflow!==null){
        document.body.style.overflow=prevBodyOverflow;
        prevBodyOverflow=null;
      }
    }
    function setDrawer(open,restoreFocus){
      if(open){
        drawer.removeAttribute('hidden');
        if(window.requestAnimationFrame){
          window.requestAnimationFrame(function(){drawer.classList.add('is-open');});
        }else{
          drawer.classList.add('is-open');
        }
        setScrollLock(true);
      }else{
        drawer.classList.remove('is-open');
        drawer.setAttribute('hidden','');
        setScrollLock(false);
        if(restoreFocus)menuBtn.focus();
      }
      menuBtn.setAttribute('aria-expanded',open?'true':'false');
      menuBtn.innerHTML=open?'&#10005;':'&#9776;';
    }
    menuBtn.addEventListener('click',function(e){
      var opening=!isDrawerOpen();
      setDrawer(opening,false);
      if(opening&&e&&e.detail===0){
        var firstLink=drawer.querySelector('.drawer-link');
        if(firstLink&&firstLink.focus){setTimeout(function(){if(isDrawerOpen())firstLink.focus();},60);}
      }
    });
    drawer.addEventListener('click',function(e){
      if(e.target&&e.target.closest&&e.target.closest('.drawer-link'))setDrawer(false,false);
    });
    document.addEventListener('click',function(e){
      if(!isDrawerOpen())return;
      if(header?!header.contains(e.target):(!drawer.contains(e.target)&&!menuBtn.contains(e.target)))setDrawer(false,false);
    });
    document.addEventListener('keydown',function(e){
      if(e.key==='Escape'&&isDrawerOpen())setDrawer(false,true);
    });
    var mq=window.matchMedia?window.matchMedia('(min-width: 861px)'):null;
    function closeOnDesktop(){if(((mq&&mq.matches)||window.innerWidth>860)&&isDrawerOpen())setDrawer(false,false);}
    if(mq){if(mq.addEventListener)mq.addEventListener('change',closeOnDesktop);else if(mq.addListener)mq.addListener(closeOnDesktop);}
    window.addEventListener('resize',closeOnDesktop);
    window.addEventListener('pagehide',function(){setScrollLock(false);});
  }

  var navBar=document.getElementById('nav-progress-bar'),navTimer=null;
  function startNav(){if(!navBar)return;navBar.classList.add('active');navBar.style.width='28%';if(navTimer)clearTimeout(navTimer);navTimer=setTimeout(function(){navBar.style.width='82%';},120);}
  function stopNav(){if(!navBar)return;if(navTimer)clearTimeout(navTimer);navBar.classList.remove('active');navBar.style.width='0';}
  window.addEventListener('pageshow',stopNav);
  document.addEventListener('click',function(e){
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
    if(!a||a.target==='_blank'||a.hasAttribute('download'))return;
    var href=a.getAttribute('href')||'';
    if(!href||href.charAt(0)==='#'||href.indexOf('mailto:')===0||href.indexOf('javascript:')===0)return;
    startNav();
  });

  var offlineBanner=document.getElementById('offline-banner'),offlineRetry=document.getElementById('offline-retry-btn');
  function syncOnline(){
    var off=typeof navigator!=='undefined'&&navigator.onLine===false;
    if(offlineBanner){if(off)offlineBanner.removeAttribute('hidden');else offlineBanner.setAttribute('hidden','');}
    var vn=document.getElementById('video-loader-text');
    if(vn&&off)vn.textContent='Offline: video player needs internet. Full news report remains below.';
  }
  window.addEventListener('online',function(){syncOnline();showToast('Back online');});
  window.addEventListener('offline',function(){syncOnline();showToast('Offline mode active',true);});
  if(offlineRetry)offlineRetry.addEventListener('click',function(){window.location.reload();});
  syncOnline();

  var imgs=document.querySelectorAll('img.media-img');
  for(var i=0;i<imgs.length;i++){(function(img){
    if(img.complete){if(img.naturalWidth>0)img.classList.add('is-loaded');else img.style.display='none';return;}
    img.addEventListener('load',function(){img.classList.add('is-loaded');});
    img.addEventListener('error',function(){img.style.display='none';});
  })(imgs[i]);}

  var vf=document.getElementById('article-video-frame'),vl=document.getElementById('video-loader');
  if(vf){
    vf.addEventListener('load',function(){
      if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
      vf.classList.add('is-loaded');
      if(vl)vl.setAttribute('hidden','');
    });
  }

  var btt=document.getElementById('back-to-top'),rf=document.getElementById('read-progress-fill'),hdr=document.querySelector('.site-header');
  var scrollRaf=0;
  function syncScroll(){
    scrollRaf=0;
    var y=window.scrollY||window.pageYOffset||0;
    if(hdr)hdr.classList.toggle('is-scrolled',y>10);
    if(btt){if(y>420)btt.removeAttribute('hidden');else btt.setAttribute('hidden','');}
    if(rf){var h=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);rf.style.transform='scaleX('+Math.min(1,Math.max(0,y/h)).toFixed(4)+')';}
  }
  function onScroll(){
    if(scrollRaf)return;
    if(window.requestAnimationFrame){scrollRaf=window.requestAnimationFrame(syncScroll);}
    else{syncScroll();}
  }
  window.addEventListener('scroll',onScroll,{passive:true});syncScroll();
  if(btt)btt.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'});});
})();</script>`;
