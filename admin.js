(() => {
'use strict';
const cfg=window.R2RIDE_CONFIG;
if(!cfg||!window.supabase){document.getElementById('status').textContent='Supabase configuration did not load.';return;}
const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:'r2ride-admin-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const $=id=>document.getElementById(id);
const status=(message,bad=false)=>{const e=$('status');e.textContent=message;e.className=bad?'danger':'';};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let currentUser=null, adminProfile=null, cache={drivers:[],rides:[],profiles:[],fares:[],payments:[],settings:[],sos:[],gpsCounts:{},fareJobs:{},suspensionHistory:[]};
const money=n=>'NPR '+Number(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
const date=v=>v?new Date(v).toLocaleString():'—';
function show(id,on){$(id).classList.toggle('hidden',!on);}
function table(headers,rows){return '<div class="tablewrap"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+headers.length+'">No records yet.</td></tr>')+'</tbody></table></div>';}
async function verifyAdmin(){
 const {data,error}=await db.auth.getUser();if(error||!data.user)return false;
 currentUser=data.user;
 const q=await db.from('profiles').select('id,email,full_name,role').eq('id',currentUser.id).maybeSingle();
 if(q.error){status('Could not verify admin profile: '+q.error.message,true);return false;}
 if(q.data?.role!=='admin'){status('Access denied. This account does not have the administrator role.',true);await db.auth.signOut();return false;}
 adminProfile=q.data;return true;
}
async function login(e){e.preventDefault();status('Signing in…');const {error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error){status(error.message,true);return;}await start();}
async function forgot(){const email=$('email').value.trim();if(!email){status('Enter your admin email first.',true);return;}const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});status(error?error.message:'If the account exists, a recovery email has been sent. Use the newest email.',!!error);}
async function reset(e){e.preventDefault();const p=$('newPassword').value;if(p!==$('confirmPassword').value){status('Passwords do not match.',true);return;}const {error}=await db.auth.updateUser({password:p});if(error){status(error.message,true);return;}await db.auth.signOut();show('resetPanel',false);show('loginPanel',true);status('Password updated. Sign in with your new password.');}
async function start(){if(!await verifyAdmin())return;show('loginPanel',false);show('resetPanel',false);show('dashboard',true);$('adminIdentity').textContent='Signed in: '+(adminProfile.email||adminProfile.full_name);await loadAll(true);markAdminTabReviewed('overview');if(!window.r2rideSosPoll)window.r2rideSosPoll=setInterval(()=>loadAll(false),10000);}
async function loadAll(forceRender=false){if(loadAll.running)return;loadAll.running=true;if(forceRender)status('Loading dashboard data…');
 const results=await Promise.all([
 db.from('profiles').select('id,full_name,email,phone,role,created_at').order('created_at',{ascending:false}).limit(500),
 db.from('driver_details').select('user_id,vehicle_type,vehicle_make,vehicle_model,vehicle_year,vehicle_color,plate_number,license_number,verification_status,is_online,suspension_reason,suspension_started_at,suspension_ends_at,created_at').order('created_at',{ascending:false}).limit(500),
 db.from('rides').select('*').order('requested_at',{ascending:false}).limit(500),
 db.from('fare_rules').select('*').order('vehicle_type'),
 db.from('ride_payments').select('*').order('created_at',{ascending:false}).limit(500),
 db.from('app_settings').select('*').order('setting_key'),
 db.from('passenger_sos_alerts').select('*').order('created_at',{ascending:false}).limit(100),
 db.from('ride_gps_samples').select('ride_id').limit(20000),
 db.from('ride_fare_verification_jobs').select('ride_id,status,attempt_count,last_error_code,last_error_message'),
  db.from('driver_suspension_history').select('id,driver_user_id,admin_user_id,reason,duration_days,started_at,ends_at').order('created_at',{ascending:false}).limit(200)
 ]);
 const [profiles,drivers,rides,fares,payments,settings,sos,gps,jobs,suspensions]=results;
 const errors=[profiles,drivers,rides,fares,payments,settings,sos].filter(x=>x.error).map(x=>x.error.message);
 const gpsCounts={};(gps.data||[]).forEach(x=>{gpsCounts[x.ride_id]=(gpsCounts[x.ride_id]||0)+1;});
 const fareJobs={};(jobs.data||[]).forEach(x=>{fareJobs[x.ride_id]=x;});
 cache={profiles:profiles.data||[],drivers:drivers.data||[],rides:rides.data||[],fares:fares.data||[],payments:payments.data||[],settings:settings.data||[],sos:sos.data||[],gpsCounts,fareJobs,suspensionHistory:suspensions.data||[]};
 if(errors.length)status('Some sections could not load: '+errors.join(' | '),true);else if(forceRender)status('Dashboard data updated.');
 renderStats();
 updateAdminNotificationBadges();
 if(forceRender)renderAllSections();
 else {
  const activeTab=document.querySelector('[data-tab].active')?.dataset.tab;
  const editingFare=activeTab==='rides'&&document.activeElement?.closest?.('.fareReviewForm');
  const activePanel=activeTab?document.getElementById('tab-'+activeTab):null;
  const userIsWorking=!!(activePanel&&activePanel.contains(document.activeElement)&&document.activeElement.matches('input,select,textarea,button,[contenteditable="true"]'));
  if(activeTab&&!editingFare&&!userIsWorking)renderTab(activeTab);
 }
 loadAll.running=false;
}
const notificationSeenKey=()=> 'r2ride-admin-notifications-v1:'+String(currentUser?.id||'admin');
function readSeenNotifications(){try{return JSON.parse(localStorage.getItem(notificationSeenKey())||'{}')||{};}catch(_){return {};}}
function notificationItems(tab){
 if(tab==='overview')return cache.sos.filter(x=>x.status==='open').map(x=>'sos:'+x.id);
 if(tab==='drivers')return cache.drivers.filter(x=>String(x.verification_status||'pending').toLowerCase()==='pending').map(x=>'driver:'+x.user_id);
 if(tab==='rides')return [...new Set(cache.rides.filter(x=>x.status==='requested'||(x.status==='completed'&&x.fare_status==='review_required'&&!x.final_fare_npr)).map(x=>'ride:'+x.id))];
 if(tab==='accounts')return cache.profiles.map(x=>'account:'+x.id);
 if(tab==='fares')return cache.fares.map(x=>'fare:'+x.vehicle_type+':'+(x.updated_at||''));
 if(tab==='payments')return cache.payments.map(x=>'payment:'+(x.id||x.ride_id)+':'+(x.created_at||''));
 if(tab==='reports')return [...cache.rides.map(x=>'report-ride:'+x.id),...cache.payments.map(x=>'report-payment:'+(x.id||x.ride_id))];
 if(tab==='settings')return cache.settings.map(x=>'setting:'+x.setting_key+':'+(x.updated_at||''));
 return [];
}
function updateAdminNotificationBadges(){
 const seen=readSeenNotifications();
 document.querySelectorAll('[data-notification-count]').forEach(el=>{
  const tab=el.dataset.notificationCount,old=new Set(Array.isArray(seen[tab])?seen[tab]:[]);
  const count=notificationItems(tab).filter(id=>!old.has(id)).length;
  el.textContent=count?String(count):'';el.title=count+' new items';
  const button=el.closest('button');if(button)button.setAttribute('aria-label',button.textContent.trim()+'; '+count+' new notifications');
 });
}
function markAdminTabReviewed(tab){
 const seen=readSeenNotifications();seen[tab]=notificationItems(tab);
 try{localStorage.setItem(notificationSeenKey(),JSON.stringify(seen));}catch(_){}
 updateAdminNotificationBadges();
}
function renderStats(){
 const passengers=cache.profiles.filter(p=>p.role==='passenger').length;
 $('statPassengers').textContent=passengers;
 $('statDrivers').textContent=cache.drivers.length;
 $('statPending').textContent=cache.drivers.filter(d=>d.verification_status==='pending').length;
 $('statRides').textContent=cache.rides.length;
 $('statCompleted').textContent=cache.rides.filter(r=>r.status==='completed').length;
 $('statRevenue').textContent=money(cache.payments.filter(p=>p.payment_status==='paid').reduce((s,p)=>s+Number(p.amount_npr||0),0));
}
function renderAllSections(){renderSosAlerts();renderDrivers();renderRides();renderAccounts();renderFares();renderPayments();renderReports();renderSettings();renderRecent();}
function renderTab(name){
 if(name==='overview'){renderSosAlerts();renderRecent();}
 else if(name==='drivers')renderDrivers();
 else if(name==='rides')renderRides();
 else if(name==='accounts')renderAccounts();
 else if(name==='fares')renderFares();
 else if(name==='payments')renderPayments();
 else if(name==='reports')renderReports();
 else if(name==='settings')renderSettings();
}
function renderSosAlerts(){const box=$('sosAlerts');if(!box)return;box.replaceChildren();const open=cache.sos.filter(a=>a.status==='open');if(!open.length){box.textContent='No open emergency alerts.';return;}open.forEach(a=>{const p=cache.profiles.find(x=>x.id===a.passenger_id);const el=document.createElement('article');el.className='item';el.style.border='1px solid #d7193f';el.style.borderRadius='10px';el.style.padding='12px';el.style.margin='10px 0';const title=document.createElement('strong');title.textContent='SOS · '+(p?.full_name||'Passenger')+' · '+(p?.phone||'No phone saved');el.append(title);const detail=document.createElement('p');detail.textContent='Ride: '+a.ride_id+' · Driver: '+(a.assigned_driver_id||'Not assigned')+' · '+date(a.created_at);el.append(detail);if(a.latitude!=null&&a.longitude!=null){const loc=document.createElement('p');loc.textContent='Location: '+a.latitude+', '+a.longitude;el.append(loc);const link=document.createElement('a');link.href='https://www.google.com/maps?q='+encodeURIComponent(a.latitude+','+a.longitude);link.target='_blank';link.rel='noopener';link.textContent='Open passenger location';el.append(link);}box.append(el);});}
const driverStatusChoices={};
function renderDrivers(){
 const box=$('driversList');
 const term=($('driverSearch')?.value||'').trim().toLocaleLowerCase();
 const matches=cache.drivers.filter(d=>{
  const p=cache.profiles.find(x=>x.id===d.user_id)||{};
  return !term||String(p.full_name||'').toLocaleLowerCase().includes(term);
 });
 if(!matches.length){box.innerHTML='<p>'+(term?'No drivers match that name.':'No driver applications have been submitted yet.')+'</p>';return;}
 const rows=matches.map(d=>{
  const p=cache.profiles.find(x=>x.id===d.user_id)||{};
  const state=String(d.verification_status||'pending').toLowerCase();
  const selected=driverStatusChoices[d.user_id]||state;
  const activeSuspension=state==='suspended'&&d.suspension_ends_at&&new Date(d.suspension_ends_at)>new Date();
  const statusCell='<select data-driver-status-select="'+esc(d.user_id)+'" '+(activeSuspension?'disabled':'')+'><option value="pending" '+(selected==='pending'?'selected':'')+'>Pending</option><option value="approved" '+(selected==='approved'?'selected':'')+'>Approved</option><option value="rejected" '+(selected==='rejected'?'selected':'')+'>Rejected</option></select> <button type="button" class="primary" data-save-driver-status="'+esc(d.user_id)+'" '+(activeSuspension?'disabled':'')+'>Save</button>';
  return [esc(p.full_name||'Name unavailable'),esc(p.email||'—'),esc(p.phone||'—'),esc([d.vehicle_type,d.vehicle_make,d.vehicle_model].filter(Boolean).join(' ')),esc(d.vehicle_year||'—'),esc(d.vehicle_color||'—'),esc(d.plate_number||'—'),esc(d.license_number||'—'),esc(state.charAt(0).toUpperCase()+state.slice(1)),d.is_online?'Online':'Offline',date(d.created_at),statusCell+' <form data-suspend-driver="'+esc(d.user_id)+'" class="suspendDriverForm"><input name="reason" required minlength="3" maxlength="1000" placeholder="Reason for suspension" '+(state==='suspended'?'disabled':'')+'><select name="days" required '+(state==='suspended'?'disabled':'')+'><option value="1">1 day</option><option value="3">3 days</option><option value="7" selected>7 days</option><option value="14">14 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">365 days</option></select><button type="submit" class="action" '+(state==='suspended'?'disabled':'')+'>Suspend</button></form>'+(d.suspension_ends_at?'<small>Reason: '+esc(d.suspension_reason||'—')+' · Ends: '+esc(date(d.suspension_ends_at))+'</small>':'')];
 });
 box.innerHTML=table(['Driver name','Email','Phone','Vehicle','Year','Colour','Plate number','Licence number','Verification','Availability','Applied','Update status / Suspension'],rows);
 box.querySelectorAll('[data-driver-status-select]').forEach(select=>select.addEventListener('change',()=>{driverStatusChoices[select.dataset.driverStatusSelect]=select.value;}));
 box.querySelectorAll('[data-suspend-driver]').forEach(form=>form.addEventListener('submit',async event=>{event.preventDefault();const reason=form.elements.reason.value.trim();const days=Number(form.elements.days.value);if(!reason||reason.length<3){status('Enter a reason of at least 3 characters.',true);return;}if(!confirm('Suspend this driver for '+days+' days? They cannot go online or receive rides.'))return;const button=form.querySelector('button[type="submit"]');button.disabled=true;const {data,error}=await db.rpc('admin_suspend_driver',{p_driver_user_id:form.dataset.suspendDriver,p_reason:reason,p_days:days});if(error){status('Could not suspend driver: '+error.message,true);button.disabled=false;return;}status('Driver suspended until '+date(data)+'.');await loadAll(true);}));
  const history=cache.suspensionHistory||[];
  box.insertAdjacentHTML('beforeend','<div class="panel"><h2>Driver suspension history</h2>'+table(['Driver','Reason','Days','Started','Ends','Admin'],history.map(x=>{const p=cache.profiles.find(y=>y.id===x.driver_user_id)||{};return [esc(p.full_name||x.driver_user_id),esc(x.reason),String(x.duration_days),date(x.started_at),date(x.ends_at),esc(x.admin_user_id)];}))+'</div>');
  box.querySelectorAll('[data-save-driver-status]').forEach(button=>button.addEventListener('click',()=>{const id=button.dataset.saveDriverStatus;const driver=cache.drivers.find(d=>d.user_id===id);const state=driverStatusChoices[id]||driver?.verification_status||'pending';setDriverStatus(id,state);}));
}
async function setDriverStatus(id,state){if(state==='suspended'){status('Use the Suspend button to enter a reason and duration.',true);return;}if(!confirm('Set this driver to '+state+'?'))return;const {error}=await db.from('driver_details').update({verification_status:state}).eq('user_id',id);if(error){status('Could not update driver: '+error.message,true);return;}status('Driver status updated.');await loadAll();}
async function openDocument(path){if(!path){status('No document uploaded for this field.',true);return;}const {data,error}=await db.storage.from('driver-private').createSignedUrl(path,60);if(error){status('Could not open document: '+error.message,true);return;}window.open(data.signedUrl,'_blank','noopener');}
function renderRides(){
 const reviewRides=cache.rides.filter(r=>r.status==='completed'&&r.fare_status==='review_required'&&!r.final_fare_npr);
 const reviewHtml=reviewRides.length?'<div class="panel" style="border-color:#ff9a50"><h2>Fare review required ('+reviewRides.length+')</h2><p class="muted">Automatic calculation is available when reliable GPS evidence exists. Manual finalization requires the admin to confirm the actual distance and explain the evidence. Missing GPS is never treated as zero distance.</p>'+reviewRides.map(r=>{
  const gpsCount=cache.gpsCounts[r.id]||0,job=cache.fareJobs[r.id]||{};
  const canRetry=gpsCount>=2;
  return '<article class="item" style="border-top:1px solid #6a8296;padding:14px 0"><strong>Ride '+esc(r.id)+'</strong><p>Vehicle: '+esc(r.vehicle_type||'—')+' · GPS samples: '+gpsCount+' · Job: '+esc(job.status||'—')+' · Attempts: '+Number(job.attempt_count||0)+'</p><p>Reason: '+esc(r.fare_verification_reason||job.last_error_message||job.last_error_code||'No reason recorded')+'</p><p>Fare snapshot: Base '+money(r.fare_base_snapshot_npr)+' + '+money(r.fare_per_km_snapshot_npr)+'/km · Commission '+esc(r.fare_commission_snapshot_percent)+'%</p><p><strong>Automatic option</strong><br><button type="button" class="action" data-retry-fare="'+esc(r.id)+'" '+(!canRetry?'disabled title="At least two GPS samples are required"':'')+'>Retry automatic OSRM verification</button> '+(!canRetry?'<span class="muted">Not available: insufficient GPS samples</span>':'')+'</p><form class="fareReviewForm" data-review-ride="'+esc(r.id)+'"><strong>Manual option — verified distance</strong><div class="two"><div class="field"><label>Confirmed road distance (metres)</label><input name="distance" type="number" min="0" step="0.1" required placeholder="Example: 1250"></div><div class="field"><label>Reason and evidence checked</label><input name="reason" type="text" minlength="10" maxlength="1000" required placeholder="Explain how the actual distance was confirmed"></div></div><p class="muted">Zero distance is accepted only with reason beginning: ZERO-DISTANCE CONFIRMED:</p><p data-fare-preview></p><button type="submit" class="primary">Approve &amp; finalize fare</button></form></article>';
 }).join('')+'</div>':'<div class="panel"><h2>Fare review</h2><p>No completed rides currently require admin fare review.</p></div>';
 const rows=cache.rides.map(r=>[
  esc(r.id),esc(r.status),esc(r.fare_status||'—'),r.final_fare_npr==null?'—':money(r.final_fare_npr),
  esc(r.pickup_text),esc(r.destination_text||'—'),esc(r.passenger_id),esc(r.assigned_driver_id||'—'),date(r.requested_at),
  ['requested','received','accepted','arrived'].includes(r.status)?'<button type="button" class="action" data-cancel-ride="'+esc(r.id)+'">Cancel request</button>':'<span class="muted">—</span>'
 ]);
 $('ridesList').innerHTML=reviewHtml+table(['Ride ID','Status','Fare status','Final fare','Pickup','Destination','Passenger ID','Driver ID','Requested','Action'],rows);
 $('ridesList').querySelectorAll('[data-retry-fare]').forEach(button=>button.addEventListener('click',async()=>{
  const rideId=button.dataset.retryFare;
  if(!confirm('Queue automatic GPS and OSRM verification for this ride? No fare will be guessed.'))return;
  button.disabled=true;button.textContent='Queueing…';
  const {data,error}=await db.rpc('admin_retry_ride_fare_verification',{p_ride_id:rideId});
  if(error){status('Automatic verification could not be queued: '+error.message,true);button.disabled=false;button.textContent='Retry automatic OSRM verification';return;}
  status('Ride queued for automatic OSRM verification. The fare worker will process it.');await loadAll(true);
 }));
 $('ridesList').querySelectorAll('.fareReviewForm').forEach(form=>{
  const distance=form.elements.distance,reason=form.elements.reason,preview=form.querySelector('[data-fare-preview]');
  const ride=cache.rides.find(x=>x.id===form.dataset.reviewRide);
  const updatePreview=()=>{
   if(!distance.value||!ride)return;
   const d=Number(distance.value),fare=Math.round(Number(ride.fare_base_snapshot_npr)+Number(ride.fare_per_km_snapshot_npr)*d/1000);
   const commission=Math.round(fare*Number(ride.fare_commission_snapshot_percent)/100);
   preview.textContent=Number.isFinite(fare)?'Calculated preview: '+money(fare)+' · Driver earnings '+money(fare-commission):'';
  };
  distance.addEventListener('input',updatePreview);
  form.addEventListener('submit',async e=>{
   e.preventDefault();
   const d=Number(distance.value),why=reason.value.trim();
   if(!Number.isFinite(d)||d<0){status('Enter a valid non-negative distance.',true);return;}
   if(d===0&&!why.toUpperCase().startsWith('ZERO-DISTANCE CONFIRMED:')){status('For zero distance, start the reason with ZERO-DISTANCE CONFIRMED: and explain the evidence.',true);return;}
   if(!confirm('Approve and finalize this fare using '+d+' metres as the admin-confirmed distance?'))return;
   const submit=form.querySelector('button[type=submit]');submit.disabled=true;submit.textContent='Finalizing…';
   const {data,error}=await db.rpc('admin_finalize_ride_fare',{p_ride_id:ride.id,p_verified_distance_m:d,p_review_reason:why});
   if(error){status('Fare was not finalized: '+error.message,true);submit.disabled=false;submit.textContent='Approve & finalize fare';return;}
   status('Fare finalized: '+money(data.final_fare_npr)+'. Driver earnings: '+money(data.driver_earnings_npr)+'.');await loadAll(true);
  });
 });
 $('ridesList').querySelectorAll('[data-cancel-ride]').forEach(button=>button.addEventListener('click',async()=>{
  const rideId=button.dataset.cancelRide;
  if(!confirm('Cancel ride request '+rideId+'?'))return;
  button.disabled=true;button.textContent='Cancelling…';
  const {error}=await db.rpc('admin_cancel_ride',{p_ride_id:rideId});
  if(error){status('Could not cancel ride: '+error.message,true);button.disabled=false;button.textContent='Cancel request';return;}
  status('Ride '+rideId+' cancelled by administrator.');await loadAll(true);
 }));
}
function renderAccounts(){
 const type=$('accountType')?.value||'drivers';
 const box=$('accountsList'),summary=$('accountSummary');
 if(type==='drivers'){
  const drivers=cache.drivers;
  const counts={
   total:drivers.length,
   pending:drivers.filter(d=>String(d.verification_status||'pending').toLowerCase()==='pending').length,
   approved:drivers.filter(d=>String(d.verification_status||'').toLowerCase()==='approved').length,
   suspended:drivers.filter(d=>String(d.verification_status||'').toLowerCase()==='suspended').length
  };
  summary.innerHTML='<div class="stat">Registered drivers<strong>'+counts.total+'</strong></div><div class="stat">Pending<strong>'+counts.pending+'</strong></div><div class="stat">Approved<strong>'+counts.approved+'</strong></div><div class="stat">Suspended<strong>'+counts.suspended+'</strong></div>';
  box.innerHTML=table(['Driver name','Email','Phone','Vehicle','Plate number','Verification status','Availability','Registered'],drivers.map(d=>{
   const p=cache.profiles.find(x=>x.id===d.user_id)||{};
   return [esc(p.full_name||'—'),esc(p.email||'—'),esc(p.phone||'—'),esc([d.vehicle_type,d.vehicle_make,d.vehicle_model].filter(Boolean).join(' ')),esc(d.plate_number||'—'),esc(d.verification_status||'pending'),d.is_online?'Online':'Offline',date(d.created_at)];
  }));
 }else{
  const passengers=cache.profiles.filter(p=>p.role==='passenger');
  summary.innerHTML='<div class="stat">Registered passengers<strong>'+passengers.length+'</strong></div>';
  box.innerHTML=table(['Passenger name','Email','Phone','Registered'],passengers.map(p=>[esc(p.full_name||'—'),esc(p.email||'—'),esc(p.phone||'—'),date(p.created_at)]));
 }
}
function renderFares(){
 $('fareList').innerHTML=cache.fares.length?cache.fares.map(f=>'<form class="item fareForm" data-vehicle="'+esc(f.vehicle_type)+'"><h3>'+esc(f.vehicle_type.replace('_',' ').toUpperCase())+'</h3><div class="two"><div class="field"><label>Base fare (NPR)</label><input name="base" type="number" min="0" step="0.01" value="'+esc(f.base_fare_npr)+'" required></div><div class="field"><label>Per kilometre (NPR)</label><input name="km" type="number" min="0" step="0.01" value="'+esc(f.per_km_fare_npr)+'" required></div><div class="field"><label>Commission (%)</label><input name="commission" type="number" min="0" max="100" step="0.01" value="'+esc(f.commission_percent)+'" required></div><div class="field"><label>Active</label><select name="active"><option value="true" '+(f.is_active?'selected':'')+'>Yes</option><option value="false" '+(!f.is_active?'selected':'')+'>No</option></select></div></div><button class="primary">Save '+esc(f.vehicle_type)+' rule</button></form>').join(''):'<p>Fare rule table is not accessible. Check Data API grants and RLS.</p>';
 $('fareList').querySelectorAll('.fareForm').forEach(form=>form.addEventListener('submit',saveFare));
}
async function saveFare(e){e.preventDefault();const f=e.currentTarget,fd=new FormData(f),vehicle=f.dataset.vehicle;const values={base_fare_npr:Number(fd.get('base')),per_km_fare_npr:Number(fd.get('km')),commission_percent:Number(fd.get('commission')),is_active:fd.get('active')==='true',updated_at:new Date().toISOString(),updated_by:currentUser.id};const {error}=await db.from('fare_rules').update(values).eq('vehicle_type',vehicle);if(error){status('Fare rule save failed: '+error.message,true);return;}status(vehicle+' fare rule saved.');await loadAll();}
function renderPayments(){
 $('paymentsList').innerHTML='<form id="paymentForm" class="two"><div class="field"><label>Ride ID</label><select id="paymentRide" required><option value="">Choose completed ride</option>'+cache.rides.filter(r=>r.status==='completed').map(r=>'<option value="'+esc(r.id)+'">'+esc(r.id)+'</option>').join('')+'</select></div><div class="field"><label>Amount (NPR)</label><input id="paymentAmount" type="number" min="0" step="0.01" required></div><div class="field"><label>Method</label><select id="paymentMethod"><option value="cash">Cash</option><option value="online">Online</option></select></div><div class="field"><label>Status</label><select id="paymentStatus"><option value="pending">Pending</option><option value="paid">Paid</option><option value="failed">Failed</option><option value="refunded">Refunded</option></select></div><button class="primary">Record payment</button></form>'+table(['Ride ID','Amount','Method','Status','Date'],cache.payments.map(p=>[esc(p.ride_id),money(p.amount_npr),esc(p.payment_method),esc(p.payment_status),date(p.created_at)]));
 $('paymentForm').addEventListener('submit',savePayment);
}
async function savePayment(e){e.preventDefault();const ride=$('paymentRide').value;if(!ride)return;const row={ride_id:ride,amount_npr:Number($('paymentAmount').value),payment_method:$('paymentMethod').value,payment_status:$('paymentStatus').value,recorded_by:currentUser.id};const {error}=await db.from('ride_payments').insert(row);if(error){status('Payment record not saved: '+error.message,true);return;}status('Payment record saved.');await loadAll();}
function renderReports(){
 const total=cache.rides.length,completed=cache.rides.filter(r=>r.status==='completed').length,cancelled=cache.rides.filter(r=>r.status==='cancelled').length,paid=cache.payments.filter(p=>p.payment_status==='paid').reduce((s,p)=>s+Number(p.amount_npr||0),0),pending=cache.drivers.filter(d=>d.verification_status==='pending').length;
 $('reportsContent').innerHTML='<div class="grid"><div class="stat">Completion rate<strong>'+(total?Math.round(completed/total*100):0)+'%</strong></div><div class="stat">Cancelled rides<strong>'+cancelled+'</strong></div><div class="stat">Pending drivers<strong>'+pending+'</strong></div><div class="stat">Recorded paid total<strong>'+money(paid)+'</strong></div></div><p class="muted">Reports are calculated from available records. No records currently means no historical revenue or ride activity is available to report.</p>';
}
function renderSettings(){const s=Object.fromEntries(cache.settings.map(x=>[x.setting_key,x.setting_value]));$('commission').value=Number(s.platform_commission_percent??0);$('currency').value=String(s.currency??'NPR').replaceAll('"','');$('serviceEnabled').value=String(s.service_enabled??true);}
async function renderRecent(){const lines=[...cache.rides.slice(0,5).map(r=>'Ride '+r.id+' · '+r.status+' · '+date(r.requested_at)),...cache.drivers.slice(0,5).map(d=>'Driver '+d.plate_number+' · '+d.verification_status+' · '+date(d.created_at))];$('recentActivity').innerHTML=lines.length?lines.map(x=>'<p>'+esc(x)+'</p>').join(''):'<p>No activity yet.</p>';}
async function saveSettings(e){e.preventDefault();const values=[['platform_commission_percent',Number($('commission').value)],['currency','NPR'],['service_enabled',$('serviceEnabled').value==='true']];for(const [key,value] of values){const {error}=await db.from('app_settings').upsert({setting_key:key,setting_value:value,updated_at:new Date().toISOString(),updated_by:currentUser.id},{onConflict:'setting_key'});if(error){status('Could not save settings: '+error.message,true);return;}}status('Platform settings saved.');await loadAll();}
$('driverSearch')?.addEventListener('input',renderDrivers);
$('accountType')?.addEventListener('change',renderAccounts);
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x.id==='tab-'+b.dataset.tab));renderTab(b.dataset.tab);markAdminTabReviewed(b.dataset.tab);}));
$('loginForm').addEventListener('submit',login);$('forgot').addEventListener('click',forgot);$('resetForm').addEventListener('submit',reset);$('refresh').addEventListener('click',loadAll);$('settingsForm').addEventListener('submit',saveSettings);$('logout').addEventListener('click',async()=>{await db.auth.signOut();location.reload();});
db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){show('loginPanel',false);show('dashboard',false);show('resetPanel',true);status('Enter and confirm your new password.');}});
db.auth.getSession().then(async({data})=>{if(data.session)await start();});
})();