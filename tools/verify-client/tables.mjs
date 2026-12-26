import {FileLoader} from 'pathofexile-dat/bundles.js';
import {readDatFile,readColumn,getHeaderLength} from 'pathofexile-dat/dat.js';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {SCHEMA_VERSION,ValidFor} from 'pathofexile-dat-schema';
export async function reader(directory,schemaFile){
const root=await fs.realpath(directory);
const schemaBytes=await fs.readFile(schemaFile);
if(createHash('sha256').update(schemaBytes).digest('hex')!=='6f25e6da3117e96baa476754546331263607fbd37a42a84478ca1733282c32eb')throw Error('schema release has changed, review before use');
const schema=JSON.parse(schemaBytes);
if(schema.version!==SCHEMA_VERSION)throw Error('unexpected schema');
const loader=await FileLoader.create({async fetchFile(name){
 if(!/^(_\.index\.bin|[a-z0-9._/ -]+\.bundle\.bin)$/i.test(name)||path.isAbsolute(name)||name.split('/').includes('..'))throw Error('unexpected bundle');
 const file=await fs.realpath(path.join(root,name)),relative=path.relative(root,file);
 if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw Error('invalid directory');
 return fs.readFile(file)
}});
function item(c){
 const t={interval:c.interval,array:c.array};
 if(c.type==='string')t.string={};
 else if(c.type==='bool')t.boolean={};
 else if(c.type.endsWith('row')&&c.type!=='enumrow')t.key={foreign:c.type==='foreignrow'};
 else if(c.type==='f32')t.decimal={size:4};
 else if(['u16','i16','i32','u32','enumrow'].includes(c.type))t.integer={size:c.type.endsWith('16')?2:4,unsigned:c.type.startsWith('u')};
 else throw Error('unexpected data type '+c.type);
 return t;
}
return async function columns(name,fields,cn=false){
 const table=schema.tables.find(t=>t.name===name&&(t.validFor&ValidFor.PoE2));if(!table)throw Error('no table: '+name);
 const contents=await loader.getFileContents('Data/Balance/'+(cn?'Simplified Chinese/':'')+name+'.datc64');
 const data=readDatFile('.datc64',contents);
 let offset=0;
 const headers=table.columns.map((c,k)=>{const h={name:c.name??("field"+k),offset,type:item(c)};offset+=getHeaderLength(h,data);return h});
 if(offset!==data.rowLength)throw Error(name+' mismatch '+offset+' vs '+data.rowLength);
 const out={rows:data.rowCount};
 for(const f of fields.split(' ')){
   const h=headers.find(h=>h.name===f);if(!h)throw Error('missing column '+f);
   out[f]=readColumn(h,data)
 }
 return out;
}
}
