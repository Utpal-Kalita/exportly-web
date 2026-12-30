import{a as oe,b as ie}from"./chunk-GSOWSRDN.js";import{c as Tt,d as ct,f as Yt,g as Xt,h as Jt,i as At,j as dt,k as qt,l as ot,m as it,n as Qt,o as Mt,q as Zt,r as te,s as ee,t as ne}from"./chunk-SJTXGJCK.js";var Je=0,se=()=>`d${++Je}`,O=(t="",e="paragraph")=>({id:se(),type:e,source:t}),_=(t={})=>({id:se(),level:1,heading:"",role:"assistant",included:!0,blocks:[],...t});function pt(t,e="assistant"){let n=[],o=null;for(let{type:i,level:s,heading:l,source:m}of Yt(t)){if(i==="heading"){o=_({level:s,heading:l,role:e}),n.push(o);continue}o||(o=_({level:0,role:e}),n.push(o)),o.blocks.push(O(m,i))}return n}function re({title:t,messages:e}){return{title:t,kind:null,structured:!1,notices:[],missing:[],sections:e.flatMap(({role:n,text:o})=>n==="user"?[_({level:0,role:n,blocks:[O(o,"typed")]})]:pt(o,n))}}var Qe=t=>[...t.level&&t.heading.trim()?[`${"#".repeat(t.level)} ${t.heading.trim()}`]:[],...t.blocks.map(e=>e.source).filter(e=>e.trim())].join(`

`),Ze=t=>t.type==="code"?t:{...t,source:t.source.replace(/!\[[^\]\n]*\]\((?:[^()\n]|\([^()\n]*\))*\)|<img\s[^<>]*>/gi,"").replace(/^[ \t]*$/gm,"")};function ae(t,{images:e=!0}={}){let n=[];for(let o of t.sections){if(!o.included)continue;let i=Qe(e?o:{...o,blocks:o.blocks.map(Ze)});if(!i.trim())continue;let s=n[n.length-1];s&&s.role===o.role&&o.role!=="user"?s.text+=`

`+i:n.push({role:o.role,text:i})}return n}function ut(t,e){let{level:n}=t[e],o=e+1;if(n)for(;o<t.length&&t[o].level>n&&t[o].role===t[e].role;)o++;return o}function le(t,e,n){let o=t.findIndex(g=>g.id===e);if(o<0)return t;let i=ut(t,o),s=t.slice(o,i),l=[...t.slice(0,o),...t.slice(i)],m;if(n<0){if(!o)return t;for(m=o-1;m>0&&l[m].level>s[0].level;)m--}else{if(i>=t.length)return t;m=ut(l,o)}return[...l.slice(0,m),...s,...l.slice(m)]}function ce(t,e){let n=t.findIndex(o=>o.id===e);return n<0?t:[...t.slice(0,n),...t.slice(ut(t,n))]}function de(t,e,n){let o=t.findIndex(s=>s.id===e),i=o<0?0:ut(t,o);return t.map((s,l)=>l>=o&&l<i?{...s,included:n}:s)}function ue(t){let e=t.split(`
`).filter(i=>i.trim()),n=e.filter((i,s)=>s!==1).map(ct),o=Math.max(...n.map(i=>i.length));return{rule:ct(e[1]),rows:n.map(i=>Array.from({length:o},(s,l)=>i[l]||""))}}function Et({rule:t,rows:e}){let n=i=>{let s=i.replace(/\s*\n\s*/g," ").trim();return ct(`| ${s} |`).length===1?s:s.replace(/\\?\|/g,"\\|")},o=i=>`| ${i.join(" | ")} |`;return[o(e[0].map(n)),o(e[0].map((i,s)=>t[s]||"---")),...e.slice(1).map(i=>o(i.map(n)))].join(`
`)}var st=t=>{let e=!1;return t.trim().split(`
`).map(n=>{let o=/^\s*(?:`{3,}|~{3,})/.test(n);return o&&(e=!e),`> ${n}${o||e||!n.trim()?"":"  "}`}).join(`
`)},pe=t=>t.split(`
`).map(e=>e.replace(/^\s*> ?/,"").replace(/ {2,}$/,"")).join(`
`);function he(t){let e=t.split(`
`),[,n]=/^\s*(?:`{3,}|~{3,})\s*(.*)$/.exec(e[0])||["",""],o=Xt(t).find(i=>i.type==="code");return{info:n,text:o?o.text:""}}function fe({info:t,text:e}){let n="`".repeat(Math.max(3,...(e.match(/`+/g)||[]).map(o=>o.length+1)));return`${n}${t}
${e}
${n}`}var A=(t,e,n={})=>({title:t,match:e,same:n.same||null,wanted:n.wanted!==!1}),V={rest:!0},ft=Object.fromEntries([{id:"study",name:"Study notes",use:"Topics, key terms and a summary to revise from",theme:"aesthetic",terms:!0,revision:!0,parts:[A("Overview",/^(overview|introduction|intro)\b/i,{wanted:!1}),V,A("Examples",/^(worked )?examples?\b/i,{wanted:!1}),A("Practice questions",/^(practi[cs]e|exercises?|quiz|questions|test yourself)\b/i,{wanted:!1}),A("Summary",/^(summary|recap|key takeaways?|takeaways?|in short|tl;?dr|conclusion|final thoughts)\b/i,{wanted:!1})]},{id:"research",name:"Research paper",use:"Abstract, method, findings and references",theme:"academic",lead:"Introduction",references:!0,parts:[A("Abstract",/^(abstract|executive summary|summary|tl;?dr)\b/i,{same:/^(summary|executive summary|tl;?dr)$/i}),A("Introduction",/^(introduction|intro|background|overview|context)\b/i,{same:/^(intro|overview)$/i}),A("Methodology",/^(method|methods|methodology|approach|materials|data (collection|sources)|experimental)\b/i),V,A("Findings",/^((key |main )?(findings|results)|evidence)\b/i),A("Discussion",/^(discussion|analysis|interpretation|implications|limitations)\b/i),A("Conclusion",/^(conclusions?|final thoughts|closing|concluding|takeaways?|key takeaways?)\b/i,{same:/^(conclusions|final thoughts)$/i}),A("References",/^(references|bibliography|sources|works cited|further reading|citations)\b/i)]},{id:"business",name:"Business report",use:"Summary first, then findings and what to do",theme:"professional",parts:[A("Executive summary",/^(executive summary|summary|tl;?dr|at a glance|key takeaways?)\b/i,{same:/^(summary|tl;?dr|at a glance)$/i}),A("Background",/^(background|context|introduction|intro|overview|situation)\b/i,{same:/^(context|intro|introduction)$/i}),A("Findings",/^((key |main )?(findings|results|insights)|data|market)\b/i),V,A("Analysis",/^(analysis|discussion|swot|risks?|comparison|implications)\b/i),A("Recommendations",/^(recommend\w*|next steps|action (plan|items)|what to do|suggested)\b/i,{same:/^recommendation$/i}),A("Conclusion",/^(conclusions?|final thoughts|bottom line|closing)\b/i,{same:/^(conclusions|final thoughts|bottom line)$/i})]},{id:"guide",name:"Technical guide",use:"What you need, the steps, then fixes",theme:"technical",lead:"Introduction",contents:!0,parts:[A("Introduction",/^(introduction|intro|overview)\b/i,{same:/^(intro|overview)$/i}),A("Prerequisites",/^(prerequisites?|requirements?|before you (begin|start)|what you(’|')?ll need|setup requirements)\b/i,{same:/^(prerequisite|requirements?|before you (begin|start))$/i}),V,A("Examples",/^((code |full |complete )?examples?|sample code)\b/i,{wanted:!1}),A("Troubleshooting",/^(troubleshooting|common (errors?|issues?|problems?|mistakes?|pitfalls)|faq|debugging|if something goes wrong|pitfalls)\b/i),A("Next steps",/^(next steps|further reading|resources|conclusion|summary)\b/i,{wanted:!1})]},{id:"ebook",name:"Ebook",use:"A cover, contents and chapters",theme:"ebook",lead:"Introduction",cover:!0,contents:!0,breaks:!0,parts:[A("Introduction",/^(introduction|intro|preface|foreword|overview)\b/i,{wanted:!1}),V,A("Conclusion",/^(conclusions?|final thoughts|epilogue|afterword|closing)\b/i,{wanted:!1})]},{id:"meeting",name:"Meeting notes",use:"Discussion, decisions and action items",theme:"minimal",parts:[A("Meeting information",/^(meeting (information|info|details)|details|attendees|participants|agenda|date)\b/i,{same:/^(meeting (info|details)|details)$/i}),A("Discussion",/^(discussion|topics|notes|minutes|key points|updates?|summary|overview)\b/i,{same:/^(notes|minutes|topics|discussion points|key points)$/i}),V,{...A("Decisions",/^(key )?decisions?\b/i),lines:/^\**(?:decisions?|decided|agreed)\**\s*:/i},{...A("Action items",/^(action (items?|points?|list)|actions?|next steps|to-?dos?|follow[- ]?ups?|tasks)\b/i,{same:/^(actions?|to-?dos?|next steps|tasks|follow[- ]?ups?)$/i}),lines:/^\**(?:actions?(?: items?)?|to-?do|next step|follow[- ]?up)\**\s*:/i}]},{id:"proposal",name:"Project proposal",use:"The problem, the plan and the outcome",theme:"professional",parts:[A("Problem statement",/^((the )?problem|challenge|need|background|context)\b/i,{same:/^((the )?problem|(the )?challenge)$/i}),A("Objectives",/^(objectives?|goals?|aims?|success criteria)\b/i,{same:/^(objective|goals?|aims?)$/i}),A("Proposed solution",/^((the |our )?(proposed )?solution|proposal|approach|concept|product)\b/i,{same:/^((the |our )?solution|approach|proposal)$/i}),A("Scope",/^(scope|deliverables?|in scope|out of scope|features|mvp)\b/i),V,A("Implementation plan",/^(implementation|timeline|roadmap|milestones?|plan|phases?|schedule|budget|resources|team|next steps)\b/i,{same:/^(implementation|timeline|roadmap|plan|schedule)$/i}),A("Expected outcomes",/^((expected )?(outcomes?|results|impact|benefits)|conclusion|success metrics|roi)\b/i,{same:/^((expected )?(outcome|results)|outcomes|benefits|impact)$/i})]},{id:"cheatsheet",name:"Cheat sheet",use:"Formulas, tables and short explanations",theme:"technical",formulas:!0,condense:!0,compact:!0,parts:[V,A("Remember",/^(tips?|remember|common mistakes|pitfalls|notes?|summary|key takeaways?)\b/i,{wanted:!1})]}].map(t=>[t.id,t])),Z=t=>t.replace(/[*_`]+/g,"").trim(),tt=t=>Z(t).replace(/^(?:[^\p{L}\p{N}]+|\d+(?:\.\d+)*[.):]?\s+|(?:step|part|section|chapter)\s+\d+\s*[.:)–—-]\s*)+/iu,"").replace(/[^\p{L}\p{N})?!]+$/u,""),tn=({match:t},e)=>{let n=t&&t.exec(tt(e));if(!n)return!1;let o=tt(e).slice(n[0].length);return/^\s*(?:$|[:–—(&,/-]|(?:of|and|for|in|from|with)\b)/i.test(o)||/^intro/i.test(n[0])&&/^\s+to\b/i.test(o)},en=(t,e)=>tt(t).toLowerCase()===tt(e).toLowerCase();function nn(t){let e={level:0,children:[],blocks:[]},n=[e];for(let o of t){let i=o.blocks.filter(l=>l.type!=="rule");if(!o.level){e.blocks.push(...i);continue}for(;n[n.length-1].level>=o.level;)n.pop();let s={level:o.level,heading:o.heading,blocks:i,children:[]};n[n.length-1].children.push(s),n.push(s)}return e}function on(t){let e=[],n=null;for(let{role:o,text:i}of t){if(o==="user"){n=n?`${n}

${i}`:i;continue}let s=nn(pt(i)),l={question:n,title:null,lead:s.blocks,nodes:s.children};if(!l.lead.length&&s.children.length===1&&s.children[0].children.length){let[m]=s.children;Object.assign(l,{title:m.heading,lead:m.blocks,nodes:m.children})}e.push(l),n=null}return n&&e.push({question:n,title:null,lead:[O(st(n),"quote")],nodes:[],unanswered:!0}),e}var sn=/(?:\b(?:e\.g|i\.e|etc|vs|dr|mr|mrs|ms|fig|eq|no|approx|cf|al)|\b\p{Lu})\.$/iu;function me(t){let e=t.replace(/\s*\n\s*/g," ").trim();if(/^(?:\$\$|\\\[)/.test(e))return null;let n=e.length;for(let i of e.matchAll(/[.!?](?:["”’)*_]*)(?=\s+["“‘(*_$\\[]*[\p{Lu}\p{N}])/gu)){let s=e.slice(0,i.index+i[0].length),l=m=>(s.split(m).length-1)%2===0;if(!(sn.test(s)||!l(/\$(?!\d[\d,.]*(?:\s|$))/)||!l("`")||!l("**"))){n=s.length;break}}let o=e.slice(0,n);return!/[.!?]["”’)*_]*$/.test(o)||/\$\$|\\\[/.test(o)?null:o}var rn=t=>t.blocks.filter(e=>e.type==="paragraph"),ht=t=>t.flatMap(e=>[e,...ht(e.children)]),an=/^(?:[-*+]\s+|\d+[.)]\s+)?\*\*([^*\n]{2,60}?):?\*\*\s*(?::|–|—|\bis\b|\bare\b|\bmeans\b|\brefers to\b)\s*\S/i,ln=/^(?:step|note|example|tip|warning|important|remember|caution|question|answer|phase|day|week|\d)/i;function cn(t){let e=new Map;for(let n of t){let o=n.type==="list"?n.source.split(`
`).filter(i=>/^\S/.test(i)):n.type==="paragraph"?[n.source.replace(/\s*\n\s*/g," ")]:[];for(let i of o){let s=an.exec(i);s&&!ln.test(s[1])&&!/:$/.test(i.trim())&&!e.has(s[1].toLowerCase())&&e.set(s[1].toLowerCase(),i.replace(/^(?:[-*+]|\d+[.)])\s+/,"").trim())}}return[...e.values()]}function Pt(t,e){let n=[];return t.blocks=t.blocks.flatMap(o=>{if(o.type==="paragraph"&&e.test(o.source))return n.push(`- ${o.source.replace(/\s*\n\s*/g," ")}`),[];if(o.type!=="list")return[o];let i=o.source.split(/\n(?=(?:[-*+]|\d+[.)])\s)/),s=i.filter(l=>!e.test(l.replace(/^(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/,"")));return s.length===i.length?[o]:(n.push(...i.filter(l=>!s.includes(l)).map(l=>l.replace(/^\d+[.)]/,"-"))),s.length?[{...o,source:s.join(`
`)}]:[])}),n}var ge=/(?<!!)\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/g,dn=/(?<![(\]<"'\w])https?:\/\/[^\s<>)\]]*[^\s<>)\].,;:!?'"]/g;function un(t){let e=new Map;for(let{type:n,source:o}of t)if(n!=="code"){for(let[,i,s]of o.matchAll(ge))e.has(s)||e.set(s,Z(i));for(let[i]of o.replace(ge,"").matchAll(dn))e.has(i)||e.set(i,"")}return[...e].map(([n,o])=>o&&o!==n?`${o}. ${n}`:n)}var pn=/^(?:\$\$([\s\S]+)\$\$|\\\[([\s\S]+)\\\])[.,;]?$/;function be(t,e){let n=[],o=on(t.messages),i=o.length>1,{title:s}=t;!i&&o[0]&&o[0].title&&(s=Z(o[0].title));let l=0,m=0,g=0,w=0;for(let a of o){let{question:u}=a;if(!u)continue;l++;let r=!u.trim().includes(`
`)&&u.trim().length<=110,c=u.trim().split(/\n|(?<=[.!?:])\s/)[0].replace(/[\s:,;.]+$/,""),h=r?u.trim():c.length>8&&c.length<=150&&!/^[`>|$\\#]/.test(c)?c:`Question ${l}`;if(a.unanswered){a.title=h,r&&(a.lead=[]);continue}if(i&&!a.title&&(a.title=h,r)){m++;continue}r?w++:(a.lead=[O(st(u),"quote"),...a.lead],g++)}i&&o.forEach((a,u)=>{a.title||=u?`Part ${u+1}`:a.lead.length||a.nodes.length?s:null}),m&&n.push("Your questions became headings."),w&&n.push(w===1?"Your question itself is left out.":`${w} of your questions are left out.`),g&&n.push("Your longer questions are kept as quotes.");let p=e.parts.map(a=>({...a,found:[],taken:[]}));for(let a of o){a.nodes=a.nodes.filter(u=>{let r=p.find(c=>tn(c,u.heading));return r&&r.found.push({node:u,chapter:a}),!r});for(let u of p.filter(({lines:r})=>r)){let r={blocks:a.lead};u.taken.push(...Pt(r,u.lines)),a.lead=r.blocks;for(let c of ht(a.nodes))u.taken.push(...Pt(c,u.lines));for(let c of p)if(c.match&&!c.lines)for(let{node:h}of c.found)for(let b of ht([h]))u.taken.push(...Pt(b,u.lines))}}let d=[],y=[],k=0,S=a=>e.condense?a.map(u=>{if(u.type!=="paragraph"||u.source.length<=160)return u;let r=me(u.source);return!r||r.length>=u.source.replace(/\s*\n\s*/g," ").trim().length?u:(k++,{...u,source:r})}):a,v=(a,u,r)=>{(u||r.length)&&d.push(_({level:u?Math.min(a,6):0,heading:u||"",blocks:S(r)}))},$=(a,u,r=a.heading)=>{v(u,r,a.blocks),a.children.forEach(c=>$(c,u+1))};for(let a of p){if(a.rest){let c=p.some(({title:h,found:b})=>h===e.lead&&b.length);for(let h of o)if(!(!h.lead.length&&!h.nodes.length&&!h.unanswered)){if(i)v(1,h.title,h.lead),h.title&&!h.nodes.length&&y.push({heading:h.title,node:{blocks:h.lead,children:h.nodes}});else if(h.lead.length){let b=e.lead&&!c&&h.nodes.length?e.lead:null,T=_({level:b?1:0,heading:b||"",blocks:S(h.lead)});b?d.push(T):d.unshift(T)}for(let b of h.nodes)$(b,i?2:1),y.push({heading:b.heading,node:b})}continue}let{found:u,taken:r}=a;if(!(!u.length&&!r.length)){if(u.length===1){let[{node:c}]=u;$(c,1,a.same&&a.same.test(tt(c.heading))?a.title:c.heading)}else{(u.length||r.length)&&v(1,a.title,[]);for(let{node:c,chapter:h}of u)en(c.heading,a.title)&&!(i&&h.title)?d[d.length-1].blocks.push(...c.blocks):$({...c,children:[]},2,i&&h.title&&a.same&&a.same.test(tt(c.heading))?h.title:c.heading),c.children.forEach(b=>$(b,3))}r.length&&d[d.length-1].blocks.push(O(r.join(`
`),"list"))}}let q=d.flatMap(a=>a.blocks);if(e.terms){let a=cn(q);a.length>1&&(v(1,"Key terms",[O(a.map(u=>`- ${u}`).join(`
`),"list")]),n.push("Key terms repeats the definitions, word for word."))}if(e.revision&&y.length>1&&!p.some(({title:a,found:u})=>a==="Summary"&&u.length)){let a=y.map(({heading:u,node:r})=>{let c=[r,...ht(r.children)].flatMap(rn).map(h=>me(h.source)).find(Boolean);return c&&`- **${Z(u).replace(/[.:]$/,"")}${/[?!]$/.test(Z(u))?"":":"}** ${c}`}).filter(Boolean);a.length>1&&(v(1,"Revision summary",[O(a.join(`
`),"list")]),n.push("The revision summary repeats the first sentence of each topic, word for word."))}if(e.formulas){let a=[],u="";for(let r of d){r.heading&&(u=Z(r.heading));for(let{type:c,source:h}of r.blocks){let b=c==="math"&&pn.exec(h.trim()),T=b&&(b[1]||b[2]).trim().replace(/\s*\n\s*/g," ");T&&!/\\begin|\\\\|\\tag/.test(T)&&T.length<120&&a.push(`| ${(u||s).replace(/\|/g,"\\|")} | \\(${T}\\) |`)}}a.length>1&&(d.unshift(_({heading:"Formulas",blocks:[O(["| Topic | Formula |","|---|---|",...a].join(`
`),"table")]})),n.push("The formulas are also collected in a table at the start."))}if(e.references&&!p.some(({title:a,found:u})=>a==="References"&&u.length)){let a=un(q);a.length&&(v(1,"References",[O(a.map((u,r)=>`${r+1}. ${u}`).join(`
`),"list")]),n.push("References lists the links in the conversation. Exportly has not checked them."))}k&&n.push(`${k} ${k===1?"paragraph was":"paragraphs were"} cut to the first sentence.`);let M=p.filter(a=>a.wanted&&!a.found.length&&!a.taken.length&&!d.some(u=>u.level===1&&u.heading===a.title)).map(a=>a.title);return{title:s,kind:e.name,structured:!0,notices:n,missing:M,sections:d}}var mt={a4:["A4",595.28,841.89],letter:["Letter",612,792],legal:["Legal",612,1008]},we=Object.entries(qt).filter(([,t])=>t.family!=="modern").map(([t,e])=>({id:t,name:e.name})),rt={paper:"style",landscape:!1,font:"style",cover:null,contents:null,running:!0,pageNumbers:!0,source:!0,images:!0};function ye(t,e,n){let o={...t.page};mt[e.paper]&&([,o.width,o.height]=mt[e.paper]),e.landscape&&([o.width,o.height]=[o.height,o.width]);let i={...t,page:o};return e.font!=="style"&&qt[e.font]&&(i.font={...t.font,text:e.font,display:void 0}),n&&n.compact&&(o.side*=.72,o.top*=.86,i.size=Object.fromEntries(Object.entries(t.size).map(([s,l])=>[s,Math.max(s==="code"?7.5:7.75,l*(s==="title"?.72:.86))])),i.leading={...t.leading,body:t.leading.body-.12},i.titleSpace=0,i.titleGap=Math.min(18,t.titleGap),i.dense=!0),o.content=o.width-2*o.side,i}var Rt=(t,e)=>({cover:t.cover??!!(e&&e.cover),contents:t.contents??!!(e&&e.contents),breaks:!!(e&&e.breaks),header:t.running,pageNumbers:t.running&&t.pageNumbers,source:t.source});var B=(t,e={},...n)=>{let o=Object.assign(document.createElement(t),e);return o.append(...n),o},hn={up:"M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2",down:"M8 3v9.5M3.8 8.5 8 12.7l4.2-4.2",remove:"M4 4l8 8M12 4l-8 8"},gt=(t,e,n)=>{let o=B("button",{type:"button",className:"icon",title:e,onclick:n});return o.setAttribute("aria-label",e),o.innerHTML=`<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="${hn[t]}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,o},X=(t,e)=>B("button",{type:"button",className:"plain",textContent:t,onclick:e}),fn={typed:"Question",paragraph:"Paragraph",list:"List",quote:"Quote",math:"Equation (LaTeX)",image:"Picture",rule:"Line",code:"Code",table:"Table"},xe=CSS.supports("field-sizing","content"),bt=class{constructor(e,n){this.element=e,this.onChange=n,this.sections=[]}show(e){this.sections=e;let n=this.element.scrollTop;this.element.replaceChildren(...e.map((o,i)=>this.section(o,i)),...e.length?[]:[B("p",{className:"empty",textContent:"This document is empty."}),X("Add section",()=>this.addSection(null))]),this.element.scrollTop=n}restructure(e,n){if(e===this.sections)return;this.show(e),this.onChange(e,null);let o=n&&this.element.querySelector(n);o?(o.focus({preventScroll:!0}),o.scrollIntoView({block:"nearest"})):this.element.focus({preventScroll:!0})}edit(e,n,o){this.sections=this.sections.map(i=>i.id===e?n(i):i),this.onChange(this.sections,o)}editBlock(e,n,o){this.edit(e,i=>({...i,blocks:i.blocks.map(s=>s.id===n?{...s,source:o}:s)}),n)}changeBlocks(e,n,o){this.restructure(this.sections.map(i=>i.id===e?{...i,blocks:n(i.blocks)}:i),o)}addSection(e){let n=e?this.sections.find(({id:s})=>s===e):null,o=_({level:Math.max(1,n?n.level:1),blocks:[O()]}),i=e?this.sections.indexOf(n)+1:0;this.restructure([...this.sections.slice(0,i),o,...this.sections.slice(i)],`[data-id="${o.id}"] .heading`)}section(e,n){let o=e.heading||(e.role==="user"?"Your question":"Text without a heading"),i=`[data-id="${e.id}"]`,s=B("input",{type:"checkbox",checked:e.included,title:"Include in the document",onchange:()=>this.restructure(de(this.sections,e.id,s.checked),`${i} [type=checkbox]`)});s.setAttribute("aria-label",`Include “${o}” in the document`);let l=e.level?B("input",{type:"text",className:"heading",value:e.heading,placeholder:"Heading",oninput:()=>this.edit(e.id,p=>({...p,heading:l.value}),e.id)}):B("p",{className:"heading",textContent:o});e.level&&l.setAttribute("aria-label","Heading");let m=(p,d)=>()=>this.restructure(le(this.sections,e.id,p),`${i} .${d}`),g=B("div",{className:"tools"},gt("up","Move up",m(-1,"up")),gt("down","Move down",m(1,"down")),gt("remove","Delete section",()=>this.restructure(ce(this.sections,e.id),null)));g.children[0].classList.add("up"),g.children[1].classList.add("down"),g.children[0].disabled=n===0;let w=B("section",{className:"part"},B("div",{className:"part-head"},s,l,g),...e.blocks.map(p=>this.block(e,p)),B("div",{className:"part-add"},X("Add text",()=>{let p=O();this.changeBlocks(e.id,d=>[...d,p],`[data-block="${p.id}"] textarea`)}),X("Add section",()=>this.addSection(e.id))));return w.dataset.id=e.id,w.dataset.level=Math.min(e.level,4),w.toggleAttribute("data-left-out",!e.included),w}block(e,n){let o=fn[n.type]||"Text",i=n.type==="table"?this.table(e,n):n.type==="code"?this.code(e,n):n.type==="quote"?this.area(pe(n.source),o,l=>this.editBlock(e.id,n.id,st(l))):this.area(n.source,o,l=>this.editBlock(e.id,n.id,l)),s=B("div",{className:"block"},i,gt("remove",`Delete ${o.toLowerCase().replace(" (latex)","")}`,()=>this.changeBlocks(e.id,l=>l.filter(({id:m})=>m!==n.id),`[data-id="${e.id}"] .part-add button`)));return s.dataset.block=n.id,s.dataset.type=n.type,s}area(e,n,o){let i=B("textarea",{value:e,rows:1,spellcheck:n!=="Code"&&!n.startsWith("Equation")});i.setAttribute("aria-label",n),n==="Paragraph"&&(i.placeholder="Write something");let s=()=>{!xe&&i.isConnected&&(i.style.height="auto",i.style.height=`${i.scrollHeight}px`)};return xe||requestAnimationFrame(s),i.oninput=()=>{s(),o(i.value)},i}code(e,n){let{info:o,text:i}=he(n.source);return this.area(i,"Code",s=>this.editBlock(e.id,n.id,fe({info:o,text:s})))}table(e,n){let o=ue(n.source),i=[0,0],s=()=>this.editBlock(e.id,n.id,Et(o)),l=p=>()=>{p(),this.changeBlocks(e.id,d=>d.map(y=>y.id===n.id?{...y,source:Et(o)}:y),`[data-block="${n.id}"] input`)},[m]=o.rows,g=B("table",{},B("tbody",{},...o.rows.map((p,d)=>B("tr",{},...p.map((y,k)=>{let S=B("input",{type:"text",value:y,onfocus:()=>{i=[d,k]},oninput:()=>{p[k]=S.value,s()}});return S.setAttribute("aria-label",d?`Row ${d}, column ${k+1}`:`Column heading ${k+1}`),B(d?"td":"th",{},S)}))))),w=B("div",{className:"table-tools"},X("Add row",l(()=>o.rows.splice(i[0]+1,0,m.map(()=>"")))),X("Add column",l(()=>{o.rows.forEach(p=>p.splice(i[1]+1,0,"")),o.rule.splice(i[1]+1,0,"---")})),X("Delete row",l(()=>{i[0]&&o.rows.splice(i[0],1)})),X("Delete column",l(()=>{m.length>1&&(o.rows.forEach(p=>p.splice(i[1],1)),o.rule.splice(i[1],1))})));return w.onmousedown=p=>p.preventDefault(),B("div",{className:"grid"},B("div",{className:"grid-scroll"},g),w)}};var $e=()=>import("./pdf-UOAHICMJ.js"),ve=()=>import("./docx-MFO5ZZXR.js"),ke=()=>import("./markdown-3IIG7KVQ.js"),mn=t=>/[\p{C}\p{Z}]/u.test(t)?`U+${t.codePointAt(0).toString(16).toUpperCase().padStart(4,"0")}`:t,wt=[{id:"pdf",name:"PDF",use:"Share or print",extension:"pdf",prepare:async({laid:t})=>(await $e()).loadFonts(t),async render(t,{laid:e,onProgress:n}){let{blob:o,pages:i,missing:s}=await(await $e()).renderPdf(t,e,n),l=s.length?[`The document fonts have no letter shape for these characters, so they are left blank: ${s.slice(0,20).map(mn).join(" ")}`]:[];return{blob:o,pages:i,notes:l}}},{id:"docx",name:"Word",use:"Keep editing",extension:"docx",prepare:async({model:t},e)=>Promise.all((await ve()).fontFiles(t.theme).map(e)),async render(t,{loadAsset:e,laid:n}){return{blob:await(await ve()).renderDocx(t,e,n?n.headings:[])}}},{id:"md",name:"Markdown",use:"For notes",extension:"md",prepare:ke,async render(t){return{blob:new Blob([(await ke()).renderMarkdown(t)],{type:"text/markdown;charset=utf-8"})}}}];var Se={ja:["jp","sc","kr"],ko:["kr","sc","jp"],"zh-Hans":["sc","jp","kr"]};function Lt(t,e){let n=["arabic","hebrew","devanagari","bengali","tamil","telugu","thai","gujarati","gurmukhi","kannada","malayalam",...Se[e]||Se["zh-Hans"]].map(o=>"noto-sans-"+o);return[t,"noto-sans",...n,"noto-sans-math","noto-sans-symbols","noto-sans-symbols-2","noto-emoji"].map(o=>`'Doc ${o}'`).join(",")}function Ce({theme:t,language:e}){let{page:n,font:o,size:i,leading:s,ink:l,soft:m,line:g,tint:w,accent:p,link:d,syntax:y,track:k,radius:S}=t,v=`${Lt(o.text,e)},sans-serif`,$=o.display?`${Lt(o.display,e)},sans-serif`:v,q=`${Lt(o.mono,e)},monospace`;return`
*{box-sizing:border-box}
/* a high-contrast mode would set white text here, and the document would come out blank */
*{forced-color-adjust:none}
html{color-scheme:light only;-webkit-text-size-adjust:none;text-size-adjust:none;font-variant-emoji:text}
body{margin:0;background:#fff;color:#${l};font:400 ${i.body}pt/${s.body} ${v};width:${n.width}pt;padding:${n.top}pt ${n.side}pt ${n.bottom}pt;overflow-wrap:anywhere;font-synthesis:none;font-variant-ligatures:none}
h1,h2,h3,h4,h5,h6,p,dl,dd,figure,blockquote,pre,ul,ol,table{margin:0;padding:0}
main>*+*,.start>*+*,section>*+*,blockquote>*+*,li>*+*{margin-top:8.5pt}

header{padding-top:${t.titleSpace}pt;margin-bottom:${t.titleGap}pt}
${t.headRule?`header{padding-bottom:14pt;border-bottom:1.5pt solid #${p}}`:""}
${t.centred?"header{text-align:center}header dl div{justify-content:center;gap:6pt}header dt{flex:none}":""}
h1,h2,h3,h4,h5,h6{color:#${p};font-family:${$}}
h1{font-size:${i.title}pt;line-height:${s.title};font-weight:700;letter-spacing:${k}em;text-wrap:balance}
dl{margin-top:14pt;font-size:${i.small}pt;line-height:1.5;color:#${m}}
dl div{display:flex;gap:12pt}
dt{flex:0 0 46pt;font-weight:600;color:#${l}}
dd{min-width:0}

.cover{padding-top:${Math.round((n.height-n.top-n.bottom)*.27)}pt}
.cover h1{font-size:${(i.title*1.28).toFixed(1)}pt}
.kind{margin-top:12pt;font-size:${i.h2}pt;line-height:1.35;color:#${m}}
.cover dl{margin-top:26pt}
.contents-title{font-family:${$};font-size:${i.h1}pt;font-weight:700;line-height:1.3;color:#${p};margin-bottom:14pt}
.contents+*{margin-top:30pt}
.entry{display:flex;gap:16pt;justify-content:space-between;line-height:1.4}
.contents .entry{margin-top:5.5pt}.contents .depth0{margin-top:10pt;font-weight:600}.depth1{padding-left:14pt}
.on-page{flex:none;min-width:2.4em;text-align:right;color:#${m};font-weight:400;font-variant-numeric:tabular-nums}
main>.new-page,.start>.new-page{margin-top:36pt}
h2,h3,h4,h5,h6{line-height:${s.heading};text-wrap:balance}
.h1{font-size:${i.h1}pt;font-weight:700;letter-spacing:-.01em}
.h2{font-size:${i.h2}pt;font-weight:700;letter-spacing:-.006em}
.h3{font-size:${i.h3}pt;font-weight:700}
.h4{font-size:${i.h4}pt;font-weight:700;color:#${m}}
*+.h1{margin-top:28pt}*+.h2{margin-top:23pt}*+.h3{margin-top:18pt}*+.h4{margin-top:14pt}
.speaker+.h1,.speaker+.h2,.speaker+.h3,.speaker+.h4{margin-top:8pt}
.h1+*,.h2+*{margin-top:8pt}.h3+*,.h4+*{margin-top:5pt}

main>section+section,.start>section+section{margin-top:20pt}
.answer+.question{margin-top:34pt}
.speaker{font-size:${i.small}pt;font-weight:600;color:#${m};margin-bottom:-4pt}
.question p:not(.speaker,.language){white-space:pre-wrap}
${{panel:`.question{background:#${w};border-radius:${S}pt;padding:11pt 14pt 13pt}.question .code,.question p code{background:#fff}`,plain:"",rules:`.question{border-top:.75pt solid #${m};border-bottom:.75pt solid #${m};padding:12pt 0 14pt}`,edge:`.question{border-left:3pt solid #${d};padding:1pt 0 2pt 13pt}`}[t.question]}
${{spaced:"",justified:".start>p,main>p,.answer>p:not(.speaker){text-align:justify}",indented:".answer>p:not(.speaker)+p,main>p+p,.start>p+p{margin-top:0;text-indent:15pt}"}[t.prose]}

strong{font-weight:700}em{font-style:italic}
a{color:#${d};text-decoration:underline;text-decoration-thickness:.6pt;text-underline-offset:2pt}
code{font-family:${q};font-size:.86em}
p code,li code,td code,th code,h2 code,h3 code,h4 code{background:#${w};padding:.08em .28em;border-radius:2pt}

ul,ol{padding-left:19pt;list-style:none}
li{position:relative}
.marker{position:absolute;right:calc(100% + 5pt);white-space:nowrap;color:#${m};font-variant-numeric:tabular-nums}
.marker.box{color:#${l}}
.marker+*{margin-top:0}
.tight>li+li{margin-top:3.5pt}.loose>li+li{margin-top:8.5pt}
.tight>li>*+ul,.tight>li>*+ol{margin-top:3.5pt}

.code{background:#${w};border-radius:${S}pt;padding:10pt 12pt}
.language{font-size:${i.small-1}pt;font-weight:600;color:#${m};line-height:1.3;margin-bottom:5pt}
.language+pre{margin-top:0}
${t.code==="frame"?`.code{background:#fff;border:.75pt solid #${g};border-radius:0;padding:0}.code pre{padding:9pt 11pt}.language{background:#${w};border-bottom:.75pt solid #${g};padding:4.5pt 11pt;margin:0}`:""}
pre{white-space:pre-wrap;direction:ltr;text-align:left}
pre code{background:none;padding:0;border-radius:0;font-size:${i.code}pt;line-height:${s.code};display:block}
.keyword{color:#${y.keyword};font-weight:700}.string{color:#${y.string}}.number{color:#${y.number}}
.comment{color:#${y.comment};font-style:italic}.title{color:#${y.title}}
*+.code,.code+*,*+table,table+*,*+figure,figure+*,*+blockquote,blockquote+*,*+.missing,.missing+*{margin-top:13pt}
${t.dense?"main>*+*,.start>*+*{margin-top:5.5pt}*+.h1{margin-top:17pt}*+.h2{margin-top:14pt}*+.h3{margin-top:11pt}.equation{margin:7pt 0}*+.code,.code+*,*+table,table+*{margin-top:8pt}.code{padding:7pt 9pt}td,th{padding-block:3.5pt}":""}

blockquote{border-left:2.25pt solid #${m};padding-left:13pt;color:#${m}}

table{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0;font-size:${i.table}pt;line-height:${s.table};font-variant-numeric:tabular-nums lining-nums}
th,td{padding:5.5pt var(--side);text-align:left;vertical-align:top;border:0 solid #${g};border-bottom-width:.6pt}
th{background:#${w};font-weight:700;border-bottom:1.1pt solid #${m};vertical-align:bottom}
${t.table==="grid"?"th,td{border-right-width:.6pt}th:first-child,td:first-child{border-left-width:.6pt}th{border-top-width:.6pt}":`th{border-top:1.1pt solid #${m}}tbody tr:last-child td{border-bottom:1.1pt solid #${m}}${t.head==="plain"?"th{background:none}th:first-child,td:first-child{padding-left:0}th:last-child,td:last-child{padding-right:0}":""}`}
${t.head==="fill"?`th{background:#${p};color:#fff;border-color:#${p}}`:""}
[dir=rtl]{text-align:right}
.right{text-align:right}.center{text-align:center}

.katex{font-size:${1.1}em}
.glue{white-space:nowrap}
.equation{text-align:center;margin:13pt 0}
.equation .katex-display,.equation .katex-display>.katex{margin:0;white-space:normal;text-align:center}
.equation .katex-display>.katex>.katex-html>.base{margin:1.5pt 0}
.equation .katex-display>.katex>.katex-html>.tag{position:relative;display:inline-block;margin-left:2em}
p .katex,li .katex,td .katex{white-space:normal}

figure{text-align:center}
img{max-width:100%;max-height:${Math.round((n.height-n.top-n.bottom)*.72)}pt;width:auto;height:auto;object-fit:contain;vertical-align:middle}
td img{max-height:140pt}
figcaption{margin-top:6pt;font-size:${i.small}pt;line-height:1.45;color:#${m}}
.missing{border:.75pt dashed #${m};border-radius:${S}pt;padding:7pt 10pt;font-size:${i.small}pt;color:#${m}}
span.missing{display:inline-block;padding:2pt 5pt}
hr{border:0;border-top:.6pt solid #${g};margin:22pt 0}
.running{position:absolute;left:0;top:-200pt;white-space:pre;font-size:${i.small-.75}pt;line-height:1.3;color:#${m};font-variant-numeric:tabular-nums}
.running.attribution{font-size:${t.attribution}pt}
`}var R=t=>String(t).replace(/[\u0000-\u0008\u000b-\u001f\ufe0f]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),Te=t=>(t&&t.text&&!t.code&&!t.href&&/^[.,;:!?)\u2019\u201d]+(?=\s|$)/.exec(t.text)||[""])[0],Bt=t=>Zt(t)?' dir="rtl"':"";function Ae(t,{assets:e="/assets/doc/"}={}){let n=t.turns.some(r=>r.role==="user"),o={images:t.images},{options:i}=t,s=i.contents?Qt(t):[],l=new Map(s.map(({block:r},c)=>[r,c])),m=i.breaks&&Math.min(...t.turns.flatMap(r=>r.blocks).filter(r=>r.type==="heading").map(r=>r.level)),g=(r,c)=>r.map((h,b)=>{if(h.math!==void 0){let E=Te(r[b+1]);return E?`<span class="glue">${w(h.math,!1)}${R(E)}</span>`:w(h.math,!1)}if(h.image)return p({...h.image},"span");let T=b&&r[b-1].math!==void 0?Te(h):"",C=R(h.text.slice(T.length)).replace(/\n/g,"<br>");return c&&!h.code&&(C=C.replace(/(?<=\w\/)(?=\w)/g,"<wbr>")),h.code&&(C=`<code>${C}</code>`),h.strike&&(C=`<s>${C}</s>`),h.italic&&(C=`<em>${C}</em>`),h.bold&&(C=`<strong>${C}</strong>`),h.href?`<a href="${R(h.href)}">${C}</a>`:C}).join(""),w=(r,c)=>{let h=Jt(r,c);return h.error?c?`<div class="code"><pre><code>${R(r)}</code></pre></div>`:`<code>${R(r)}</code>`:c?`<div class="equation" role="math" aria-label="${R(r)}">${h.html}</div>`:`<span role="math" aria-label="${R(r)}">${h.html}</span>`},p=(r,c)=>{let h=o.images.get(r.src);if(!h||h.error){let T=Tt(r.src),C=R(ne(r,h));return`<${c} class="missing">${C}${T?` <a href="${R(T)}">${R(T)}</a>`:""}</${c}>`}let b=`<img src="${h.url}" alt="${R(r.alt)}" width="${h.width}" height="${h.height}">`;return c==="span"?b:`<figure>${b}${r.alt?`<figcaption>${R(r.alt)}</figcaption>`:""}</figure>`},d=r=>{let{shares:c,scale:h,side:b}=te(r,t.theme),T=(C,E)=>C.map((j,N)=>`<${E}${r.align[N]&&r.align[N]!=="left"?` class="${r.align[N]}"`:""}${Bt(j)}>${g(j,!0)}</${E}>`).join("");return`<table style="--side:${b}pt;font-size:${(t.theme.size.table*h).toFixed(2)}pt"><colgroup>${c.map(C=>`<col style="width:${(C*100).toFixed(2)}%">`).join("")}</colgroup><thead><tr>${T(r.head,"th")}</tr></thead><tbody>${r.rows.map(C=>`<tr>${T(C,"td")}</tr>`).join("")}</tbody></table>`},y=r=>{let c=oe(r.lang),h=ie(r.text.replace(/\t/g,"    "),r.lang).map(b=>b.kind?`<span class="${b.kind}">${R(b.text)}</span>`:R(b.text)).join("");return`<div class="code">${c?`<p class="language">${R(c)}</p>`:""}<pre><code>${h||" "}</code></pre></div>`},k=(r,c)=>{let h=r.items.map((C,E)=>`<li>${C.checked!==void 0?`<span class="marker box">${C.checked?"☑":"☐"}</span>`:`<span class="marker">${r.ordered?`${r.start+E}.`:"•–"[c%2]}</span>`}${$(C.blocks,c+1)}</li>`).join(""),b=r.ordered?"ol":"ul",T=String(r.start+r.items.length-1).length;return`<${b} class="${r.tight?"tight":"loose"}"${r.ordered&&T>2?` style="padding-left:${T*.62+1}em"`:""}>${h}</${b}>`},S=r=>t.turns[0].blocks[0]===r,v={heading:r=>`<h${Math.min(r.level+1,6)} class="h${Math.min(r.level,4)}${r.level===m&&!S(r)?" new-page":""}"${l.has(r)?` data-entry="${l.get(r)}"`:""}${Bt(r.inline)}>${g(r.inline)}</h${Math.min(r.level+1,6)}>`,paragraph:r=>`<p${Bt(r.inline)}>${g(r.inline)}</p>`,quote:(r,c)=>`<blockquote>${$(r.blocks,c)}</blockquote>`,math:r=>w(r.tex,!0),image:r=>p(r,"p"),rule:()=>"<hr>",list:k,table:d,code:y},$=(r,c=0)=>r.map(h=>v[h.type](h,c)).join(`
`),q=t.turns.map(r=>{if(!n)return $(r.blocks);let c=r.role==="user";return`<section class="${c?"question":"answer"}"><p class="speaker">${c?"You":R(t.assistant)}</p>
${$(r.blocks)}</section>`}).join(`
`),M=Tt(t.source),a=s.length?`<nav class="contents${i.cover?" new-page":""}"><p class="contents-title">Contents</p>${s.map(({block:r,depth:c},h)=>`<p class="entry depth${c}" data-goes-to="${h}"><span>${g(r.inline.map(b=>({...b,href:void 0})))}</span><span class="on-page"></span></p>`).join("")}</nav>`:"",u=q&&(i.cover||a&&i.breaks)?`<div class="new-page start">${q}</div>`:q;return`<!doctype html>
<html lang="${t.language||"en"}"${t.rtl?' dir="rtl"':""}>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src blob: data:; base-uri 'self'">
<base target="_blank">
<title>${R(t.title)}</title>
<link data-own rel="stylesheet" href="${e}fonts.css">
<link data-own rel="stylesheet" href="${e}katex/katex.css">
<style data-own>${Ce(t)}</style>
<meta name="darkreader-lock">
</head>
<body>
<header${i.cover?' class="cover"':""}>
<h1 dir="auto">${R(t.title)}</h1>
${i.cover&&t.kind?`<p class="kind">${R(t.kind)}</p>`:""}
<dl>
${i.source?`<div><dt>Source</dt><dd>${M?`<a href="${R(M)}">${R(t.source)}</a>`:R(bn(t.source))}</dd></div>`:""}
<div><dt>Exported</dt><dd>${ee(t.exportedAt)}</dd></div>
</dl>
</header>
<main>
${a}
${u}
</main>
</body>
</html>`}var bn=t=>t.charAt(0).toUpperCase()+t.slice(1);function qe(t){for(let e of t.querySelectorAll(".equation")){let n=e.querySelector(".katex"),o=Math.max(...[...e.querySelectorAll(".katex-html > .base")].map(s=>s.getBoundingClientRect().width)),i=e.getBoundingClientRect().width;o>i&&(n.style.fontSize=`${Math.max(.3,i/o*.98)*1.1}em`)}}var wn=/[\u0300-\u036f\u0590-\u08ff\u0900-\u0dff\u0e00-\u0eff\u0f00-\u109f\u1780-\u17ff\u200c\u200d\u20d0-\u20ff\ufb1d-\ufdff\ufe70-\ufeff\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]/u;function Me(t,e){let n=t.defaultView,o=[],i=t.createRange(),s=a=>{let u=(/rgba?\(([^)]+)\)/.exec(a)||["",""])[1].split(/[\s,/]+/).map(Number);return u.length<3||u[3]===0?null:u.slice(0,3).map(r=>r/255)},l=e.match(/../g).map(a=>parseInt(a,16)/255),m=String(s(n.getComputedStyle(t.body).color))!==String(l),g=new Map,w=t.createElement("div");w.style.cssText="position:absolute;left:0;top:-400px;white-space:pre;line-height:normal",t.body.append(w);let p=a=>{let u=`${a.fontStyle} ${a.fontWeight} ${a.fontSize} ${a.fontFamily}`;return g.has(u)||(w.style.font=u,w.innerHTML='x<span style="display:inline-block;width:0;height:0"></span>',i.selectNodeContents(w.firstChild),g.set(u,w.lastChild.getBoundingClientRect().bottom-i.getBoundingClientRect().top)),g.get(u)},d=(a,u,r)=>{let c=a.data,h=m?l:s(u.color);if(!h)return;let b={family:u.fontFamily,size:parseFloat(u.fontSize),weight:Number(u.fontWeight),style:u.fontStyle},T=(C,E,j)=>{let N=c.slice(C,E);o.push({type:wn.test(N)?"shaped":"text",text:N,font:b,colour:h,baseline:p(u),rtl:u.direction==="rtl",x:j.left,top:j.top,bottom:j.bottom,width:j.width,link:r})};for(let C of c.matchAll(/[^\s\u200b]+/g)){let E=C.index,j=E+C[0].length;i.setStart(a,E),i.setEnd(a,j);let N=[...i.getClientRects()].filter(D=>D.width||D.height);if(!N.length)continue;if(N.length===1){T(E,j,N[0]);continue}let W=E,L=null;for(let D=E;D<j;){let nt=c.codePointAt(D)>65535?2:1;i.setStart(a,D),i.setEnd(a,D+nt);let z=i.getBoundingClientRect();L&&Math.abs(z.top-L.top)>1&&z.width&&(T(W,D,L),W=D,L=null),(z.width||!L)&&(L=L?{left:Math.min(L.left,z.left),top:L.top,bottom:L.bottom,right:Math.max(L.right,z.right)}:{left:z.left,top:z.top,bottom:z.bottom,right:z.right},L.width=L.right-L.left),D+=nt}T(W,j,L)}},y=(a,u)=>{let r=m?null:s(u.backgroundColor),c=["Top","Right","Bottom","Left"].map(b=>({width:u[`border${b}Style`]==="none"?0:parseFloat(u[`border${b}Width`]),dashed:u[`border${b}Style`]==="dashed",colour:m?l:s(u[`border${b}Color`])}));if(!r&&!c.some(b=>b.width&&b.colour))return;let h=u.display==="inline"?[...a.getClientRects()]:[a.getBoundingClientRect()];for(let b of h){let T={x:b.left,top:b.top,bottom:b.bottom,width:b.width};r&&b.width&&b.height&&o.push({...T,type:"box",colour:r,radius:parseFloat(u.borderTopLeftRadius)||0,inline:u.display==="inline"});let[C,E,j,N]=c,W=(L,D,nt,z,Kt)=>{L.width&&L.colour&&z>0&&Kt>0&&o.push({type:"box",colour:L.colour,dashed:L.dashed,x:D,top:nt,bottom:nt+Kt,width:z,radius:0,edge:!0})};W(C,b.left,b.top,b.width,C.width),W(j,b.left,b.bottom-j.width,b.width,j.width),W(N,b.left,b.top,N.width,b.height),W(E,b.right-E.width,b.top,E.width,b.height)}},k=(a,u)=>{let r=a.getBoundingClientRect();for(let c=a.parentElement;c&&!c.classList.contains("katex");c=c.parentElement)if(n.getComputedStyle(c).overflowX!=="visible"){let h=c.getBoundingClientRect(),b=Math.max(r.left,h.left);r={left:b,top:r.top,bottom:r.bottom,width:Math.min(r.left+r.width,h.right)-b}}for(let c of a.querySelectorAll("path,line")){let{a:h,b,c:T,d:C,e:E,f:j}=c.getScreenCTM(),N=W=>c[W].baseVal.value;o.push({type:"path",d:c.tagName==="path"?c.getAttribute("d"):`M${N("x1")} ${N("y1")}L${N("x2")} ${N("y2")}`,stroke:c.tagName==="line"?parseFloat(n.getComputedStyle(c).strokeWidth)||1:0,matrix:[h,b,T,C,E,j],colour:m?l:s(u.color),x:r.left,top:r.top,bottom:r.bottom,width:r.width})}},S=(a,u)=>{let r=n.getComputedStyle(a);if(!(r.display==="none"||r.visibility==="hidden"||a.classList.contains("running"))&&!(r.opacity==="0"||r.color==="rgba(0, 0, 0, 0)")){if(a.tagName==="A"){u=a.href;for(let c of a.getClientRects()){let h=c.top+p(r)+parseFloat(r.fontSize)*.16;o.push({type:"box",colour:s(r.color),x:c.left,top:h,bottom:h+.8,width:c.width,radius:0,edge:!0,link:u,linkTop:c.top,linkBottom:c.bottom})}}if(a.tagName==="S")for(let c of a.getClientRects()){let h=c.top+p(r)-parseFloat(r.fontSize)*.27;o.push({type:"box",colour:s(r.color),x:c.left,top:h,bottom:h+.9,width:c.width,radius:0,edge:!0})}if(a.tagName==="IMG"){let c=a.getBoundingClientRect();o.push({type:"image",element:a,alt:a.alt,x:c.left,top:c.top,bottom:c.bottom,width:c.width});return}if(a.tagName.toLowerCase()==="svg"){k(a,r);return}if(y(a,r),a.dataset.goesTo){let c=a.getBoundingClientRect();o.push({type:"link",entry:Number(a.dataset.goesTo),x:c.left,top:c.top,bottom:c.bottom,width:c.width,edge:!0})}for(let c of a.childNodes)c.nodeType===3?d(c,r,u):c.nodeType===1&&S(c,u)}};S(t.querySelector("header"),null),S(t.querySelector("main"),null);let v=-t.body.getBoundingClientRect().top;for(let a of o)a.top+=v,a.bottom+=v,a.matrix&&(a.matrix[5]+=v),a.linkTop!==void 0&&(a.linkTop+=v,a.linkBottom+=v);let $=(a,u="")=>{let r=o.length,c=Object.assign(t.createElement("div"),{className:`running ${u}`,textContent:a});t.body.append(c),d(c.firstChild,n.getComputedStyle(c),null);let h=c.getBoundingClientRect().width,b=c.getBoundingClientRect().top;return c.remove(),{width:h,items:o.splice(r).map(T=>({...T,bottom:T.bottom-b,top:0}))}},q=t.querySelector("header").getBoundingClientRect().top+v,M={items:o,running:$,start:q,...yn(t,o,v)};return w.remove(),M}function yn(t,e,n){let o=(p,d)=>[p+n,d+n],i=e.filter(p=>!["box","path","link"].includes(p.type)).map(p=>[p.top,p.bottom]);for(let p of t.querySelectorAll(".katex-html>.base")){let d=p.getBoundingClientRect();i.push(o(d.top,d.bottom))}let s=[],l=p=>parseFloat(t.defaultView.getComputedStyle(p).lineHeight);for(let p of t.querySelectorAll("tr,figure,.equation,.missing,header")){let d=p.getBoundingClientRect();s.push(o(d.top,d.bottom))}for(let p of t.querySelectorAll("p,pre,figcaption")){let d=p.getBoundingClientRect(),y=l(p.querySelector("code")&&p.tagName==="PRE"?p.firstChild:p);d.height<y*3.9?s.push(o(d.top,d.bottom)):s.push(o(d.top,d.top+y*1.9),o(d.bottom-y*1.9,d.bottom))}for(let p of t.querySelectorAll(".code")){let d=p.getBoundingClientRect();s.push(o(d.top,d.height<260?d.bottom:d.top+60))}for(let p of t.querySelectorAll("h2,h3,h4,h5,h6,.speaker,.language")){let d=p.nextElementSibling;d&&s.push(o(p.getBoundingClientRect().top,d.getBoundingClientRect().top+Math.min(d.getBoundingClientRect().height,44)))}for(let p of t.querySelectorAll(".question,blockquote")){let d=p.getBoundingClientRect();s.push(o(d.top,d.top+40),o(d.bottom-30,d.bottom))}for(let p of t.querySelectorAll(".equation")){let d=p.previousElementSibling;d&&d.tagName==="P"&&s.push(o(d.getBoundingClientRect().bottom-30,p.getBoundingClientRect().bottom))}let m=[...t.querySelectorAll("table")].map(p=>{let d=p.tHead.getBoundingClientRect(),y=p.getBoundingClientRect();return y.height<260?s.push(o(y.top,y.bottom)):p.rows[1]&&s.push(o(d.top,p.rows[1].getBoundingClientRect().bottom)),{top:d.top+n,headBottom:d.bottom+n,bottom:y.bottom+n,height:d.height}}),g=[...t.querySelectorAll("h1,h2,h3,h4,h5,h6")].map(p=>({level:Number(p.tagName[1]),text:p.textContent.replace(/\s+/g," ").trim(),top:p.getBoundingClientRect().top+n,entry:p.dataset.entry?Number(p.dataset.entry):null})),w=[...t.querySelectorAll(".new-page")].map(p=>p.getBoundingClientRect().top+n-10);return{lines:i,groups:s,tables:m,headings:g,breaks:w}}function Ee({items:t,lines:e,groups:n,tables:o,breaks:i=[],start:s},l){let m=S=>{let v=S.map(q=>[...q]).sort((q,M)=>q[0]-M[0]),$=[];for(let q of v){let M=$[$.length-1];M&&q[0]<M[1]-.5?M[1]=Math.max(M[1],q[1]):$.push(q)}return $},g=m(e),w=m([...e,...n]),p=(S,v)=>{let $=0,q=S.length-1;for(;$<=q;){let M=$+q>>1;if(S[M][1]<=v+.01)$=M+1;else if(S[M][0]>=v-.01)q=M-1;else return S[M]}return null},d=t.filter(S=>!S.edge).map(S=>S.top).sort((S,v)=>S-v),y=Math.max(...t.map(S=>S.bottom)),k=[];for(s=Math.min(s,d[0]??s);s<y-.5;){let S=k.length?o.find(u=>s>=u.headBottom-1&&s<u.bottom-1&&u.height<l*.4):null,v=l-(S?S.height:0),$=s+v;if($>=y)$=y;else{let u=p(w,$),r=p(g,$);if(u&&u[0]>s+v*.3)$=u[0];else if(r&&r[0]>s+1)$=r[0];else{let c=n.filter(h=>h[0]<$&&h[1]>$&&h[0]>s+1&&h[1]-h[0]<v).map(h=>h[0]);c.length&&($=Math.max(Math.min(...c),s+1))}}let q=i.find(u=>u>s+1&&u<$);q&&($=q);let M=d.find(u=>u>=$-.5);M===void 0&&(M=y);let a=o.find(u=>$>u.headBottom+1&&$<u.bottom-1);k.push({start:s,end:$,table:S}),s=a?$:Math.max($,M)}return k}var P=.75;async function jt(t){let e=document.createElement("iframe");e.setAttribute("sandbox","allow-same-origin"),e.setAttribute("aria-hidden","true"),e.tabIndex=-1,e.style.cssText=`position:fixed;left:-10000px;top:0;width:${Math.ceil(t.theme.page.width/P)}px;height:1200px;border:0;visibility:hidden`,e.srcdoc=Ae(t);let n=new Promise(o=>{e.onload=o});document.body.append(e);try{await n;let o=e.contentDocument;await o.fonts.ready,await Promise.all([...o.images].map(l=>l.decode().catch(()=>{}))),qe(o);let i=Pe(t,o),s=o.querySelectorAll(".on-page");if(s.length){for(let{entry:l,page:m}of i.headings)l!==null&&(s[l].textContent=m+1);i=Pe(t,o)}return{doc:o,...i,dispose:()=>e.remove()}}catch(o){throw e.remove(),o}}function xn(t){for(let e of t.querySelectorAll("style:not([data-own]),link[rel~=stylesheet]:not([data-own])"))e.remove();t.adoptedStyleSheets&&t.adoptedStyleSheets.length&&(t.adoptedStyleSheets=[])}function Pe(t,e){let{page:n}=t.theme;xn(e);let o=Me(e,t.theme.ink),i=Ee(o,(n.height-n.top-n.bottom)/P),s=[...t.title].length>70?[...t.title].slice(0,69).join("").trimEnd()+"…":t.title,l=o.running(s),m=t.attribution&&o.running(At.text,"attribution"),g=i.map((d,y)=>{let k=[],S=(r,c,h,b)=>{let{top:T,bottom:C}=r;if(r.type==="box"){let E=r.edge&&C-T<3?0:7;if(T=Math.max(T,h-E),C=Math.min(C,b+E),C<=T)return}k.push({item:r,x:r.x*P,width:r.width*P,top:n.top+(T-c)*P,bottom:n.top+(C-c)*P})},v=(r,c)=>o.items.filter(h=>h.type==="box"?h.bottom>r+.5&&h.top<c-.5:h.top>=r-.5&&h.top<c-.5),{table:$}=d;if($)for(let r of v($.top,$.headBottom))S(r,$.top,$.top,$.headBottom);for(let r of v(d.start,d.end))$&&r.type==="box"&&r.top<$.headBottom-1&&r.bottom<$.bottom-1||S(r,d.start-($?$.height:0),d.start,d.end);let q=({items:r},c,h)=>r.forEach(b=>k.push({item:b,x:c+b.x*P,width:b.width*P,top:h,bottom:h+(b.bottom-b.top)*P})),M=t.options.cover&&!y;y&&t.options.header&&q(l,n.side,n.top-34);let a=o.running(`${y+1} of ${i.length}`),u=n.height-n.bottom+26;if(t.options.pageNumbers&&!M&&q(a,t.theme.centred?(n.width-a.width*P)/2:n.width-n.side-a.width*P,u),m){let r=u+(a.items[0].baseline-m.items[0].baseline)*P;q(m,n.side,r),k.push({item:{type:"link",url:At.url},x:n.side,width:m.width*P,top:r-3,bottom:r+13})}return k}),w=o.headings.filter(d=>d.text).map(d=>{let y=Math.max(0,i.findIndex(k=>d.top<k.end));return{level:d.level,text:d.text,entry:d.entry,page:y,top:n.top+(d.top-i[y].start)*P}}),p=new Set(g.flat().map(({item:d})=>d));return{pages:g,headings:w,lost:o.items.filter(d=>!["box","link"].includes(d.type)&&!p.has(d)).length}}function yt(t,e,n,o,i){let{page:s}=e.theme,l=n.doc.createElement("canvas"),m=i/s.width;l.width=Math.round(i),l.height=Math.round(s.height*m);let g=l.getContext("2d");g.scale(m,m),g.fillStyle="#fff",g.fillRect(0,0,s.width,s.height);for(let{item:w,x:p,top:d,bottom:y,width:k}of n.pages[o]){if(w.type==="link")continue;let S=w.colour&&`rgb(${w.colour.map(v=>Math.round(v*255)).join(" ")})`;if(g.fillStyle=S||"#000",g.strokeStyle=S||"#000",w.type==="box"){let v=y-d;w.dashed?(g.setLineDash([3,2.2]),g.lineWidth=Math.min(k,v),g.beginPath(),g.moveTo(k>v?p:p+k/2,k>v?d+v/2:d),g.lineTo(k>v?p+k:p+k/2,k>v?d+v/2:y),g.stroke(),g.setLineDash([])):w.radius?(g.beginPath(),g.roundRect(p,d,k,v,w.radius*P),g.fill()):g.fillRect(p,d,k,v)}else if(w.type==="image")g.drawImage(w.element,p,d,k,y-d);else if(w.type==="path"){g.save(),g.beginPath(),g.rect(p,d,k,y-d),g.clip();let[v,$,q,M,a,u]=w.matrix;g.transform(v*P,$*P,q*P,M*P,a*P,d+(u-w.top)*P);let r=new Path2D(w.d);w.stroke?(g.lineWidth=w.stroke,g.stroke(r)):g.fill(r),g.restore()}else{let{font:v}=w;g.font=`${v.style} ${v.weight} ${v.size*P}px ${v.family}`,g.direction=w.rtl?"rtl":"ltr",g.textAlign="left","letterSpacing"in g&&(g.letterSpacing="0px",w.type==="text"&&(g.letterSpacing=`${(k-g.measureText(w.text).width)/[...w.text].length}px`)),g.fillText(w.text,p,d+w.baseline*P)}}t.width=l.width,t.height=l.height,t.getContext("2d").drawImage(l,0,0)}var J={bytes:8388608,pixels:5e7,count:80,total:62914560};function Re(t){let e;try{e=new URL(String(t))}catch{return null}let n=e.hostname.toLowerCase().replace(/\.$/,"");return e.protocol!=="https:"||e.port||e.username||e.password||String(t).length>4096||!/^(?:[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(n)||/(?:^|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|test|invalid|example|onion|arpa)$/.test(n)||/(?:^|\.)(?:nip\.io|sslip\.io|xip\.io|localtest\.me|lvh\.me)$/.test(n)?null:e}function Le(t){if(t.length<26)return null;let e=new DataView(t.buffer,t.byteOffset,t.byteLength),n=(i,s)=>String.fromCharCode(...t.subarray(i,i+s)),o=null;if(e.getUint32(0)===2303741511)o={type:"image/png",width:e.getUint32(16),height:e.getUint32(20)};else if(/^GIF8[79]a$/.test(n(0,6)))o={type:"image/gif",width:e.getUint16(6,!0),height:e.getUint16(8,!0)};else if(e.getUint16(0)===65496)for(let i=2;i+9<t.length&&t[i]===255;){let s=t[i+1];if(s===255){i++;continue}if(s>=192&&s<=207&&![196,200,204].includes(s)){o={type:"image/jpeg",width:e.getUint16(i+7),height:e.getUint16(i+5)};break}i+=2+e.getUint16(i+2)}else if(n(0,4)==="RIFF"&&n(8,4)==="WEBP"&&t.length>=30){let i=n(12,4),s=l=>t[l]|t[l+1]<<8|t[l+2]<<16;if(i==="VP8X")o={width:s(24)+1,height:s(27)+1};else if(i==="VP8 ")o={width:e.getUint16(26,!0)&16383,height:e.getUint16(28,!0)&16383};else if(i==="VP8L"){let l=e.getUint32(21,!0);o={width:(l&16383)+1,height:(l>>>14&16383)+1}}o&&(o.type="image/webp")}return o&&o.width&&o.height&&o.width*o.height<=J.pixels?o:null}async function It(t,e=J.bytes){if(Number(t.headers.get("content-length"))>e)return null;let n=[],o=0,i=t.body.getReader();for(;;){let{done:m,value:g}=await i.read();if(m)break;if(o+=g.length,o>e)return await i.cancel(),null;n.push(g)}let s=new Uint8Array(o),l=0;for(let m of n)s.set(m,l),l+=m.length;return s}async function Ot(t,{direct:e=!0}={}){let n=new Map,o=0,i=[...t],s=async()=>{for(let l=i.shift();l!==void 0;l=i.shift()){if(n.size>=J.count){n.set(l,{error:`Only the first ${J.count} pictures are loaded.`});continue}n.set(l,{error:"It could not be loaded."});let m=await $n(l,e);if(o+=m.bytes?m.bytes.length:0,o>J.total){n.set(l,{error:"The pictures in this conversation are too large together."});continue}n.set(l,m.bytes?{...m,url:URL.createObjectURL(new Blob([m.bytes],{type:m.type}))}:m)}};return await Promise.all(Array.from({length:6},s)),n}async function $n(t,e){try{if(/^data:image\/(png|jpeg|gif|webp);base64,/i.test(t))return t.length>J.bytes*1.4?{error:"It is larger than 8 MB."}:Nt(Uint8Array.from(atob(t.slice(t.indexOf(",")+1)),o=>o.charCodeAt(0)));if(!Re(t))return{error:"Its address is not a public web address."};if(e)try{let o=await fetch(t,{mode:"cors",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(1e4)});if(o.ok)return Nt(await It(o))}catch{}let n=await fetch("/api/image",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:t}),signal:AbortSignal.timeout(2e4)});return n.ok?Nt(await It(n)):{error:(await n.json()).error}}catch{return{error:"It could not be loaded."}}}function Nt(t){if(!t)return{error:"It is larger than 8 MB."};let e=Le(t);return e?{...e,bytes:t}:{error:"It is not a PNG, JPEG, GIF or WebP picture."}}var Dt=()=>document.documentElement.dataset.plan==="pro";var vn=/^\s*(?:#{1,6}\s*)?(You|ChatGPT) said:\s*$/gm;function Be(t){let e=t.replace(/\r\n?/g,`
`),n=[...e.matchAll(vn)],o=[],i=(l,m)=>{m.trim()&&o.push({role:l,text:m.replace(/^\n+|\s+$/g,"")})};n.length?(i("assistant",e.slice(0,n[0].index)),n.forEach((l,m)=>i(l[1]==="You"?"user":"assistant",e.slice(l.index+l[0].length,n[m+1]?.index)))):i("assistant",e);let s=/^#{1,3}\s+(.+?)\s*#*$/m.exec(e);return{title:s?s[1].replace(/[*_`]/g,""):"ChatGPT conversation",source:"Pasted text",messages:o,notices:[]}}var zt={title:"How compound interest works",source:"Exportly sample conversation",messages:[{role:"user",text:"How does compound interest work? Show me the formula, an example with $1,000 and some code."},{role:"assistant",text:`Interest is **compound** when it earns interest of its own. Each year starts from a slightly larger amount, so the balance grows by a fixed *rate* instead of a fixed sum.

## The formula

For a starting amount $P$, a yearly rate $r$ and $t$ years, the balance is

$$A = P\\,(1 + r)^t$$

With simple interest it would only be $P\\,(1 + rt)$. The two start out close together and then drift apart:

| Years | Simple, 5% | Compound, 5% | Difference |
|:--|--:|--:|--:|
| 10 | $1,500.00 | $1,628.89 | $128.89 |
| 20 | $2,000.00 | $2,653.30 | $653.30 |
| 30 | $2,500.00 | $4,321.94 | $1,821.94 |

## Try it yourself

\`\`\`python
def balance(start, rate, years):
    """Value of a deposit with yearly compounding."""
    return start * (1 + rate) ** years

for years in (10, 20, 30):
    print(years, round(balance(1000, 0.05, years), 2))
\`\`\`

> A quick check: divide 72 by the rate in percent. At 5% the money doubles in about 14 years.

## What changes the result

1. **Time** matters most, because $t$ is the exponent.
2. **Rate** comes next:
   - 1 point more over 30 years turns $4,321.94 into $5,743.49
   - fees work the same way in reverse
3. **How often** interest is added makes a smaller difference. Paid $n$ times a year, the balance becomes

$$A = P\\left(1 + \\frac{r}{n}\\right)^{nt}$$

As $n$ grows without limit this approaches $P\\,e^{rt}$, which for 5% over 30 years is $4,481.69.
`}],notices:[]};var K=String.raw,je=[{id:"study-photosynthesis",purpose:"study",theme:"aesthetic",name:"Topic revision notes",use:"One topic with key terms, an example and a summary",title:"Photosynthesis",text:K`
# What happens
Plants use light to turn carbon dioxide and water into glucose. Oxygen is released on the way.

$$\ce{6CO2 + 6H2O ->[light] C6H12O6 + 6O2}$$

# The two stages
| Stage | Where | What goes in | What comes out |
|---|---|---|---|
| Light reactions | Thylakoid | Light, water | ATP, NADPH, oxygen |
| Calvin cycle | Stroma | ATP, NADPH, carbon dioxide | Sugar |

# Key terms
- **Chlorophyll** is the green pigment that absorbs light.
- **Stomata** are the pores that let gases in and out.
- **Limiting factor** means the one thing holding the rate back.

# Example
A plant in dim light photosynthesises slowly. Adding carbon dioxide changes nothing, because light is the limiting factor.

# Practice questions
1. Why does the rate level off in very bright light?
2. Which stage needs water, and why?

# Summary
- Light reactions make the energy, the Calvin cycle spends it.
- Light, carbon dioxide and temperature can each limit the rate.`},{id:"research-sleep",purpose:"research",theme:"academic",name:"Short research paper",use:"Abstract to references, ready for your own study",title:"Sleep and recall in first-year students",text:K`
# Abstract
State the question, how you studied it, what you found and why it matters, in about 150 words.

# Introduction
Sleep is thought to support memory. This example asks whether students who sleep longer recall more words the next day. Replace it with your own question and the work it builds on.

# Methodology
Describe who took part, what they did and how you analysed it. This example compares two groups with a t statistic:

$$t = \frac{\bar{x}_1 - \bar{x}_2}{\sqrt{\frac{s_1^2}{n_1} + \frac{s_2^2}{n_2}}}$$

# Findings
| Group | Students | Words recalled | Standard deviation |
|:--|--:|--:|--:|
| Under 6 hours | 20 | 11.4 | 2.9 |
| 7 hours or more | 20 | 14.1 | 2.6 |

*Example figures, not real data.*

# Discussion
Say what the findings mean, what else could explain them and what the study could not show.

# Conclusion
Answer the question from the introduction in two or three sentences.

# References
1. Add each source you used here.`},{id:"business-quarter",purpose:"business",theme:"professional",name:"Quarterly report",use:"The summary first, then the numbers and what to do",title:"Third quarter review",text:K`
# Executive summary
Revenue grew by 8% and support costs fell. Two regions missed their targets. We recommend moving part of the marketing budget to them.

# Background
This report covers July to September. The figures are examples; replace them with your own.

# Findings
| Region | Revenue | Target | Difference |
|:--|--:|--:|--:|
| North | $420,000 | $400,000 | +$20,000 |
| South | $310,000 | $335,000 | -$25,000 |
| East | $275,000 | $260,000 | +$15,000 |
| West | $190,000 | $205,000 | -$15,000 |

# Analysis
South and West had fewer sales visits than planned. Where visits happened, they closed as many deals as the other regions.

# Recommendations
1. **Move budget** to South and West for one quarter.
2. **Fill the open sales post** in the West.
3. **Review the targets** in January.

# Conclusion
The quarter was sound overall. The gap in two regions has a clear cause and an affordable fix.`},{id:"guide-server",purpose:"guide",theme:"technical",name:"How-to guide",use:"Requirements, numbered steps, code and fixes",title:"Serve a folder on your network",text:K`
# Introduction
This guide shares a folder with other devices on your network using Python. It takes about five minutes.

# Prerequisites
- Python 3.8 or later
- A terminal
- Devices on the same network

# Step 1: Open the folder
\`\`\`bash
cd ~/Documents/shared
\`\`\`

# Step 2: Start the server
\`\`\`bash
python3 -m http.server 8000
\`\`\`

Python lists each request while the server runs. Press Ctrl+C to stop it.

# Step 3: Open it on another device
Go to your computer's address, followed by the port:

\`\`\`text
http://192.168.1.20:8000
\`\`\`

# Troubleshooting
| What you see | What to do |
|---|---|
| Address already in use | Choose another port, such as 8001 |
| The page does not load | Allow Python in the firewall |

> Anyone on the network can read the folder while the server runs.`},{id:"ebook-writing",purpose:"ebook",theme:"ebook",name:"Short ebook",use:"A cover, contents and chapters to fill",title:"Writing every day",text:K`
# Introduction
Most people who want to write do not lack ideas. They lack a time and a place. This short book is about finding both.

# Starting small
Two hundred words take about fifteen minutes. That is little enough to do on a bad day, and enough to finish a first draft in a year.

## Choose a time
Pick a moment that already exists: after breakfast, on the train, before the house wakes up.

## Lower the bar
A page you dislike can be improved. An empty one cannot.

# Keeping going
You will miss a day. What matters is the day after.

## Keep a plain record
Note the date and the number of words. Seeing the row grow is a better reward than praise.

# Finishing
Read the draft once from start to end before you change a word. Then decide what the piece is about, and cut what is not.

# Conclusion
Write a little, often, and finish what you start.`},{id:"meeting-weekly",purpose:"meeting",theme:"minimal",name:"Team meeting",use:"Who was there, what was decided, who does what",title:"Website relaunch: weekly meeting",text:K`
# Meeting information
- **Date:** day, month, year
- **Present:** design, engineering, marketing
- **Apologies:** finance

# Discussion
- **Home page.** The new layout tests well. The menu is still too long on phones.
- **Launch date.** Marketing needs two weeks between the final copy and the launch.

# Decisions
- The menu is cut to four entries.
- The launch moves back by one week.

# Action items
- [ ] Design: shorten the menu by Tuesday
- [ ] Marketing: send the final copy by Thursday
- [ ] Engineering: test the forms on phones
- [x] Everyone: check the staff page`},{id:"proposal-garden",purpose:"proposal",theme:"professional",name:"Project proposal",use:"The problem, the plan, the cost and the result",title:"A garden for the school yard",text:K`
# Problem statement
The yard is paved from wall to wall. It floods in heavy rain, and pupils have nowhere quiet to sit.

# Objectives
- Give 300 pupils a green place to spend breaks
- Let rain soak away instead of flooding the gate
- Give science classes something to study

# Proposed solution
Replace a third of the paving with planted beds, two trees and benches. Pupils look after the beds with a teacher.

# Scope
Included are digging, soil, plants and benches. Lighting and the play area stay as they are.

# Implementation plan
| Phase | Weeks | Cost |
|:--|--:|--:|
| Design and permits | 4 | $1,500 |
| Paving and soil | 3 | $6,800 |
| Planting and benches | 2 | $3,200 |

# Expected outcomes
Less water at the gate, a calmer break and a garden that classes use every week. The figures are examples.`},{id:"cheatsheet-statistics",purpose:"cheatsheet",theme:"technical",name:"Formula sheet",use:"Formulas, a table and short reminders on one page",title:"Statistics cheat sheet",text:K`
# Formulas
| Measure | Formula |
|---|---|
| Mean | \(\bar{x} = \frac{1}{n}\sum x_i\) |
| Sample variance | \(s^2 = \frac{\sum (x_i-\bar{x})^2}{n-1}\) |
| Standard error | \(\mathrm{SE} = \frac{s}{\sqrt{n}}\) |
| z-score | \(z = \frac{x-\mu}{\sigma}\) |
| 95% interval | \(\bar{x} \pm 1.96\,\mathrm{SE}\) |

# Which test
| You compare | Use |
|---|---|
| Two means | t-test |
| Three or more means | ANOVA |
| Two categories | Chi-squared |
| Two measurements | Correlation |

# In Python
\`\`\`python
import statistics as st

data = [4, 8, 6, 5, 3]
print(st.mean(data), st.stdev(data))
\`\`\`

# Remember
- A small p-value does not mean a large effect.
- The median resists outliers, the mean does not.
- Correlation is not cause.`}].map(t=>({...t,text:t.text.replace(/\\`/g,"`").trim()}));var et=class{constructor(e){this.element=e,this.observer=new IntersectionObserver(n=>{for(let o of n)o.target.near=o.isIntersecting,o.isIntersecting?this.paint(o.target):this.sheets.length>8&&this.clear(o.target)},{root:e,rootMargin:"100% 0px"}),this.sheets=[],new ResizeObserver(()=>this.sheets.filter(n=>n.near).forEach(n=>this.paint(n))).observe(e)}show(e,n){let{element:o}=this,i=o.scrollHeight>o.clientHeight?o.scrollTop/o.scrollHeight:0;this.observer.disconnect(),this.model=e,this.laid=n;let{width:s,height:l}=e.theme.page;this.sheets=n.pages.map((m,g)=>{let w=document.createElement("div");w.className="sheet",w.style.aspectRatio=`${s} / ${l}`,w.index=g;let p=document.createElement("canvas");return p.setAttribute("role","img"),p.setAttribute("aria-label",`Page ${g+1} of ${n.pages.length}`),w.append(p),w}),o.replaceChildren(...this.sheets),o.scrollTop=i*o.scrollHeight,this.sheets[0]&&this.paint(this.sheets[0]),this.sheets.forEach(m=>this.observer.observe(m))}paint(e){let n=Math.round(e.clientWidth*Math.min(2.5,Math.max(1.5,devicePixelRatio||1)));!n||e.painted===n||!this.laid.doc.defaultView||(e.painted=n,yt(e.firstChild,this.model,this.laid,e.index,n))}clear(e){e.painted=0,e.firstChild.width=0}};var f=t=>document.getElementById(t),kn=3e6,I=(t,e={},...n)=>{let o=Object.assign(document.createElement(t),e);return o.append(...n),o},x={theme:dt.professional,format:wt[0],attribution:!0,purpose:null,settings:{...rt},title:null,drafts:new Map,conversation:null,importing:0,file:null},vt=class{constructor(e,n,o=()=>{}){this.getDocument=e,this.shown=o,this.viewers=n,this.turn=0}refresh(){let e=++this.turn;return this.viewers.forEach(({element:n})=>n.toggleAttribute("data-busy",!0)),this.ready=(async()=>{let n=ot(await this.getDocument()),o=await jt(n);if(e!==this.turn)return o.dispose(),this.ready;let i=this.current;return this.current={model:n,laid:o},this.viewers.forEach(s=>{s.show(n,o),s.element.removeAttribute("data-busy")}),i&&i.laid.dispose(),this.shown(n,o),this.current})(),this.ready}},Ie=new vt(()=>({...zt,exportedAt:new Date,theme:x.theme}),[new et(f("sample-viewer"))]),H=new vt(()=>Ne(),[new et(f("work-viewer")),new et(f("dialog-viewer"))],(t,e)=>{x.conversation&&Sn(t,e)});function G(){let t=x.purpose?x.purpose.id:"original";if(!x.drafts.has(t)){let e=x.purpose?be(x.conversation,x.purpose):re(x.conversation);x.drafts.set(t,{draft:e,first:e,past:[]})}return x.drafts.get(t)}var lt=()=>x.title||G().draft.title;async function Ne({theme:t=x.theme,cut:e=1/0}={}){let{conversation:n,settings:o,purpose:i}=x;if(!n)throw new Error("There is no conversation.");let{draft:s,first:l}=G(),g=!i&&s===l&&o.images?n.messages:ae(s,o);if(g.reduce((d,y)=>d+y.text.length,0)>e){let d=e;g=g.map(y=>{let k=y.text.length>d?y.text.slice(0,y.text.lastIndexOf(`

`,d)):y.text;return d=Math.max(0,d-y.text.length),{...y,text:k}}).filter(y=>y.text.trim())}let w={...n,title:lt(),messages:g,kind:s.kind,theme:ye(t,o,i),options:Rt(o,i),attribution:x.attribution||!Dt()},p=s===l?[]:Mt(ot(w)).filter(d=>!n.images.has(d));if(p.length)for(let[d,y]of await Ot(p))n.images.set(d,y);return w}var Oe=!1;new IntersectionObserver((t,e)=>{t.some(n=>n.isIntersecting)&&(e.disconnect(),Oe=!0,Ie.refresh())},{rootMargin:"600px"}).observe(f("sample-viewer"));for(let t of document.querySelectorAll("[data-styles]"))t.append(...Object.values(dt).map(e=>{let n=I("input",{type:"radio",name:`style-${t.dataset.styles}`,value:e.id,onchange:()=>Wt(e)}),o=I("span",{className:"page"},I("img",{src:`/assets/site/styles/${e.id}.webp`,alt:"",loading:"lazy",width:720,height:Math.round(720*e.page.height/e.page.width)}));return I("label",{className:"style"},n,o,I("span",{className:"name",textContent:e.name}))}));function Wt(t){let e=t!==x.theme;x.theme=t;for(let n of document.querySelectorAll(".style input"))n.checked=n.value===t.id,n.checked&&He(n.parentElement);f("style-name").textContent=t.name,f("style-use").textContent=t.use,e&&(Y(),Oe&&Ie.refresh(),x.conversation&&(H.refresh(),Ct()))}var De={id:"original",name:"Original conversation",use:"Everything as it was, question by question"},ze=t=>t==="original"?"/assets/site/styles/professional.webp":`/assets/site/templates/${je.find(e=>e.purpose===t).id}.webp`;f("types").append(...[De,...Object.values(ft)].map(({id:t,name:e,use:n})=>I("label",{className:"type"},I("input",{type:"radio",name:"type",value:t,onchange:()=>_t(ft[t]||null)}),I("span",{className:"page"},I("img",{src:ze(t),alt:"",loading:"lazy",width:720,height:1018})),I("span",{className:"text"},I("strong",{textContent:e}),I("span",{textContent:n})))));function _t(t){let e=t!==x.purpose;x.purpose=t;let{id:n,name:o,use:i}=t||De;for(let s of document.querySelectorAll("[name=type]"))s.checked=s.value===n;f("type-name").textContent=o,f("type-use").textContent=i,f("type-picture").src=ze(n),Gt(),e&&x.conversation&&kt()}f("type-open").onclick=()=>f("type-dialog").showModal();f("type-close").onclick=()=>f("type-dialog").close();function kt(){Y(),f("title").value=f("edit-title").value=lt(),Ue()&&Fe.show(G().draft.sections),H.refresh().then(Ct),Vt()}function Sn(t,e){let{draft:n,first:o,past:i}=G();for(let l of["title","edit-title"])document.activeElement!==f(l)&&(f(l).value=lt());if(f("work-title").textContent=lt(),t){let l=t.messages.reduce((m,g)=>m+g.text.split(/\s+/).filter(Boolean).length,0);f("work-meta").textContent=`${it(x.conversation.messages.length,"message")}, ${l.toLocaleString("en")} words, ${it(e.pages.length,"page")}`}let s=[...t?t.notices:x.conversation.notices,...n.notices];n.missing.length&&s.push(`Not found in the conversation, so not in the document: ${n.missing.map(l=>l.toLowerCase()).join(", ")}.`),f("notices").replaceChildren(...s.map(l=>I("li",{textContent:l}))),f("notices").hidden=!s.length,f("undo").disabled=!i.length,f("revert").disabled=n===o}var Cn={paper:[["style","Set by the style"],...Object.entries(mt).map(([t,[e]])=>[t,e])],font:[["style","Set by the style"],...we.map(({id:t,name:e})=>[t,e])]};for(let[t,e]of Object.entries(Cn))f(`set-${t}`).append(...e.map(([n,o])=>I("option",{value:n,textContent:o}))),f(`set-${t}`).onchange=n=>Ht(t,n.target.value);for(let t of document.querySelectorAll("[data-setting]"))t.onchange=()=>Ht(t.dataset.setting,t.checked);f("set-landscape").onchange=t=>Ht("landscape",t.target.value==="landscape");f("settings-reset").onclick=()=>{x.settings={...rt},Gt(),x.conversation&&kt()};function Ht(t,e){x.settings={...x.settings,[t]:e},Gt(),x.conversation&&kt()}function Gt(){let{settings:t}=x,e={...t,...Rt(t,x.purpose)};for(let n of["paper","font"])f(`set-${n}`).value=t[n];f("set-landscape").value=t.landscape?"landscape":"portrait";for(let n of document.querySelectorAll("[data-setting]"))n.checked=e[n.dataset.setting];document.querySelector("[data-setting=pageNumbers]").disabled=!t.running,f("settings-reset").hidden=Object.keys(rt).every(n=>t[n]===rt[n])}var Ft=0;async function Vt(){let t=++Ft;for(let e of Object.values(dt)){if(await new Promise(n=>{setTimeout(n,120)}),t!==Ft||!x.conversation)return;try{let n=ot(await Ne({theme:e,cut:12e3})),o=await jt(n),i=document.createElement("canvas");if(await yt(i,n,o,0,320),o.dispose(),t!==Ft)return;let s=document.querySelector(`[data-styles=work] input[value=${e.id}] ~ .page img`);s.src=i.toDataURL("image/webp",.9)}catch(n){console.warn(n)}}}var Fe=new bt(f("editor"),(t,e)=>{let n=G(),o=Date.now();(!e||e!==n.key||o-n.at>2e3)&&(n.past=[...n.past.slice(-99),n.draft]),Object.assign(n,{key:e,at:o,draft:{...n.draft,sections:t}}),Y(),f("undo").disabled=!1,clearTimeout(U),U=setTimeout(()=>{U=null,H.refresh()},350)}),Ue=()=>document.querySelector(".workspace").hasAttribute("data-editing");function We(t){document.querySelector(".workspace").toggleAttribute("data-editing",t),f("edit").textContent=t?"Done editing":"Edit document",f("edit").classList.toggle("primary",t),f("edit").classList.toggle("quiet",!t),t?(Fe.show(G().draft.sections),f("editor").focus({preventScroll:!0})):x.conversation&&(Ct(),Vt())}f("edit").onclick=()=>We(!Ue());var _e=(t,e)=>{Object.assign(G(),{draft:t,past:e,key:null}),kt()};f("undo").onclick=()=>{let{past:t}=G();_e(t[t.length-1],t.slice(0,-1))};f("revert").onclick=()=>{let{draft:t,first:e,past:n}=G();_e(e,[...n,t])};addEventListener("beforeunload",t=>{[...x.drafts.values()].some(({draft:e,first:n})=>e!==n)&&t.preventDefault()});function He(t){let e=t.parentElement;e.scrollTo({left:t.offsetLeft-e.offsetLeft-(e.clientWidth-t.clientWidth)/2,behavior:"smooth"})}f("formats").append(...wt.map(t=>I("label",{className:"format"},I("input",{type:"radio",name:"format",value:t.id,onchange:()=>Ge(t)}),I("strong",{textContent:t.name}),I("span",{textContent:t.use}))));function Ge(t){x.format=t;for(let e of document.querySelectorAll("[name=format]"))e.checked=e.value===t.id;f("attribution-option").hidden=!Dt()||t.id!=="pdf",f("export").textContent=`Export ${t.name}`,Y()}f("attribution").onchange=t=>{x.attribution=t.target.checked,Y(),x.conversation&&H.refresh()};function Y(){x.file&&setTimeout(URL.revokeObjectURL,6e4,x.file),x.file=null,at++,$t("export")}var St="link";function Q(t,e){St=t;for(let n of["link","text"])f("tab-"+n).setAttribute("aria-selected",String(n===t)),f("tab-"+n).tabIndex=n===t?0:-1,f("panel-"+n).hidden=n!==t;F(""),f("paste-instead").hidden=!0,e&&f(t==="link"?"url":"text").focus()}for(let t of["link","text"])f("tab-"+t).onclick=()=>Q(t),f("tab-"+t).onkeydown=e=>{["ArrowLeft","ArrowRight"].includes(e.key)&&(Q(t==="link"?"text":"link"),f("tab-"+St).focus())};function F(t,e=""){f("status").textContent=t,f("status").dataset.kind=e}function Ve(t){let e=t.trim();if(!e){F("The clipboard is empty.","error");return}let n=/https?:\/\/(?:www\.)?(?:chatgpt\.com|chat\.openai\.com)\/\S+/.exec(e);n&&e.length<n[0].length+120?(Q("link"),f("url").value=n[0],f("url").focus()):/\s/.test(e)&&e.length>60?(Q("text",!0),f("text").value=t,F("That looks like a conversation, so it goes in as text.")):(Q("link"),f("url").value=e,f("url").focus())}f("paste").onclick=async()=>{let t;try{t=await navigator.clipboard.readText()}catch{f("url").focus(),F("Your browser did not allow that. Paste into the field with the keyboard or a long press.","error");return}Ve(t)};f("url").addEventListener("paste",t=>{let e=t.clipboardData.getData("text/plain");!/\s/.test(e.trim())||e.length<=60||(t.preventDefault(),Ve(e))});async function Tn(t){let e,n=null;try{e=await fetch("/api/import",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:t})}),n=await e.json()}catch{}if(!n||!e.ok)throw new Error(n&&n.error||"The link could not be read. Check your connection and try again, or paste the text instead.");return n}async function Ut(t,e={}){let n=++x.importing,o=i=>{document.body.setAttribute("aria-busy",String(i)),f("import").disabled=i,f("sample").disabled=i};o(!0),f("paste-instead").hidden=!0,F("Reading the conversation…");try{let i=await t();if(i.messages.reduce((g,w)=>g+w.text.length,0)>kn)throw new Error("That conversation has more than 3 million characters. Paste it in parts instead.");let s={...i,exportedAt:new Date},l=Mt(ot(s));l.length&&F(`Loading ${it(l.length,"picture")}…`);let m=await Ot(l);if(n!==x.importing||(Ke(),Object.assign(x,{conversation:{...s,images:m},title:null,drafts:new Map}),e.draft&&x.drafts.set(e.purpose.id,{draft:e.draft,first:e.draft,past:[]}),e.theme&&Wt(e.theme),"purpose"in e&&_t(e.purpose),F("Setting the pages…"),await H.refresh(),n!==x.importing))return;Y(),F(""),await Ye("configure"),f("work-title").focus({preventScroll:!0}),Ct(),Vt()}catch(i){if(n!==x.importing)return;F(i.message||"Something went wrong.","error"),f("paste-instead").hidden=St!=="link"}finally{n===x.importing&&o(!1)}}function Ke(){if(x.conversation)for(let t of x.conversation.images.values())t.url&&URL.revokeObjectURL(t.url)}async function Ye(t){let e=()=>{f("tool").dataset.step=t,document.querySelector(".workspace").hidden=t!=="configure";for(let n of document.querySelectorAll("[data-needs-import]"))n.hidden=!x.conversation;f("to-tool").hidden=!!x.conversation,scrollTo({top:0,behavior:"instant"})};document.startViewTransition&&!matchMedia("(prefers-reduced-motion: reduce)").matches?await document.startViewTransition(e).updateCallbackDone:e()}f("link-form").onsubmit=t=>{if(t.preventDefault(),St==="link"){let e=f("url").value.trim();if(!e){F("Paste a share link first.","error"),f("url").focus();return}Ut(()=>Tn(e))}else{let e=f("text").value;if(!e.trim()){F("Paste some text first.","error"),f("text").focus();return}Ut(async()=>Be(e))}};f("sample").onclick=()=>Ut(async()=>zt);f("paste-instead").onclick=()=>Q("text",!0);f("restart").onclick=async()=>{f("url").value="",f("text").value="",Ke(),clearTimeout(U),U=null,We(!1),Object.assign(x,{conversation:null,title:null,drafts:new Map}),Y(),await Ye("import"),Q("link",!0)};var U;f("title").oninput=f("edit-title").oninput=t=>{let{value:e}=t.target;for(let n of["title","edit-title"])f(n)!==t.target&&(f(n).value=e);x.title=e.trim()||"Untitled document",f("work-title").textContent=x.title,Y(),clearTimeout(U),U=setTimeout(()=>{U=null,H.refresh()},350)};for(let t of document.querySelectorAll("[data-preview]"))t.onclick=()=>{f("dialog-title").textContent=lt(),f("dialog").showModal(),He(document.querySelector("[data-styles=dialog] :checked").parentElement)};f("dialog-close").onclick=()=>f("dialog").close();var xt=new Map;function Xe(t){if(!xt.has(t)){let e=fetch("/assets/doc/"+t).then(async n=>{if(!n.ok)throw new Error("A document font could not be loaded. Check your connection and try again.");return new Uint8Array(await n.arrayBuffer())});e.catch(()=>xt.delete(t)),xt.set(t,e)}return xt.get(t)}async function Ct(){let t=await H.ready.catch(()=>null);if(t)for(let e of wt)e.prepare(t,Xe).catch(n=>console.warn(n))}var An=t=>t.replace(/[\u0000-\u001f\\/:*?"<>|]/g," ").replace(/\s+/g," ").trim().replace(/^\.+/,"").slice(0,80).trim()||"exportly",qn=t=>t<1e6?`${Math.max(1,Math.round(t/1e3))} KB`:`${(t/1e6).toFixed(1)} MB`;function $t(t){for(let e of["export","progress","done"])f(e).hidden=e!==t;f("export-error").hidden=!0}var at=0;f("export").onclick=async()=>{let t=++at,{format:e}=x,n=document.querySelector("progress"),o=document.querySelector("#progress span");n.removeAttribute("value"),o.textContent=`Building the ${e.name} file…`,$t("progress");try{U&&(clearTimeout(U),U=null,H.refresh());let{model:i,laid:s}=await H.ready,l=await e.render(i,{laid:s,loadAsset:Xe,onProgress:g=>{t===at&&(n.value=g,o.textContent=`Building the PDF: ${Math.round(g*100)}%`)}});if(t!==at)return;let m=`${An(i.title)}.${e.extension}`;x.file=URL.createObjectURL(l.blob),Object.assign(f("download"),{href:x.file,download:m}),f("file-name").textContent=m,f("file-name").title=m,f("file-facts").textContent=`${l.pages?`${it(l.pages,"page")}, `:""}${qn(l.blob.size)}`,f("file-notes").replaceChildren(...(l.notes||[]).map(g=>I("li",{textContent:g}))),$t("done"),f("download").focus({preventScroll:!0})}catch(i){if(console.error(i),t!==at)return;$t("export"),f("export-error").textContent=i instanceof TypeError?"The document could not be built. Try another format, or reload the page.":i.message,f("export-error").hidden=!1}};Wt(x.theme);_t(null);Ge(x.format);for(let t of document.querySelectorAll("[data-needs-import]"))t.hidden=!0;
