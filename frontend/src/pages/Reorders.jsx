import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {api} from '../services/api';
import {formatCurrency,handleApiError} from '../utils/helpers';
import './Reorders.css';
export default function Reorders(){
 const [params,setParams]=useSearchParams(),draftId=params.get('draft');
 const [items,setItems]=useState([]),[suppliers,setSuppliers]=useState([]),[drafts,setDrafts]=useState([]);
 const [selected,setSelected]=useState({}),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[days,setDays]=useState(14),[calculated,setCalculated]=useState('');
 const [keys,setKeys]=useState({});
 async function load(){
  setBusy(true);setError('');
  try{
   const [stock,supply,list]=await Promise.all([api.getReorders(days),api.getSuppliers(),api.getReorderDrafts()]);
   setItems(stock.data.items);setCalculated(stock.data.calculated_at);setSuppliers(supply.data.suppliers||[]);setDrafts(list.data);
   if(draftId){const result=await api.getReorderDraft(draftId);setDraft(result.data)}
   else setDraft(null);
  }catch(e){setError(handleApiError(e))}finally{setBusy(false)}
 }
 useEffect(()=>{void load()},[draftId,days]);
 function choose(item){
  setSelected(old=>{const next={...old};if(next[item.id])delete next[item.id];else next[item.id]={item_id:item.id,item_name:item.name,quantity:String(item.suggested>0?item.suggested:1),unit_price:String(item.purchase_price),supplier_id:''};return next});
 }
 function edit(id,key,value){setSelected(old=>({...old,[id]:{...old[id],[key]:value}}))}
 function supplierOptions(){return <><option value="">Choose supplier</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.company_name}</option>)}</>}
 async function saveSelected(){
  setBusy(true);setError('');setNotice('');
  try{
   const groups={};
   for(const line of Object.values(selected)){
    if(!line.supplier_id)throw Error('Choose a supplier for each selected item.');
    if(!(Number(line.quantity)>0&&Number(line.unit_price)>0))throw Error('Enter a positive quantity and unit cost.');
    (groups[line.supplier_id]??=[]).push({item_id:Number(line.item_id),quantity:Number(line.quantity),unit_price:Number(line.unit_price)});
   }
   let count=0;
   for(const [supplier,lines] of Object.entries(groups)){
    const key=keys[supplier]||crypto.randomUUID();setKeys(old=>({...old,[supplier]:key}));
    await api.saveReorderDraft({request_key:key,order:{supplier_id:Number(supplier),items:lines}});
    setSelected(old=>Object.fromEntries(Object.entries(old).filter(([,v])=>v.supplier_id!==supplier)));
    setKeys(old=>{const n={...old};delete n[supplier];return n});count++;
   }
   setNotice(count+' supplier draft'+(count===1?'':'s')+' saved. Open one below to review and confirm.');await load();
  }catch(e){setError(handleApiError(e))}finally{setBusy(false)}
 }
 async function saveDraft(){
  setBusy(true);setError('');
  try{const order={...draft.order,items:draft.order.items.map(l=>({...l,quantity:Number(l.quantity),unit_price:Number(l.unit_price)}))};const result=await api.updateReorderDraft(draftId,{version:draft.version,order});setDraft(result.data);setNotice('Draft saved. Review the quantities before confirming.')}
  catch(e){setError(handleApiError(e))}finally{setBusy(false)}
 }
 async function confirm(){
  setBusy(true);setError('');
  try{const result=await api.confirmReorderDraft(draftId,{review:draft.review});setDraft(old=>({...old,order_id:result.data.order_id}));setNotice('Purchase order confirmed. Receive the delivery when the stock arrives.');await load()}
  catch(e){setError(handleApiError(e))}finally{setBusy(false)}
 }
 function changeDraft(field,value,index){
  setDraft(old=>({...old,dirty:true,order:index===undefined?{...old.order,[field]:value}:{...old.order,items:old.order.items.map((line,i)=>i===index?{...line,[field]:value}:line)}}));
 }
 const chosen=Object.values(selected);
 return <div className="reorder-page page-shell">
  <header className="reorder-heading"><div><span className="reorder-kicker">STOCK & SUPPLIERS</span><h1>Keep the shelves ready.</h1><p>Review what is running low, then build a purchase for each supplier.</p></div><Link to="/purchases">All purchases →</Link></header>
  {error&&<div className="reorder-error" role="alert">{error} <button onClick={()=>void load()}>Reload latest data</button></div>}
  {notice&&<p className="reorder-notice" role="status">{notice}</p>}
  {busy&&<p role="status">Updating replenishment…</p>}
  {draftId&&draft?<section className="reorder-sheet">
   <button className="reorder-back" onClick={()=>setParams({})}>← Replenishment</button>
   <h2>Supplier draft #{draft.id}</h2>
   {draft.order_id?<><p>Confirmed as purchase #{draft.order_id}. Stock changes only after the delivery is received.</p><Link className="btn btn-primary" to={"/purchases?order="+draft.order_id}>View and receive purchase →</Link></>:<>
    <p>Saving this draft does not change stock or supplier balances.</p>
    <label>Supplier <select value={draft.order.supplier_id} onChange={e=>changeDraft('supplier_id',Number(e.target.value))}>{supplierOptions()}</select></label>
    <div className="reorder-table-wrap"><table><thead><tr><th>Item</th><th>Order quantity</th><th>Unit cost</th><th>Amount</th></tr></thead><tbody>
    {draft.order.items.map((line,index)=><tr key={line.item_id}><td>{items.find(i=>i.id===line.item_id)?.name||'Item '+line.item_id}</td><td><input aria-label={'Quantity for item '+line.item_id} type="number" min=".01" step=".01" value={line.quantity} onChange={e=>changeDraft('quantity',e.target.value,index)}/></td><td><input aria-label={'Unit cost for item '+line.item_id} type="number" min=".01" step=".01" value={line.unit_price} onChange={e=>changeDraft('unit_price',e.target.value,index)}/></td><td>{formatCurrency(Number(line.quantity)*Number(line.unit_price))}</td></tr>)}
    </tbody></table></div>
    <footer className="reorder-review"><span>Review stock and incoming orders before placing this purchase.</span><button className="btn btn-secondary" disabled={busy} onClick={()=>void saveDraft()}>Save changes</button><button className="btn btn-primary" disabled={busy||draft.dirty} onClick={()=>void confirm()}>Confirm purchase order</button></footer>
    {draft.dirty&&<p>Save your changes before confirming.</p>}
   </>}
  </section>:!draftId&&<>
   <div className="reorder-toolbar"><label>Stock coverage <select value={days} onChange={e=>setDays(Number(e.target.value))}>{[7,14,21,30].map(n=><option key={n} value={n}>{n} days</option>)}</select></label><span>{calculated?'Calculated '+new Date(calculated).toLocaleTimeString():''} · Confirmed inbound stock is included</span></div>
   <section className="reorder-sheet"><div className="reorder-table-wrap"><table><thead><tr><th>Select / item</th><th>On shelf</th><th>Incoming</th><th>Suggested</th><th>Order quantity</th><th>Unit cost</th><th>Supplier</th></tr></thead><tbody>
    {items.map(item=><tr key={item.id} className={selected[item.id]?'chosen':''}><td><label className="reorder-item"><input type="checkbox" checked={!!selected[item.id]} onChange={()=>choose(item)} aria-label={'Select '+item.name}/><span><strong>{item.name}</strong><small>{item.basis}</small></span></label></td><td>{item.current_stock} <small>{item.unit}</small></td><td>{item.inbound}</td><td><span className={item.suggested>0?'reorder-low':''}>{item.suggested}</span></td><td>{selected[item.id]?<input type="number" min=".01" step=".01" aria-label={'Quantity for '+item.name} value={selected[item.id].quantity} onChange={e=>edit(item.id,'quantity',e.target.value)}/>:'—'}</td><td>{selected[item.id]?<input type="number" min=".01" step=".01" aria-label={'Unit cost for '+item.name} value={selected[item.id].unit_price} onChange={e=>edit(item.id,'unit_price',e.target.value)}/>:formatCurrency(item.purchase_price)}</td><td>{selected[item.id]?<select aria-label={'Supplier for '+item.name} value={selected[item.id].supplier_id} onChange={e=>edit(item.id,'supplier_id',e.target.value)}>{supplierOptions()}</select>:'—'}</td></tr>)}
   </tbody></table></div>
   {!busy&&!items.length&&<p className="reorder-empty">Add products to your stock list to begin. <Link to="/inventory">Open stock →</Link></p>}
   {!suppliers.length&&!busy&&<p className="reorder-empty">Add a supplier before creating a draft. <Link to="/purchases?tab=suppliers">Manage suppliers →</Link></p>}
   <footer className="reorder-review"><span><strong>{chosen.length} selected</strong> · Estimated {formatCurrency(chosen.reduce((sum,l)=>sum+Number(l.quantity)*Number(l.unit_price),0))}</span><button className="btn btn-primary" disabled={busy||!chosen.length} onClick={()=>void saveSelected()}>Save supplier drafts</button></footer></section>
   <section className="reorder-drafts"><h2>Your purchase drafts</h2><p>Return to a saved draft to adjust quantities or confirm the order.</p>{drafts.map(d=><Link key={d.id} to={'?draft='+d.id}><strong>Draft #{d.id}</strong><span>{d.order_id?'Purchase #'+d.order_id+' confirmed':'Awaiting review'}</span><span>Open →</span></Link>)}{!drafts.length&&<p>No drafts yet. Select stock above to prepare your first purchase.</p>}</section>
  </>}
 </div>
}
