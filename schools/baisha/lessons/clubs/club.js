/* Club English pages: intro builder + three mini games. Data comes from window.CLUB on each page. */
(function(){
  var C=window.CLUB,say=window.clubSay,$=function(i){return document.getElementById(i);};
  var calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function mix(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t;}return a;}
  function fx(el,c){el.classList.add(c);setTimeout(function(){el.classList.remove(c);},520);}
  function el(tag,cls,txt){var d=document.createElement(tag);if(cls)d.className=cls;if(txt!=null)d.textContent=txt;if(tag==='button')d.type='button';return d;}
  function confetti(n){if(calm)return;var c=['#C94A08','#F2A516','#2C6FB3','#6F6B1D','#FFF1E4'];for(var i=0;i<n;i++){(function(){var d=el('div','mconf');d.style.left=Math.random()*100+'vw';d.style.background=c[i%c.length];d.style.animationDuration=(1.2+Math.random()*1.4)+'s';document.body.appendChild(d);setTimeout(function(){d.remove();},3000);})();}}

  /* reveal on scroll */
  if(!calm&&'IntersectionObserver'in window){var io=new IntersectionObserver(function(en){en.forEach(function(e){if(!e.isIntersecting)return;e.target.classList.add('in');io.unobserve(e.target);});},{threshold:.06,rootMargin:'0px 0px -4% 0px'});
    [].forEach.call(document.querySelectorAll('.cphotos img,.vc,.phr,.istep,.icard,.gbox'),function(x){x.classList.add('rvl');io.observe(x);});}

  /* every speaker button */
  var run=0;
  document.addEventListener('click',function(e){var b=e.target.closest('.speak[data-say]');if(!b)return;stopAll();b.classList.add('is-speaking');say(b.dataset.say,function(){b.classList.remove('is-speaking');});});
  function stopAll(){run++;if('speechSynthesis'in window)speechSynthesis.cancel();[].forEach.call(document.querySelectorAll('.is-speaking'),function(x){x.classList.remove('is-speaking');});$('iPlay').textContent='▶ Play my introduction · 播放我的介紹';}

  /* introduction builder */
  var name=$('iName'),out=$('iOut');
  function lines(){var L=[{en:C.hello[0],zh:C.hello[1]},{en:'My name is '+(name.value.trim()||'________')+'.',zh:'我的名字是'+(name.value.trim()||'＿＿＿')+'。',me:1},{en:C.iam[0],zh:C.iam[1]}];
    [].forEach.call(document.querySelectorAll('.iopt.on'),function(o){L.push({en:o.dataset.en,zh:o.dataset.zh});});L.push({en:C.bye[0],zh:C.bye[1]});return L;}
  function draw(){out.innerHTML='';lines().forEach(function(l){var p=el('div','iline'+(l.me?' me':''));p.appendChild(el('div','iline__en',l.en));p.appendChild(el('div','iline__zh',l.zh));out.appendChild(p);});}
  [].forEach.call(document.querySelectorAll('.iopt'),function(o){o.addEventListener('click',function(){[].forEach.call(o.closest('.istep').querySelectorAll('.iopt'),function(x){x.classList.toggle('on',x===o);x.setAttribute('aria-pressed',x===o);});stopAll();draw();});});
  name.addEventListener('input',function(){stopAll();draw();});
  $('iPlay').addEventListener('click',function(){if(out.querySelector('.is-speaking')){stopAll();return;}stopAll();var me=run,L=lines(),P=out.children;$('iPlay').textContent='■ Stop · 停止';
    (function next(i){if(me!==run)return;if(i>0)P[i-1].classList.remove('is-speaking');if(i>=L.length){stopAll();return;}P[i].classList.add('is-speaking');
      if(L[i].me)setTimeout(function(){next(i+1);},2600);else say(L[i].en,function(){setTimeout(function(){next(i+1);},350);});})(0);});
  $('iHide').addEventListener('click',function(){var h=out.classList.toggle('hidden-words');this.textContent=h?'👀 Show the words · 顯示文字':'🙈 Hide the words · 遮住文字，自己說說看';});
  draw();

  /* game 1: matching */
  (function(){var E=$('gEn'),Z=$('gZh'),sel,n;
    function build(){E.innerHTML='';Z.innerHTML='';sel=null;n=0;$('gScore').textContent=0;$('gDone').classList.remove('show');
      mix(C.words).forEach(function(w){var b=el('button','mtile',w[0]);b.dataset.k=w[0];b.onclick=function(){if(b.classList.contains('done'))return;if(sel)sel.classList.remove('sel');sel=b;b.classList.add('sel');stopAll();say(w[0]);};E.appendChild(b);});
      mix(C.words).forEach(function(w){var b=el('button','mtile zh',w[1]);b.dataset.k=w[0];b.onclick=function(){if(b.classList.contains('done')||!sel)return;if(sel.dataset.k!==w[0]){fx(b,'shake');fx(sel,'shake');return;}sel.classList.remove('sel');[sel,b].forEach(function(x){x.classList.add('done');fx(x,'pop');});sel=null;$('gScore').textContent=++n;if(n===C.words.length){$('gDone').classList.add('show');confetti(80);}};Z.appendChild(b);});}
    $('gReset').onclick=build;build();})();

  /* game 2: listen and choose — the right answer visits all four places */
  (function(){var R,i,score,places;
    function start(){R=mix(C.words).slice(0,8);places=mix([0,1,2,3,0,1,2,3]);i=0;score=0;show(false);}
    function show(talk){var box=$('lOpts');box.innerHTML='';$('lNext').hidden=true;
      if(i>=R.length){$('lNo').textContent='Finished · 完成';$('lMsg').textContent='⭐ '+score+' / '+R.length+(score>=6?'  Great listening! 聽力很棒！':'  Good try! 再聽一次會更好！');$('lPlay').hidden=true;$('lAgain').hidden=false;if(score>=6)confetti(60);return;}
      $('lPlay').hidden=false;$('lAgain').hidden=true;$('lMsg').textContent='';$('lNo').textContent='Question '+(i+1)+' / '+R.length;
      var w=R[i],opt=mix(C.words.filter(function(x){return x!==w;})).slice(0,3);opt.splice(places[i],0,w);
      opt.forEach(function(o,k){var b=el('button','lopt');b.appendChild(el('b','','ABCD'[k]));b.appendChild(el('span','',o[1]));b.dataset.ok=o===w?1:0;b.onclick=function(){if(box.classList.contains('locked'))return;box.classList.add('locked');[].forEach.call(box.children,function(x){if(x.dataset.ok==='1')x.classList.add('ok');});if(o===w){score++;$('lMsg').textContent='✅ Yes! '+w[0]+' = '+w[1];fx(b,'pop');}else{b.classList.add('no');$('lMsg').textContent='The word is '+w[0]+'. 正確答案：'+w[1];}$('lNext').hidden=false;};box.appendChild(b);});
      box.classList.remove('locked');if(talk){stopAll();say(w[0]);}}
    $('lPlay').onclick=function(){stopAll();say(R[i][0]);};$('lNext').onclick=function(){i++;show(true);};$('lAgain').onclick=start;start();})();

  /* game 3: sentence builder */
  (function(){var Q,i;
    function start(){Q=mix(C.sentences).slice(0,4);i=0;show();}
    function show(){var A=$('sAns'),B=$('sBank');A.innerHTML='';B.innerHTML='';A.className='sans';$('sNext').hidden=true;$('sAgain').hidden=true;$('sMsg').textContent='';
      if(i>=Q.length){$('sNo').textContent='Finished · 完成';$('sZh').textContent='🎉 四個句子都排好了！';$('sAgain').hidden=false;A.hidden=B.hidden=true;confetti(80);return;}
      A.hidden=B.hidden=false;$('sNo').textContent='Sentence '+(i+1)+' / '+Q.length;$('sZh').textContent=Q[i][1];
      var T=Q[i][0].split(' '),M=mix(T);while(T.length>1&&M.join(' ')===T.join(' '))M=mix(T);
      M.forEach(function(t){var b=el('button','stile',t);b.onclick=function(){if(A.classList.contains('ok'))return;(b.parentNode===B?A:B).appendChild(b);$('sMsg').textContent='';A.classList.remove('no');if(!B.children.length)check();};B.appendChild(b);});
      function check(){var s=[].map.call(A.children,function(x){return x.textContent;}).join(' ');if(s===Q[i][0]){A.classList.add('ok');$('sMsg').textContent='✅ Perfect! 排對了！';$('sNext').hidden=false;stopAll();say(s);}else{A.classList.add('no');fx(A,'shake');$('sMsg').textContent='Almost! 快對了，點字可以放回去重排。';}}}
    $('sNext').onclick=function(){i++;show();};$('sAgain').onclick=start;start();})();
})();
