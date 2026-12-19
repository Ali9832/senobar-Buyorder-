/* Behaviour layer: keep this file separate from page markup and styling. */
(function () {
  'use strict';
  const S = window.DemoStore;
  if (!S) return;
  const page = location.pathname.split('/').pop().toLowerCase();
  const faDate = value => value ? new Date(value).toLocaleDateString('fa-IR') : 'امروز';
  const mapItems = items => (items || []).map(i => ({ name: i.name, reqQty: Number(i.qty) || 1, actualQty: Number(i.qty) || 1, unit: i.unit || 'عدد', unitPrice: Number(i.price || i.estimatedPrice) || 0, checked: false, note: i.note || '' }));

  function loginPage() {
    const old = window.handleLogin;
    window.handleLogin = function (event) {
      event.preventDefault();
      const role = document.querySelector('.role-tab[aria-checked="true"]')?.dataset.role || 'chef';
      const username = document.getElementById('username-input')?.value || S.ROLES[role];
      S.login(role, username);
      const target = role === 'chef' ? 'chef.html' : role === 'buyer' ? 'Buying.html' : 'hesabdar.html';
      if (typeof window.showToast === 'function') window.showToast('ورود با موفقیت انجام شد.');
      setTimeout(() => { location.href = target; }, 250);
    };
    if (typeof old !== 'function') document.querySelector('form')?.addEventListener('submit', e => window.handleLogin(e));
  }

  function chefPage() {
    if (!S.guard('chef')) return;
    const sync = () => {
      if (typeof requests !== 'undefined') requests.length = 0;
      S.getOrders().filter(o => ['submitted', 'purchased', 'approved'].includes(o.status)).forEach(o => {
        if (typeof requests !== 'undefined') requests.unshift({ id:o.id, title:o.title || ('سبد خرید '+o.id), section:'آشپزخانه', date:faDate(o.createdAt), priority:o.priority || 'normal', status:o.status === 'submitted' ? 'pending' : o.status, note:o.notes || '', items:(o.items || []).map(i => ({name:i.name, qty:Number(i.qty)||1, unit:i.unit || 'عدد', note:i.note || ''})) });
      });
      if (typeof window.renderRequests === 'function') window.renderRequests();
    };
    sync(); window.addEventListener('demo-store-change', sync);
    const original = window.submitRequestForm;
    if (typeof original === 'function') window.submitRequestForm = function (event) {
      original(event);
      const title = document.getElementById('form-title')?.value.trim();
      const rows = [...document.querySelectorAll('#form-items-container > div')];
      const items = rows.map(row => ({ name:row.querySelector('.item-name')?.value.trim(), qty:Number(row.querySelector('.item-qty')?.value)||1, unit:row.querySelector('.item-unit')?.value || 'عدد', estimatedPrice:0, price:null })).filter(i => i.name);
      if (!title || !items.length) return;
      const orders = S.getOrders(); const id = document.getElementById('form-edit-id')?.value.trim(); const existing = id && orders.find(o => o.id === id);
      if (existing) { existing.title=title; existing.items=items; existing.notes=document.getElementById('form-note')?.value || ''; existing.status='submitted'; S.addLog(existing,'chef','سفارش اصلاح و دوباره ارسال شد.'); S.saveOrders(orders); }
      else { const order={id:'REQ-'+Date.now().toString().slice(-6),title,cafe:S.getSession()?.name,createdAt:new Date().toISOString(),status:'submitted',items,invoice:null,notes:document.getElementById('form-note')?.value || '',log:[]}; S.addLog(order,'chef','سفارش توسط آشپز ثبت شد.'); S.saveOrders([...orders,order]); }
    };
    S.mountTools();
  }

  function buyerPage() {
    if (!S.guard('buyer')) return;
    const main = document.querySelector('main'); if (!main) return;
    main.hidden = true;
    const queue = document.createElement('aside'); queue.id='buyer-invoice-sidebar'; queue.className='max-w-lg mx-auto w-full px-gutter-md py-4';
    queue.innerHTML='<div class="bg-light-surface-container-lowest border border-light-outline-variant/60 rounded-md p-gutter-md"><h3 class="font-headline text-headline-sm mb-3">فاکتورها</h3><div id="buyer-invoice-list" class="space-y-2"></div></div>';
    main.parentNode.insertBefore(queue, main);
    const render = () => {
      const list=document.getElementById('buyer-invoice-list'); const orders=S.getOrders().filter(o=>['submitted','returned','purchased','approved'].includes(o.status));
      list.innerHTML=orders.length ? orders.map(o=>{const locked=!['submitted','returned'].includes(o.status); const label=o.status==='returned'?'برگشت برای اصلاح':S.STATUS[o.status]||o.status; return `<button type="button" data-order="${o.id}" ${locked?'disabled':''} class="w-full text-right p-3 rounded border border-light-outline-variant/40 ${locked?'opacity-60':'hover:bg-light-surface-container-low'}"><b>${o.title||o.id}</b><small class="block mt-1">${o.id} • ${label}</small></button>`}).join(''):'<p>فاکتوری در صف نیست.</p>';
      list.querySelectorAll('[data-order]').forEach(btn=>btn.onclick=()=>{const o=orders.find(x=>x.id===btn.dataset.order); if(!o||!['submitted','returned'].includes(o.status))return; const d={id:o.id,date:faDate(o.createdAt),title:o.title||o.id,priority:o.priority==='urgent'?'فوری':'عادی',statusText:o.status==='returned'?'نیاز به اصلاح':'در انتظار خرید',supplier:o.invoice?.supplier||'',invoiceNo:o.invoice?.invoiceNo||'',discount:0,tax:0,payment:o.invoice?.payment||'کارت',revisionReason:o.returnReason||o.notes||'',items:mapItems(o.items)}; if(typeof datasets!=='undefined')datasets[o.status==='returned'?'edit':'new']=d; if(typeof window.switchFormMode==='function')window.switchFormMode(o.status==='returned'?'edit':'new'); main.hidden=false; main.scrollIntoView({behavior:'smooth'});});
    };
    render(); window.addEventListener('demo-store-change',render);
    const original=window.submitInvoiceForm;
    if(typeof original==='function')window.submitInvoiceForm=function(){original();try{const d=typeof datasets!=='undefined'?datasets[typeof formMode!=='undefined'?formMode:'new']:null;const orders=S.getOrders();const o=orders.find(x=>x.id===d?.id);if(o){o.items=(d.items||[]).map(i=>({...i,price:Number(i.unitPrice)||0}));o.status='purchased';o.invoice={supplier:d.supplier,invoiceNo:d.invoiceNo,payment:d.payment,image:window._demoInvoiceImage||null};S.addLog(o,'buyer','فاکتور ثبت شد.');S.saveOrders(orders);}}catch(e){alert('ذخیره فاکتور ناموفق بود.')}main.hidden=true;render();};
    const oldPhoto=window.handlePhotoChange; window.handlePhotoChange=async function(event){const file=event.target.files?.[0];if(!file)return;try{window._demoInvoiceImage=await S.compressImage(file);const img=document.getElementById('receipt-preview-img');if(img)img.src=window._demoInvoiceImage;}catch(e){alert(e.message)}};
    S.mountTools();
  }

  function accountantPage() {
    if (!S.guard('accountant')) return;
    const sync=()=>{const stored=S.getOrders().filter(o=>['purchased','approved','returned'].includes(o.status)); if(typeof invoices==='undefined')return; invoices.length=0; stored.forEach(o=>invoices.push({id:o.id,title:o.title||o.id,date:faDate(o.createdAt),supplier:o.invoice?.supplier||o.cafe||'',paymentMethod:o.invoice?.payment||'کارت',discount:0,tax:0,status:o.status==='purchased'?'purchased':o.status==='approved'?'approved':'revision',receiptImg:o.invoice?.image||'',items:(o.items||[]).map(i=>({name:i.name,reqQty:Number(i.qty)||1,actualQty:Number(i.qty)||1,unit:i.unit||'عدد',unitPrice:Number(i.price||i.estimatedPrice)||0}))})); if(stored[0]&&typeof activeInvoiceId!=='undefined')activeInvoiceId=stored[0].id; window.renderKpis?.();window.renderAuditQueue?.();if(stored[0])window.renderInvoiceDetail?.();};
    sync(); window.addEventListener('demo-store-change',sync);
    const approve=window.approveActiveInvoice, ret=window.confirmReturnInvoice;
    if(typeof approve==='function')window.approveActiveInvoice=function(){approve();const orders=S.getOrders();const o=orders.find(x=>x.id===activeInvoiceId);if(o){o.status='approved';S.addLog(o,'accountant','فاکتور تأیید شد.');S.saveOrders(orders);}};
    if(typeof ret==='function')window.confirmReturnInvoice=function(){const reason=document.getElementById('return-reason-input')?.value.trim()||'';ret();const inv=invoices?.find(x=>x.id===activeInvoiceId);const orders=S.getOrders();let o=orders.find(x=>x.id===activeInvoiceId);if(!o&&inv){o={id:inv.id,title:inv.title,createdAt:new Date().toISOString(),status:'returned',items:inv.items,invoice:{supplier:inv.supplier,payment:inv.paymentMethod},notes:reason,returnReason:reason,log:[]};orders.unshift(o);}if(o){o.status='returned';o.returnReason=reason||o.returnReason||'برگشت برای اصلاح';o.notes=o.returnReason;S.addLog(o,'accountant','فاکتور برای اصلاح برگشت داده شد.');S.saveOrders(orders);}};
    S.mountTools();
  }

  if(page==='login.html') loginPage(); else if(page==='chef.html') chefPage(); else if(page==='buying.html') buyerPage(); else if(page==='hesabdar.html') accountantPage();
})();
