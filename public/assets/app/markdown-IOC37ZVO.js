import{c as l,e as f}from"./chunk-QPHUQCM3.js";import{c as u}from"./chunk-PIC5UIWZ.js";import"./chunk-R56XCIYG.js";import"./chunk-SQE76S5B.js";function d(i){let o=i.trim().split(`
`);if(o.length===1)return"> **You:** "+o[0];let e=null;return["> **You:**",">",...o.map((n,a)=>{let s=n.match(/^\s*(`{3,}|~{3,})/),c=!!(e||s);e?u(n,e)&&(e=null):s&&(e=s[1]);let p=!c&&n.trim()&&(o[a+1]||"").trim();return("> "+(c?n:n.trimEnd())+(p?"  ":"")).replace(/^> $/,">")})].join(`
`)}function j(i){let{title:o,source:e,messages:m,exportedAt:n,options:a,kind:s}=i,c=[...new Set(i.turns.filter(({role:t})=>t==="assistant").map(({name:t})=>t))].filter(t=>/^(?:ChatGPT|Claude|Gemini)$/.test(t)),p=n.toISOString().replace("T"," ").slice(0,16)+" UTC",r=[`# ${o}`,"",`_Exported ${s||!c.length?"":`from ${c.join(", ")} `}on ${p}${a.source?` · ${e.replace(/\n/g,", ")}`:""}_`,""];if(a.contents){let t=l(i);t.length&&r.push("**Contents**","",...t.map(({block:h,depth:$})=>`${"  ".repeat($)}- ${f(h.inline)}`),"")}return s?[...r,m.map(t=>t.text.trim()).join(`

`)].join(`
`).trim()+`
`:(m.forEach(t=>{if(t.role==="part"){r.push(t.text.trim(),"");return}t.role==="user"?r.push(d(t.text)):r.push(t.text.trim()),r.push("","---","")}),r.join(`
`).trim()+`
`)}export{j as renderMarkdown};
