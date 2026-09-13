'use client';
import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Textarea} from '@/components/ui/textarea';
import {Dialog,DialogContent,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {TextField} from './fields';
import {upload,save} from '@/lib/client';
import {uid,type Product} from '@/lib/encarte';
export default function ProductEditor({initial,onClose,onSaved,useForOffer=false}:{initial?:Product;useForOffer?:boolean;onClose:()=>void;onSaved:(p:Product)=>void}){
 const [p,setP]=useState<Product>(initial?structuredClone(initial):{id:uid(),name:'',brand:'',pack:'',unit:'CADA',assets:[],aliases:[],version:0}),[aliases,setAliases]=useState(initial?.aliases.join('\n')||''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function add(files:FileList|null){if(!files)return;setBusy(true);try{const all=[];for(const f of Array.from(files).slice(0,8-p.assets.length))all.push(await upload(f));setP({...p,assets:[...p.assets,...all]})}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function submit(){setBusy(true);setError('');try{onSaved(await save('products',{...p,aliases:aliases.split('\n').map(x=>x.trim()).filter(Boolean)}));onClose()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <Dialog open onOpenChange={v=>!v&&!busy&&onClose()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogTitle>{initial?.version?'Editar produto':'Novo produto'}</DialogTitle><DialogDescription>Imagens e nomes alternativos ficam disponíveis nas próximas edições.</DialogDescription><TextField label="Nome completo do produto" value={p.name} onChange={name=>setP({...p,name})}/><div className="two-fields"><TextField label="Marca" value={p.brand} onChange={brand=>setP({...p,brand})}/><TextField label="Embalagem" value={p.pack} onChange={pack=>setP({...p,pack})}/></div><TextField label="Unidade de venda" value={p.unit} onChange={unit=>setP({...p,unit})}/><label className="field"><span>Nomes alternativos — um por linha</span><Textarea value={aliases} onChange={e=>setAliases(e.target.value)}/></label><div className="asset-row">{p.assets.map((a,i)=><div key={a.id}><img src={'/api/assets/'+a.id} alt={a.name}/><Button variant="ghost" onClick={()=>setP({...p,assets:p.assets.filter((_,j)=>j!==i)})}>Remover</Button></div>)}</div><label className="upload-label">Adicionar PNG/JPG<input type="file" accept="image/png,image/jpeg" multiple disabled={busy} onChange={e=>add(e.target.files)}/></label>{error&&<p role="alert" className="notice">{error}</p>}<Button disabled={busy||!p.name.trim()||!p.assets.length} onClick={submit}>{busy?'Salvando…':useForOffer?'Salvar e usar na lista':'Salvar produto'}</Button></DialogContent></Dialog>
}

