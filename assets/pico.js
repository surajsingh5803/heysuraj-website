/* Pico v1 — a friendly visitor companion for HeySuraj.
   Client-only social mode is intentional: no invisible tracking, no secret keys.
   An optional private service activates AI + secure message storage. */
(async function(){
"use strict";
if(document.getElementById("pico-root"))return;
let fragment;
try {const res=await fetch("/assets/pico-widget.html?v=5");if(!res.ok)throw Error("widget");fragment=await res.text();}
catch(error){console.warn("Pico interface unavailable",error);return;}
const root=document.createElement("aside");root.id="pico-root";root.setAttribute("aria-label","Pico, the friendly red panda");root.innerHTML=fragment;document.body.append(root);
const $=id=>document.getElementById(id);
const API=String(window.PICO_CONFIG&&window.PICO_CONFIG.apiBase||"").replace(/\/+$/,"");
const brain=await import("/assets/pico-brain.js?v=1").then(m=>m.createPicoBrain()).catch(error=>{console.warn("Pico public knowledge fallback unavailable",error);return null;});

const PRIV="917257919567";
const store={
 read:(k,local=false)=>{try{return (local?localStorage:sessionStorage).getItem(k)}catch{return null}},
 write:(k,v,local=false)=>{try{(local?localStorage:sessionStorage).setItem(k,v)}catch{}},
 del:k=>{try{sessionStorage.removeItem(k)}catch{}}
};
function cap(t,n=900){return String(t==null?"":t).trim().slice(0,n);}
function pick(a){return a[Math.floor(Math.random()*a.length)];}
function pickFresh(options){
 const recent=new Set(state.history.filter(h=>h.who==="pico").slice(-8).map(h=>h.text));
 const fresh=options.filter(text=>!recent.has(text));
 return pick(fresh.length?fresh:options);
}
function isRefusal(text){
 const t=text.toLowerCase().trim().replace(/[.!?]+$/,"").trim();
 return /^(?:(?:no|nope|nah|nahi|nhi|na|naa|nopes|no thanks|not now|not interested|nah thanks|bas|nahi chahiye|chup|stop)[\s,]*){1,7}$/.test(t)
  || /^(?:please\s+)?(?:stop asking|stop talking|leave me alone|don't ask(?: me)?|do not ask(?: me)?|don't want to talk|bas karo|chup raho|no more questions|not interested)(?:\b|$)/.test(t);
}
function refusalReply(text){
 state.rejections=(state.rejections||0)+1;
 if(/stop talking|leave me alone|chup|bas karo|don't want to talk|no more questions/i.test(text)){
  prefs.quiet=true;store.write("hs.pico.prefs",JSON.stringify(prefs),true);
  refreshSettings();nudge.hidden=true;
 }
 if(state.rejections===1)return "Got it. No pressure, no questions. I'll just hang out here. 🐾";
 if(state.rejections===2)return "Understood. Quiet panda mode activated. 🤐";
 return null; // Repeated 'no' means silence, not another question.
}
function fromSession(){try{const v=JSON.parse(store.read("hs.pico.session")||"null");return v&&Array.isArray(v.history)?v:null;}catch{return null;}}
function preferences(){const defaults={voice:false,music:false,fx:false,follow:false,quiet:false};try{const v=JSON.parse(store.read("hs.pico.prefs",true)||"null");if(v&&typeof v==="object")for(const k of Object.keys(defaults))if(typeof v[k]==="boolean")defaults[k]=v[k];}catch{}return defaults;}
let prefs=preferences();prefs.music=false; // Browser audio needs a fresh visitor gesture on each page load.
const previous=fromSession();
const state={role:previous&&previous.role||null,history:previous&&previous.history.slice(-18)||[],nudges:previous&&previous.nudges||0,lastNudge:previous&&previous.lastNudge||0,petCount:0,open:false,view:"chat",busy:false,interactions:0,section:"home",voiceRecording:null,voiceMode:false,micPaused:false,speaking:false,voiceFailures:0,rejections:0,contactInviteShown:false};
const voiceCapable="speechSynthesis" in window;
let audio=null,musicHandle=0,musicStep=0,animationHandle=0,nudgeHandle=0;
const spriteButton=$("pico-sprite-button"),sprite=$("pico-sprite"),panel=$("pico-panel"),chat=$("pico-chat"),input=$("pico-input"),nudge=$("pico-nudge");
const about={
 story:"Suraj Singh is his founder name, and he also uses Suraj Kumar professionally, so you will see both names across his profiles. His journey connects business education, banking, real estate, digital marketing, client work and building AI tools. I like that he doesn't fit neatly inside one label.",
 school:"Suraj studied PGDM / MBA at ISB&M Pune from 2022 to 2024, with Marketing and HR specialisations. He was part of the Digital Marketing Cell and college events too.",
 work:"His work includes SEO, local search, paid ads, analytics, client reporting and strategy. He cares more about meaningful enquiries than vanity numbers.",
 lazy:"Lazy Plex is his independent venture. It began with digital services and evolved toward strategic consulting and practical systems.",
 products:"He's experimenting with an SEO Audit Engine, LP LeadOS for finding relevant prospects, LP CRM and other tools. Some are experiments or works in progress—not all finished products.",
 hobby:"He has explored gaming and creative content projects too, not just marketing and AI. Curiosity doesn't obey job titles.",
 website:"A fun fact: Suraj learned he could host his personal website on GitHub Pages without buying conventional web hosting. That discovery made him excited to build more.",
 motto:"He says: 'A mix of ventures, experiments and tools — because the best way to learn is to build.' I keep repeating that to my stuffed-animal friends."
};
const modes={
 friend:{intro:["Oho, an insider! 😂 Did you come with gossip or snacks?","A friend! Finally, someone who might know where my missing biscuits went. How do you know Suraj?"],follow:["Okay, enough about my human. How has YOUR day been?","What is the most ridiculous thing that happened to you recently? I promise to laugh respectfully. Mostly.","You can leave a surprise note if you want. Otherwise, let’s gossip about life."]},
 recruiter:{intro:["A recruiter? One second, putting on my tiny invisible tie. How’s the hiring universe treating you?","Recruiter spotted! 📋 I can be professional. For at least twelve seconds. What brings you here?"],follow:["Tell me, what’s the toughest part of finding good people?","Got a role in mind, or are you here for a much-needed snack break?","Want help leaving the details? No rush; I’m not sending you a calendar invite."]},
 founder:{intro:["Founder! So you also say ‘just one small change’ and accidentally work until midnight? 😂","Building a business? Brave. I once tried running a biscuit startup. Ate the inventory. What are you making?"],follow:["What’s your latest big idea? I promise not to pitch a subscription for it.","Tell me your weirdest startup problem. I’m excellent at listening and questionable at accounting.","Want to brainstorm, or should we just complain about meetings for a minute?"]},
 visitor:{intro:["No agenda? Fantastic. This is officially a meeting-free zone. 🐾","Just hanging out? Perfect. I was about to start a very important nap. Want to talk instead?"],follow:["How’s life? You can tell me the fun stuff or the messy stuff.","Important question: are we chatting, ranting, or inventing a terrible business idea?","You can vent here. My only qualification is extremely large ears."]}
};
const sections={
 home:"Psst! This is Suraj's digital home, but I prefer making friends to giving tours.",
 about:"This is his story corner. His path has a lot of turns, and that's what I like about it.",
 work:"Here he talks about the difference between getting clicks and actually helping a business.",
 projects:"Oh, the experiments! This section makes my tail wag.",
 lab:"This is where the curious ideas live. My kind of chaos!",
 writing:"Some deep-dive guides live here. I pretend to read them but sometimes nap on the keyboard.",
 article:"You're reading. I'll stay quiet unless you want company.",
 project:"This one has a longer project story. We can talk about the real challenges behind it.",
 contact:"If there's something you'd like to tell Suraj, I can help you prepare a note."
};
function where(){
 const p=location.pathname,h=location.hash;
 if(p.startsWith("/projects/"))return "project";
 if(p.startsWith("/about/"))return "about";
 if(p.startsWith("/work/"))return "work";
 if(p.startsWith("/writing/")&&p!=="/writing/")return "article";
 if(p==="/writing/")return "writing";
 for(const key of ["about","work","projects","lab","writing","contact"])if(h==="#"+key)return key;
 return "home";
}
state.section=where();
function persist(){
 store.write("hs.pico.session",JSON.stringify({role:state.role,history:state.history.slice(-18),nudges:state.nudges,lastNudge:state.lastNudge}));
}
function mood(name,time=900){
 for(const v of ["pico-sleeping","pico-speaking","pico-petting","pico-celebrate","pico-hop","pico-curious","pico-scratch","pico-walk","pico-stretch","pico-yawn","pico-peek","pico-wiggle"])root.classList.remove(v);
 root.classList.add(name);clearTimeout(animationHandle);
 animationHandle=setTimeout(()=>{root.classList.remove(name);},time);
}
function appendMessage(who,text,quiet=false,save=true){
 const value=cap(text,900);const box=document.createElement("div");box.className="pico-turn";box.dataset.who=who;
 const label=document.createElement("small");label.textContent=who==="pico"?"Pico":"You";
 const bubble=document.createElement("div");bubble.className="pico-message";bubble.textContent=value;
 box.append(label,bubble);$("pico-choices")?.remove();chat.append(box);chat.scrollTop=chat.scrollHeight;
 if(save){state.history.push({who,text:value});state.history=state.history.slice(-18);persist();}
 if(who==="pico"&&!quiet){mood("pico-speaking",Math.min(1800,Math.max(450,value.length*17)));if(prefs.fx)playPicoEffect("reply");if(prefs.voice)speak(value);}
}
function choices(custom){
 $("pico-choices")?.remove();
 const values=custom||(state.role?[["Roast me (gently)","roast"],["Surprise me","surprise"],["Leave a message","note"]]:[["I'm a friend","friend"],["I'm a recruiter","recruiter"],["I run a business","founder"],["Just hanging out","visitor"],["📰 Fresh headlines","news"]]);
 const div=document.createElement("div");div.className="pico-chips";div.id="pico-choices";
 for(const [label,cmd] of values){
  const button=document.createElement("button");button.className="pico-chip";button.type="button";button.textContent=label;
  button.addEventListener("click",()=>{if(cmd==="note"){showView("contact");return}if(cmd==="news"){void sendText("latest news");return}if(modes[cmd]){appendMessage("visitor",label,true);setRole(cmd);return}sendText(cmd==="roast"?"Roast me gently":cmd==="surprise"?"Surprise me with something funny":cmd==="secret"?"Tell me a secret about Suraj":cmd==="about"?"Tell me about Suraj":label);});
  div.append(button);
 }
 chat.append(div);chat.scrollTop=chat.scrollHeight;
}
function setRole(role){
 state.role=role;persist();appendMessage("pico",pickFresh(modes[role].intro));choices(role==="friend"?[["From college","college"],["From work","work friend"],["Send a surprise","note"]]:role==="founder"?[["Launching something","launch"],["Marketing challenge","marketing"],["Contact Suraj","note"]]:role==="recruiter"?[["Marketing role","marketing"],["AI role","ai"],["Share opportunity","note"]]:undefined);
}
function localReply(message){
 const t=message.toLowerCase();
 if(/\b(dost hoon|dost hun|suraj ka dost|mera dost suraj)\b/.test(t)&&state.role!=="friend"){setRole("friend");return null;}
 if(/\b(friend|classmate|school friend|college friend|know suraj)\b/.test(t)&&state.role!=="friend"){setRole("friend");return null;}
 if(/\b(recruiter|recruiting|hiring|job|vacancy|open role)\b/.test(t)&&state.role!=="recruiter"){setRole("recruiter");return null;}
 if(/\b(founder|startup|starting a business|launching a business|company owner)\b/.test(t)&&state.role!=="founder"){setRole("founder");return null;}
 if(/\b(message|contact|send.*suraj|leave.*note|tell suraj|share.*opportunity)\b/.test(t)){
  showView("contact");return "Ooh, post office duty! 💌 I'll help you write it. Nothing sends without your say-so.";
 }
 if(/\b(sad|lonely|stressed|bad day|anxious|feeling down|upset|hurt|worried)\b/.test(t)&&!/\b(not sad|not stressed|not worried)\b/.test(t)){
  return pickFresh(["That sounds rough. I won't joke about it. I'm here if you want company. 🐾",
   "I hear you. No pressure to explain anything—I can just sit beside you for a bit.",
   "Oof. Some days are heavy. You don't have to entertain me or answer questions."]);
 }
 if(/\b(roast me|roast my|make fun of me|roast please)\b/.test(t))
  return pickFresh(["You came here to get roasted by a cartoon red panda. I think your browser already won. 😂",
   "Your productivity app has a productivity app. And somehow you're still here chatting with a tiny panda.",
   "I'd roast you harder, but I'm five inches tall. My lawyers are two biscuits and a leaf."]);
 if(/\b(roast suraj|make fun of suraj)\b/.test(t))
  return pickFresh(["He builds tools to save time, then spends all the saved time building more tools. Genius or side quest? Yes. 😂",
   "Suraj once gave his website more themes than my wardrobe has leaves. And I don't even wear clothes."]);
 if(/\b(roast|sarcasm|sarcastic)\b/.test(t))
  return "Sarcasm? My favourite free service. Unlike certain apps, I won't ask for your card number. 😌";
 if(/\b(joke|funny|make me laugh|surprise me|something funny)\b/.test(t))
  return pickFresh(["I tried being an influencer. My first post got three likes. Two were from me. 🐾",
   "My to-do list says 'eat, nap, repeat'. HR says I need more ambition. HR is a squirrel.",
   "Why do developers hate nature? Too many bugs. Sorry. I'm legally required to make one bad joke.",
   "I applied for a job as a search engine. They said I had too many tabs open. Honestly, fair."]);
 if(/\b(kaise ho|kya haal|kese ho|how are you|how's it going)\b/.test(t))
  return pickFresh(["Main mast! Bas duniya ke saare biscuits ka audit kar raha hoon. Tum batao? 🐾",
   "Alive, fluffy, and underqualified for taxes. Tumhara din kaisa gaya?"]);
 if(/^(hi|hello|hey|yo|namaste|sup|good morning|good evening)\b/.test(t))
  return pickFresh(["Arre hello! I was in the middle of an important nap. Kya scene hai? 🐾",
   "Well well well. A human! Please tell me you brought gossip or snacks.",
   "Hi! No sales pitch, promise. What's going on?"]);
 if(/\b(bye|goodbye|later|good night)\b/.test(t))return "Okay, go be legendary. I’ll be here judging the furniture. Bye! 🐾";
 if(/\b(thanks|thank you|shukriya)\b/.test(t))return pickFresh(["Anytime. Payment accepted in compliments and biscuits. 🐾","Shukriya accepted. My ego has grown three sizes."]);
 if(/\b(are you ai|are you real|who are you|what can you do|bot)\b/.test(t))
  return "I'm Pico, a cartoon red panda with opinions, zero rent and some actual software. Let's chat—what's on your mind?";
 if(/\b(secret|easter egg|hidden)\b/.test(t))
  return pickFresh(["Pssst. My greatest secret? I sometimes pretend the mouse cursor is a butterfly. Don't tell anyone.",
   "I once stole a snack from my own emergency snack drawer. It was an inside job.",
   about.website]);
 if(/\b(voice|microphone|mic|sound|speak|talk aloud|music)\b/.test(t))
  return "Tap Talk to start. I pause my ears when it gets quiet, and Resume mic wakes them up. Or tap Type instead. My tiny voice is on duty. 🎙";
 if(/\b(tell me a story about suraj|about suraj|who is suraj|suraj ke bare|suraj ke baare|suraj kaun)\b/.test(t))return about.story;
 if(/\b(college|mba|pgdm|education|isb)\b/.test(t))return about.school;
 if(/\b(lazy plex|lazyplex|consultancy|agency)\b/.test(t))return about.lazy;
 if(/\b(seo|ads|marketing|analytics|campaign|growth)\b/.test(t))return about.work+" Got a challenge in that area?";
 if(/\b(ai|automation|crm|lead scraper|saas|software|experiment|tool)\b/.test(t))return about.products;
 if(/\b(gaming|game|hobby|free time)\b/.test(t))return about.hobby;
 if(/\b(website|github|hosting|domain)\b/.test(t))return about.website;
 if(/\b(what are you doing|what's up|bored|bore ho raha|kya kar rahe)\b/.test(t))
  return pickFresh(["Trying to look busy. Difficult when your entire career is sitting in a corner. 😂",
   "Thinking about snacks. What are you up to?",
   "Planning a very serious heist. Target: one biscuit. Wanna join?"]);
 if(/\b(tell me a story|story time)\b/.test(t))
  return "Once upon a time, a red panda opened 42 browser tabs to find one biscuit recipe. He found an SEO audit instead. The end. Dramatic, no?";
 if(/\b(no questions|stop questioning|just listen|listen only|don't ask questions)\b/.test(t))return "Absolutely. I'm listening. No interrogation. 🐾";
 if(/\b(you keep asking|same question|repeating|annoying|shut up)\b/.test(t))return "Fair. I was sounding like a broken doorbell. I'll stop with the questions.";
 if(/\b(i am fine|i'm okay|all good|nothing much|kuch nahi|nothing|just chilling|okay|ok)\b/.test(t))return pickFresh(["Nice. No agenda required. 🐾","That works. We can enjoy the silence. I've been training for this.","Same. I'm just hanging out too."]);
 if(state.role&&modes[state.role])return pickFresh([
  "I hear you. No interview required. We can just chill. 🐾",
  "Fair enough. I'll sit right here and try to look employed.",
  "That's a vibe. I'm going to stop interrogating you now.",
  "Yep. My tiny paws are available for moral support.",
  ...modes[state.role].follow.filter(v=>!v.includes("?"))
 ]);
 return pickFresh([
  "Hmm. I'm listening—no rush. 🐾",
  "Fair. You don't owe a tiny panda a full explanation.",
  "I have extremely large ears and absolutely no deadline.",
  "Noted. I'll be here, quietly judging my snack cupboard.",
  "I can be silent. My tail hasn't learned that skill yet."
 ]);
}
async function remoteReply(message){
 if(!API)return null;
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),9500);
 try{
  const response=await fetch(API+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message,role:state.role||"visitor",page:where(),history:state.history.slice(-10)}),signal:ctrl.signal,credentials:"omit"});
  if(!response.ok)return null;
  const data=await response.json();return typeof data.reply==="string"?cap(data.reply,900):null;
 }catch{return null;}finally{clearTimeout(timeout);}
}
function appendResourceLinks(links){
 const verified=(Array.isArray(links)?links:[]).filter(x=>{
  try{const u=new URL(x.url);return u.protocol==="https:"&&["heysuraj.com","lazyplex.com","www.lazyplex.com","www.linkedin.com","www.instagram.com","github.com","www.bbc.com","www.bbc.co.uk","www.reuters.com"].includes(u.hostname);}catch{return false;}
 }).slice(0,3);
 if(!verified.length)return;
 const box=document.createElement("div");box.className="pico-resource-links";box.setAttribute("aria-label","Read related sources");
 for(const item of verified){
  const a=document.createElement("a");a.href=item.url;a.target="_blank";a.rel="noopener noreferrer";
  a.textContent=String(item.title||"Read original source").slice(0,90)+" ↗";
  box.append(a);
 }
 chat.append(box);chat.scrollTop=chat.scrollHeight;
}
function appendContactInvite(){
 if(state.contactInviteShown)return;
 state.contactInviteShown=true;
 const action=document.createElement("button");action.className="pico-chip pico-contact-invite";action.type="button";
 action.textContent="✉ Leave a project enquiry (optional)";
 action.addEventListener("click",()=>showView("contact"));
 chat.append(action);chat.scrollTop=chat.scrollHeight;
}
async function sendText(value){
 const text=cap(value,700);if(!text||state.busy)return;
 state.busy=true;appendMessage("visitor",text,true);state.interactions++;input.value="";$("pico-send").disabled=true;mood("pico-curious",700);
 const refused=isRefusal(text);
 const roleDeclaration=/^(?:i\s*am|i['’]m|main|mai)\s+(?:a\s+|an\s+|your\s+|suraj.s\s+)?(?:friend|dost|recruiter|hiring|founder|startup owner|business owner|businessman)\b/i.test(text);
 let enhanced=null;
 try{if(!refused&&!roleDeclaration)enhanced=await brain?.tryAnswer(text)||null;}catch(error){console.warn("Pico context source unavailable",error);}
 const locally=refused?refusalReply(text):enhanced?.reply||localReply(text);
 if(!refused)state.rejections=0;
 if(locally===null||state.view!=="chat"){
  if(refused)$("pico-choices")?.remove();
  state.busy=false;$("pico-send").disabled=false;
  if(state.voiceMode&&!state.speaking)scheduleListening(600);
  return;
 }
 // Keep verified business/news source links; use remote AI for open-ended conversations only.
 const reply=refused||enhanced?locally:(await remoteReply(text)||locally);
 if(state.open&&state.view==="chat"){
  appendMessage("pico",reply);
  if(enhanced?.links?.length)appendResourceLinks(enhanced.links);
  if(enhanced?.action==="contact")appendContactInvite();
  if(refused)$("pico-choices")?.remove();
  else if(!enhanced&&state.interactions===1)choices();
 }
 state.busy=false;$("pico-send").disabled=false;
 if(state.voiceMode&&!state.speaking)scheduleListening(500);
}
function showView(view){
 state.view=view;
 $("pico-chat-view").hidden=view!=="chat";$("pico-chat-view").style.display=view==="chat"?"flex":"none";
 $("pico-contact-view").hidden=view!=="contact";$("pico-settings-view").hidden=view!=="settings";$("pico-controls").hidden=view!=="chat";
 if(view!=="chat"&&state.voiceMode)stopVoiceMode({focus:false});
 if(view==="chat"&&!state.voiceMode)input.focus({preventScroll:true});
 if(view==="settings")refreshSettings();
 if(view==="contact"){
  $("pico-delivery-description").textContent=API?"If the private service is connected, your note can be saved securely. Pico will confirm the result.":"The private inbox isn't connected yet. I can open your message in WhatsApp for you to send; I cannot store it automatically.";
  $("pico-contact-view").querySelector('[name="message"]').focus();
 }
}
function openPanel(next){
 state.open=next;panel.hidden=!next;root.classList.toggle("pico-is-open",next);spriteButton.setAttribute("aria-expanded",String(next));nudge.hidden=true;
 if(next){root.classList.remove("pico-sleeping");showView("chat");}
 else{if(state.voiceMode)stopVoiceMode({focus:false});else window.speechSynthesis?.cancel();}
}
function showNudge(text){
 if(prefs.quiet||state.open||state.nudges>=2||Date.now()-state.lastNudge<85000)return;
 state.nudges++;state.lastNudge=Date.now();persist();
 $("pico-nudge-text").textContent=text;nudge.hidden=false;
 clearTimeout(nudgeHandle);nudgeHandle=setTimeout(()=>nudge.hidden=true,7200);
}
function sectionChange(next){
 if(state.section===next)return;
 state.section=next;
 if(!state.open&&!prefs.quiet&&state.rejections===0)showNudge(sections[next]);
}
function observePages(){
 window.addEventListener("hashchange",()=>sectionChange(where()));
 window.addEventListener("popstate",()=>sectionChange(where()));
 if(!("IntersectionObserver" in window))return;
 const nodes=document.querySelectorAll("main section[id]");let previous="";
 const io=new IntersectionObserver(entries=>{
  const e=entries.filter(x=>x.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];
  if(!e||e.target.id===previous)return;
  previous=e.target.id;
  const valid=["about","work","projects","lab","writing","contact"];
  if(valid.includes(previous))sectionChange(previous);
 },{threshold:.3,rootMargin:"-15% 0px -35% 0px"});
 nodes.forEach(node=>io.observe(node));
}
/* Voice chat is opt-in. The switch remains active across individual utterances,
   but never keeps a microphone open in a hidden tab or closed chat window. */
let voiceRestart=0,speechWatchdog=0,speechGeneration=0,voiceSettingBeforeMic=null,micSilenceTimer=0;
const SpeechInput=window.SpeechRecognition||window.webkitSpeechRecognition;
const microphone=$("pico-mic"),voiceStatusBox=$("pico-voice-status"),voiceStatusText=$("pico-voice-hint");
function voiceStatus(text,kind="paused"){
 root.classList.remove("pico-voice-listening","pico-voice-thinking","pico-voice-speaking","pico-voice-paused");
 if(state.voiceMode)root.classList.add("pico-voice-"+kind);
 voiceStatusBox.hidden=!state.voiceMode;
 if(state.voiceMode)voiceStatusText.textContent=text||"Say something. I'm all ears. 🐾";
 $("pico-resume-mic").hidden=!state.voiceMode||!state.micPaused;
 microphone.setAttribute("aria-pressed",String(state.voiceMode));
 microphone.setAttribute("aria-label",state.voiceMode?"Turn microphone off and switch to typing":"Switch to voice conversation");
 microphone.title=state.voiceMode?"Turn mic off / type instead":"Start continuous voice conversation";
 $("pico-mic-icon").textContent=state.voiceMode?"⌨":"🎙";
 $("pico-mic-label").textContent=state.voiceMode?"Type instead":"Talk";
 root.classList.toggle("pico-voice-mode",state.voiceMode);
 input.disabled=state.voiceMode;
 $("pico-send").hidden=state.voiceMode;
}
function stopVoiceRecognition(){
 clearTimeout(voiceRestart);voiceRestart=0;
 clearTimeout(micSilenceTimer);micSilenceTimer=0;
 const rec=state.voiceRecording;state.voiceRecording=null;
 if(rec){try{rec.abort();}catch{}}
}
function scheduleListening(delay=400){
 clearTimeout(voiceRestart);voiceRestart=0;
 if(state.micPaused||!state.voiceMode||state.speaking||state.busy||!state.open||state.view!=="chat"||document.hidden)return;
 voiceRestart=setTimeout(()=>{voiceRestart=0;startVoiceRecognition();},delay);
}
function stopVoiceMode({focus=true,keepMuted=false}={}){
 state.voiceMode=false;state.micPaused=false;state.speaking=false;
 if(voiceSettingBeforeMic!==null){prefs.voice=keepMuted?false:voiceSettingBeforeMic;voiceSettingBeforeMic=null;store.write("hs.pico.prefs",JSON.stringify(prefs),true);refreshSettings();}
 speechGeneration++;clearTimeout(speechWatchdog);
 stopVoiceRecognition();
 try{window.speechSynthesis?.cancel();}catch{}
 voiceStatus();
 if(focus&&state.open&&state.view==="chat")input.focus({preventScroll:true});
}
function pauseMicrophone(reason="Mic paused after a quiet moment. Tap Resume mic to talk again."){
 if(!state.voiceMode)return;
 state.micPaused=true;stopVoiceRecognition();
 voiceStatus(reason,"paused");
}
function startVoiceRecognition(){
 if(!state.voiceMode||state.micPaused||state.voiceRecording||state.busy||state.speaking||!state.open||state.view!=="chat"||document.hidden)return;
 if(!SpeechInput){stopVoiceMode();appendMessage("pico","Voice input isn't supported in this browser. Typing still works. 🐾",true);return;}
 try{
  const rec=new SpeechInput();
  let heardFinal=false,hadError=false;
  state.voiceRecording=rec;
  rec.lang=(navigator.language||"").toLowerCase().startsWith("hi")?"hi-IN":"en-IN";
  rec.continuous=false;rec.interimResults=true;rec.maxAlternatives=1;
  rec.onstart=()=>{
   if(rec!==state.voiceRecording||!state.voiceMode)return;
   voiceStatus("Listening… I'll pause my mic if things go quiet.","listening");
   clearTimeout(micSilenceTimer);
   micSilenceTimer=setTimeout(()=>{
    if(rec!==state.voiceRecording||heardFinal||!state.voiceMode)return;
    pauseMicrophone("Quiet moment detected. Tap Resume mic whenever you're ready. 🐾");
   },14000);
  };
  rec.onresult=e=>{
   if(rec!==state.voiceRecording||!state.voiceMode||state.busy)return;
   let finalText="",partial="";
   for(let i=e.resultIndex||0;i<(e.results?.length||0);i++){
    const result=e.results[i],heard=String(result?.[0]?.transcript||"").trim();
    if(result.isFinal)finalText+=(finalText?" ":"")+heard;
    else partial=heard;
   }
   if(finalText){
    heardFinal=true;state.voiceFailures=0;clearTimeout(micSilenceTimer);
    stopVoiceRecognition();
    voiceStatus("Got it. One tiny panda thought coming up…","thinking");
    void sendText(finalText);
   }else if(partial){
    voiceStatus("Hearing you: "+partial.slice(0,65),"listening");
    clearTimeout(micSilenceTimer);
    micSilenceTimer=setTimeout(()=>{
     if(rec===state.voiceRecording&&!heardFinal)pauseMicrophone("No more speech heard. Tap Resume mic to continue.");
    },14000);
   }
  };
  rec.onerror=e=>{
   if(rec!==state.voiceRecording||!state.voiceMode)return;
   const error=e?.error||"unknown";
   if(["not-allowed","service-not-allowed","audio-capture","language-not-supported"].includes(error)){
    stopVoiceMode();
    appendMessage("pico",error==="not-allowed"||error==="service-not-allowed"?"Microphone permission wasn't available. Typing is always an option. 🐾":"My microphone isn't working right now. You can type instead.",true);
    return;
   }
   if(error==="aborted")return;
   hadError=true;state.voiceFailures++;
   // Browser recognition sometimes ends on silence; don't restart in an endless loop.
   if(error==="no-speech"){pauseMicrophone();return;}
   if(state.voiceFailures>=3){pauseMicrophone("My ears had a few glitches. Tap Resume mic to try again.");return;}
   pauseMicrophone("My ears got confused. Tap Resume mic when you'd like to try again.");
  };
  rec.onend=()=>{
   if(rec!==state.voiceRecording)return;
   state.voiceRecording=null;clearTimeout(micSilenceTimer);
   if(!heardFinal&&!hadError&&state.voiceMode&&!state.speaking&&!state.busy){
    pauseMicrophone(); // Ended without a transcript: silence, not a new question.
   }
  };
  rec.start();voiceStatus("Turning my ears on…","paused");
 }catch{
  state.voiceRecording=null;stopVoiceMode();
  appendMessage("pico","Couldn't start the mic. You can check browser access, or type instead.",true);
 }
}
function resumeMicrophone(){
 if(!state.voiceMode||!state.micPaused)return;
 state.micPaused=false;state.voiceFailures=0;
 voiceStatus("Ready. I'm listening!","listening");
 startVoiceRecognition();
}
function startVoiceMode(){
 if(!SpeechInput){
  appendMessage("pico","My ears don't work with this browser's speech recognition. The keyboard is all yours. 🐾",true);return;
 }
 if(!state.open||state.view!=="chat")return;
 voiceSettingBeforeMic=prefs.voice;
 state.voiceMode=true;state.micPaused=false;state.voiceFailures=0;
 setPref("voice",true); // one explicit mic click also opts in to spoken replies
 voiceStatus("Microphone on. Say hi—I'll reply out loud.","paused");
 startVoiceRecognition();
}
function chooseYouthfulVoice(voices){
 const english=voices.filter(v=>/^en(?:-|$)/i.test(v.lang||""));
 const score=v=>{
  const name=(v.name||"").toLowerCase();
  let points=(/female|aria|zira|samantha|jenny|heera|veena|susan|victoria|moira|serena|amy|ava|google us english/i.test(name)?16:0);
  if(/child|young|junior|bright|cheerful|friendly/i.test(name))points+=9;
  if(/neural|natural|enhanced|premium/i.test(name))points+=4;
  if(/male|david|guy|daniel|mark|alex|ravi|richard|george|aaron/i.test(name))points-=20;
  if(/^en-(?:us|gb|in)$/i.test(v.lang||""))points+=2;
  return points;
 };
 return english.sort((a,b)=>score(b)-score(a))[0]||voices[0]||null;
}
function speak(message){
 if((!prefs.voice&&!state.voiceMode)||!voiceCapable){
  if(state.voiceMode)scheduleListening(500);
  return;
 }
 if(state.voiceMode)stopVoiceRecognition(); // don't transcribe Pico's own voice
 clearTimeout(speechWatchdog);
 const generation=++speechGeneration;
 try{
  speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(message.replace(/[\u{1F300}-\u{1FAFF}]/gu,"").replace(/\s+/g," ").trim());
  utterance.pitch=1.66;utterance.rate=1.105;utterance.volume=.88;
  const selected=chooseYouthfulVoice(speechSynthesis.getVoices());
  if(selected){utterance.voice=selected;utterance.lang=selected.lang||"en-IN";}
  else utterance.lang="en-IN";
  state.speaking=true;
  if(state.voiceMode)voiceStatus("Pico's talking… I'm listening again right after.","speaking");
  const finish=()=>{
   if(generation!==speechGeneration)return;
   clearTimeout(speechWatchdog);state.speaking=false;
   root.classList.remove("pico-speaking");
   if(state.voiceMode){if(state.micPaused)voiceStatus("Mic paused. Tap Resume mic when you want to speak.","paused");else{voiceStatus("Your turn! I'm listening…","paused");scheduleListening(550);}}
  };
  utterance.onend=finish;utterance.onerror=finish;
  speechSynthesis.speak(utterance);
  speechWatchdog=setTimeout(()=>{if(generation!==speechGeneration)return;try{speechSynthesis.cancel();}catch{}finish();},
   Math.min(29000,Math.max(6500,utterance.text.length*115)));
 }catch{
  state.speaking=false;if(state.voiceMode)scheduleListening(450);
 }
}
function audioContext(){
 const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;
 try{if(!audio)audio=new C();if(audio.state==="suspended")audio.resume().catch(()=>{});return audio;}catch{return null;}
}
function playTone(freq,duration=.15,volume=.012){
 const ctx=audioContext();if(!ctx)return;
 const osc=ctx.createOscillator(),gain=ctx.createGain(),at=ctx.currentTime;
 osc.type="sine";osc.frequency.setValueAtTime(freq,at);gain.gain.setValueAtTime(.0001,at);
 gain.gain.exponentialRampToValueAtTime(volume,at+.025);gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
 osc.connect(gain).connect(ctx.destination);osc.start(at);osc.stop(at+duration+.03);
}
// Original, gently looping ambient soundtrack — no recordings or copyrighted songs.
const melody=[392,440,523.25,493.88,440,392,349.23,329.63,392,440,587.33,523.25,493.88,440,392,349.23];
const harmony=[196,174.61,164.81,146.83]; // G, F, E, D roots
let musicTick=0;
function ambientTone(freq,duration=.75,volume=.02,type="sine"){
 const ctx=audioContext();if(!ctx)return;
 const osc=ctx.createOscillator(),gain=ctx.createGain(),now=ctx.currentTime;
 osc.type=type;osc.frequency.setValueAtTime(freq,now);
 // Gentle attack and fade; softer and more musical than a notification beep.
 gain.gain.setValueAtTime(.0001,now);
 gain.gain.linearRampToValueAtTime(volume,now+.09);
 gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
 osc.connect(gain).connect(ctx.destination);osc.start(now);osc.stop(now+duration+.03);
}
function musicBeat(){
 if(document.hidden||state.voiceMode||state.voiceRecording||state.speaking)return;
 const step=musicTick++,idx=step%melody.length,chord=harmony[Math.floor(step/4)%harmony.length];
 ambientTone(melody[idx],.74,.032,"sine");
 if(idx%4===0){ambientTone(chord,1.7,.020,"triangle");ambientTone(chord*1.498,1.25,.008,"sine");}
 if(idx%4===2)ambientTone(melody[idx]/2,1.05,.007,"triangle");
}
function music(){
 clearInterval(musicHandle);musicHandle=0;
 if(!prefs.music)return;
 if(!audioContext())return;
 musicTick=0;musicBeat();
 musicHandle=setInterval(musicBeat,790);
}
function playPicoEffect(kind="happy"){
 if(!prefs.fx||document.hidden||state.voiceRecording)return;
 const notes=kind==="pet"?[620,780]:kind==="open"?[490,660,740]:kind==="reply"?[680,840]:[520,650];
 notes.forEach((note,i)=>setTimeout(()=>{if(prefs.fx&&!state.voiceRecording)playTone(note,.10,.032);},i*72));
}
function refreshSettings(){
 for(const k of ["voice","music","fx","follow","quiet"])$("pico-"+k+"-setting").checked=prefs[k];
 $("pico-voice-toggle").textContent=prefs.voice?"🔊 Voice on":"🔇 Voice off";
 $("pico-voice-toggle").setAttribute("aria-pressed",String(prefs.voice));
 for(const [key,ids] of [["music",["pico-site-music","pico-music-toggle"]],["fx",["pico-site-fx","pico-fx-toggle"]]]){
  for(const id of ids){
   const el=$(id);if(!el)continue;
   el.setAttribute("aria-pressed",String(prefs[key]));
   if(id.startsWith("pico-site-")){
    el.querySelector("span").textContent=key==="music"?(prefs.music?"Music on":"Music off"):(prefs.fx?"Sounds on":"Sounds off");
   }else el.textContent=key==="music"?(prefs.music?"♫ Music on":"♫ Music off"):(prefs.fx?"✧ Sounds on":"✧ Sounds off");
  }
 }
}
function setPref(key,value){
 prefs[key]=Boolean(value);store.write("hs.pico.prefs",JSON.stringify(prefs),true);refreshSettings();
 if(key==="voice"&&!value){if(state.voiceMode)stopVoiceMode({focus:false,keepMuted:true});else window.speechSynthesis?.cancel();}
 if(key==="music")music();
 if(key==="fx"&&value)playPicoEffect("open");
 if(key==="follow"&&!value){spriteButton.style.setProperty("--pico-dx","0px");spriteButton.style.setProperty("--pico-dy","0px");}
 if(key==="quiet")nudge.hidden=true;
}
async function sendNote(event){
 event.preventDefault();
 const form=event.currentTarget,fields=new FormData(form),status=$("pico-contact-status");
 const payload={
  name:cap(fields.get("name"),80),contact:cap(fields.get("contact"),120),message:cap(fields.get("message"),1600),
  role:state.role||"visitor",page:location.pathname,consent:fields.get("consent")==="on",website:cap(fields.get("website"),120)
 };
 if(!payload.consent||payload.message.length<3){status.textContent="Please add your message and choose whether to share it.";return;}
 if(payload.website){status.textContent="Unable to process the form.";return;}
 const button=$("pico-contact-submit");button.disabled=true;
 if(API){
  status.textContent="Trying to save your note securely...";
  const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),10000);
  try{
   const res=await fetch(API+"/api/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload),signal:ctrl.signal,credentials:"omit"});
   const data=await res.json().catch(()=>({}));
   if(res.ok&&data.saved){form.reset();button.disabled=false;button.textContent="Continue";
    appendMessage("pico",data.emailed?"Your note was saved and an email notification was requested. 💌":"Your note was saved for Suraj. Email delivery wasn't confirmed.");
    showView("chat");return;
   }
  }catch{}finally{clearTimeout(timeout)}
 }
 // Explicit WhatsApp handoff: this does NOT persist or automatically send a message.
 const text=["Hey Suraj! 🐾 A visitor met Pico on heysuraj.com.",payload.name?"Name: "+payload.name:null,
 "Visitor type: "+payload.role,payload.contact?"Reply contact: "+payload.contact:null,"Message: "+payload.message].filter(Boolean).join("\n");
 const href="https://wa.me/"+PRIV+"?text="+encodeURIComponent(text);
 status.textContent="Pico can't store this automatically yet. WhatsApp is ready with your draft. You'll need to press Send there.";
 const existing=form.querySelector(".pico-wa-link");existing?.remove();
 const a=document.createElement("a");a.className="pico-wa-link";a.href=href;a.target="_blank";a.rel="noopener noreferrer";
 a.textContent="Open my WhatsApp draft ↗";a.style.cssText="display:block;color:var(--pc-accent);font-weight:700;margin:10px 0;font-size:13px";
 status.after(a);button.disabled=false;button.textContent="Continue via WhatsApp ↗";
 // The separate new-tab action never silently sends anything.
 a.click();
}
function pointerFollow(event){
 if(event.pointerType==="touch"||matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.dataset.motion==="off")return;
 const rect=spriteButton.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
 const vx=Math.max(-1,Math.min(1,(event.clientX-x)/330)),vy=Math.max(-1,Math.min(1,(event.clientY-y)/270));
 sprite.style.setProperty("--pico-eye-x",vx*3+"px");sprite.style.setProperty("--pico-eye-y",vy*2+"px");sprite.style.setProperty("--pico-tilt",vx*5+"deg");
 if(prefs.follow&&matchMedia("(pointer:fine)").matches&&!state.open){
  const targetX=Math.max(12,Math.min(innerWidth-120,event.clientX-54)),targetY=Math.max(12,Math.min(innerHeight-130,event.clientY-60));
  spriteButton.style.setProperty("--pico-dx",(targetX-(innerWidth-124))+"px");
  spriteButton.style.setProperty("--pico-dy",(targetY-(innerHeight-134))+"px");
 }else if(!prefs.follow){
  const close=Math.hypot(event.clientX-x,event.clientY-y)<240;
  spriteButton.style.setProperty("--pico-dx",close?-vx*11+"px":"0px");
  spriteButton.style.setProperty("--pico-dy",close?-vy*4+"px":"0px");
 }
}
let frame=0;
document.addEventListener("pointermove",event=>{if(frame)return;const x=event.clientX,y=event.clientY,type=event.pointerType;frame=requestAnimationFrame(()=>{frame=0;pointerFollow({clientX:x,clientY:y,pointerType:type});});},{passive:true});
spriteButton.addEventListener("pointerenter",()=>{state.petCount++;mood("pico-petting",700);if(prefs.fx&&state.petCount%2===0)playPicoEffect("pet");if(state.petCount===5)showNudge("Secret unlocked: I've decided you're my friend. 🐾");});
spriteButton.addEventListener("click",()=>{openPanel(!state.open);if(prefs.fx)playPicoEffect("open");});
spriteButton.addEventListener("dblclick",()=>{mood("pico-celebrate",950);if(prefs.fx)playPicoEffect("happy");});
$("pico-close").addEventListener("click",()=>openPanel(false));
$("pico-nudge-dismiss").addEventListener("click",()=>{nudge.hidden=true;});
$("pico-settings-button").addEventListener("click",()=>showView("settings"));
$("pico-settings-back").addEventListener("click",()=>showView("chat"));
$("pico-leave-note").addEventListener("click",()=>showView("contact"));
$("pico-contact-back").addEventListener("click",()=>showView("chat"));
$("pico-story").addEventListener("click",()=>sendText("Surprise me with something funny"));
$("pico-voice-toggle").addEventListener("click",()=>setPref("voice",!prefs.voice));
for(const id of ["pico-site-music","pico-music-toggle"])$(id).addEventListener("click",()=>setPref("music",!prefs.music));
for(const id of ["pico-site-fx","pico-fx-toggle"])$(id).addEventListener("click",()=>setPref("fx",!prefs.fx));
$("pico-clear-chat").addEventListener("click",()=>{
 state.history=[];state.role=null;state.contactInviteShown=false;store.del("hs.pico.session");chat.replaceChildren();
 appendMessage("pico","Fresh start. 🐾 I'm still Pico, still here to chat. What's on your mind?",true);choices();
});
$("pico-compose-form").addEventListener("submit",e=>{e.preventDefault();sendText(input.value);});
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendText(input.value);}});
$("pico-contact-view").addEventListener("submit",sendNote);
for(const k of ["voice","music","fx","follow","quiet"])$("pico-"+k+"-setting").addEventListener("change",e=>setPref(k,e.target.checked));
$("pico-mic").addEventListener("click",()=>{if(state.voiceMode)stopVoiceMode();else startVoiceMode();});
$("pico-resume-mic").addEventListener("click",resumeMicrophone);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&state.open){if(state.view!=="chat")showView("chat");else openPanel(false);}});
document.addEventListener("visibilitychange",()=>{if(document.hidden){if(state.voiceMode)pauseMicrophone("Mic paused while the tab is hidden. Tap Resume mic to continue.");else stopVoiceRecognition();speechGeneration++;clearTimeout(speechWatchdog);state.speaking=false;window.speechSynthesis?.cancel();}else if(state.voiceMode&&state.micPaused)voiceStatus("Mic paused. Tap Resume mic when you want to continue.","paused");else if(!state.open)root.classList.add("pico-sleeping");});
fetch("/assets/pico-red-panda.svg?v=2").then(r=>r.ok?r.text():null).then(svg=>{if(svg&&svg.startsWith("<svg"))sprite.innerHTML=svg;}).catch(()=>{});
if(previous&&previous.history.length){
 for(const entry of state.history){const box=document.createElement("div");box.className="pico-turn";box.dataset.who=entry.who==="visitor"?"visitor":"pico";
 const label=document.createElement("small");label.textContent=entry.who==="visitor"?"You":"Pico";const bubble=document.createElement("div");bubble.className="pico-message";bubble.textContent=cap(entry.text);box.append(label,bubble);chat.append(box);}
}else appendMessage("pico","Psst! I was in the middle of a world-class nap. 🐾 I’m Pico. Want to chat, rant, or judge the internet together?",true);
choices();refreshSettings();voiceStatus();observePages();
$("pico-mode").textContent=API?"AI replies use the private API; cited public facts and notes have separate sources.":"Sourced public answers + dated news. Free chat is local; notes use WhatsApp.";
setTimeout(()=>{if(!state.open&&!prefs.quiet)showNudge(pick(["Oi, human. Your tabs look stressed. Need company? 🐾","I was napping, but gossip is technically an emergency."]))},12500);
setTimeout(()=>{if(!state.open&&!prefs.follow)root.classList.add("pico-sleeping");},54000);
setInterval(()=>{
 if(document.hidden||state.open||prefs.quiet||state.busy||!matchMedia("(prefers-reduced-motion: no-preference)").matches||document.documentElement.dataset.motion==="off")return;
 mood(pick(["pico-yawn","pico-wiggle","pico-stretch","pico-scratch","pico-walk","pico-peek","pico-curious"]),1250);
},29000);
})();