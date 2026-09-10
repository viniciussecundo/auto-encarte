import type {Asset} from './encarte';
export class RequestError extends Error{constructor(public status:number,message:string){super(message)}}
export async function request<T>(url:string,init?:RequestInit):Promise<T>{const res=await fetch(url,init);const data=await res.json() as T & {error?:string};if(!res.ok)throw new RequestError(res.status,data.error||'Não foi possível concluir.');return data}
export function save<T>(kind:string,value:T){return request<T>('/api/records/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)})}
export async function upload(file:File):Promise<Asset>{const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();const form=new FormData();form.append('file',file);form.append('width',String(image.naturalWidth));form.append('height',String(image.naturalHeight));return await request<Asset>('/api/assets',{method:'POST',body:form})}finally{URL.revokeObjectURL(url)}}


