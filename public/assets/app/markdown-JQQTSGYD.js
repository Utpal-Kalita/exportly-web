import{c as f,e as h}from"./chunk-AQQQEPOC.js";import{c as l}from"./chunk-7LFNVAHZ.js";import{e as u}from"./chunk-AQHKR2YH.js";import"./chunk-R56XCIYG.js";import"./chunk-SQE76S5B.js";function x(i){let o=i.trim().split(`
`);if(o.length===1)return"> **You:** "+o[0];let e=null;return["> **You:**",">",...o.map((n,a)=>{let s=n.match(/^\s*(`{3,}|~{3,})/),c=!!(e||s);e?l(n,e)&&(e=null):s&&(e=s[1]);let p=!c&&n.trim()&&(o[a+1]||"").trim();return("> "+(c?n:n.trimEnd())+(p?"  ":"")).replace(/^> $/,">")})].join(`
`)}function T(i){let{title:o,source:e,messages:m,exportedAt:n,options:a,kind:s}=i,c=[...new Set(i.turns.filter(({role:t})=>t==="assistant").map(({name:t})=>t))].filter(t=>/^(?:ChatGPT|Claude|Gemini)$/.test(t)),p=n.toISOString().replace("T"," ").slice(0,16)+" UTC",r=[`# ${o}`,"",`_Exported ${s||!c.length?"":`from ${c.join(", ")} `}on ${p}${a.source?` · ${e.replace(/\n/g,", ")}`:""}_`,""];if(a.contents){let t=f(i);t.length&&r.push("**Contents**","",...t.map(({block:$,depth:d})=>`${"  ".repeat(d)}- ${h($.inline)}`),"")}return s?[...r,m.map(t=>u(t.text.trim())).join(`

`)].join(`
`).trim()+`
`:(m.forEach(t=>{if(t.role==="part"){r.push(t.text.trim(),"");return}t.role==="user"?r.push(x(t.text)):r.push(u(t.text.trim())),r.push("","---","")}),r.join(`
`).trim()+`
`)}export{T as renderMarkdown};
