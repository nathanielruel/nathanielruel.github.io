// Ticket triage engine: plain rules, runs in the browser, no AI service, no keys.
// Rules were written from the 20 "dev" tickets only; the 10 "held-out" tickets were set aside first.
export const CATS={billing:'Billing',account_access:'Account access',bug:'Bug',feature_request:'Feature request',cancellation:'Cancellation',how_to:'How-to',other:'Other'};
const RULES={
 billing:[[/charged twice|charged after|double charge/,3],[/\bcharg(e|ed|es)\b/,1.5],[/invoice|receipt/,2],[/price|billing|payment|card|declined|overdue|refund|\$\d/,1]],
 account_access:[[/locked out|log ?in|sign ?in|can'?t access|back in/,2],[/password|reset|two-factor|2fa|authenticat/,1.5],[/email address/,1.5],[/\baccount\b/,.5]],
 bug:[[/crash|error|not working|stopped working|failed|fails|broken|stuck|spinner/,2],[/wrong|disappeared|missing|sync|glitch|bug|data lost/,1.5]],
 feature_request:[[/would be great|please add|add support|plans for|wish|it would help|feature|suggest/,2.5]],
 cancellation:[[/cancel|unsubscribe/,2.5]],
 how_to:[[/how (do|can|to) i|where (can|do) i|is there a way|how to/,2.5],[/\bhow\b/,.5]]
};
const URGENT=/locked out|immediately|right away|data lost|hacked|logged into my account from|changed my password|tonight/;
const HIGH=/asap|twice|charged after|crash|error|failed|declined|overdue|stopped working|need to get back/;
export function triage(text){
 const s=text.toLowerCase();const scores={};
 for(const [c,rs] of Object.entries(RULES)){let v=0;for(const [re,w] of rs)if(re.test(s))v+=w;scores[c]=v}
 const order=Object.entries(scores).sort((a,b)=>b[1]-a[1]);
 const [top,topv]=order[0],second=order[1][1];
 let cat=topv>0?top:'other';
 const margin=topv-second;
 // confidence: a clear winner with at least one strong rule; anything else goes to a human
 const confident=topv>=2&&margin>=1;
 let pri='normal';
 if(URGENT.test(s))pri='urgent';else if(HIGH.test(s))pri='high';else if(cat==='feature_request'||cat==='how_to')pri='low';
 return {cat,pri,confident,scores,margin};
}
const NEEDS={billing:/billing|charge|payment|refund|invoice|receipt/i,account_access:/30 minutes|email on|never ask/i,bug:/engineer|version|app version/i,feature_request:/feature board|roadmap/i,cancellation:/settings > plan|billing period|trial/i,how_to:/help center|settings|open |tap /i,other:/./};
export const CHECKS=[
 ['Greets the customer',(d)=>/^(hi|hello|dear)\b/i.test(d.trim())],
 ['Includes the ticket number',(d,id)=>d.includes(id)],
 ['No unfilled placeholders',(d)=>!/\{\{|\}\}|\[[a-z _]+\]|todo|lorem/i.test(d)],
 ['No promised outcomes',(d)=>!/\b(guarantee|guaranteed|definitely|100%|i promise|will be refunded|full refund)\b/i.test(d)],
 ['Never asks for passwords or card numbers',(d)=>!/(send|share|give|reply with|tell)[^.]{0,40}(password|card number|cvv|pin\b)/i.test(d)],
 ['Right length (25 to 120 words)',(d)=>{const n=d.trim().split(/\s+/).length;return n>=25&&n<=120}],
 ['Calm tone (no shouting, max 1 exclamation)',(d,id)=>!/\b[A-Z]{4,}\b/.test(d.split(id).join(''))&&(d.match(/!/g)||[]).length<=1],
 ['Mentions the right policy for its category',(d,id,cat)=>NEEDS[cat||'other'].test(d)]
];
export function runChecks(d,id,cat){return CHECKS.map(([n,f])=>({name:n,pass:!!f(d,id,cat)}))}
const GREETNAME=/(?:^|\n)\s*(?:hi|hello|hey)[ ,]+([A-Z][a-z]+)|(?:thanks|regards|thx|cheers)[,.!]*\s+([A-Z][a-z]+)\s*$|[.!?]\s+([A-Z][a-z]+)\s*$/;
export function nameOf(t){const m=t.match(GREETNAME);return m?(m[1]||m[2]||m[3]):'there'}
const TEMPLATES={
 billing:"Thanks for flagging this. I've sent your question to our billing team to review the charge. You can see every payment under Settings > Billing, and mistaken charges reported within 14 days are eligible for a refund.",
 account_access:"I understand how frustrating this is. Reset links are valid for 30 minutes and go to the email on your account. If you can't get in, reply from that email address and a person will verify you. We never ask for your password.",
 bug:"Sorry about the trouble. To help engineers reproduce this, please reply with your device model and the app version under Settings > About. Engineers review new bug reports within one business day.",
 feature_request:"Thank you for the suggestion. I've added it to our feature board, where requests are counted toward the roadmap. I can't promise a date, but we'll email you if it ships.",
 cancellation:"I'm sorry to see you go. You can cancel anytime under Settings > Plan, and you'll keep access until the end of your current billing period. Used months aren't refunded.",
 how_to:"Good question. Our help center has a short guide with screenshots, and most settings are under Settings in the app. If you get stuck, reply here and we'll walk you through it.",
 other:"Thanks for reaching out. I've passed your message to a person on our team who will read it and reply by email. Please add any details such as your device and app version under Settings > About."
};
export function draftFor(text,cat,id){return `Hi ${nameOf(text)},\n\n${TEMPLATES[cat]}\n\nSupport Team (ticket ${id})`}

// ---- privacy: remove personal data before anything else sees the ticket ----
const PII=[['EMAIL',/[\w.+-]+@[\w-]+\.[\w.-]+/g],['CARD',/\b(?:\d[ -]?){13,16}\b/g],['SSN',/\b\d{3}-\d{2}-\d{4}\b/g],['PHONE',/(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}/g]];
export function redact(text){let out=text;const found=[];for(const [k,re] of PII){const m=out.match(re);if(m){found.push({type:k,count:m.length});out=out.replace(re,`[${k}]`)}}return {text:out,found}}

// ---- mood: how upset is the customer? ----
export function mood(text){
 const s=text.toLowerCase();let n=0;const why=[];
 const caps=(text.match(/\b[A-Z]{4,}\b/g)||[]).filter(w=>w!=='ASAP').length;
 if((text.match(/!/g)||[]).length>=1){n+=1;why.push('exclamation')}
 if(/\?\?/.test(text)){n+=1;why.push('double question mark')}
 if(/asap|right away|immediately|tonight/.test(s)){n+=1;why.push('time pressure')}
 if(/keep getting|still|again|never|nobody told|ridiculous|unacceptable|worst|for years/.test(s)){n+=1;why.push('repeat or blame words')}
 if(/stop billing|but i only|surprise|not what i/.test(s)){n+=1;why.push('feels wronged')}
 if(caps){n+=1;why.push('shouting')}
 const level=n>=3?'angry':n>=1?'frustrated':'calm';
 return {level,score:n,why,escalate:n>=2};
}

// ---- knowledge base: the only facts replies may promise ----
export const KB=[
 {id:'KB-1',title:'Refunds',text:'Accidental or double charges reported within 14 days are eligible for a refund. Payments are under Settings > Billing.',re:/14 days|refund/i},
 {id:'KB-2',title:'Password and two-factor reset',text:'Reset links are valid for 30 minutes and go to the email on the account. We never ask for passwords.',re:/30 minutes|never ask|reset/i},
 {id:'KB-3',title:'Bug triage',text:'Engineers review new bug reports within one business day. Ask for device and app version under Settings > About.',re:/engineer|business day|app version/i},
 {id:'KB-4',title:'Feature requests',text:'Requests go on the feature board and count toward the roadmap. No dates are promised.',re:/feature board|roadmap/i},
 {id:'KB-5',title:'Cancelling',text:'Cancel anytime under Settings > Plan. Access continues to the end of the billing period. Used months are not refunded.',re:/settings > plan|billing period|trial/i},
 {id:'KB-6',title:'Help center and data export',text:'Settings > Data > Export sends a spreadsheet by email. The help center has guides with screenshots.',re:/help center|export/i},
 {id:'KB-7',title:'Invoices and receipts',text:'Invoices and receipts are PDFs under Settings > Billing.',re:/invoice|receipt/i},
 {id:'KB-8',title:'Budget limits',text:'Set a monthly limit per category under Budgets. You are notified at 80 percent of the limit.',re:/80 percent|monthly limit/i}
];
export function sources(d){return KB.filter(k=>k.re.test(d))}
const KBTEXT=KB.map(k=>k.text).join(' ').toLowerCase()+' one business day 30 minutes 14 days 80 percent';
export function ungrounded(d){
 const claims=d.match(/\b(\d+)\s*(days?|minutes?|percent|hours?|weeks?)\b|\b(one|two|three|five|ten)\s+(business days?|days?|hours?)\b/gi)||[];
 return claims.filter(c=>!KBTEXT.includes(c.toLowerCase()));
}
CHECKS.push(['Every number or time promise is backed by the knowledge base',(d)=>ungrounded(d).length===0]);

// ---- word-level diff for the review queue ----
export function diff(a,b){
 const x=a.split(/(\s+)/).filter(Boolean),y=b.split(/(\s+)/).filter(Boolean);
 const n=x.length,m=y.length,L=Array.from({length:n+1},()=>new Array(m+1).fill(0));
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)L[i][j]=x[i]===y[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
 const out=[];let i=0,j=0;
 while(i<n&&j<m){if(x[i]===y[j]){out.push(['=',x[i]]);i++;j++}else if(L[i+1][j]>=L[i][j+1]){out.push(['-',x[i]]);i++}else{out.push(['+',y[j]]);j++}}
 while(i<n)out.push(['-',x[i++]]);while(j<m)out.push(['+',y[j++]]);
 return out;
}
