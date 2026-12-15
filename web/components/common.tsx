'use client';
import type { ReactNode, FormEvent } from 'react';
import {useState,useEffect,useRef} from 'react';
import {DASH_TEXT,paths} from './copy';
import type {Lang,Role,Subscription} from './types';
export const roleNames:Record<Role,string>={clinic:'Clinic / Doctor',reception:'Receptionist'};
export const money=(n:number)=>'₹'+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
export const day=(n?:number|null)=>n?new Date(n).toLocaleDateString('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}):'—';
export const ui=(s:string,lang:Lang='en')=>DASH_TEXT[lang]?.[s]||s;
export const isLang=(v:unknown):v is Lang=>v==='en'||v==='hi'||v==='gu';
export function useLanguage(key:string){const [lang,setLang]=useState<Lang>('en');useEffect(()=>{try{const v=localStorage.getItem(key);if(isLang(v))setLang(v)}catch{}},[key]);function change(v:Lang){if(!isLang(v))return;setLang(v);try{localStorage.setItem(key,v)}catch{}}return [lang,change] as const}
export class ApiError extends Error{constructor(message:string,public status:number){super(message)}}
export async function api<T>(path:string,options:RequestInit={}):Promise<T>{const r=await fetch(path,{...options,credentials:'same-origin',headers:{'Content-Type':'application/json',...options.headers},cache:'no-store'});const data=await r.json().catch(()=>({error:'Service unavailable'}));if(!r.ok)throw new ApiError(data.error||'Request failed',r.status);return data}
export const post=<T,>(p:string,b:unknown={})=>api<T>(p,{method:'POST',body:JSON.stringify(b)});
export const patch=<T,>(p:string,b:unknown)=>api<T>(p,{method:'PATCH',body:JSON.stringify(b)});
export function Icon({name}:{name:string}){return <svg className="ui-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden dangerouslySetInnerHTML={{__html:paths[name]||paths.overview}}/>}
export function Button({children,onClick,kind='',icon,disabled=false,type='button',id,className=''}:{children:ReactNode;onClick?:()=>void;kind?:string;icon?:string;disabled?:boolean;type?:'button'|'submit';id?:string;className?:string}){return <button type={type} id={id} className={'btn '+kind+' '+className} disabled={disabled} onClick={onClick}>{icon&&<Icon name={icon}/>} {children}</button>}
export function Badge({value,lang='en'}:{value:string;lang?:Lang}){const good=['Active','Serving','Paid','Completed','Free trial active'].includes(value),bad=['Expired','Suspended','Cancelled','No plan','Refunded','Revoked','Free trial ended'].includes(value);return <span className={'pill '+(good?'good':bad?'bad':'warn')}>{ui(value,lang)}</span>}
export const subLabel=(s?:Subscription)=>s?.source==='trial'?(s.status==='Active'?'Free trial active':'Free trial ended'):s?.status||'No plan';
export function Heading({title,description,action,lang='en'}:{title:string;description:string;action?:ReactNode;lang?:Lang}){return <div className="heading"><div><div className="eyebrow">CLINICFLOW WORKSPACE</div><h1>{ui(title,lang)}</h1><p>{ui(description,lang)}</p></div>{action}</div>}
export function Stat({label,value,description,lang='en'}:{label:string;value:ReactNode;description:string;lang?:Lang}){return <div className="card stat"><small>{ui(label,lang)}</small><div className="num">{value}</div><div className="sub">{ui(description,lang)}</div></div>}
export function Table({headers,rows,lang='en'}:{headers:string[];rows:ReactNode[][];lang?:Lang}){return <div className="tablebox"><table className="table"><thead><tr>{headers.map((h,i)=><th key={i}>{ui(h,lang)}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j} data-label={ui(headers[j]||'',lang)}>{v}</td>)}</tr>)}</tbody></table>{!rows.length&&<div className="empty">{ui('No records yet.',lang)}</div>}</div>}
export function Form({children,onSubmit,submit,icon='check'}:{children:ReactNode;onSubmit:(data:Record<string,string>)=>Promise<void>|void;submit:string;icon?:string}){const [busy,setBusy]=useState(false);const [error,setError]=useState('');async function handle(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;const values=Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>;setBusy(true);setError('');try{await onSubmit(values)}catch(e){setError(e instanceof Error?e.message:'Action failed')}finally{setBusy(false)}}return <form className="form" onSubmit={handle}>{error&&<div role="alert" className="auth-error">{error}</div>}{children}<Button type="submit" disabled={busy} kind="green" icon={icon}>{busy?'Please wait…':submit}</Button></form>}
export function Modal({title,children,onClose,className}:{title:string;children:ReactNode;onClose:()=>void;className?:string}){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;d?.showModal();return()=>{if(d?.open)d.close()}},[]);return <dialog ref={ref} className={className} aria-label={title} onCancel={onClose}><div className="row"><h2>{title}</h2><button className="close" onClick={onClose} aria-label="Close">×</button></div>{children}</dialog>}
export {speak} from './voice';
export type Notify=(message:string)=>void;
