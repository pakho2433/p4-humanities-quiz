'use strict';
const encode=new TextEncoder(),decode=new TextDecoder();
function download(file,name){
 const link=document.createElement('a'),url=URL.createObjectURL(file);
 link.href=url;link.download=name.replace(/[\\/:*?"<>|]/g,'-');document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
function zip(files){
 const locals=[],directory=[];let offset=0,size=0;
 const fields=(...x)=>new Uint8Array(x.flatMap(([n,w])=>Array.from({length:w},(_,i)=>n>>>(8*i)&255)));
 for(const [filename,body] of Object.entries(files)){
  const name=encode.encode(filename),buf=encode.encode(body);let crc=-1;
  for(const b of buf){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  const common=fields([20,2],[2048,2],[0,2],[0,2],[33,2],[~crc,4],[buf.length,4],[buf.length,4],[name.length,2],[0,2]);
  locals.push(fields([0x04034b50,4]),common,name,buf);
  directory.push(fields([0x02014b50,4],[20,2]),common,fields([0,2],[0,2],[0,2],[0,4],[offset,4]),name);
  size+=46+name.length;offset+=30+name.length+buf.length;
 }
 const count=Object.keys(files).length;
 return new Blob([...locals,...directory,fields([0x06054b50,4],[0,4],[count,2],[count,2],[size,4],[offset,4],[0,2])],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function word(content,filename){
 const para=content.split('\n').map((s,i)=>'<w:p><w:pPr><w:spacing w:after="120" w:line="380"/>'+(i?'':'<w:jc w:val="center"/>')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="標楷體"/>'+(i?'':'<w:b/>')+'<w:sz w:val="'+(i?26:34)+'"/></w:rPr><w:t xml:space="preserve">'+esc(s.replace(/[\x00-\x08\x0b-\x1f]/g,''))+'</w:t></w:r></w:p>').join('');
 download(zip({'[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+para+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>'}),filename+'.docx');
}
async function readWord(data){
 const view=new DataView(data),u=i=>view.getUint16(i,true),v=i=>view.getUint32(i,true);
 let e=data.byteLength-22;while(e>0&&v(e)!==0x06054b50)e--;
 if(!e)throw Error();
 const parts={};
 for(let i=0,x=v(e+16);i<u(e+10);i++){
  if(v(x)!==0x02014b50)throw Error();
  const name=decode.decode(new Uint8Array(data,x+46,u(x+28)));
  if(/^word\/(document|header\d+|footer\d+)\.xml$/.test(name)){
   let h=v(x+42),start=h+30+u(h+26)+u(h+28);
   if(v(x+24)>30000000)throw Error();
   const zipped=new Blob([data.slice(start,start+v(x+20))]);
   const raw=u(x+10)===0?await zipped.text():await new Response(zipped.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
   const xml=new DOMParser().parseFromString(raw,'application/xml');
   if(xml.querySelector('parsererror'))throw Error();
   parts[name]=[...xml.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).filter(s=>s.trim()).join('\n');
  }
  x+=46+u(x+28)+u(x+30)+u(x+32);
 }
 return Object.keys(parts).sort((a,b)=>'hdf'.indexOf(a[5])-'hdf'.indexOf(b[5])).map(k=>parts[k]).filter(Boolean).join('\n');
}
let pdfEngine;
async function pdfReader(){
 async function moduleURL(name){
  let r=await fetch('./vendor/'+name+'.bin');
  if(!r.ok)throw Error();
  return URL.createObjectURL(new Blob([await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()],{type:'text/javascript'}));
 }
 const lib=await import(await moduleURL('pdf'));
 lib.GlobalWorkerOptions.workerSrc=await moduleURL('pdf.worker');return lib;
}
async function readPDF(data){
 const lib=await (pdfEngine??=pdfReader());
 const task=lib.getDocument({data:new Uint8Array(data),isEvalSupported:false,useSystemFonts:true,disableFontFace:true});
 try{
 const pdf=await task.promise,lines=[];
 for(let p=1;p<=pdf.numPages;p++){
  const page=await pdf.getPage(p),content=await page.getTextContent();let s='',y;
  for(let item of content.items){
   if(!item.transform)continue;
   if(y!==undefined&&Math.abs(item.transform[5]-y)>4&&s){lines.push(s);s=''}
   s+=item.str;y=item.transform[5];if(item.hasEOL){lines.push(s);s=''}
  }
  if(s)lines.push(s);
 }
 return lines.join('\n').trim();
 }finally{await task.destroy()}
}
function originalData(file){
 return new Promise((ok,no)=>{let reader=new FileReader();reader.onerror=no;reader.onload=()=>ok(reader.result.split(',')[1]);reader.readAsDataURL(file)});
}
function original(file){download(new Blob([Uint8Array.from(atob(file.data),c=>c.charCodeAt(0))]),file.name)}
function diffLines(a,b){
 const A=a.split('\n'),B=b.split('\n'),out=[];
 let start=0,ae=A.length,be=B.length;
 while(start<ae&&start<be&&A[start]===B[start]){out.push(['same',A[start],B[start]]);start++}
 while(ae>start&&be>start&&A[ae-1]===B[be-1]){ae--;be--}
 let i=start,j=start;
 function gap(ia,jb){
  while(i<ia&&j<jb)out.push(['change',A[i++],B[j++]]);
  while(i<ia)out.push(['del',A[i++],'']);
  while(j<jb)out.push(['add','',B[j++]]);
 }
 if((ae-start+1)*(be-start+1)<=6000000){
  const d=Array.from({length:ae-start+1},()=>new Uint32Array(be-start+1));
  for(let x=ae-1;x>=start;x--)for(let y=be-1;y>=start;y--){
   const l=x-start,r=y-start;
   d[l][r]=A[x]===B[y]?d[l+1][r+1]+1:Math.max(d[l+1][r],d[l][r+1]);
  }
  let x=start,y=start;
  while(x<ae&&y<be){
   if(A[x]===B[y]){gap(x,y);out.push(['same',A[i++],B[j++]]);x++;y++}
   else if(d[x+1-start][y-start]>=d[x-start][y+1-start])x++;else y++;
  }
 }else{
  const pos=new Map();for(let y=start;y<be;y++)if(B[y].trim())pos.set(B[y],pos.has(B[y])?-1:y);
  for(let x=start;x<ae;x++){let y=pos.get(A[x]);if(y>=j){gap(x,y);out.push(['same',A[i++],B[j++]])}}
 }
 gap(ae,be);while(i<A.length)out.push(['same',A[i++],B[j++]]);
 return out;
}
