import{d as u}from"./chunk-7HBKQPDO.js";function l(s){let r=s.trim().split(`
`);if(r.length===1)return"> **You:** "+r[0];let t=null;return["> **You:**",">",...r.map((e,n)=>{let o=e.match(/^\s*(`{3,}|~{3,})/),i=!!(t||o);t?u(e,t)&&(t=null):o&&(t=o[1]);let m=!i&&e.trim()&&(r[n+1]||"").trim();return("> "+(i?e:e.trimEnd())+(m?"  ":"")).replace(/^> $/,">")})].join(`
`)}function f({title:s,source:r,messages:t,exportedAt:c}){let e=c.toISOString().replace("T"," ").slice(0,16)+" UTC",n=[`# ${s}`,"",`_Exported from ChatGPT on ${e} · ${r}_`,""];return t.forEach(o=>{o.role==="user"?n.push(l(o.text)):n.push(o.text.trim()),n.push("","---","")}),n.join(`
`).trim()+`
`}export{f as renderMarkdown};
