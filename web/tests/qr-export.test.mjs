import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('QR JPEG uses the same modules as the on-screen QR, a white quiet zone and integer pixel scaling',()=>{
 const source=readFileSync('worker/web/qr.js','utf8');
 for(const booking of ['https://example.com/book/qa','https://clinicflow-l6xf.vercel.app/book/12345678-1234-1234-1234-123456789abc']){
  const fills=[];let encoding;
  const ctx={fillStyle:'',fillRect(...rect){fills.push({color:this.fillStyle,rect})}};
  const canvas={width:0,height:0,getContext(type){assert.equal(type,'2d');return ctx},toDataURL(type,quality){encoding={type,quality};return 'data:image/jpeg;base64,test'}};
  const sandbox={document:{createElement(tag){assert.equal(tag,'canvas');return canvas}}};
  runInNewContext(source,sandbox);
  const svg=sandbox.ClinicQR(booking),jpeg=sandbox.ClinicQRJpeg(booking);
  const size=Number(svg.match(/viewBox="0 0 (\d+) \d+"/)[1]),scale=canvas.width/size;
  assert.equal(canvas.width,canvas.height);
  assert.ok(canvas.width>=1024&&Number.isInteger(scale));
  assert.deepEqual(fills[0],{color:'#fff',rect:[0,0,canvas.width,canvas.height]});
  const expected=[...svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(m=>({color:'#101c2b',rect:[Number(m[1])*scale,Number(m[2])*scale,scale,scale]}));
  assert.deepEqual(fills.slice(1),expected);
  assert.ok(expected.every(({rect:[x,y,w,h]})=>x>=4*scale&&y>=4*scale&&x+w<=canvas.width-4*scale&&y+h<=canvas.height-4*scale));
  assert.deepEqual(encoding,{type:'image/jpeg',quality:0.98});
  assert.match(jpeg,/^data:image\/jpeg;/);
 }
 const workspace=readFileSync('components/Workspace.tsx','utf8');
 assert.match(workspace,/ClinicQRJpeg\(url\)/);
 assert.match(workspace,/-qr\.jpg'/);
});
