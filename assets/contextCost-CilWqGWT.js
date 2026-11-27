function n(t){return t<1e3?String(t):`${(t/1e3).toFixed(1)}k`}function o(t,r){if(t<=0)return 0;const e=Math.round((t-r)/t*100);return Math.max(0,Math.min(100,e))}const a=1e5;function u(t){return t<1024?`${t} B`:t<1024*1024?`${(t/1024).toFixed(1)} KB`:`${(t/(1024*1024)).toFixed(1)} MB`}export{a as O,u as a,n as f,o as p};
//# sourceMappingURL=contextCost-CilWqGWT.js.map
