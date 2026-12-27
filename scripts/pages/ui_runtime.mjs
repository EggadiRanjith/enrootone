export function buildTopChromeHtml({ includeReadProgress = false, labels = null } = {}) {
  const skip = (labels?.skipToContent || 'Skip to content').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const off = (labels?.offlineBanner || "You're offline — loaded articles remain readable.").replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const retry = (labels?.retry || 'Retry').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<a class="skip-link" href="#main-content">${skip}</a>
  <div id="nav-progress-bar" class="nav-progress-bar" aria-hidden="true"></div>
  ${includeReadProgress ? '<div class="read-progress-track" aria-hidden="true"><div id="read-progress-fill" class="read-progress-fill"></div></div>' : ''}
  <div id="offline-banner" class="offline-banner" role="status" aria-live="polite" hidden>
    <div class="container offline-inner">
      <span>${off}</span>
      <button type="button" id="offline-retry-btn" class="offline-retry-btn">${retry}</button>
    </div>
  </div>`;
}

export const UI_OVERLAYS_BOTTOM_HTML = `<button type="button" id="back-to-top" class="back-to-top" aria-label="Back to top" title="Back to top" hidden>&uarr;</button>
  <div id="ui-toast" class="ui-toast" role="status" aria-live="polite"></div>`;

export const UI_CONTROLS_SCRIPT = `<script data-enrootone-ui="true">(function(){
  var toastTimer=null;
  var SUN_SVG='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  var MOON_SVG='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';
  var MENU_SVG='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  var CLOSE_SVG='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

  function showToast(msg,kind){
    var el=document.getElementById('ui-toast');
    if(!el||!msg)return;
    el.textContent=msg;
    el.classList.toggle('is-error',kind===true||kind==='error');
    el.classList.toggle('is-success',kind==='success');
    el.classList.add('visible');
    if(toastTimer)clearTimeout(toastTimer);
    toastTimer=setTimeout(function(){el.classList.remove('visible');},2800);
  }
  window.showEnrootToast=showToast;

  var hdr=document.querySelector('.site-header');
  var sitePrefix=(hdr&&hdr.getAttribute('data-prefix'))||'./';
  var feedUrl=(hdr&&hdr.getAttribute('data-feed-url'))||(sitePrefix+'data/web-feed.json');
  var I18N={};
  try{var rawI18n=document.body&&document.body.getAttribute('data-i18n');if(rawI18n)I18N=JSON.parse(rawI18n)||{};}catch(e){I18N={};}
  function tr(k,fb){return (typeof I18N[k]==='string'&&I18N[k])?I18N[k]:fb;}
  window.enrootTr=tr;

  /* Theme toggle */
  var btn=document.getElementById('theme-toggle-btn');
  function syncTheme(){
    var d=document.documentElement.getAttribute('data-theme')==='dark';
    if(btn){btn.innerHTML=d?SUN_SVG:MOON_SVG;btn.setAttribute('aria-pressed',d?'true':'false');}
    var m=document.querySelector('meta[name="theme-color"]');
    if(m)m.setAttribute('content',d?'#111111':'#ffffff');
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

  /* Safe local storage helper */
  function readJson(k,fb){try{var v=localStorage.getItem(k);return v?JSON.parse(v):fb;}catch(e){return fb;}}
  function writeJson(k,v){try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}

  /* Search overlay (lazy-loads data/web-feed.json) */
  var sBtn=document.getElementById('search-toggle-btn');
  var sOv=document.getElementById('search-overlay');
  var sIn=document.getElementById('search-input');
  var sClear=document.getElementById('search-clear-btn');
  var sClose=document.getElementById('search-close-btn');
  var sRes=document.getElementById('search-results');
  function syncSearchClear(){if(sClear&&sIn)sClear.hidden=!sIn.value;}
  var feedCache=null,feedPromise=null;
  function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];});}
  function loadFeed(){
    if(feedCache)return Promise.resolve(feedCache);
    if(feedPromise)return feedPromise;
    feedPromise=fetch(feedUrl).then(function(r){return r.ok?r.json():{articles:[]};}).then(function(d){feedCache=d.articles||[];return feedCache;}).catch(function(){feedCache=[];return feedCache;});
    return feedPromise;
  }
  function renderSearch(q){
    if(!sRes)return;
    var term=String(q||'').trim().toLowerCase();
    loadFeed().then(function(list){
      var hits=term?list.filter(function(a){return String((a.headline||'')+' '+(a.beat||'')+' '+(a.locationDisplay||'')+' '+(a.excerpt||'')).toLowerCase().indexOf(term)!==-1;}):list.slice(0,6);
      if(!hits.length){
        var emp=document.createElement('p');
        emp.className='search-empty';
        emp.textContent=tr('searchEmpty','No matching stories found. Try another keyword.');
        sRes.innerHTML='';
        sRes.appendChild(emp);
        return;
      }
      sRes.innerHTML='';
      var frag=document.createDocumentFragment();
      hits.slice(0,12).forEach(function(a){
        var lk=document.createElement('a');
        lk.className='search-result-item';
        lk.setAttribute('href',sitePrefix+a.url);
        var cat=document.createElement('span');
        cat.className='search-result-cat';
        cat.textContent=a.beat||(a.channelId==='india'?'India':'తెలుగు');
        var tt=document.createElement('span');
        tt.className='search-result-title';
        tt.textContent=a.headline||'';
        var mt=document.createElement('span');
        mt.className='search-result-meta';
        mt.textContent=a.locationDisplay||'';
        lk.appendChild(cat);lk.appendChild(tt);lk.appendChild(mt);
        frag.appendChild(lk);
      });
      sRes.appendChild(frag);
    });
  }
  function setSearch(open,restoreFocus){
    if(!sOv)return;
    if(open){sOv.removeAttribute('hidden');if(sBtn)sBtn.setAttribute('aria-expanded','true');renderSearch(sIn?sIn.value:'');if(sIn)setTimeout(function(){sIn.focus();},40);}
    else{sOv.setAttribute('hidden','');if(sBtn){sBtn.setAttribute('aria-expanded','false');if(restoreFocus)sBtn.focus();}}
  }
  if(sBtn)sBtn.addEventListener('click',function(){setSearch(sOv&&sOv.hasAttribute('hidden'));syncSearchClear();});
  if(sClose)sClose.addEventListener('click',function(){setSearch(false,true);});
  if(sClear)sClear.addEventListener('click',function(){if(!sIn)return;sIn.value='';syncSearchClear();renderSearch('');sIn.focus();});
  if(sIn)sIn.addEventListener('input',function(){syncSearchClear();renderSearch(sIn.value);});

  /* Bookmarks in localStorage */
  var BM_KEY='enrootone-bookmarks';
  function renderDrawerSaved(){
    var box=document.getElementById('drawer-saved-list');
    if(!box)return;
    var saved=readJson(BM_KEY,[]);
    if(!saved.length){
      var sp=document.createElement('p');
      sp.style.cssText='font-size:12px;color:var(--muted);margin:0;';
      sp.textContent=tr('savedEmpty','Tap Save on any report or card to bookmark it for later on this device.');
      box.innerHTML='';
      box.appendChild(sp);
      return;
    }
    box.innerHTML='';
    saved.slice(0,6).forEach(function(b){
      var sa=document.createElement('a');
      sa.className='drawer-link';
      sa.style.cssText='display:block;padding:8px 10px;min-height:0;white-space:normal;line-height:1.3;';
      sa.setAttribute('href',b.url||sitePrefix);
      sa.textContent=b.title||tr('savedFallback','Saved story');
      box.appendChild(sa);
    });
  }
  function syncBookmarks(){
    var saved=readJson(BM_KEY,[]);
    var map={};for(var i=0;i<saved.length;i++)map[saved[i].id]=true;
    var btns=document.querySelectorAll('[data-bookmark-id]');
    for(var j=0;j<btns.length;j++){
      var id=btns[j].getAttribute('data-bookmark-id');
      var on=Boolean(map[id]);
      btns[j].classList.toggle('is-active',on);
      btns[j].setAttribute('aria-pressed',on?'true':'false');
    }
    renderDrawerSaved();
  }
  document.addEventListener('click',function(e){
    var b=e.target&&e.target.closest?e.target.closest('[data-bookmark-id]'):null;
    if(!b)return;
    e.preventDefault();
    var id=b.getAttribute('data-bookmark-id');
    var title=b.getAttribute('data-bookmark-title')||document.title;
    var url=b.getAttribute('data-bookmark-url')||window.location.href;
    var saved=readJson(BM_KEY,[]);
    var idx=-1;for(var i=0;i<saved.length;i++)if(saved[i].id===id){idx=i;break;}
    if(idx!==-1){saved.splice(idx,1);showToast(tr('removedSaved','Removed from saved'));}
    else{saved.unshift({id:id,title:title,url:url,at:Date.now()});showToast(tr('savedForLater','Story saved for later'),'success');}
    writeJson(BM_KEY,saved.slice(0,40));
    syncBookmarks();
  });
  syncBookmarks();

  /* Mobile menu drawer */
  var menuBtn=document.getElementById('menu-toggle-btn');
  var drawer=document.getElementById('mobile-nav-drawer');
  if(menuBtn&&drawer){
    var prevBodyOverflow=null;
    function isDrawerOpen(){return !drawer.hasAttribute('hidden');}
    function setScrollLock(lock){
      if(!document.body)return;
      if(lock){if(prevBodyOverflow===null)prevBodyOverflow=document.body.style.overflow||'';document.body.style.overflow='hidden';}
      else if(prevBodyOverflow!==null){document.body.style.overflow=prevBodyOverflow;prevBodyOverflow=null;}
    }
    function setDrawer(open,restoreFocus){
      if(open){setSearch(false);drawer.removeAttribute('hidden');renderDrawerSaved();setScrollLock(true);}
      else{drawer.setAttribute('hidden','');setScrollLock(false);if(restoreFocus)menuBtn.focus();}
      menuBtn.setAttribute('aria-expanded',open?'true':'false');
      menuBtn.innerHTML=open?CLOSE_SVG:MENU_SVG;
    }
    menuBtn.addEventListener('click',function(e){e.stopPropagation();setDrawer(!isDrawerOpen(),false);});
    drawer.addEventListener('click',function(e){if(e.target&&e.target.closest&&e.target.closest('.drawer-link'))setDrawer(false,false);});
    document.addEventListener('click',function(e){
      if(!isDrawerOpen()||!e.target||!e.target.isConnected)return;
      if(hdr?!hdr.contains(e.target):(!drawer.contains(e.target)&&!menuBtn.contains(e.target)))setDrawer(false,false);
    });
    document.addEventListener('keydown',function(e){
      if(e.key==='Escape'){if(isDrawerOpen())setDrawer(false,true);else if(sOv&&!sOv.hasAttribute('hidden'))setSearch(false,true);}
    });
    var mq=window.matchMedia?window.matchMedia('(min-width: 861px)'):null;
    function closeOnDesktop(){if(((mq&&mq.matches)||window.innerWidth>860)&&isDrawerOpen())setDrawer(false,false);}
    if(mq){if(mq.addEventListener)mq.addEventListener('change',closeOnDesktop);else if(mq.addListener)mq.addListener(closeOnDesktop);}
    window.addEventListener('resize',closeOnDesktop);
    window.addEventListener('pagehide',function(){setScrollLock(false);});
  }

  /* Navigation progress bar */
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

  /* Offline notice */
  var offlineBanner=document.getElementById('offline-banner'),offlineRetry=document.getElementById('offline-retry-btn');
  function syncOnline(){
    var off=typeof navigator!=='undefined'&&navigator.onLine===false;
    if(offlineBanner){if(off)offlineBanner.removeAttribute('hidden');else offlineBanner.setAttribute('hidden','');}
    var vn=document.getElementById('video-loader-text');
    if(vn&&off)vn.textContent=tr('offlineVideo','Offline: video player needs internet. Full news report remains below.');
  }
  window.addEventListener('online',function(){syncOnline();showToast(tr('backOnline','Back online'),'success');});
  window.addEventListener('offline',function(){syncOnline();showToast(tr('youAreOffline','You are offline'),'error');});
  if(offlineRetry)offlineRetry.addEventListener('click',function(){window.location.reload();});
  syncOnline();

  /* Image lazy fade-in */
  var imgs=document.querySelectorAll('img.media-img');
  for(var i=0;i<imgs.length;i++){(function(img){
    if(img.complete){if(img.naturalWidth>0)img.classList.add('is-loaded');else img.style.display='none';return;}
    img.addEventListener('load',function(){img.classList.add('is-loaded');});
    img.addEventListener('error',function(){img.style.display='none';});
  })(imgs[i]);}

  /* Article iframe loader */
  var vf=document.getElementById('article-video-frame'),vl=document.getElementById('video-loader');
  if(vf){vf.addEventListener('load',function(){if(typeof navigator!=='undefined'&&navigator.onLine===false)return;vf.classList.add('is-loaded');if(vl)vl.setAttribute('hidden','');});}

  /* Scroll progress + Back to top */
  var btt=document.getElementById('back-to-top'),rf=document.getElementById('read-progress-fill'),scrollRaf=0;
  function syncScroll(){
    scrollRaf=0;
    var y=window.scrollY||window.pageYOffset||0;
    if(hdr)hdr.classList.toggle('is-scrolled',y>10);
    if(btt){if(y>420)btt.removeAttribute('hidden');else btt.setAttribute('hidden','');}
    if(rf){var h=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);rf.style.transform='scaleX('+Math.min(1,Math.max(0,y/h)).toFixed(4)+')';}
  }
  window.addEventListener('scroll',function(){if(!scrollRaf)scrollRaf=(window.requestAnimationFrame?window.requestAnimationFrame(syncScroll):syncScroll());},{passive:true});syncScroll();
  if(btt)btt.addEventListener('click',function(){window.scrollTo({top:0,behavior:'smooth'});});

  /* Category underline tabs + progressive Load More */
  var tabContainers=document.querySelectorAll('[data-tab-feed]');
  for(var t=0;t<tabContainers.length;t++){(function(wrap){
    var tabs=wrap.querySelectorAll('[data-cat-tab]');
    var items=wrap.querySelectorAll('[data-cat-item]');
    var more=wrap.querySelector('[data-load-more]');
    var step=parseInt(wrap.getAttribute('data-page-size')||'6',10);
    var activeCat='all',limit=step;
    function apply(){
      var shown=0,totalMatch=0;
      for(var k=0;k<items.length;k++){
        var cat=(items[k].getAttribute('data-cat')||'').toLowerCase();
        var ok=activeCat==='all'||cat.indexOf(activeCat)!==-1;
        if(ok){totalMatch++;items[k].hidden=shown>=limit;if(shown<limit)shown++;}
        else items[k].hidden=true;
      }
      if(more){
        var left=totalMatch-shown;
        more.hidden=left<=0;
        var fmt=more.getAttribute('data-more-label')||tr('loadMoreFmt','Load more news ({n} left)');
        var txt=fmt.replace('{n}',String(left));
        var lblEl=more.querySelector('.load-more-text');
        if(lblEl)lblEl.textContent=txt;
        else more.textContent=txt;
      }
    }
    for(var m=0;m<tabs.length;m++){(function(tab){
      tab.addEventListener('click',function(){
        for(var n=0;n<tabs.length;n++)tabs[n].classList.remove('active');
        tab.classList.add('active');
        activeCat=(tab.getAttribute('data-cat-tab')||'all').toLowerCase();
        limit=step;
        apply();
      });
    })(tabs[m]);}
    if(more)more.addEventListener('click',function(){limit+=step;apply();});
    apply();
  })(tabContainers[t]);}

  /* Headlines 3x3 category + date tiles */
  var hlRoot=document.querySelector('[data-headlines-root]');
  if(hlRoot){
    var hCatBtns=hlRoot.querySelectorAll('[data-hl-cat]');
    var hDateBtns=hlRoot.querySelectorAll('[data-date-tile]');
    var hGroups=hlRoot.querySelectorAll('[data-date-group]');
    var hPrevBtn=hlRoot.querySelector('[data-load-prev-days]');
    var activeDate=hDateBtns.length?hDateBtns[0].getAttribute('data-date-tile'):'all';
    var activeHlCat='all';
    function applyHl(){
      for(var i=0;i<hGroups.length;i++){
        var g=hGroups[i],gk=g.getAttribute('data-date-group');
        var showGroup=activeDate==='all'||gk===activeDate;
        var rows=g.querySelectorAll('[data-hl-item]');
        var hits=0;
        for(var r=0;r<rows.length;r++){
          var ok=activeHlCat==='all'||String(rows[r].getAttribute('data-hl-cat')||'').toLowerCase().indexOf(activeHlCat)!==-1;
          rows[r].hidden=!ok;
          if(ok)hits++;
        }
        g.hidden=!showGroup||(hits===0&&activeDate==='all');
        var emp=g.querySelector('[data-hl-empty]');
        if(emp)emp.hidden=hits>0;
      }
      if(hPrevBtn)hPrevBtn.hidden=activeDate==='all'||hGroups.length<=1;
    }
    for(var c=0;c<hCatBtns.length;c++){(function(b){b.addEventListener('click',function(){
      for(var x=0;x<hCatBtns.length;x++)hCatBtns[x].classList.remove('active');
      b.classList.add('active');activeHlCat=(b.getAttribute('data-hl-cat')||'all').toLowerCase();applyHl();
    });})(hCatBtns[c]);}
    for(var d=0;d<hDateBtns.length;d++){(function(b){b.addEventListener('click',function(){
      for(var x=0;x<hDateBtns.length;x++)hDateBtns[x].classList.remove('active');
      b.classList.add('active');activeDate=b.getAttribute('data-date-tile')||'all';applyHl();
    });})(hDateBtns[d]);}
    if(hPrevBtn)hPrevBtn.addEventListener('click',function(){
      activeDate='all';
      for(var x=0;x<hDateBtns.length;x++)hDateBtns[x].classList.remove('active');
      applyHl();
    });
    applyHl();
  }

  /* Discover live filter */
  var discIn=document.querySelector('[data-discover-search]');
  if(discIn){
    discIn.addEventListener('input',function(){
      var term=discIn.value.trim().toLowerCase();
      var rows=document.querySelectorAll('[data-discover-item]');
      for(var i=0;i<rows.length;i++){
        var txt=(rows[i].textContent||'').toLowerCase();
        rows[i].hidden=term&&txt.indexOf(term)===-1;
      }
    });
  }

  /* Standalone Load More buttons (e.g. /latest/) */
  var lmBtns=document.querySelectorAll('[data-reveal-list]');
  for(var lb=0;lb<lmBtns.length;lb++){(function(btn){
    var sel=btn.getAttribute('data-reveal-list'),step=parseInt(btn.getAttribute('data-reveal-step')||'8',10);
    var rows=document.querySelectorAll(sel),shown=step;
    function sync(){
      for(var i=0;i<rows.length;i++)rows[i].hidden=i>=shown;
      btn.hidden=shown>=rows.length;
    }
    btn.addEventListener('click',function(){shown+=step;sync();});
    sync();
  })(lmBtns[lb]);}

  /* Article Yes/No feedback */
  var fbBtns=document.querySelectorAll('[data-feedback-btn]');
  if(fbBtns.length){
    var slugKey=window.location.pathname;
    var fbMap=readJson('enrootone-feedback',{});
    function paintFb(){
      var cur=fbMap[slugKey]||'';
      for(var i=0;i<fbBtns.length;i++)fbBtns[i].classList.toggle('active',fbBtns[i].getAttribute('data-feedback-btn')===cur);
    }
    for(var f=0;f<fbBtns.length;f++){(function(fb){fb.addEventListener('click',function(){
      fbMap[slugKey]=fb.getAttribute('data-feedback-btn');
      writeJson('enrootone-feedback',fbMap);paintFb();
      showToast(tr('feedbackThanks','Thanks for your feedback!'),'success');
    });})(fbBtns[f]);}
    paintFb();
  }

  /* Trust / Contact / Corrections form validation + honest mailto or configured endpoint */
  var forms=document.querySelectorAll('[data-trust-form]');
  for(var fm=0;fm<forms.length;fm++){(function(form){
    form.addEventListener('submit',function(e){
      e.preventDefault();
      var ok=true,fields=form.querySelectorAll('.trust-field');
      var payload={};
      for(var i=0;i<fields.length;i++){
        var input=fields[i].querySelector('input,textarea,select');
        if(!input)continue;
        var val=String(input.value||'').trim(),bad=false;
        if(input.required&&!val)bad=true;
        if(input.type==='email'&&val&&!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(val))bad=true;
        if(input.type==='url'&&val&&!/^https?:\\/\\//i.test(val))bad=true;
        fields[i].classList.toggle('has-error',bad);
        if(bad)ok=false;
        payload[input.name||input.id||'field']=val;
      }
      if(!ok){showToast(tr('fixFields','Please fix the highlighted fields'),'error');return;}
      var endpoint=form.getAttribute('data-form-endpoint')||'';
      var mailto=form.getAttribute('data-mailto')||'';
      if(endpoint){
        fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
          .then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);form.reset();showToast(tr('submittedDesk','Submitted to editorial desk'),'success');})
          .catch(function(){showToast(tr('submitError','Unable to submit online — please email us directly'),'error');});
        return;
      }
      if(mailto){
        var body=Object.keys(payload).map(function(k){return k+': '+payload[k];}).join('\\n');
        var subject=form.getAttribute('data-subject')||'EnrootOne Desk Enquiry';
        window.location.href='mailto:'+mailto+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
        showToast(tr('openedMail','Opened email draft — press send in your mail app'),'info');
      } else {
        showToast(tr('formValidatedLocal','Form validated locally — direct email desk not configured yet'),'info');
      }
    });
  })(forms[fm]);}

  /* Global Like button persistence (Swiper & Reels) */
  function syncLikes(){
    var m=readJson('enrootone-likes',{});
    var btns=document.querySelectorAll('[data-like-id]');
    for(var i=0;i<btns.length;i++)btns[i].classList.toggle('is-active',Boolean(m[btns[i].getAttribute('data-like-id')]));
  }
  document.addEventListener('click',function(e){
    var lk=e.target&&e.target.closest?e.target.closest('[data-like-id]'):null;
    if(!lk)return;
    var id=lk.getAttribute('data-like-id'),m=readJson('enrootone-likes',{});
    m[id]=!m[id];writeJson('enrootone-likes',m);syncLikes();
  });
  syncLikes();

  /* Swiper card deck */
  var sw=document.querySelector('[data-swiper-stage]');
  if(sw){
    var cards=sw.querySelectorAll('[data-swiper-card]');
    var idx=0,startX=0;
    function show(n){
      if(!cards.length)return;
      idx=(n+cards.length)%cards.length;
      for(var i=0;i<cards.length;i++)cards[i].hidden=i!==idx;
      var ctr=sw.querySelector('[data-swiper-counter]');
      if(ctr)ctr.textContent=(idx+1)+' / '+cards.length;
    }
    var prev=sw.querySelector('[data-swiper-prev]'),next=sw.querySelector('[data-swiper-next]');
    if(prev)prev.addEventListener('click',function(){show(idx-1);});
    if(next)next.addEventListener('click',function(){show(idx+1);});
    sw.addEventListener('touchstart',function(e){startX=e.touches&&e.touches[0]?e.touches[0].clientX:0;},{passive:true});
    sw.addEventListener('touchend',function(e){
      var endX=e.changedTouches&&e.changedTouches[0]?e.changedTouches[0].clientX:0;
      if(Math.abs(endX-startX)>48){show(endX<startX?idx+1:idx-1);}
    },{passive:true});
    document.addEventListener('keydown',function(e){
      if(e.key==='ArrowRight')show(idx+1);
      else if(e.key==='ArrowLeft')show(idx-1);
    });
    sw.addEventListener('click',function(e){
      var ex=e.target&&e.target.closest?e.target.closest('[data-swiper-expand]'):null;
      if(ex){var card=ex.closest('[data-swiper-card]'),p=card&&card.querySelector('.swiper-extra');if(p){p.hidden=!p.hidden;ex.textContent=p.hidden?tr('readMore','Read more'):tr('showLess','Show less');}}
      var sh=e.target&&e.target.closest?e.target.closest('[data-share-url]'):null;
      if(sh){var u=sh.getAttribute('data-share-url');if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(new URL(u,window.location.href).href).then(function(){showToast(tr('linkCopied','Story link copied'),'success');});}
    });
    show(0);
  }
})();</script>`;
