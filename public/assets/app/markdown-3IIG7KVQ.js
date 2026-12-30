import{e as a,n as f,p as l}from"./chunk-SJTXGJCK.js";function h(i){let o=i.trim().split(`
`);if(o.length===1)return"> **You:** "+o[0];let e=null;return["> **You:**",">",...o.map((n,c)=>{let r=n.match(/^\s*(`{3,}|~{3,})/),u=!!(e||r);e?a(n,e)&&(e=null):r&&(e=r[1]);let p=!u&&n.trim()&&(o[c+1]||"").trim();return("> "+(u?n:n.trimEnd())+(p?"  ":"")).replace(/^> $/,">")})].join(`
`)}function j(i){let{title:o,source:e,messages:m,exportedAt:n,options:c,kind:r,assistant:u}=i,p=n.toISOString().replace("T"," ").slice(0,16)+" UTC",s=[`# ${o}`,"",`_Exported ${r?"":`from ${u} `}on ${p}${c.source?` · ${e}`:""}_`,""];if(c.contents){let t=f(i);t.length&&s.push("**Contents**","",...t.map(({block:$,depth:d})=>`${"  ".repeat(d)}- ${l($.inline)}`),"")}return r?[...s,m.map(t=>t.text.trim()).join(`

`)].join(`
`).trim()+`
`:(m.forEach(t=>{t.role==="user"?s.push(h(t.text)):s.push(t.text.trim()),s.push("","---","")}),s.join(`
`).trim()+`
`)}export{j as renderMarkdown};
