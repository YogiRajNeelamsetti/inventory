import {test,expect} from '@playwright/test';
test('stock selection to persisted draft and confirmed purchase',async({page})=>{
 let draft:any=null,fail=true;
 const item={id:5,name:'Assam tea',unit:'packs',current_stock:2,inbound:0,suggested:8,purchase_price:100,basis:'Configured stock threshold'};
 await page.addInitScript(()=>localStorage.authToken='a.'+btoa(JSON.stringify({retailerId:1,exp:2147483647}))+'.b');
 await page.route('**/api/**',async r=>{
  const path=new URL(r.request().url()).pathname,method=r.request().method();
  let data:any={};
  if(path.endsWith('/reorders'))data={items:[item],calculated_at:new Date().toISOString()};
  else if(path.endsWith('/suppliers'))data={suppliers:[{id:3,company_name:'Eastern Supplies'}]};
  else if(path.endsWith('/drafts')){
   if(method==='POST'){const body=r.request().postDataJSON();draft={id:8,version:1,review:'latest',order_id:null,order:body.order};data=draft}
   else data=draft?[{id:8,version:1,order_id:draft.order_id}]:[];
  }else if(path.endsWith('/drafts/8/confirm')){
   if(fail){fail=false;return r.fulfill({status:409,json:{message:'Stock changed. Reload and review.'}})}
   draft.order_id=10;data={order_id:10};
  }else if(path.endsWith('/drafts/8')){
   if(method==='PATCH'){draft.order=r.request().postDataJSON().order;draft.version++}data=draft;
  }else if(path.endsWith('/purchase-orders'))data={purchase_orders:[]};
  else if(path.endsWith('/purchase-orders/10'))data={purchase_order:{id:10,supplier_name:'Eastern Supplies',status:'pending',items:draft.order.items,total_amount:800,paid_amount:0}};
  return r.fulfill({json:{success:true,data}});
 });
 await page.goto('/reorders');
 await page.getByRole('checkbox',{name:'Select Assam tea'}).check();
 await page.getByLabel('Supplier for Assam tea').selectOption('3');
 await page.getByRole('button',{name:'Save supplier drafts'}).click();
 await page.getByRole('link',{name:/Draft #8/}).click();
 await expect(page.getByRole('heading',{name:'Supplier draft #8'})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('heading',{name:'Supplier draft #8'})).toBeVisible();
 await page.getByLabel('Quantity for item 5').fill('9');
 await expect(page.getByRole('button',{name:'Confirm purchase order'})).toBeDisabled();
 await page.getByRole('button',{name:'Save changes'}).click();
 await page.getByRole('button',{name:'Confirm purchase order'}).click();
 await expect(page.getByRole('alert')).toContainText('Stock changed');
 await page.getByRole('button',{name:'Reload latest data'}).click();
 await page.getByRole('button',{name:'Confirm purchase order'}).click();
 await expect(page.getByRole('link',{name:'View and receive purchase →'})).toBeVisible();
 await page.getByRole('button',{name:'← Replenishment'}).click();
 for(const width of [360,768,1440]){
  await page.setViewportSize({width,height:900});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.screenshot({path:'test-results/reorders-'+width+'.png',fullPage:true});
 }
});
