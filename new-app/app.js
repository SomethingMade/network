/* Haba Next — social app on the existing Haba Firebase project.
   Shares public data nodes (posts, users, postComments, contacts,
   saved_posts, notifications, usernames) with the original app. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, updateProfile }
  from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
import { getDatabase, ref, onValue, get, push, set, update, query, orderByChild, limitToLast, endAt, increment, remove }
  from "https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js";
import { getStorage, ref as sRef, uploadBytes, getDownloadURL }
  from "https://www.gstatic.com/firebasejs/10.8.1/firebase-storage.js";

const app = initializeApp({
  apiKey:"AIzaSyBQSPwpVbGrdCuOoyitAeWQHIeipj2MgIY",
  authDomain:"newstart-64c43.firebaseapp.com",
  databaseURL:"https://newstart-64c43-default-rtdb.firebaseio.com",
  projectId:"newstart-64c43",
  storageBucket:"newstart-64c43.firebasestorage.app",
  messagingSenderId:"941619830061",
  appId:"1:941619830061:web:de9e0f791eb8f6eacf87a4"
});
const auth = getAuth(app), db = getDatabase(app), storage = getStorage(app);

/* ---------- tiny helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const fmtN = n => { n = +n || 0; return n < 1000 ? ""+n : n < 1e6 ? (n/1e3).toFixed(n<1e4?1:0).replace(/\.0$/,"")+"K" : (n/1e6).toFixed(1).replace(/\.0$/,"")+"M"; };
const fmtT = t => { const s=(Date.now()-(+t||0))/1000; if(!isFinite(s))return ""; if(s<60)return Math.max(1,s|0)+"s"; if(s<3600)return (s/60|0)+"m"; if(s<86400)return (s/3600|0)+"h"; return new Date(t).toLocaleDateString([],{month:"short",day:"numeric"}); };
const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+|#[\p{L}\p{N}_]+|@[a-z0-9_]+)/gu, m =>
  m.startsWith("#") ? `<a href="#" data-tag="${esc(m.slice(1))}">${m}</a>`
  : m.startsWith("@") ? `<a href="#" data-mention="${esc(m.slice(1))}">${m}</a>`
  : `<a href="${m}" target="_blank" rel="noopener noreferrer">${m}</a>`);
const I = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bell:'<path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  bmk:'<path d="M6 3h12v18l-6-4-6 4z"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  feather:'<path d="M20 4 9 15M20 4l-6 16-3-7-7-3z"/>',
  reply:'<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.2A8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/>',
  repost:'<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>',
  share:'<path d="M4 12v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v14"/>',
  image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  close:'<path d="M18 6 6 18M6 6l12 12"/>',
  back:'<path d="m15 18-6-6 6-6"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  dots:'<circle cx="5" cy="12" r="1.5" fill="currentColor"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><circle cx="19" cy="12" r="1.5" fill="currentColor"/>'
};
const ico = (name, fill=false) => `<svg class="ic${fill?" fill":""}" viewBox="0 0 24 24">${I[name]||""}</svg>`;
const logoSvg = `<svg viewBox="0 0 200 200" aria-hidden="true"><path transform="translate(-38.6 -38.9) scale(.534)" d="M130 110C195 93 257 112 299 151C325 176 340 211 341 246L293 202C270 179 242 158 211 155C192 153 174 155 158 161C174 176 187 188 196 198C173 214 153 237 148 267C141 313 172 354 214 365C248 374 280 363 310 348L391 313L428 350L337 353C320 354 309 366 308 383C308 396 312 407 320 420L257 420C195 420 139 388 116 331C91 270 111 209 159 171Z" fill="currentColor"/></svg>`;

let toastT;
function toast(msg, isErr=false){
  const t=$("#toast"); t.textContent=msg;
  t.className=(isErr?"err ":"")+"show";
  clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove("show"),3200);
}
function errorText(e){
  const c=e?.code||"";
  if(c.includes("network")||c.includes("unavailable"))return "Network error. Check your connection and try again.";
  if(c.includes("invalid-credential")||c.includes("wrong-password")||c.includes("user-not-found"))return "Sorry, we couldn’t find that account.";
  if(c.includes("email-already-in-use"))return "That email is already in use.";
  if(c.includes("weak-password"))return "Password should be at least 6 characters.";
  if(c.includes("invalid-email"))return "Please enter a valid email.";
  return e?.message || "Something went wrong. Please try again.";
}

/* ---------- app state ---------- */
let me=null, profile={name:"",username:"",photoURL:"",bio:""};
let posts=[], users={}, follows=new Set(), bookmarks=new Set(), liked=new Set(), reposted=new Set();
let notifs=[], comments={};
let view="home", feedTab="for-you", profileUid=null, threadId=null, searchQ="";
let oldestCursor=null, exhausted=false, loadingMore=false, unsubs=[];

const norm = (id,r) => ({ ...r, id, createdAt:r.timestamp||0,
  mediaURL:r.videoUrl||(r.imageUrls&&Object.values(r.imageUrls)[0])||r.imageUrl||"",
  mediaType:r.videoUrl?"video":"image", replyCount:r.commentCount||0, viewCount:r.impressionCount||0 });
const isShare = r => r.repostOf && !(r.text||"").trim();
const meInfo = () => ({ uid:me.uid, name:profile.name||me.displayName||"Haba user", photoURL:profile.photoURL||me.photoURL||"" });
const av = (u,size="") => {
  const ph=u?.photoURL||"", initial=(u?.name||u?.username||"H").trim()[0].toUpperCase();
  return `<span class="av ${size}">${ph?`<img src="${esc(ph)}" alt="" loading="lazy">`:esc(initial)}</span>`;
};
const uname = u => u?.name || u?.username || "Haba user";
const handle = u => u?.username ? "@"+u.username : "";
const verified = u => u?.verified ? `<svg class="badge-check" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.4 1.8 3-.2 1 2.8 2.6 1.5-.7 2.9.7 2.9-2.6 1.5-1 2.8-3-.2L12 22l-2.4-1.8-3 .2-1-2.8-2.6-1.5.7-2.9-.7-2.9 2.6-1.5 1-2.8 3 .2z"/><path d="m8.5 12 2.4 2.4 4.6-4.8" fill="none" stroke="var(--bg)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>` : "";

/* ---------- data ---------- */
async function loadUsers(uids){
  const missing=[...new Set(uids)].filter(uid=>uid&&!users[uid]);
  await Promise.all(missing.slice(0,40).map(async uid=>{
    try{const s=await get(ref(db,`users/${uid}`));if(s.exists())users[uid]=s.val()}catch{}
  }));
}
function stopListeners(){unsubs.forEach(u=>{try{u()}catch{}});unsubs=[]}
function startListeners(){
  stopListeners();
  unsubs.push(onValue(query(ref(db,"posts"),orderByChild("timestamp"),limitToLast(40)),async snap=>{
    const raw=[];snap.forEach(c=>raw.push({key:c.key,r:c.val()}));
    const live=raw.filter(x=>x.r&&!isShare(x.r)).map(x=>norm(x.key,x.r));
    const ids=new Set(live.map(p=>p.id));
    posts=[...live,...posts.filter(p=>p.older&&!ids.has(p.id))].sort((a,b)=>b.createdAt-a.createdAt);
    if(live.length){
      const oldest=Math.min(...live.map(p=>p.createdAt));
      oldestCursor={ts:oldest,key:live.find(p=>p.createdAt===oldest)?.id};
      if(live.length<40)exhausted=true;
    }
    await loadUsers(live.map(p=>p.uid));
    renderView();
  },()=>toast("Could not load posts. Check your connection.",true)));
  unsubs.push(onValue(ref(db,`contacts/${me.uid}`),s=>{follows=new Set();if(s.exists())s.forEach(c=>follows.add(c.key));renderView()}));
  unsubs.push(onValue(ref(db,`saved_posts/${me.uid}`),s=>{bookmarks=new Set();if(s.exists())s.forEach(c=>bookmarks.add(c.key));renderView()}));
  unsubs.push(onValue(query(ref(db,`notifications/${me.uid}`),limitToLast(30)),async s=>{
    notifs=[];s.forEach(c=>notifs.push({id:c.key,...c.val()}));
    notifs.sort((a,b)=>(b.timestamp||0)-(a.timestamp||0));
    await loadUsers(notifs.map(n=>n.fromUid));renderView();
  },()=>{}));
}
async function loadMore(){
  if(loadingMore||exhausted||!oldestCursor)return;
  loadingMore=true;renderFoot();
  try{
    const s=await get(query(ref(db,"posts"),orderByChild("timestamp"),endAt(oldestCursor.ts,oldestCursor.key),limitToLast(26)));
    const raw=[];s.forEach(c=>raw.push({key:c.key,r:c.val()}));
    const page=raw.filter(x=>x.key!==oldestCursor.key&&x.r&&!isShare(x.r)).map(x=>({...norm(x.key,x.r),older:true}));
    if(page.length<25)exhausted=true;
    if(page.length){
      const oldest=Math.min(...page.map(p=>p.createdAt));
      oldestCursor={ts:oldest,key:page.find(p=>p.createdAt===oldest).id};
      const known=new Set(posts.map(p=>p.id));
      posts=[...posts,...page.filter(p=>!known.has(p.id))].sort((a,b)=>b.createdAt-a.createdAt);
      await loadUsers(page.map(p=>p.uid));
    }else exhausted=true;
  }catch{toast("Could not load older posts",true)}
  finally{loadingMore=false;renderView()}
}

/* ---------- views ---------- */
function shell(){
  $("#app").classList.remove("hidden");
  $("#app").innerHTML=`
    <aside class="sidebar">
      <div class="brand">${logoSvg}<span>HABA</span></div>
      ${navItem("home","Home","home")}
      ${navItem("explore","Explore","search")}
      ${navItem("notifications","Notifications","bell",notifs.filter(n=>!n.read).length)}
      ${navItem("bookmarks","Bookmarks","bmk")}
      ${navItem("profile","Profile","user")}
      <button class="btn" data-compose>Post</button>
      <div class="spacer"></div>
      <button class="icon-btn" id="theme-btn" title="Toggle theme">${ico(document.documentElement.dataset.theme==="dark"?"sun":"moon")}</button>
      <button class="acct-row" id="signout-btn">${av(profile)}<span class="who"><b>${esc(uname(profile))}</b><small>${esc(handle(profile)||"Your account")}</small></span>${ico("dots")}</button>
    </aside>
    <div class="main-col" id="main-col"></div>
    <aside class="right-col" id="right-col"></aside>
    <nav id="mnav">
      ${navItem("home","","home")}${navItem("explore","","search")}
      <button data-compose aria-label="Post" style="color:var(--accent)">${ico("feather")}</button>
      ${navItem("notifications","","bell")}${navItem("profile","","user")}
    </nav>`;
  $("#app").querySelectorAll("[data-nav]").forEach(b=>b.onclick=()=>go(b.dataset.nav));
  $("#app").querySelectorAll("[data-compose]").forEach(b=>b.onclick=()=>composeDialog());
  $("#theme-btn").onclick=toggleTheme;
  $("#signout-btn").onclick=async()=>{stopListeners();await signOut(auth).catch(()=>{})};
  renderView();
}
function navItem(v,label,icon,count=0){
  return `<button class="nav-link ${view===v?"on":""}" data-nav="${v}" aria-label="${label||v}">${ico(icon)}<span>${label}</span>${count?`<span class="badge">${fmtN(count)}</span>`:""}</button>`;
}
function go(v){view=v;profileUid=null;threadId=null;searchQ="";shell();scrollTo(0,0)}
function openProfile(uid){view="profile";profileUid=uid;shell();scrollTo(0,0);loadUsers([uid]).then(renderView)}
function openThread(id){view="thread";threadId=id;shell();scrollTo(0,0);loadComments(id)}
function toggleTheme(){
  const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
  document.documentElement.dataset.theme=next;
  document.querySelector('meta[name="theme-color"]').content=next==="dark"?"#000000":"#ffffff";
  localStorage.setItem("haba-next-theme",next);
  shell();
}
function feedPosts(){
  let list=[...posts];
  if(feedTab==="following")list=list.filter(p=>p.uid===me.uid||follows.has(p.uid));
  return list.sort((a,b)=>b.createdAt-a.createdAt);
}
function renderView(){
  if(!me||$("#app").classList.contains("hidden"))return;
  const draft=$("#c-text")?.value||"", replyDraft=$("#reply-text")?.value||"";
  $("#main-col").innerHTML=viewHeader()+`<div id="view-body"></div>`;
  const body=$("#view-body");
  if(view==="home")renderHome(body);
  else if(view==="explore")renderExplore(body);
  else if(view==="notifications")renderNotifications(body);
  else if(view==="bookmarks")renderBookmarks(body);
  else if(view==="profile")renderProfile(body);
  else if(view==="thread")renderThread(body);
  renderRight();
  const ta=$("#c-text");
  if(ta&&draft){ta.value=draft;$("#c-count").textContent=500-draft.length;$("#c-send").disabled=false}
  const rt=$("#reply-text");if(rt&&replyDraft)rt.value=replyDraft;
}
function viewHeader(){
  if(view==="profile")return `<div class="topbar"><button class="icon-btn" data-back>${ico("back")}</button><h2>Profile</h2><button class="icon-btn" id="hdr-theme">${ico(document.documentElement.dataset.theme==="dark"?"sun":"moon")}</button></div>`;
  if(view==="thread")return `<div class="topbar"><button class="icon-btn" data-back>${ico("back")}</button><h2>Post</h2><span class="spacer"></span></div>`;
  const title={home:"Home",explore:"Explore",notifications:"Notifications",bookmarks:"Bookmarks"}[view]||"Haba";
  return `<div class="topbar">${view==="home"?`<span class="mobile-brand">${logoSvg}</span>`:""}
    <div style="flex:1"><h2>${title}</h2><span class="sub">Haba</span></div>
    <button class="icon-btn" id="hdr-theme" title="Toggle theme">${ico(document.documentElement.dataset.theme==="dark"?"sun":"moon")}</button>
  </div>`;
}
function bindCommon(body){
  $("#main-col").querySelectorAll("[data-back]").forEach(b=>b.onclick=()=>{view="home";shell();scrollTo(0,0)});
  const th=$("#hdr-theme");if(th)th.onclick=toggleTheme;
  body.querySelectorAll("[data-profile]").forEach(e=>e.onclick=ev=>{ev.stopPropagation();openProfile(e.dataset.profile)});
  body.querySelectorAll("[data-tag]").forEach(e=>e.onclick=ev=>{ev.preventDefault();ev.stopPropagation();view="explore";searchQ="#"+e.dataset.tag;shell()});
  body.querySelectorAll("[data-mention]").forEach(e=>e.onclick=async ev=>{
    ev.preventDefault();ev.stopPropagation();
    const s=await get(ref(db,`usernames/${e.dataset.mention.toLowerCase()}`)).catch(()=>null);
    if(s&&s.exists())openProfile(s.val());else toast("Account not found",true);
  });
  body.querySelectorAll("[data-act]").forEach(b=>b.onclick=e=>{e.stopPropagation();act(b.dataset.act,b.dataset.id)});
  body.querySelectorAll("[data-open]").forEach(b=>b.onclick=e=>{
    if(e.target.closest("button,a,input,textarea,video"))return;
    openThread(b.dataset.open);
  });
}
function composeBlock(){
  return `<div class="composer">${av(profile)}
    <div class="body"><textarea id="c-text" maxlength="500" placeholder="What’s happening?"></textarea>
      <div id="c-preview" class="hidden"></div>
      <div class="foot"><label class="file-pick" title="Add image">${ico("image")}<input id="c-file" type="file" accept="image/*"></label>
        <span class="counter" id="c-count">500</span><button class="btn" id="c-send">Post</button></div>
    </div></div>`;
}
function bindCompose(){
  const ta=$("#c-text"),cnt=$("#c-count"),btn=$("#c-send"),file=$("#c-file"),prev=$("#c-preview");
  if(!ta)return;
  let imageData=null;
  const valid=()=>!!ta.value.trim()||!!imageData;
  ta.oninput=()=>{cnt.textContent=500-ta.value.length;btn.disabled=!valid()};
  btn.disabled=true;
  file.onchange=()=>{
    const f=file.files?.[0];if(!f)return;
    const r=new FileReader();
    r.onload=()=>{imageData=r.result;prev.classList.remove("hidden");prev.innerHTML=`<div class="preview-img"><img src="${imageData}" alt=""><button type="button">${ico("close")}</button></div>`;
      prev.querySelector("button").onclick=()=>{imageData=null;file.value="";prev.classList.add("hidden");prev.innerHTML="";btn.disabled=!valid()};
      btn.disabled=false;};
    r.readAsDataURL(f);
  };
  btn.onclick=async()=>{
    const text=ta.value.trim(),img=imageData;
    if(!text&&!img)return;
    btn.disabled=true;
    try{
      let media={};
      if(img){
        const blob=await (await fetch(img)).blob();
        const snap=await uploadBytes(sRef(storage,`posts/${me.uid}/${Date.now()}.jpg`),blob,{contentType:blob.type||"image/jpeg"});
        const url=await getDownloadURL(snap.ref);
        media={imageUrl:url,imageUrls:[url]};
      }
      await set(ref(db,`posts/${push(ref(db,"posts")).key}`),{
        ...meInfo(),text,...media,visibility:"everyone",
        timestamp:Date.now(),likeCount:0,commentCount:0
      });
      ta.value="";cnt.textContent="500";prev.classList.add("hidden");prev.innerHTML="";imageData=null;file.value="";
      toast("Your post was sent.");
    }catch(e){console.error(e);btn.disabled=false;toast("Could not post. Please try again.",true)}
  };
}
function postCard(p){
  const u=users[p.uid]||{name:p.name,photoURL:p.photoURL,username:p.username};
  const isLiked=liked.has(p.id),isRep=reposted.has(p.id),isBmk=bookmarks.has(p.id);
  return `<article class="post" data-open="${esc(p.id)}">
    ${av(u)}
    <div class="content">
      <div class="phead"><span class="nm" data-profile="${esc(p.uid)}">${esc(uname(u))}</span>${verified(u)}
        ${handle(u)?`<span class="hd" data-profile="${esc(p.uid)}">${esc(handle(u))}</span>`:""}
        <span class="dotsep">·</span><span class="time">${fmtT(p.createdAt)}</span>
      </div>
      ${p.text?`<div class="ptext">${linkify(p.text)}</div>`:""}
      ${p.mediaURL?`<div class="pmedia">${p.mediaType==="video"
        ?`<video src="${esc(p.mediaURL)}" controls playsinline preload="metadata"></video>`
        :`<img src="${esc(p.mediaURL)}" alt="" loading="lazy">`}</div>`:""}
      <div class="actions">
        <button class="act" data-act="reply" data-id="${esc(p.id)}" aria-label="Reply">${ico("reply")}<span>${p.replyCount?fmtN(p.replyCount):""}</span></button>
        <button class="act repost ${isRep?"on":""}" data-act="repost" data-id="${esc(p.id)}" aria-label="Repost">${ico("repost")}<span>${p.repostCount?fmtN(p.repostCount):""}</span></button>
        <button class="act like ${isLiked?"on":""}" data-act="like" data-id="${esc(p.id)}" aria-label="Like">${ico("heart",isLiked)}<span>${p.likeCount?fmtN(p.likeCount):""}</span></button>
        <button class="act" data-act="share" data-id="${esc(p.id)}" aria-label="Share">${ico("share")}</button>
        <button class="act bmk ${isBmk?"on":""}" data-act="bmk" data-id="${esc(p.id)}" aria-label="Bookmark">${ico("bmk",isBmk)}</button>
      </div>
    </div></article>`;
}
function renderFeedInto(body){
  const list=feedPosts();
  body.innerHTML=list.length?list.map(postCard).join("")+`<div id="feed-foot"></div>`:
    `<div class="empty"><b>Nothing here yet</b>Follow people or share the first post.</div>`;
  renderFoot();bindCommon(body);
}
function renderFoot(){
  const foot=$("#feed-foot");if(!foot)return;
  foot.innerHTML=loadingMore?'<div class="loader"></div>':
    exhausted?'<div class="foot-state">You’re all caught up</div>':
    `<div class="foot-state"><button type="button">Load more</button></div>`;
  if(!loadingMore&&!exhausted)foot.querySelector("button").onclick=loadMore;
}
function renderHome(body){
  body.innerHTML=`<div class="tabs">
      <button class="tab ${feedTab==="for-you"?"on":""}" data-tab="for-you">For you</button>
      <button class="tab ${feedTab==="following"?"on":""}" data-tab="following">Following</button>
    </div>${composeBlock()}<div id="feed-list"></div>`;
  body.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{feedTab=b.dataset.tab;renderView()});
  bindCompose();renderFeedInto($("#feed-list"));
}
function renderExplore(body){
  const q=searchQ.trim().toLowerCase();
  body.innerHTML=`<div class="searchbar"><input id="q" placeholder="Search posts, people, #tags" value="${esc(searchQ)}"></div><div id="feed-list"></div>`;
  $("#q").oninput=e=>{searchQ=e.target.value;renderFeedInto($("#feed-list"))};
  renderFeedInto($("#feed-list"));
}
function renderBookmarks(body){
  body.innerHTML=`<div id="feed-list"></div>`;
  renderFeedInto($("#feed-list"));
  if(!posts.some(p=>bookmarks.has(p.id)))body.innerHTML=`<div class="empty"><b>No bookmarks yet</b>Save posts to read them later.</div>`;
}
function renderNotifications(body){
  if(!notifs.length){body.innerHTML=`<div class="empty"><b>All quiet</b>Notifications will show up here.</div>`;return}
  body.innerHTML=notifs.map(n=>{
    const u=users[n.fromUid]||{name:n.fromName||"Someone"};
    const verb={like:"liked your post",comment:"commented on your post",follow:"started following you",repost:"reposted your post"}[n.type]||"sent you a notification";
    return `<div class="notif ${n.read?"":"unread"}" data-nid="${esc(n.id)}">${av(u,"sm")}<div class="txt"><b>${esc(uname(u))}</b> ${verb}${n.text?`<div class="muted">“${esc(n.text.slice(0,100))}”</div>`:""}<small>${fmtT(n.timestamp)}</small></div></div>`;
  }).join("");
  body.querySelectorAll("[data-nid]").forEach(e=>e.onclick=()=>{
    const n=notifs.find(x=>x.id===e.dataset.nid);
    if(n&&!n.read){n.read=true;update(ref(db,`notifications/${me.uid}/${n.id}`),{read:true}).catch(()=>{})}
    if(n?.postId)openThread(n.postId);else if(n?.fromUid)openProfile(n.fromUid);
  });
}
function renderProfile(body){
  const uid=profileUid||me.uid,u=uid===me.uid?profile:(users[uid]||{});
  const mine=uid===me.uid,following=follows.has(uid);
  body.innerHTML=`<div class="cover"></div><div class="profile-head">
      <div class="profile-actions">${mine
        ?`<button class="btn ghost" data-edit>Edit profile</button>`
        :`<button class="btn ${following?"ghost":""}" data-follow="${esc(uid)}">${following?"Following":"Follow"}</button>`}</div>
      <div style="margin-top:-70px">${av(u,"lg profile-ava")}</div>
      <div class="profile-name">${esc(uname(u))} ${verified(u)}</div>
      <div class="muted">${esc(handle(u))}</div>
      ${u.bio?`<div class="profile-bio" style="margin-top:10px">${linkify(u.bio)}</div>`:""}
      <div class="profile-stats"><span><b>${fmtN(posts.filter(p=>p.uid===uid).length)}</b> posts</span><span><b>${fmtN(follows.size)}</b> following</span></div>
    </div><div id="feed-list"></div>`;
  if(mine)body.querySelector("[data-edit]").onclick=editProfileDialog;
  else body.querySelector("[data-follow]").onclick=()=>act("follow",uid);
  const feed=body.querySelector("#feed-list"),minePosts=posts.filter(p=>p.uid===uid);
  feed.innerHTML=minePosts.length?minePosts.map(postCard).join(""):
    `<div class="empty"><b>No posts yet</b>${mine?"Share your first post.":"This profile has no posts."}</div>`;
  bindCommon(feed);
}
async function loadComments(id){
  comments[id]=[];
  try{
    const s=await get(ref(db,`postComments/${id}`));
    const list=[];s.forEach(c=>list.push({id:c.key,...c.val()}));
    comments[id]=list.sort((a,b)=>(a.timestamp||0)-(b.timestamp||0));
    await loadUsers(comments[id].map(c=>c.uid));
  }catch{toast("Could not load replies",true)}
  if(view==="thread"&&threadId===id)renderThread($("#view-body"));
}
function renderThread(body){
  const p=posts.find(x=>x.id===threadId);
  if(!p){body.innerHTML=`<div class="empty"><b>Post not found</b></div>`;return}
  const cs=comments[threadId]||[];
  body.innerHTML=`<div>${postCard(p)}</div>
    <div class="comments" id="c-list">${cs.length?cs.map(c=>`<div class="post" style="padding:12px 0">${av(users[c.uid]||c)}
      <div class="content"><div class="phead"><span class="nm">${esc(uname(users[c.uid]||c))}</span><span class="dotsep">·</span><span class="time">${fmtT(c.timestamp)}</span></div>
      <div class="ptext">${linkify(c.text)}</div></div></div>`).join(""):`<div class="empty" style="padding:30px"><b>No replies yet</b></div>`}</div>
    <div class="composer" style="border-top:1px solid var(--border)">${av(profile)}<div class="body">
      <textarea id="reply-text" maxlength="500" placeholder="Write a reply…"></textarea>
      <div class="foot"><span class="counter"></span><button class="btn" id="reply-send">Reply</button></div></div></div>`;
  bindCommon(body);
  $("#reply-send").onclick=async()=>{
    const t=$("#reply-text").value.trim(),btn=$("#reply-send");if(!t)return;
    btn.disabled=true;
    try{
      await update(ref(db),{
        [`postComments/${threadId}/${push(ref(db,`postComments/${threadId}`)).key}`]:{...meInfo(),text:t,timestamp:Date.now()},
        [`posts/${threadId}/commentCount`]:increment(1)
      });
      $("#reply-text").value="";toast("Reply sent");loadComments(threadId);
    }catch(e){console.error(e);btn.disabled=false;toast("Could not send reply",true)}
  };
}
function renderRight(){
  const r=$("#right-col");if(!r)return;
  const tags={};
  posts.forEach(p=>(p.text||"").match(/#([\p{L}\p{N}_]+)/gu)?.forEach(t=>tags[t.slice(1)]=(tags[t.slice(1)]||0)+1));
  const top=Object.entries(tags).sort((a,b)=>b[1]-a[1]).slice(0,6);
  const suggestions=Object.entries(users).filter(([uid,u])=>uid!==me.uid&&!follows.has(uid)&&u?.name).slice(0,4);
  r.innerHTML=`
    <div class="widget"><h3>Trending</h3>${top.length?`<div class="tag-row">${top.map(([t,n])=>`<button class="tag" data-tag="${esc(t)}">#${esc(t)} <span class="muted">${n}</span></button>`).join("")}</div>`:`<p>Tags from posts will appear here.</p>`}</div>
    ${suggestions.length?`<div class="widget"><h3>Who to follow</h3>${suggestions.map(([uid,u])=>`<div class="urow">${av(u,"sm")}<div class="who"><b>${esc(uname(u))}</b><small>${esc(handle(u))}</small></div><button class="btn ghost" data-follow="${esc(uid)}">Follow</button></div>`).join("")}</div>`:""}
    <div class="widget"><h3>About Haba</h3><p>Share what’s on your mind, follow people you care about, and join the conversation in real time.</p></div>`;
  r.querySelectorAll("[data-tag]").forEach(b=>b.onclick=()=>{view="explore";searchQ="#"+b.dataset.tag;shell()});
  r.querySelectorAll("[data-follow]").forEach(b=>b.onclick=()=>act("follow",b.dataset.follow));
}

/* ---------- actions ---------- */
async function act(type,id){
  const p=posts.find(x=>x.id===id);
  if(type==="like"&&p){
    const on=!liked.has(id),before=p.likeCount||0;
    on?liked.add(id):liked.delete(id);p.likeCount=Math.max(0,before+(on?1:-1));renderView();
    try{await update(ref(db),{[`posts/${id}/reactions/${me.uid}`]:on?true:null,[`posts/${id}/likeCount`]:increment(on?1:-1)})}
    catch(e){console.error(e);on?liked.delete(id):liked.add(id);p.likeCount=before;renderView();toast("Could not update like",true)}
  }else if(type==="repost"&&p){
    const on=!reposted.has(id),before=p.repostCount||0;
    on?reposted.add(id):reposted.delete(id);p.repostCount=Math.max(0,before+(on?1:-1));toast(on?"Reposted":"Repost removed");renderView();
    try{await update(ref(db),{[`posts/${id}/reposts/${me.uid}`]:on?true:null,[`posts/${id}/repostCount`]:increment(on?1:-1)})}
    catch(e){console.error(e);on?reposted.delete(id):reposted.add(id);p.repostCount=before;renderView();toast("Could not repost",true)}
  }else if(type==="bmk"&&p){
    const on=!bookmarks.has(id);on?bookmarks.add(id):bookmarks.delete(id);
    toast(on?"Saved to bookmarks":"Removed from bookmarks");renderView();
    try{await set(ref(db,`saved_posts/${me.uid}/${id}`),on?true:null)}
    catch(e){console.error(e);on?bookmarks.delete(id):bookmarks.add(id);renderView();toast("Could not update bookmark",true)}
  }else if(type==="follow"){
    const on=!follows.has(id);on?follows.add(id):follows.delete(id);
    toast(on?"Following":"Unfollowed");renderView();
    try{await set(ref(db,`contacts/${me.uid}/${id}`),on?true:null);
      if(on)await set(ref(db,`followers/${id}/${me.uid}`),true);else await remove(ref(db,`followers/${id}/${me.uid}`));}
    catch(e){console.error(e);on?follows.delete(id):follows.add(id);renderView();toast("Could not update follow",true)}
  }else if(type==="reply")openThread(id);
  else if(type==="share"&&p){
    const url=location.origin+location.pathname+"#post/"+id;
    try{if(navigator.share)await navigator.share({text:p.text||"Haba",url});else await navigator.clipboard.writeText(url),toast("Link copied")}catch{}
  }
}

/* ---------- dialogs ---------- */
function modal(html){
  const root=$("#modal-root");
  root.innerHTML=`<div class="overlay"><div class="dialog">${html}</div></div>`;
  const ov=root.querySelector(".overlay");
  ov.onclick=e=>{if(e.target===ov)closeModal()};
  ov.querySelector("[data-close]").onclick=closeModal;
  return root.querySelector(".dialog");
}
function closeModal(){$("#modal-root").innerHTML=""}
function composeDialog(){go("home");setTimeout(()=>$("#c-text")?.focus(),50)}
function editProfileDialog(){
  const d=modal(`<div class="dhead"><h3>Edit profile</h3><button data-close aria-label="Close">${ico("close")}</button></div>
    <div class="dbody"><div class="field"><label>Name</label><input id="ep-name" maxlength="40" value="${esc(profile.name)}"></div>
    <div class="field"><label>Username</label><input id="ep-user" maxlength="15" value="${esc(profile.username)}"></div>
    <div class="field"><label>Bio</label><textarea id="ep-bio" maxlength="160">${esc(profile.bio||"")}</textarea></div>
    <div class="err" id="ep-err"></div><button class="btn block" id="ep-save">Save</button></div>`);
  d.querySelector("#ep-save").onclick=async e=>{
    const name=d.querySelector("#ep-name").value.trim(),username=d.querySelector("#ep-user").value.trim().toLowerCase().replace(/^@/,""),bio=d.querySelector("#ep-bio").value.trim(),err=d.querySelector("#ep-err");
    if(!name)return err.textContent="Add your name.";
    if(!/^[a-z0-9_]{3,15}$/.test(username))return err.textContent="Username must be 3–15 letters, numbers or underscores.";
    const btn=e.currentTarget;btn.disabled=true;err.textContent="";
    try{
      const taken=await get(ref(db,`usernames/${username}`));
      if(taken.exists()&&taken.val()!==me.uid){btn.disabled=false;return err.textContent="That username is taken."}
      await update(ref(db),{[`users/${me.uid}`]:{name,username,bio,photoURL:profile.photoURL||""},[`usernames/${username}`]:me.uid});
      await updateProfile(auth.currentUser,{displayName:name});
      profile={...profile,name,username,bio};users[me.uid]=profile;closeModal();shell();toast("Profile updated");
    }catch(ex){err.textContent=errorText(ex);btn.disabled=false}
  };
}
function setupUsernameDialog(){
  const d=modal(`<div class="dhead"><h3>Welcome to Haba</h3></div><div class="dbody">
    <p class="muted" style="margin-bottom:18px">Pick a username so people can find you.</p>
    <div class="field"><label>Username</label><input id="su-user" maxlength="15" placeholder="yourhandle"></div>
    <div class="err" id="su-err"></div><button class="btn block" id="su-go">Continue</button></div>`);
  d.querySelector("#su-go").onclick=async e=>{
    const username=d.querySelector("#su-user").value.trim().toLowerCase().replace(/^@/,""),err=d.querySelector("#su-err");
    if(!/^[a-z0-9_]{3,15}$/.test(username))return err.textContent="3–15 letters, numbers or underscores.";
    const btn=e.currentTarget;btn.disabled=true;err.textContent="";
    try{
      const taken=await get(ref(db,`usernames/${username}`));
      if(taken.exists()&&taken.val()!==me.uid){btn.disabled=false;return err.textContent="That username is taken."}
      await update(ref(db),{[`users/${me.uid}`]:{...profile,username},[`usernames/${username}`]:me.uid});
      profile.username=username;users[me.uid]=profile;closeModal();shell();
    }catch(ex){err.textContent=errorText(ex);btn.disabled=false}
  };
}

/* ---------- auth ---------- */
function showAuth(mode="signin"){
  $("#app").classList.add("hidden");
  $("#auth").classList.remove("hidden");
  const up=mode==="signup";
  $("#auth").innerHTML=`<div class="auth-card">
    <div class="auth-logo">${logoSvg}</div>
    <h1>HABA</h1><p class="lead">${up?"Create your account":"Welcome back"}</p>
    <form id="auth-form">
      ${up?`<div class="field"><label>Your name</label><input id="a-name" required maxlength="40" autocomplete="name"></div>`:""}
      <div class="field"><label>Email</label><input id="a-email" type="email" required autocomplete="email"></div>
      <div class="field"><label>Password</label><input id="a-pw" type="password" required minlength="6" autocomplete="${up?"new-password":"current-password"}"></div>
      <div class="err" id="a-err"></div>
      <button class="btn block" id="a-go" type="submit">${up?"Create account":"Sign in"}</button>
    </form>
    <div class="auth-switch">${up?"Already have an account?":"New to Haba?"} <button id="a-switch" type="button">${up?"Sign in":"Create account"}</button></div>
  </div>`;
  $("#a-switch").onclick=()=>showAuth(up?"signin":"signup");
  $("#auth-form").onsubmit=async e=>{
    e.preventDefault();
    const email=$("#a-email").value.trim(),pw=$("#a-pw").value,err=$("#a-err"),btn=$("#a-go");
    btn.disabled=true;err.textContent="";
    try{
      if(up){
        const name=$("#a-name").value.trim();if(!name)throw new Error("Enter your name.");
        const cr=await createUserWithEmailAndPassword(auth,email,pw);
        await updateProfile(cr.user,{displayName:name});
        await set(ref(db,`users/${cr.user.uid}`),{name,photoURL:"",bio:"",createdAt:Date.now()});
      }else await signInWithEmailAndPassword(auth,email,pw);
    }catch(ex){err.textContent=errorText(ex);btn.disabled=false}
  };
}

/* ---------- splash ---------- */
(function splash(){
  const sp=$("#splash"),start=Date.now();
  function dismiss(){sp.classList.add("done");setTimeout(()=>sp.remove(),450)}
  function check(){
    const ready=(!$("#app").classList.contains("hidden"))||(!$("#auth").classList.contains("hidden"));
    if(ready){if(Date.now()-start>=900)dismiss();return setTimeout(check,120)}
    if(Date.now()-start>6500){
      sp.classList.add("stuck");
      const sub=sp.querySelector(".splash-sub");
      if(sub)sub.textContent="Taking longer than usual. Please retry.";
    }
    setTimeout(check,120);
  }
  $("#splash-retry").onclick=()=>location.reload();
  setTimeout(check,120);
})();

/* ---------- boot ---------- */
onAuthStateChanged(auth,async user=>{
  if(!user){me=null;stopListeners();showAuth();return}
  me=user;
  profile={name:user.displayName||"Haba user",username:"",photoURL:user.photoURL||"",bio:""};
  users[user.uid]=profile;
  $("#auth").classList.add("hidden");
  shell();startListeners();
  const m=location.hash.match(/#post\/(.+)/);
  if(m)setTimeout(()=>openThread(m[1]),700);
  (async()=>{
    try{
      const s=await get(ref(db,`users/${user.uid}`));
      if(s.exists()){
        profile={...profile,...s.val()};users[user.uid]=profile;
        if(profile.name)await updateProfile(auth.currentUser,{displayName:profile.name});
        shell();
      }
      if(!profile.username)setupUsernameDialog();
    }catch(e){console.warn(e)}
  })();
});
