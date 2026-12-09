// Prueba de concepto del Paso a paso: node tools/paso-a-paso-prueba.js archivo.c "entrada1,entrada2"  -> línea y variables antes de cada instrucción
const fs=require('fs');const {compile}=require(__dirname + '/../src/compiler.js');const {runProgram}=require(__dirname + '/../src/runtime.js');
const src=fs.readFileSync(process.argv[2],'utf8');const lines=(process.argv[3]||'').split(',');
const r=compile(src,{trace:true});
if(r.errors.length){console.log(r.errors);process.exit(1);}
let out='',li=0;const tr=[];
runProgram(r.js,{write:s=>{out+=s;},readLine:async()=>li<lines.length?lines[li++]:null,trace:(l,v,k)=>tr.push({l,k,v:Object.assign({},v),out})}).then(res=>{
  for(const t of tr) console.log("línea",t.l,"k="+t.k,JSON.stringify(t.v));
  console.log('salida:',JSON.stringify(out),res);
});
