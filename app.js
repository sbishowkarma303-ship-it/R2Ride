(() => {
 const cfg=window.R2RIDE_CONFIG;if(!cfg||!window.supabase)return;
 const pageName=location.pathname.split('/').pop()||'';
 const isDriverPortal=pageName==='driver.html'||/^driver-(dashboard|rides|earnings|profile|settings|notifications|help|messages|ride-details|vehicle|history|wallet|reviews|support|documents)\.html$/.test(pageName);
 const isAdminPortal=pageName==='admin.html';
 const portalStorageKey=isDriverPortal?'r2ride-driver-auth':isAdminPortal?'r2ride-admin-auth':'r2ride-passenger-auth';
 const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:portalStorageKey,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});window.r2ride=db;
 const passengerAuthDb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:'r2ride-passenger-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 const $=id=>document.getElementById(id),v=id=>$(id)?.value?.trim()||'';
 const status=(id,msg,bad=false)=>{const e=$(id);if(e){e.textContent=msg;e.style.color=bad?'#ff9292':'#a9e6bd';}};
 const listen=(id,ev,fn)=>$(id)?.addEventListener(ev,fn);
 function switchAuth(prefix,show){
  const login=$(prefix+'LoginPanel'),register=$(prefix+'RegisterPanel');
  if(!login||!register)return;
  login.classList.toggle('hidden',show!=='login');
  register.classList.toggle('hidden',show!=='register');
 }
 listen('pShowLogin','click',()=>switchAuth('p','login'));
 listen('pShowRegister','click',()=>switchAuth('p','register'));
 listen('dShowLogin','click',()=>switchAuth('d','login'));
 listen('dShowRegister','click',()=>switchAuth('d','register'));
 [['dLoginShowPassword','dPassword'],['dRegisterShowPassword','dRegPassword'],['dConfirmShowPassword','dConfirmPassword']].forEach(([toggleId,inputId])=>listen(toggleId,'click',()=>{const btn=$(toggleId),input=$(inputId);if(!btn||!input)return;const show=input.type==='password';input.type=show?'text':'password';btn.textContent=show?'🙈 Hide':'👁 Show';btn.setAttribute('aria-label',show?'Hide password':'Show password');}));

 let user=null,profile=null,activeRide=null,channel=null;
 let driverScreenWakeLock=null,driverScreenWakeLockWanted=false;
 async function requestDriverScreenWakeLock(){
  if(!driverScreenWakeLockWanted||document.visibilityState!=='visible')return;
  if(!('wakeLock' in navigator)){
   status('dStatus','Screen wake lock is not supported by this browser. Keep the screen awake manually during the ride.',true);
   return;
  }
  if(driverScreenWakeLock&&!driverScreenWakeLock.released)return;
  try{
   driverScreenWakeLock=await navigator.wakeLock.request('screen');
   driverScreenWakeLock.addEventListener('release',()=>{
    driverScreenWakeLock=null;
    if(driverScreenWakeLockWanted&&document.visibilityState==='visible')requestDriverScreenWakeLock();
   });
  }catch(error){
   driverScreenWakeLock=null;
   status('dStatus','Could not keep the screen awake: '+(error?.message||'Please keep the screen awake manually.'),true);
  }
 }
 async function setDriverScreenWakeLock(active){
  driverScreenWakeLockWanted=!!active;
  if(driverScreenWakeLockWanted)await requestDriverScreenWakeLock();
  else if(driverScreenWakeLock){const lock=driverScreenWakeLock;driverScreenWakeLock=null;try{await lock.release();}catch(_){}}
 }
 document.addEventListener('visibilitychange',()=>{
  if(driverScreenWakeLockWanted&&document.visibilityState==='visible')requestDriverScreenWakeLock();
 });

 async function current(){const {data}=await db.auth.getUser();user=data.user;if(user){const q=await db.from('profiles').select('id,full_name,phone,email,role,avatar_path').eq('id',user.id).maybeSingle();profile=q.data;}return user;}
 listen('pLogin','submit',async e=>{e.preventDefault();const button=$('pLogin')?.querySelector('button[type=submit],button:not([type])');if(button)button.disabled=true;status('pStatus','Signing in…');const {data,error}=await db.auth.signInWithPassword({email:v('pEmail'),password:$('pPassword').value});if(error){status('pStatus',error.message,true);if(button)button.disabled=false;return;}const p=await db.from('profiles').select('role').eq('id',data.user.id).maybeSingle();if(p.error||p.data?.role!=='passenger'){status('pStatus',p.error?.message||'This account is not registered as a passenger.',true);await db.auth.signOut();if(button)button.disabled=false;return;}location.href='book-ride.html';});
 listen('pRegister','submit',async e=>{e.preventDefault();const button=$('pRegister')?.querySelector('button[type=submit],button:not([type])');if(button)button.disabled=true;status('pStatus','Creating your account…');const {data,error}=await db.auth.signUp({email:v('pRegEmail'),password:$('pRegPassword').value,options:{data:{full_name:v('pName'),phone:v('pPhone')},emailRedirectTo:'https://sbishowkarma303-ship-it.github.io/R2Ride/book-ride.html'}});if(error){status('pStatus','Registration failed: '+error.message,true);if(button)button.disabled=false;return;}if(data.session&&data.user){const p=await db.from('profiles').select('role').eq('id',data.user.id).maybeSingle();if(p.data?.role==='passenger'){location.href='book-ride.html';return;}status('pStatus',p.error?.message||'Account created, but passenger profile setup is still completing. Please sign in in a moment.',true);if(button)button.disabled=false;return;}status('pStatus','Account created. Check your email and confirm your address. Then sign in; you will be taken directly to ride booking.');if(button)button.disabled=false;});
 listen('pForgot','click',async()=>{const email=v('pEmail')||v('pRegEmail');if(!email){status('pStatus','Enter your email first.',true);return;}const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:new URL('forgot-password.html',location.href).href});status('pStatus',error?.message||'If the account exists, a password reset email has been sent.',!!error);});

 listen('pResetForm','submit',async e=>{e.preventDefault();const a=$('pNewPassword').value,b=$('pConfirmPassword').value;if(a.length<8){status('pStatus','Use at least 8 characters.',true);return;}if(a!==b){status('pStatus','Passwords do not match.',true);return;}const {error}=await db.auth.updateUser({password:a});if(error){status('pStatus',error.message,true);return;}status('pStatus','Password updated. You can now sign in.');$('pResetForm').classList.add('hidden');await db.auth.signOut();});
 db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'&&$('pResetForm')){$('pForgotForm')?.classList.add('hidden');$('pResetForm').classList.remove('hidden');status('pStatus','Choose a new password for your passenger account.');}});

 async function ensureDriverApplication(){await current();if(!user){status('dStatus','Please sign in with your driver account.',true);return false;}if(profile?.role!=='driver'){await db.auth.signOut({scope:'local'});user=null;profile=null;status('dStatus','This account is not registered as a driver. Please use your driver account.',true);return false;}const existing=await db.from('driver_details').select('user_id').eq('user_id',user.id).maybeSingle();if(existing.error){status('dStatus','Could not check your driver application: '+existing.error.message,true);return false;}if(!existing.data){status('dStatus','No driver application is linked to this account yet. Please contact R2Ride support.',true);return false;}return true;}
 listen('dLogin','submit',async e=>{e.preventDefault();const form=$('dLogin'),button=form?.querySelector('button[type=submit],button:not([type])');if(button)button.disabled=true;status('dStatus','Signing in…');try{const {data,error}=await db.auth.signInWithPassword({email:v('dEmail'),password:$('dPassword').value});if(error)throw error;const valid=await ensureDriverApplication();if(!valid)return;location.replace('driver-dashboard.html');}catch(error){status('dStatus','Login failed: '+(error?.message||'Please check your connection and try again.'),true);}finally{if(button)button.disabled=false;}});
 listen('dRegister','submit',async e=>{e.preventDefault();const form=$('dRegister'),button=form?.querySelector('button[type=submit],button:not([type])');if(button)button.disabled=true;status('dStatus','Checking your passenger account…');try{const {data:auth,error:authError}=await passengerAuthDb.auth.getUser();if(authError)throw authError;if(!auth.user)throw new Error('Please sign in to your passenger account first, then submit your driver application.');const {data:passengerProfile,error:profileError}=await passengerAuthDb.from('profiles').select('id,role').eq('id',auth.user.id).maybeSingle();if(profileError)throw profileError;if(passengerProfile?.role!=='passenger')throw new Error('Driver applications must be submitted from a passenger account.');const existing=await passengerAuthDb.from('driver_details').select('user_id,verification_status').eq('user_id',auth.user.id).maybeSingle();if(existing.error)throw existing.error;if(existing.data){status('dStatus','A driver application already exists for this account ('+existing.data.verification_status+').');return;}const year=Number(v('dYear'));if(!Number.isInteger(year)||year<1980||year>new Date().getFullYear())throw new Error('Enter a valid vehicle manufacturing year.');const payload={user_id:auth.user.id,vehicle_type:v('dVehicleType'),vehicle_make:v('dMake'),vehicle_model:v('dModel'),vehicle_year:year,vehicle_color:v('dColor'),plate_number:v('dPlate'),verification_status:'pending',is_online:false};const {error}=await passengerAuthDb.from('driver_details').insert(payload);if(error)throw error;status('dStatus','Driver application submitted using your passenger account. Admin approval is required before receiving rides.');form.reset();}catch(error){status('dStatus','Application not submitted: '+(error?.message||'Please try again.'),true);}finally{if(button)button.disabled=false;}});
 listen('adminLogin','submit',async e=>{e.preventDefault();const {error}=await db.auth.signInWithPassword({email:v('aEmail'),password:$('aPassword').value});if(error){status('aStatus',error.message,true);return;}await loadAdmin();});
 listen('adminForgot','click',async()=>{const email=v('aEmail');if(!email){status('aStatus','Enter your admin email first.',true);return;}const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});status('aStatus',error?.message||'Recovery email sent if the account exists. Open the newest email to set a new password.',!!error);});
 listen('adminResetForm','submit',async e=>{e.preventDefault();const password=$('adminNewPassword').value,confirm=$('adminConfirmPassword').value;if(password.length<8){status('aStatus','Use at least 8 characters.',true);return;}if(password!==confirm){status('aStatus','Passwords do not match.',true);return;}const {error}=await db.auth.updateUser({password});if(error){status('aStatus',error.message,true);return;}status('aStatus','Password updated. Sign in with your new password.');$('adminResetPanel').classList.add('hidden');$('adminLoginPanel').classList.remove('hidden');$('aPassword').value='';await db.auth.signOut();});
 db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){ $('adminLoginPanel')?.classList.add('hidden');$('adminArea')?.classList.add('hidden');$('adminResetPanel')?.classList.remove('hidden');status('aStatus','Choose a new password for the administrator account.');}});
 listen('logout','click',async(e)=>{e.preventDefault();const button=$('logout');if(button){button.style.pointerEvents='none';button.textContent='Signing out…';}const {error}=await db.auth.signOut({scope:'local'});if(error){if(button){button.style.pointerEvents='';button.innerHTML='<span class="nav-icon">↪</span><span>Log out</span>';}status('dStatus','Could not log out: '+error.message,true);return;}location.replace(profile?.role==='passenger'?'login.html':location.pathname.endsWith('passenger.html')?'passenger.html':'driver.html');});
 let passengerPendingRideId=null;
 function setBookingButton(label,disabled=false){const b=$('requestRideButton');if(b){b.textContent=label;b.disabled=disabled;}}
 async function refreshBookingRide(){
  if(!user)return;
  const q=await db.from('rides').select('id,status').eq('passenger_id',user.id).in('status',['requested','received','accepted','arrived','in_progress']).order('requested_at',{ascending:false}).limit(1).maybeSingle();
  if(q.error){status('pStatus','Could not check your active ride: '+q.error.message,true);return;}
  if(!q.data){passengerPendingRideId=null;setBookingButton('Request ride');return;}
  if(['requested','received','accepted','arrived'].includes(q.data.status)){
   passengerPendingRideId=q.data.id;setBookingButton('Cancel ride');
   status('pStatus','Your ride request is active. Waiting for the driver or ride update.');
  }else{
   passengerPendingRideId=null;setBookingButton('Ride in progress',true);
   status('pStatus','Your ride has started. Please use Active Ride to follow it.');
  }
 }
 listen('bookRide','submit',async e=>{
  e.preventDefault();
  if(!user){status('pStatus','Please sign in first.',true);return;}
  const b=$('requestRideButton');if(b)b.disabled=true;
  if(passengerPendingRideId){
   status('pStatus','Cancelling your ride…');
   const {error}=await db.rpc('passenger_cancel_ride',{p_ride_id:passengerPendingRideId});
   if(error){status('pStatus','Could not cancel ride: '+error.message,true);setBookingButton('Cancel ride');return;}
   passengerPendingRideId=null;setBookingButton('Request ride');
   status('pStatus','Ride cancelled successfully.');
   loadPassengerRides();return;
  }
  status('pStatus','Requesting your ride…');
  const {error}=await db.rpc('create_ride_request',{p_pickup_text:v('pickup'),p_destination_text:v('destination')||null,p_vehicle_type:v('rideVehicle')});
  if(error){status('pStatus','Could not request ride: '+error.message,true);setBookingButton('Request ride');return;}
  status('pStatus','Ride requested. Your vehicle and current admin fare rates have been saved with this ride. Waiting for a driver.');
  await refreshBookingRide();loadPassengerRides();
 });
 async function requirePassenger(){if(!await current()){location.href='login.html';return false;}if(profile?.role!=='passenger'){status('pStatus','This page is for passenger accounts.',true);return false;}return true;}
 const R2RIDE_OSRM_PUBLIC='https://desktop-ba45l71.tail596d34.ts.net';
 const R2RIDE_OSRM_BUTWAL_BOUNDS={west:83.045,east:83.839,south:27.479,north:27.931};
 function selectR2RideOsrm(points){
  const inButwal=Array.isArray(points)&&points.length>0&&points.every(point=>
   Number.isFinite(Number(point.lat))&&Number.isFinite(Number(point.lng))&&
   Number(point.lng)>=R2RIDE_OSRM_BUTWAL_BOUNDS.west&&Number(point.lng)<=R2RIDE_OSRM_BUTWAL_BOUNDS.east&&
   Number(point.lat)>=R2RIDE_OSRM_BUTWAL_BOUNDS.south&&Number(point.lat)<=R2RIDE_OSRM_BUTWAL_BOUNDS.north
  );
  return {base:R2RIDE_OSRM_PUBLIC,prefix:inButwal?'/butwal':'',region:inButwal?'Butwal':'Palpa'};
 }
 function rideCoords(text){
  const m=String(text||'').match(/\((-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\)\s*$/);
  return m?{lat:Number(m[1]),lng:Number(m[2])}:null;
 }
 async function estimateRide(r){
  const base=Number(r.fare_base_snapshot_npr),perKm=Number(r.fare_per_km_snapshot_npr);
  if(!Number.isFinite(base)||!Number.isFinite(perKm))return {text:'Estimated fare unavailable',amount:null};
  const from=rideCoords(r.pickup_text),to=rideCoords(r.destination_text);
  if(!to)return {text:'Estimated fare: NPR '+Math.round(base)+' (base fare; destination not set)',amount:base};
  if(!from)return {text:'Select pickup and destination pins to estimate fare.',amount:null};
  try{
   const selected=selectR2RideOsrm([from,to]);
   const path=selected.prefix+'/route/v1/driving/'+from.lng+','+from.lat+';'+to.lng+','+to.lat+'?overview=false';
   let data=null,lastError=null;
   try{const response=await fetch(selected.base+path,{signal:AbortSignal.timeout(12000),mode:'cors',cache:'no-store'});if(!response.ok)throw new Error('Local OSRM HTTP '+response.status);const result=await response.json();if(result.code!=='Ok'||!result.routes?.length)throw new Error(result.message||'Local OSRM found no road route');data=result;}catch(error){lastError=error;}
   if(!data)throw new Error(lastError?.message||'Road routing services are unavailable');
   const km=data.routes[0].distance/1000,amount=Math.round(base+perKm*km);
   return {text:'Estimated fare: NPR '+amount.toLocaleString('en-NP')+' · '+km.toFixed(2)+' road km (estimate only)',amount,km};
  }catch(e){return {text:'Fare estimate unavailable — '+(e?.message||'local road routing failed')+'.',amount:null};}
 }
 let passengerFareRulesCache=null,passengerFareRulesPromise=null;
 async function getPassengerFareRules(){
  if(passengerFareRulesCache)return passengerFareRulesCache;
  if(!passengerFareRulesPromise)passengerFareRulesPromise=db.from('fare_rules').select('vehicle_type,base_fare_npr,per_km_fare_npr,is_active').eq('is_active',true).then(result=>{
   if(result.error)throw result.error;
   const rules={};(result.data||[]).forEach(row=>{rules[row.vehicle_type]=row;});
   passengerFareRulesCache=rules;return rules;
  }).finally(()=>{passengerFareRulesPromise=null;});
  return passengerFareRulesPromise;
 }
 async function showPassengerFareEstimate(){
  const form=$('bookRide');if(!form||!user)return;
  const box=$('passengerFareEstimate');if(!box)return;
  const amountEl=$('estimateAmount'),detailsEl=$('estimateDetails');
  const pickup=v('pickup'),destination=v('destination'),vehicle=v('rideVehicle');
  const key=[pickup,destination,vehicle].join('|');
  if(box.dataset.key===key&&(box.dataset.state==='success'||box.dataset.state==='loading'))return;
  box.dataset.key=key;box.dataset.state='loading';
  const requestKey=key;
  const show=(amount,details)=>{if(box.dataset.key!==requestKey)return;if(amountEl)amountEl.textContent=amount;if(detailsEl)detailsEl.textContent=details;};
  if(!pickup){show('—','Select your pickup pin and destination pin to calculate the estimated fare.');box.dataset.state='success';return;}
  if(!destination){show('—','Select your destination to calculate the estimated fare by road distance.');box.dataset.state='success';return;}
  show('Calculating…','Calculating the road distance and estimated fare.');
  try{
   const rules=await getPassengerFareRules();
   if(box.dataset.key!==requestKey)return;
   const rule=rules[vehicle];
   if(!rule)throw new Error('No active fare rate is configured for '+vehicle+'. Ask the administrator to check its fare rule.');
   const base=Number(rule.base_fare_npr),perKm=Number(rule.per_km_fare_npr);
   if(!Number.isFinite(base)||!Number.isFinite(perKm))throw new Error('The '+vehicle+' fare rule contains an invalid rate.');
   const from=rideCoords(pickup),to=rideCoords(destination);
   if(!from){show('Select pickup pin','Choose your pickup on the map to calculate the distance.');return;}
   if(!to){show('—','Select your destination to calculate the estimated fare by road distance.');return;}
   const result=await estimateRide({pickup_text:pickup,destination_text:destination,fare_base_snapshot_npr:base,fare_per_km_snapshot_npr:perKm});
   if(box.dataset.key!==requestKey)return;
   if(result.amount==null)throw new Error(result.text);
   show('NPR '+Math.round(result.amount).toLocaleString('en-NP'),result.km.toFixed(2)+' km by road · '+(vehicle==='car'?'Car':'Motorbike')+' · Estimated fare');
   box.dataset.state='success';
  }catch(error){
   show('Could not calculate',error.message||'Please check your internet and try again.');
   box.dataset.state='error';
  }
 }
 async function appendDriverEstimate(card,ride){
  const p=document.createElement('p');p.className='muted';p.textContent='Calculating estimated fare…';card.append(p);
  const result=await estimateRide(ride);p.textContent=result.text+' · Driver earnings are estimated after commission.';
 }
 async function loadPassenger(){const guest=$('passengerGuestPanel'),dashboard=$('passengerDashboard'),logout=$('logout'),nav=$('passengerNav');const showGuest=()=>{if(guest)guest.hidden=false;if(dashboard)dashboard.hidden=true;if(logout)logout.hidden=true;if(nav)nav.hidden=true;if($('signedInAs'))$('signedInAs').textContent='Welcome to R2Ride';};const auth=await db.auth.getUser();if(auth.error){showGuest();status('pStatus','Could not check your sign-in: '+auth.error.message,true);return;}user=auth.data.user||null;if(!user){profile=null;showGuest();return;}const q=await db.from('profiles').select('id,full_name,phone,email,role,avatar_path').eq('id',user.id).maybeSingle();if(q.error){showGuest();status('pStatus','Could not verify your passenger profile: '+q.error.message+'. Please try logging in again.',true);return;}profile=q.data;if(profile?.role!=='passenger'){await db.auth.signOut({scope:'local'});user=null;profile=null;showGuest();status('pStatus','This account is not registered as a passenger. It has been signed out. Please log in with a passenger account or register.',true);return;}if(guest)guest.hidden=true;if(dashboard)dashboard.hidden=false;if(logout)logout.hidden=false;if(nav)nav.hidden=false;if($('signedInAs'))$('signedInAs').textContent='Signed in as '+(profile.full_name||profile.email||user.email);if($('rideList')){loadPassengerRides();if(!window.r2ridePassengerRidePoll)window.r2ridePassengerRidePoll=setInterval(()=>{loadPassengerRides();refreshPassengerCompletedFares();},5000);}}
  async function refreshPassengerCompletionNotice(){
   const box=$('passengerCompletionNotice');if(!box||!user)return;
   const q=await db.from('rides').select('*').eq('passenger_id',user.id).eq('status','completed').order('completed_at',{ascending:false}).limit(1);
   if(q.error)return;
   if(!q.data?.length){box.replaceChildren();box.hidden=true;return;}
   const ride=q.data[0];
   const feedback=await db.from('ride_feedback').select('id').eq('ride_id',ride.id).maybeSingle();
   if(feedback.data){box.replaceChildren();box.hidden=true;return;}
   if(box.dataset.rideId===ride.id&&box.querySelector('.r2ride-feedback-form')){refreshPassengerCompletedFares();return;}
   box.replaceChildren();box.dataset.rideId=ride.id;box.hidden=false;
   const summary=document.createElement('p');summary.textContent='Your driver has completed this ride.';box.append(summary);
   renderPassengerCompletionFeedback(ride,box);
  }
  async function loadBookPage(){if(!await requirePassenger())return;if($('signedInAs'))$('signedInAs').textContent='Signed in as '+(profile.full_name||profile.email);await refreshBookingRide();await showPassengerFareEstimate();await refreshPassengerCompletionNotice();['pickup','destination','rideVehicle'].forEach(id=>{const el=$(id);if(el){el.addEventListener('input',showPassengerFareEstimate);el.addEventListener('change',showPassengerFareEstimate);}});if(!window.r2ridePassengerEstimatePoll)window.r2ridePassengerEstimatePoll=setInterval(showPassengerFareEstimate,2500);if(!window.r2ridePassengerCompletionNoticePoll)window.r2ridePassengerCompletionNoticePoll=setInterval(refreshPassengerCompletionNotice,2500);}
 async function loadMyRidesPage(){if(!await requirePassenger())return;if($('signedInAs'))$('signedInAs').textContent='Signed in as '+(profile.full_name||profile.email);await loadPassengerRides();if(!window.r2ridePassengerCompletionPoll)window.r2ridePassengerCompletionPoll=setInterval(()=>{loadPassengerRides();refreshPassengerCompletedFares();},5000);}
 async function loadActiveRidePage(){if(!await requirePassenger())return;if(!window.r2rideActiveRidePoll)window.r2rideActiveRidePoll=setInterval(()=>{loadActiveRidePage();refreshPassengerCompletedFares();},5000);if($('signedInAs'))$('signedInAs').textContent='Signed in as '+(profile.full_name||profile.email);const box=$('rideList');if(!box)return;if(box.querySelector('.r2ride-feedback-form')){refreshPassengerCompletedFares();return;}const q=await db.from('rides').select('*').eq('passenger_id',user.id).in('status',['requested','received','accepted','arrived','in_progress']).order('requested_at',{ascending:false}).limit(1);box.replaceChildren();if(q.error){box.textContent=q.error.message;return;}if(!q.data?.length){const done=await db.from('rides').select('*').eq('passenger_id',user.id).eq('status','completed').order('completed_at',{ascending:false}).limit(1);if(done.error){box.textContent=done.error.message;return;}if(done.data?.length){const ride=done.data[0];activeRide=null;const item=document.createElement('article');item.textContent=(ride.vehicle_type==='car'?'Car':'Motorbike')+' · '+ride.pickup_text+' → '+(ride.destination_text||'No destination')+' · completed';box.append(item);const fare=document.createElement('p');fare.className='r2ride-fare-status';fare.textContent=fareStatusForPassenger(ride);fare.dataset.passengerFareFor=ride.id;box.append(fare);const f=await db.from('ride_feedback').select('id').eq('ride_id',ride.id).maybeSingle();if(f.data){const p=document.createElement('p');p.textContent='Thank you — feedback submitted ❤️';box.append(p);}else renderPassengerCompletionFeedback(ride,box);refreshPassengerCompletedFares();return;}box.textContent='You have no active ride right now.';return;}const ride=q.data[0];activeRide=ride;const sos=$('sosButton');if(sos)sos.classList.remove('hidden');const item=document.createElement('article');item.textContent=(ride.vehicle_type==='car'?'Car':'Motorbike')+' · '+ride.pickup_text+' → '+(ride.destination_text||'No destination')+' · '+ride.status;box.append(item);if(ride.assigned_driver_id)showContact(ride.id,'contactArea','contactName','callContact','toggleChat','chatArea','messages','sendMessage','messageText','pStatus');if(!window.r2rideActiveRidePoll)window.r2rideActiveRidePoll=setInterval(loadActiveRidePage,5000);}
 listen('sosButton','click',async()=>{if(!activeRide){status('pStatus','No active ride is available for SOS.',true);return;}if(!confirm('Send an SOS emergency alert to R2Ride admin'+(activeRide.assigned_driver_id?' and your assigned driver':'')+'? Use this only for a real emergency.'))return;const button=$('sosButton');if(button)button.disabled=true;status('pStatus','Sending emergency alert…');const send=async(lat=null,lng=null)=>{const {data,error}=await db.rpc('send_passenger_sos',{p_ride_id:activeRide.id,p_latitude:lat,p_longitude:lng});if(error){status('pStatus','SOS was not sent: '+error.message,true);if(button)button.disabled=false;return;}status('pStatus','SOS ALERT SENT. R2Ride admin'+(activeRide.assigned_driver_id?' and your assigned driver':'')+' have been notified. If you are in immediate danger, contact local emergency services.');if(button)button.disabled=false;};if(navigator.geolocation){navigator.geolocation.getCurrentPosition(pos=>send(pos.coords.latitude,pos.coords.longitude),()=>send(),{enableHighAccuracy:true,timeout:7000,maximumAge:10000});}else send();});
 async function loadProfilePage(){if(!await requirePassenger())return;$('profileName').value=profile.full_name||'';$('profileEmail').textContent='Email: '+(profile.email||user.email||'');$('profilePhone').value=profile.phone||'';if(profile.avatar_path){const {data}=db.storage.from('passenger-avatars').getPublicUrl(profile.avatar_path);$('avatarPreview').src=data.publicUrl;$('avatarPreview').classList.remove('hidden');}}
 listen('profileForm','submit',async e=>{e.preventDefault();const button=$('profileSave');if(button)button.disabled=true;status('pStatus','Saving profile…');let avatar_path=profile?.avatar_path||null;const file=$('profilePhoto')?.files?.[0];if(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>3145728){status('pStatus','Choose a JPG, PNG or WebP image smaller than 3 MB.',true);if(button)button.disabled=false;return;}const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';avatar_path=user.id+'/avatar.'+ext;const up=await db.storage.from('passenger-avatars').upload(avatar_path,file,{upsert:true,contentType:file.type});if(up.error){status('pStatus','Photo upload failed: '+up.error.message,true);if(button)button.disabled=false;return;}}
 const {error}=await db.from('profiles').update({full_name:v('profileName'),phone:v('profilePhone'),avatar_path}).eq('id',user.id);if(error){status('pStatus','Profile save failed: '+error.message,true);if(button)button.disabled=false;return;}profile.full_name=v('profileName');profile.phone=v('profilePhone');profile.avatar_path=avatar_path;if(avatar_path){const {data}=db.storage.from('passenger-avatars').getPublicUrl(avatar_path);$('avatarPreview').src=data.publicUrl;$('avatarPreview').classList.remove('hidden');}status('pStatus','Profile updated successfully.');if(button)button.disabled=false;});
 async function loadSettingsPage(){if(!await requirePassenger())return;}

 function fareStatusForPassenger(r){
  if(['verified','finalized'].includes(r.fare_status)&&r.final_fare_npr!=null)return 'Final fare: NPR '+Math.round(Number(r.final_fare_npr)).toLocaleString('en-NP');
  if(r.fare_status==='review_required')return 'Fare requires admin review. No distance or fare has been guessed.';
  if(['queued','processing','retrying'].includes(r.fare_status))return 'Your final fare is being calculated. Please wait.';
  return 'Final fare is not available yet.';
 }
 function renderPassengerCompletionFeedback(ride,container){
  const panel=document.createElement('section');panel.className='r2ride-completion-panel';panel.dataset.rideId=ride.id;
  const heading=document.createElement('h2');heading.textContent='Ride completed ❤️';panel.append(heading);
  const fare=document.createElement('p');fare.className='r2ride-fare-status';fare.textContent=fareStatusForPassenger(ride);fare.dataset.passengerFareFor=ride.id;panel.append(fare);
  const thanks=document.createElement('p');thanks.textContent='Thank you for choosing R2Ride. Your feedback helps make every journey safer and better. ❤️';panel.append(thanks);
  const form=document.createElement('form');form.className='r2ride-feedback-form';
  const addChoice=(label,name,options,required=true)=>{
   const wrap=document.createElement('fieldset');const legend=document.createElement('legend');legend.textContent=label;wrap.append(legend);
   options.forEach((option,i)=>{const l=document.createElement('label');l.className='r2ride-choice';const input=document.createElement('input');input.type='radio';input.name=name;input.value=option.value;input.required=required&&i===0; if(i===0&&required)input.required=true;l.append(input,document.createTextNode(' '+option.label));wrap.append(l);});
   form.append(wrap);
  };
  const rating=document.createElement('label');rating.textContent='1. How was your overall ride?';const stars=document.createElement('select');stars.name='overall_rating';stars.required=true;stars.innerHTML='<option value="">Choose a rating</option><option value="5">★★★★★ — Excellent</option><option value="4">★★★★ — Good</option><option value="3">★★★ — Okay</option><option value="2">★★ — Poor</option><option value="1">★ — Very poor</option>';rating.append(stars);form.append(rating);
  if(ride.vehicle_type==='bike')addChoice('2. Did the driver provide a helmet?','helmet_provided',[{value:'true',label:'Yes'},{value:'false',label:'No'}]);
  addChoice('3. Was the driver polite and respectful?','driver_polite',[{value:'true',label:'Yes'},{value:'false',label:'No'}]);
  addChoice('4. Did you feel safe during the ride?','felt_safe',[{value:'true',label:'Yes'},{value:'false',label:'No'}]);
  addChoice('5. Did the driver follow the correct route?','correct_route',[{value:'true',label:'Yes'},{value:'false',label:'No'}]);
  addChoice('6. Was the vehicle clean and comfortable?','vehicle_clean_comfortable',[{value:'true',label:'Yes'},{value:'false',label:'No'}]);
  addChoice('7. Would you choose R2Ride again?','choose_again',[{value:'yes',label:'Yes ❤️'},{value:'maybe',label:'Maybe 🤔'},{value:'no',label:'No 😞'}]);
  const message=document.createElement('p');message.className='r2ride-feedback-message';message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.style.margin='8px 0 14px';form.append(message);
  const commentsLabel=document.createElement('label');commentsLabel.textContent='Any suggestions? (Optional)';const comments=document.createElement('textarea');comments.name='comments';comments.maxLength=1000;comments.rows=3;comments.placeholder='Share anything that could make your next ride better…';commentsLabel.append(comments);form.append(commentsLabel);
  const submit=document.createElement('button');submit.type='submit';submit.textContent='Submit feedback';submit.disabled=true;form.append(submit);
  const requiredFeedbackGroups=['driver_polite','felt_safe','correct_route','vehicle_clean_comfortable','choose_again'];
  if(ride.vehicle_type==='bike')requiredFeedbackGroups.unshift('helmet_provided');
  const updateFeedbackSubmitState=()=>{
   const ratingAnswered=Boolean(stars.value);
   const questionsAnswered=requiredFeedbackGroups.every(name=>Boolean(form.querySelector('[name="'+name+'"]:checked')));
   submit.disabled=!(ratingAnswered&&questionsAnswered);
  };
  form.addEventListener('change',()=>{
   updateFeedbackSubmitState();
   const choice=form.querySelector('[name="choose_again"]:checked')?.value;
   message.textContent=choice==='no'?'😞 We’re sorry for your bad experience. Your feedback matters to us. We’ll keep working to make your next ride better.':choice==='maybe'?'🤔 Thank you for your feedback. We hope to earn your confidence and make your next R2Ride journey even better. ❤️':choice==='yes'?'❤️ Thank you for choosing R2Ride again!':'';
  });
  form.addEventListener('submit',async e=>{
   e.preventDefault();submit.disabled=true;message.textContent='Submitting your feedback…';
   const value=name=>form.querySelector('[name="'+name+'"]:checked')?.value;
   const payload={ride_id:ride.id,passenger_id:user.id,driver_id:ride.assigned_driver_id,overall_rating:Number(stars.value),helmet_provided:ride.vehicle_type==='bike'?value('helmet_provided')==='true'||value('helmet_provided')==='false'?value('helmet_provided')==='true':null:null,driver_polite:value('driver_polite')==='true',felt_safe:value('felt_safe')==='true',correct_route:value('correct_route')==='true',vehicle_clean_comfortable:value('vehicle_clean_comfortable')==='true',choose_again:value('choose_again'),comments:comments.value.trim()||null};
   const {error}=await db.from('ride_feedback').insert(payload);
   if(error){message.textContent= error.code==='23505'?'Feedback has already been submitted for this ride.': 'Could not submit feedback: '+error.message;submit.disabled=false;return;}
   form.replaceChildren();form.append(message);message.textContent=payload.choose_again==='no'?'😞 We’re sorry for your bad experience. Your feedback matters to us. We’ll keep working to make your next ride better.':payload.choose_again==='maybe'?'🤔 Thank you for your feedback. We hope to earn your confidence and make your next R2Ride journey even better. ❤️':'❤️ Thank you for choosing R2Ride again!';const done=document.createElement('p');done.textContent='Thank you for helping R2Ride improve. ❤️';form.append(done);
  });
  panel.append(form);container.append(panel);
 }
 async function refreshPassengerCompletedFares(){
  if(!user)return;
  const q=await db.from('rides').select('id,final_fare_npr,fare_status').eq('passenger_id',user.id).eq('status','completed').order('requested_at',{ascending:false}).limit(20);
  if(q.error)return;
  q.data.forEach(r=>{const el=document.querySelector('[data-passenger-fare-for="'+r.id+'"]');if(el)el.textContent=fareStatusForPassenger(r);});
 }
 async function loadPassengerRides(){
  const statsBox=$('rideStats');
  if(statsBox){
   const stats=await db.from('rides').select('status').eq('passenger_id',user.id);
   if(stats.error){statsBox.textContent='Ride totals could not load: '+stats.error.message;}
   else{
    const rows=stats.data||[];
    const total=rows.length,completed=rows.filter(r=>r.status==='completed').length,cancelled=rows.filter(r=>r.status==='cancelled').length;
    statsBox.replaceChildren();
    [['Total rides',total],['Completed rides',completed],['Cancelled rides',cancelled]].forEach(([label,count])=>{
     const item=document.createElement('div');item.className='r2ride-stat';
     const strong=document.createElement('strong');strong.textContent=String(count);
     const caption=document.createElement('span');caption.textContent=label;
     item.append(strong,caption);statsBox.append(item);
    });
   }
  }
  const q=await db.from('rides').select('*').eq('passenger_id',user.id).order('requested_at',{ascending:false}).limit(20);
  const box=$('rideList');if(!box)return;
  if(box.querySelector('.r2ride-feedback-form')){refreshPassengerCompletedFares();return;}
  box.replaceChildren();
  if(q.error){box.textContent='Could not load rides: '+q.error.message;return;}
  const completedIds=(q.data||[]).filter(r=>r.status==='completed').map(r=>r.id);
  let feedbackIds=new Set();
  if(completedIds.length){
   const feedback=await db.from('ride_feedback').select('ride_id').in('ride_id',completedIds);
   if(!feedback.error)feedbackIds=new Set((feedback.data||[]).map(row=>row.ride_id));
  }
  (q.data||[]).forEach(r=>{
   const el=document.createElement('article');
   const summary=document.createElement('p');
   summary.textContent=(r.vehicle_type==='car'?'Car':r.vehicle_type==='bike'?'Motorbike':'Vehicle not recorded')+' · '+(r.pickup_text||'Pickup')+' → '+(r.destination_text||'No destination')+' · '+r.status;
   el.append(summary);
   if(r.status==='completed'){
    const fare=document.createElement('p');fare.className='r2ride-fare-status';fare.textContent=fareStatusForPassenger(r);fare.dataset.passengerFareFor=r.id;el.append(fare);
    if(feedbackIds.has(r.id)){const done=document.createElement('p');done.textContent='Thank you — feedback submitted ❤️';el.append(done);}
    else renderPassengerCompletionFeedback(r,el);
   }
   if(['requested','received','accepted','arrived'].includes(r.status)){
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
    cancel.onclick=async()=>{if(!confirm('Cancel this ride?'))return;cancel.disabled=true;cancel.textContent='Cancelling…';const {error}=await db.rpc('passenger_cancel_ride',{p_ride_id:r.id});if(error){status('pStatus','Could not cancel ride: '+error.message,true);cancel.disabled=false;cancel.textContent='Cancel';return;}status('pStatus','Ride cancelled successfully.');await loadPassengerRides();};
    el.append(cancel);
   }
   if(r.assigned_driver_id&&['received','accepted','arrived','in_progress'].includes(r.status)){activeRide=r;showContact(r.id,'contactArea','contactName','callContact','toggleChat','chatArea','messages','sendMessage','messageText','pStatus');}
   box.append(el);
  });
 }
 async function showContact(rideId,area,nameId,callId,toggleId,chatId,msgId,formId,inputId,statusId){
  const areaEl=$(area),nameEl=$(nameId),toggleEl=$(toggleId),chatEl=$(chatId);
  // Contact UI exists only on the dedicated active-ride page. Other pages
  // still load ride history, so skip contact rendering there without errors.
  if(!areaEl||!nameEl||!toggleEl||!chatEl)return;
  const {data,error}=await db.rpc('get_ride_contact',{p_ride_id:rideId});
  if(error||!data?.length){status(statusId,error?.message||'Contact unavailable.',true);return;}
  const c=data[0];
  areaEl.classList.remove('hidden');
  nameEl.textContent=(c.contact_name||'Driver')+' · '+(c.contact_role||'');
  const phone=c.contact_phone||'';
  const call=$(callId);
  if(call){call.onclick=()=>{if(phone)location.href='tel:'+phone;else status(statusId,'No phone number saved.',true);};}
  toggleEl.onclick=()=>chatEl.classList.toggle('hidden');
  bindChat(rideId,msgId,formId,inputId,statusId);
}
 function bindChat(rideId,listId,formId,inputId,statusId){const load=async()=>{const q=await db.from('ride_messages').select('sender_id,message,created_at').eq('ride_id',rideId).order('created_at');const box=$(listId);if(!box)return;box.replaceChildren();(q.data||[]).forEach(m=>{const p=document.createElement('p');p.textContent=(m.sender_id===user.id?'You: ':'Other: ')+m.message;box.append(p);});};load();listen(formId,'submit',async e=>{e.preventDefault();const message=v(inputId);if(!message)return;const {error}=await db.from('ride_messages').insert({ride_id:rideId,sender_id:user.id,message});if(error)status(statusId,error.message,true);else{$(inputId).value='';load();}});if(channel)db.removeChannel(channel);channel=db.channel('ride-chat-'+rideId).on('postgres_changes',{event:'*',schema:'public',table:'ride_messages',filter:'ride_id=eq.'+rideId},load).subscribe();}
 let sosPoll=null;
 async function loadDriverSosAlerts(){const box=$('driverSosAlerts');if(!box||!user)return;const q=await db.from('passenger_sos_alerts').select('id,ride_id,passenger_id,latitude,longitude,status,created_at').eq('assigned_driver_id',user.id).eq('status','open').order('created_at',{ascending:false}).limit(20);box.replaceChildren();if(q.error){box.textContent='Emergency alerts could not load: '+q.error.message;return;}if(!q.data?.length){box.textContent='No emergency alerts.';return;}q.data.forEach(alert=>{const el=document.createElement('article');el.style.border='1px solid #ff5366';el.style.borderRadius='10px';el.style.padding='12px';el.style.margin='10px 0';const p=document.createElement('p');p.textContent='SOS · Ride '+alert.ride_id+' · '+new Date(alert.created_at).toLocaleString();el.append(p);if(alert.latitude!=null&&alert.longitude!=null){const loc=document.createElement('p');loc.textContent='Passenger location: '+alert.latitude+', '+alert.longitude;el.append(loc);const map=document.createElement('a');map.href='https://www.google.com/maps?q='+encodeURIComponent(alert.latitude+','+alert.longitude);map.target='_blank';map.rel='noopener';map.textContent='Open emergency location';el.append(map);}box.append(el);});}
 function driverFareText(r){
  if(r.fare_status==='verified'&&r.final_fare_npr!=null){
   let text='Final fare: NPR '+Math.round(Number(r.final_fare_npr)).toLocaleString('en-NP');
   if(r.driver_earnings_npr!=null)text+=' · Your earnings: NPR '+Math.round(Number(r.driver_earnings_npr)).toLocaleString('en-NP');
   return text;
  }
  if(r.fare_status==='review_required')return 'Fare requires admin review. No distance or fare has been guessed.';
  if(['queued','processing','retrying'].includes(r.fare_status))return 'Your final fare is being calculated. Please wait.';
  return 'Final fare is not available yet.';
 }
 async function refreshDriverCompletedFares(){
  if(!user)return;
  const box=$('driverRides');if(!box)return;
  const q=await db.from('rides').select('id,final_fare_npr,driver_earnings_npr,fare_status').eq('assigned_driver_id',user.id).eq('status','completed').order('requested_at',{ascending:false}).limit(20);
  if(q.error)return;
  (q.data||[]).forEach(r=>{
   const el=Array.from(box.querySelectorAll('[data-driver-fare-for]')).find(node=>node.dataset.driverFareFor===r.id);
   if(el)el.textContent=driverFareText(r);const panel=document.querySelector('[data-driver-completion-for="'+r.id+'"] [data-driver-fare-for]');if(panel)panel.textContent=driverFareText(r);
  });
 }

 const DRIVER_OSRM=R2RIDE_OSRM_PUBLIC;
 let driverMap=null,driverMapMarker=null,driverTargetMarker=null,driverRouteLayer=null,driverMapWatch=null,driverMapRide=null,driverMapLastRouteAt=0,driverMapHasFramedRoute=false,driverMatchedRideId=null,driverLastMatchedAt=0,driverTravelledKm=0;
 function ridePoint(text){
  if(!text)return null;
  const m=String(text).match(/\((-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)\)\s*$/);
  if(!m)return null;
  const lat=Number(m[1]),lng=Number(m[2]);
  return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?{lat,lng}:null;
 }
 function requestDriverLocation(){
  const note=$('driverMapNote'),button=$('refreshDriverLocation');
  if(!navigator.geolocation){if(note)note.textContent='This browser does not support GPS location.';return;}
  if(button){button.disabled=true;button.textContent='Updating location…';}
  if(note)note.textContent='Requesting your current GPS position…';
  navigator.geolocation.getCurrentPosition(pos=>{
   const lat=pos.coords.latitude,lng=pos.coords.longitude;
   if(driverMap){
    if(!driverMapMarker)driverMapMarker=L.circleMarker([lat,lng],{radius:8,color:'#fff',weight:2,fillColor:'#ff7417',fillOpacity:1}).bindPopup('Your current GPS location').addTo(driverMap);
    else driverMapMarker.setLatLng([lat,lng]);
    driverMap.setView([lat,lng],16);
    refreshDriverMapRoute(true);
   }
   if(note)note.textContent='Location updated · Accuracy '+Math.round(pos.coords.accuracy)+' m · '+lat.toFixed(6)+', '+lng.toFixed(6);
   if(button){button.disabled=false;button.textContent='Update my location';}
  },err=>{
   const message=err.code===1?'Location permission is blocked. Allow location for this website in your browser settings.':err.code===2?'GPS location is unavailable. Turn on device location and try again.':'GPS request timed out. Move outdoors and try again.';
   if(note)note.textContent=message;
   if(button){button.disabled=false;button.textContent='Try location again';}
  },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
 }
 function initDriverMap(){
  if(driverMap||!$('driverMap')||!window.L)return;
  driverMap=L.map('driverMap').setView([27.86,83.55],12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(driverMap);
  driverMapMarker=null;
  setTimeout(()=>driverMap.invalidateSize(),250);
  if(navigator.geolocation){
   driverMapWatch=navigator.geolocation.watchPosition(pos=>{
    const here={lat:pos.coords.latitude,lng:pos.coords.longitude};
    if(!driverMapMarker)driverMapMarker=L.circleMarker([here.lat,here.lng],{radius:8,color:'#fff',weight:2,fillColor:'#ff7417',fillOpacity:1}).bindPopup('Your current GPS location').addTo(driverMap);
    else driverMapMarker.setLatLng([here.lat,here.lng]);
    // Update the live marker without taking control of the user's map view.
    // Re-centering is reserved for the explicit "Update my location" button.
    refreshDriverMapRoute(false);
   },err=>{
    $('driverMapNote').textContent=err.code===1?'Location permission denied. Allow location in browser settings to see your live position.':'Waiting for GPS location. Enable device location and try outdoors.';
   },{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
  }
 }
 async function refreshDriverMapRoute(force){
  if(!driverMap)return;
  const ride=driverMapRide;
  if(!ride)return;
  // Once the driver marks Arrived, navigation switches to the passenger's destination.
  // This map-only change does not start the ride meter or relax the GPS accuracy check.
  const navigatingToDestination=['arrived','in_progress'].includes(ride.status);
  const target=navigatingToDestination?ridePoint(ride.destination_text):ridePoint(ride.pickup_text);
  if(!target){
   $('driverMapNote').textContent=navigatingToDestination?'Destination coordinates are not saved in this ride. Your current location is shown.':'Pickup coordinates are not saved in this ride. Your current location is shown.';
   if(driverRouteLayer){driverMap.removeLayer(driverRouteLayer);driverRouteLayer=null;}
   return;
  }
  const label=navigatingToDestination?'Passenger destination':'Passenger pickup';
  // Always show the passenger's pickup/destination pin, even before driver GPS is available.
  if(!driverTargetMarker)driverTargetMarker=L.marker([target.lat,target.lng]).addTo(driverMap);
  else driverTargetMarker.setLatLng([target.lat,target.lng]);
  driverTargetMarker.bindPopup(label);
  if(!driverMapMarker){
   if(!driverMapHasFramedRoute)driverMap.setView([target.lat,target.lng],15);
   $('driverMapNote').textContent=label+' pin is shown. Waiting for your GPS location to calculate the road route.';
   return;
  }
  const here=driverMapMarker.getLatLng();
  if(!Number.isFinite(here.lat)||!Number.isFinite(here.lng)||!Number.isFinite(target.lat)||!Number.isFinite(target.lng)){
   $('driverMapNote').textContent='Route not requested: GPS or passenger coordinates are invalid. Refresh your location and try again.';
   return;
  }
  const now=Date.now();
  if(!force&&now-driverMapLastRouteAt<12000)return;
  driverMapLastRouteAt=now;
  $('driverMapNote').textContent=navigatingToDestination?'Route from your current position to the passenger destination.':'Route from your current position to the passenger pickup.';
  const selectedOsrm=selectR2RideOsrm([{lat:here.lat,lng:here.lng},target]);
  const routePath=selectedOsrm.prefix+'/route/v1/driving/'+here.lng+','+here.lat+';'+target.lng+','+target.lat+'?overview=full&geometries=geojson&steps=true';
  let route=null,lastError=null;
  for(const endpoint of [selectedOsrm.base]){
   try{
    const requestUrl=endpoint+routePath;
    const response=await fetch(requestUrl,{signal:AbortSignal.timeout(12000),mode:'cors',cache:'no-store'});
    const responseText=await response.text();
    let data;
    try{data=JSON.parse(responseText);}catch(_){throw new Error('Routing service returned an unreadable response (HTTP '+response.status+').');}
    if(!response.ok)throw new Error('Routing service HTTP '+response.status+(data.message?': '+data.message:''));
    if(data.code!=='Ok'||!data.routes?.length)throw new Error('OSRM '+(data.code||'error')+': '+(data.message||'No road route found'));
    route=data.routes[0];break;
   }catch(e){lastError=e;}
  }
  if(!route){
   const detail=lastError?.message||'Unknown routing error';
   $('driverMapNote').textContent='Road route unavailable: '+detail+'. Your GPS position and passenger pin remain visible; check Firefox network access and the OSRM URL.';
   console.warn('[R2Ride driver OSRM] Route request failed.',{region:selectedOsrm.region,routePath,error:detail,localEndpoint:selectedOsrm.base});
   return;
  }
  const coords=route.geometry.coordinates.map(p=>[p[1],p[0]]);
  if(driverRouteLayer)driverMap.removeLayer(driverRouteLayer);
  driverRouteLayer=L.polyline(coords,{color:'#ff7417',weight:5,opacity:.9}).addTo(driverMap);
  if(!driverMapHasFramedRoute){driverMap.fitBounds(L.latLngBounds(coords),{padding:[28,28],maxZoom:16});driverMapHasFramedRoute=true;}
  const remaining=route.distance/1000,eta=Math.max(1,Math.round(route.duration/60));
  const metric=$('driverNavMetrics');
  if(metric){metric.dataset.remainingKm=String(remaining);metric.textContent='Distance remaining: '+remaining.toFixed(2)+' km · Estimated time: '+eta+' min · Distance travelled since Start: '+driverTravelledKm.toFixed(2)+' km';}
  const steps=(route.legs||[]).flatMap(leg=>leg.steps||[]).filter(step=>step.maneuver);
  const next=steps.find(step=>Number(step.distance)>0)||steps[0];
  const instruction=$('driverNextTurn');
  if(instruction){
   if(navigatingToDestination&&next){
    const type=next.maneuver.type||'continue',modifier=next.maneuver.modifier||'';
    instruction.textContent='Next: '+type.replace(/_/g,' ')+(modifier?' '+modifier:'')+(next.name?' onto '+next.name:'')+' · '+(Number(next.distance)/1000).toFixed(2)+' km';
   }else instruction.textContent=navigatingToDestination?'Follow the highlighted road route to the destination.':'Follow the highlighted route to the passenger pickup.';
  }
  $('driverMapNote').textContent=label+' · OSRM road route updated. Map movement is under your control';
 }
 function setDriverMapRide(ride){
  // Reframe when a ride is assigned or when navigation switches from pickup to destination.
  if((driverMapRide?.id||null)!==(ride?.id||null)||(driverMapRide?.status||null)!==(ride?.status||null)){
   driverMapHasFramedRoute=false;
   driverMapLastRouteAt=0;
  }
  driverMapRide=ride||null;
  if(!driverMap)return;
  if(!ride){
   driverMapHasFramedRoute=false;driverMatchedRideId=null;driverLastMatchedAt=0;driverTravelledKm=0;
   if($('driverNavMetrics'))$('driverNavMetrics').textContent='Distance travelled since Start: 0.00 km';
   if($('driverNextTurn'))$('driverNextTurn').textContent='Navigation instructions will appear when a ride is assigned.';
   $('driverMapNote').textContent='Your current location is shown. A passenger route will appear when a ride is assigned.';
   if(driverTargetMarker){driverMap.removeLayer(driverTargetMarker);driverTargetMarker=null;}
   if(driverRouteLayer){driverMap.removeLayer(driverRouteLayer);driverRouteLayer=null;}
   return;
  }
  refreshDriverMapRoute(true);
 }
 function focusDriverNavigation(){
  const panel=$('driverMap')?.closest('.driver-map-panel');
  if(!panel)return;
  panel.scrollIntoView({behavior:'smooth',block:'start'});
  setTimeout(()=>{if(driverMap){driverMap.invalidateSize();refreshDriverMapRoute(true);}},350);
 }



 let driverEarningsMode='7days';
 function formatNpr(n){return 'NPR '+Math.round(Number(n)||0).toLocaleString('en-IN');}
 function renderDriverEarnings(rides){
  const now=new Date(),year=Number($('driverEarningsYear')?.value||now.getFullYear()),monthValue=$('driverEarningsMonth')?.value;
  let start,end,label;
  if(driverEarningsMode==='month'&&monthValue!==''){
   const month=Number(monthValue);start=new Date(year,month,1);end=new Date(year,month+1,1);label=new Intl.DateTimeFormat('en',{month:'long',year:'numeric'}).format(start);
  }else{
   const days=driverEarningsMode==='15days'?15:7;
   end=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
   start=new Date(end);start.setDate(start.getDate()-days);
   label=days+' days';
  }
  const finalized=(rides||[]).filter(r=>r.status==='completed'&&r.fare_status==='verified'&&r.completed_at&&Number.isFinite(Number(r.driver_earnings_npr))&&new Date(r.completed_at)>=start&&new Date(r.completed_at)<end);
  const total=finalized.reduce((sum,r)=>sum+Number(r.driver_earnings_npr||0),0);
  if(!$('driverEarningsTotal'))return;
  $('driverEarningsTotal').textContent=formatNpr(total)+' · '+label;
  const breakdown=$('driverEarningsBreakdown');if(!breakdown)return;breakdown.replaceChildren();
  if(!finalized.length){breakdown.textContent='No finalized earnings in this period.';return;}
  const groups={};finalized.forEach(r=>{const key=new Date(r.completed_at).toLocaleDateString();groups[key]=(groups[key]||0)+Number(r.driver_earnings_npr||0);});
  Object.entries(groups).sort((a,b)=>new Date(a[0])-new Date(b[0])).forEach(([day,amount])=>{const row=document.createElement('div');row.className='driver-earnings-row';const date=document.createElement('span');date.textContent=day;const value=document.createElement('strong');value.textContent=formatNpr(amount);row.append(date,value);breakdown.append(row);});
  const ridesLine=document.createElement('p');ridesLine.className='muted';ridesLine.textContent=finalized.length+' finalized ride(s)';breakdown.append(ridesLine);
 }
 function setupDriverEarningsControls(){
  const year=$('driverEarningsYear'),month=$('driverEarningsMonth');if(year&&!year.options.length){const current=new Date().getFullYear();for(let y=current;y>=current-5;y--){const o=document.createElement('option');o.value=String(y);o.textContent=String(y);year.append(o);}year.value=String(current);}
  $('driver7Days')?.addEventListener('click',()=>{driverEarningsMode='7days';$('driver7Days').setAttribute('aria-pressed','true');$('driver15Days').setAttribute('aria-pressed','false');renderDriverEarnings(window.driverRideCache||[]);});
  $('driver15Days')?.addEventListener('click',()=>{driverEarningsMode='15days';$('driver7Days').setAttribute('aria-pressed','false');$('driver15Days').setAttribute('aria-pressed','true');renderDriverEarnings(window.driverRideCache||[]);});
  month?.addEventListener('change',()=>{if(month.value!==''){driverEarningsMode='month';$('driver7Days').setAttribute('aria-pressed','false');$('driver15Days').setAttribute('aria-pressed','false');}else{driverEarningsMode='7days';$('driver7Days').setAttribute('aria-pressed','true');$('driver15Days').setAttribute('aria-pressed','false');}renderDriverEarnings(window.driverRideCache||[]);});
  year?.addEventListener('change',()=>{if(month?.value!=='')renderDriverEarnings(window.driverRideCache||[]);});
 }
 async function saveDriverProfilePhoto(){
  const input=$('driverPhotoUpload'),file=input?.files?.[0],button=$('saveDriverPhoto');
  if(!file){status('dStatus','Choose a profile photo first.',true);return;}
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>3145728){status('dStatus','Choose a JPG, PNG or WebP image smaller than 3 MB.',true);return;}
  if(button)button.disabled=true;status('dStatus','Uploading your profile photo…');
  try{
   const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';
   const path=user.id+'/profile-photo';
   const up=await db.storage.from('driver-avatars').upload(path,file,{upsert:true,contentType:file.type});
   if(up.error)throw up.error;
   const url=db.storage.from('driver-avatars').getPublicUrl(path).data.publicUrl+'?v='+Date.now();
   $('driverProfilePhoto').src=url;input.value='';
   status('dStatus','Driver profile photo updated successfully.');
  }catch(e){status('dStatus','Photo upload failed: '+(e.message||'Please try again.'),true);}
  finally{if(button)button.disabled=false;}
 }

 async function loadDriverDashboardSummary(){
  const [profileQ,detailsQ,ridesQ]=await Promise.all([
   db.from('profiles').select('full_name,email,phone').eq('id',user.id).maybeSingle(),
   db.from('driver_details').select('vehicle_type,vehicle_make,vehicle_model,vehicle_year,vehicle_color,plate_number,verification_status').eq('user_id',user.id).maybeSingle(),
   db.from('rides').select('id,status,vehicle_type,pickup_text,destination_text,requested_at,completed_at,final_fare_npr,driver_earnings_npr,fare_status').eq('assigned_driver_id',user.id).order('requested_at',{ascending:false}).limit(1000)
  ]);
  const profileBox=$('driverProfileSummary');
  if($('driverProfilePhoto')){const files=await db.storage.from('driver-avatars').list(user.id,{limit:20});const photo=(files.data||[]).find(f=>f.name==='profile-photo');if(photo)$('driverProfilePhoto').src=db.storage.from('driver-avatars').getPublicUrl(user.id+'/profile-photo').data.publicUrl+'?v='+encodeURIComponent(photo.updated_at||photo.created_at||'');}
  if(profileBox){
   profileBox.replaceChildren();
   if(profileQ.error||detailsQ.error){profileBox.textContent='Could not load profile details.';}
   else{
    const p=profileQ.data||{},d=detailsQ.data||{};
    const values=[
     ['Name',p.full_name||'Not set'],['Email',p.email||user.email||'Not available'],['Phone',p.phone||'Not set'],
     ['Vehicle',(d.vehicle_type||'')+' '+(d.vehicle_make||'')+' '+(d.vehicle_model||'')+' '+(d.vehicle_year||'')],
     ['Colour',d.vehicle_color||'Not set'],['Number plate',d.plate_number||'Not set'],['Verification',d.verification_status||'Not available']
    ];
    values.forEach(([label,value])=>{const line=document.createElement('p');line.className='driver-profile-line';const strong=document.createElement('strong');strong.textContent=label+': ';line.append(strong,document.createTextNode(String(value).trim()||'Not set'));profileBox.append(line);});
   }
  }
  if(ridesQ.error){
   const message='Could not load ride statistics: '+ridesQ.error.message;
   const stats=$('driverStats');if(stats)stats.textContent=message;
   status('dStatus',message,true);
   return;
  }
  const rides=ridesQ.data||[];
  window.driverRideCache=rides;
  setupDriverEarningsControls();
  renderDriverEarnings(rides);
  const completed=rides.filter(r=>r.status==='completed');
  const cancelled=rides.filter(r=>r.status==='cancelled');
  const totalEarnings=completed.reduce((sum,r)=>sum+(r.fare_status==='verified'?Number(r.driver_earnings_npr||0):0),0);
  const pending=completed.filter(r=>r.fare_status!=='verified').length;
  const stats=$('driverStats');
  if(stats){
   stats.replaceChildren();
   [['Total rides',rides.length],['Completed',completed.length],['Cancelled',cancelled.length],['Your earnings','NPR '+Math.round(totalEarnings).toLocaleString('en-IN')]].forEach(([label,value])=>{const card=document.createElement('div');card.className='driver-stat';card.textContent=label;const strong=document.createElement('strong');strong.textContent=String(value);card.append(strong);stats.append(card);});
  }
  const earnings=$('driverEarningsTotal');
  if(earnings)earnings.textContent='Finalized earnings: NPR '+Math.round(totalEarnings).toLocaleString('en-IN')+(pending?' · '+pending+' completed ride(s) still being verified':'');
  const history=$('driverCompletedRides');
  if(history){
   history.replaceChildren();
   if(!completed.length)history.textContent='No completed rides yet.';
   completed.forEach(r=>{const item=document.createElement('article');const p=document.createElement('p');p.textContent=(r.pickup_text||'Pickup')+' → '+(r.destination_text||'Metered ride')+' · '+new Date(r.completed_at||r.requested_at).toLocaleString();const amount=document.createElement('p');amount.textContent=r.fare_status==='verified'?'Your earnings: NPR '+Math.round(Number(r.driver_earnings_npr||0)):'Earnings pending fare verification';item.append(p,amount);history.append(item);});
  }
 }

 $('saveDriverPhoto')?.addEventListener('click',saveDriverProfilePhoto);
 async function loadDriver(){
  if(!await current()) {location.replace('driver.html');return;}
  if(profile?.role!=='driver'){await db.auth.signOut({scope:'local'});user=null;profile=null;status('dStatus','This page requires a driver account. Please sign in with your driver account.',true);location.replace('driver.html');return;}
  const page=location.pathname.split('/').pop();
  if($('driverWelcome'))$('driverWelcome').textContent='Welcome, '+(profile.full_name||'Driver');
  // Start the ride query immediately, in parallel with driver verification and map setup.
  const ridesPromise=db.from('rides').select('id,status,pickup_text,destination_text,requested_at,completed_at,started_at,final_fare_npr,driver_earnings_npr,fare_status,vehicle_type,fare_base_snapshot_npr,fare_per_km_snapshot_npr,passenger_id,assigned_driver_id').eq('assigned_driver_id',user.id).in('status',['received','accepted','arrived','in_progress','completed']).order('requested_at',{ascending:false}).limit(100);
  const d=await db.from('driver_details').select('verification_status,is_online,suspension_reason,suspension_ends_at').eq('user_id',user.id).maybeSingle();
  if(d.error||!d.data){status('dStatus',d.error?.message||'No driver application is linked to this account yet. Submit a driver application first.',true);return;}
  if(d.data?.verification_status==='suspended'&&d.data.suspension_ends_at&&new Date(d.data.suspension_ends_at)<=new Date()){const expiry=await db.rpc('driver_set_online',{p_is_online:false});if(!expiry.error){d.data.verification_status='approved';d.data.is_online=false;}}
  if($('verificationStatus'))$('verificationStatus').textContent='Verification: '+(d.data?.verification_status||'application not found')+'. '+(d.data?.verification_status==='approved'?'You can go online when ready.':(d.data?.verification_status==='suspended'?'Suspended until '+new Date(d.data.suspension_ends_at).toLocaleString()+'. Reason: '+(d.data.suspension_reason||'Not provided'):'Only approved drivers can receive rides.'));
  const approved=d.data?.verification_status==='approved';
  const online=$('onlineState'),toggle=$('toggleOnline');
  if(online)online.textContent='Status: '+(d.data?.is_online?'Online':'Offline');
  if(toggle){toggle.disabled=!approved;toggle.textContent=d.data?.is_online?'Go offline':'Go online';toggle.onclick=async()=>{toggle.disabled=true;const {error}=await db.rpc('driver_set_online',{p_is_online:!d.data?.is_online});status('dStatus',error?.message||'Availability updated.',!!error);await loadDriver();};}
  // Load only the data this page actually displays. My Rides must not wait for
  // dashboard statistics, SOS alerts, or the available-request queue.
  if($('driverProfileSummary')||$('driverStats')||$('driverEarningsTotal')){
   loadDriverDashboardSummary().catch(error=>status('dStatus','Dashboard summary could not load: '+(error?.message||'Unexpected error'),true));
  }
  if($('driverMap'))initDriverMap();
  if($('refreshDriverLocation'))$('refreshDriverLocation').onclick=requestDriverLocation;
  if($('driverSosAlerts')){
   loadDriverSosAlerts().catch(()=>{});
   if(!window.r2rideDriverSosPoll)window.r2rideDriverSosPoll=setInterval(loadDriverSosAlerts,10000);
  }
  if($('availableRides')){
   loadDriverRequests().catch(()=>{});
   if(!window.r2rideDriverRequestPoll)window.r2rideDriverRequestPoll=setInterval(loadDriverRequests,5000);
  }
  // A bounded recent-history query avoids downloading a driver's entire ride history
  // before the active ride cards can render.
  const q=await ridesPromise;
  const all=q.data||[];
  const gpsActiveRide=all.find(r=>r.status==='in_progress');
  const mapRide=gpsActiveRide||all.find(r=>['received','accepted','arrived','in_progress'].includes(r.status));
  if($('driverMap'))setDriverMapRide(mapRide||null);
  if(mapRide&&['accepted','arrived','in_progress'].includes(mapRide.status))focusDriverNavigation();
  if(gpsActiveRide){setDriverScreenWakeLock(true);startRideGpsTracking(gpsActiveRide.id);refreshDriverTravelledDistance(gpsActiveRide.id,true);if(!window.r2rideDriverDistancePoll)window.r2rideDriverDistancePoll=setInterval(()=>{if(gpsRideId)refreshDriverTravelledDistance(gpsRideId,false);},20000);}
  else{setDriverScreenWakeLock(false);if(gpsRideId&&gpsWatchId!==null)stopRideGpsWatch();}
  const box=$('driverActiveRideActions')||$('driverRides');
  if(box){
   box.replaceChildren();
   const active=all.filter(r=>['received','accepted','arrived','in_progress'].includes(r.status));
   if(!active.length)box.textContent='No active ride. Accept a new request to begin navigation.';
   active.forEach(r=>{
    const el=document.createElement('article');el.className='driver-active-ride-card';
    const p=document.createElement('p');
    p.textContent=(r.pickup_text||'Pickup')+' → '+(r.destination_text||'Metered ride · destination not specified')+' · '+r.status.replace(/_/g,' ');el.append(p);
    const next=r.status==='received'?'accepted':({accepted:'arrived',arrived:'in_progress',in_progress:'completed'}[r.status]);
    if(next){const b=document.createElement('button');b.className='driver-action driver-ride-step';b.textContent=next==='accepted'?'Accept':({arrived:'Arrived',in_progress:'Start',completed:'Complete'}[next]);const feedback=document.createElement('p');feedback.className='ride-action-feedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');b.onclick=()=>advance(r.id,next,b,feedback);el.append(b,feedback);}
    appendDriverEstimate(el,r);
    if(['received','accepted','arrived','in_progress'].includes(r.status))showContact(r.id,'driverContact','driverContactName','driverCall','driverToggleChat','driverChat','driverMessages','driverSendMessage','driverMessageText','dStatus');
    box.append(el);
   });
  }
  const completedBox=$('driverRides');
  if(completedBox){
   completedBox.replaceChildren();
   all.filter(r=>r.status==='completed').slice(0,1).forEach(r=>{const card=document.createElement('article');card.className='driver-completion-screen';card.dataset.driverCompletionFor=r.id;const title=document.createElement('h2');title.textContent='Ride completed ❤️';const fare=document.createElement('p');fare.dataset.driverFareFor=r.id;fare.textContent=driverFareText(r);card.append(title,fare);const note=document.createElement('p');note.textContent='Thank you for completing this R2Ride trip. The passenger can now share feedback.';card.append(note);completedBox.append(card);});
  }
  if($('driverCompletedRides'))renderDriverCompletedRides(all);
  if(!window.r2rideCompletedFarePoll&&$('driverRides'))window.r2rideCompletedFarePoll=setInterval(refreshDriverCompletedFares,5000);
 }
 function renderDriverCompletedRides(all){
  const box=$('driverCompletedRides');if(!box)return;box.replaceChildren();
  const completed=all.filter(r=>r.status==='completed');
  if(!completed.length){box.textContent='No completed rides yet.';return;}
  completed.forEach(r=>{const item=document.createElement('article');const p=document.createElement('p');p.textContent=(r.pickup_text||'Pickup')+' → '+(r.destination_text||'Metered ride')+' · '+new Date(r.completed_at||r.requested_at).toLocaleString();const amount=document.createElement('p');amount.textContent=r.fare_status==='verified'?'Your earnings: NPR '+Math.round(Number(r.driver_earnings_npr||0)):'Earnings pending fare verification';item.append(p,amount);box.append(item);});
 }
 async function loadDriverRequests(){
  const queue=$('availableRides');if(!queue)return;
  const refresh=$('refreshRequests');if(refresh)refresh.disabled=true;
  const available=await db.rpc('driver_available_rides');
  queue.replaceChildren();
  if(available.error){
   queue.textContent='Ride requests are temporarily unavailable: '+available.error.message+'. Tap Refresh requests to retry.';
   status('dStatus','Ride request permission check failed. Please refresh after the database permission update.',true);
   if(refresh)refresh.disabled=false;return;
  }
  const rows=available.data||[];
  let fareById={};
  if(rows.length){const details=await db.from('rides').select('id,pickup_text,destination_text,fare_base_snapshot_npr,fare_per_km_snapshot_npr').in('id',rows.map(r=>r.ride_id));if(!details.error)(details.data||[]).forEach(r=>fareById[r.id]=r);}
  if(!rows.length){queue.textContent='No ride requests right now. New requests will appear here automatically.';if(refresh)refresh.disabled=false;return;}
  rows.forEach(r=>{
   const card=document.createElement('article');card.style.border='1px solid #40576b';card.style.borderRadius='12px';card.style.padding='14px';card.style.margin='12px 0';
   const title=document.createElement('h3');title.textContent=(r.vehicle_type==='car'?'Car':'Motorbike')+' request';card.append(title);
   const pickup=document.createElement('p');pickup.textContent='Pickup: '+(r.pickup_text||'Not provided');card.append(pickup);
   const destination=document.createElement('p');destination.textContent='Destination: '+(r.destination_text||'Metered ride — destination not specified');card.append(destination);
   const fareRide=fareById[r.ride_id];if(fareRide)appendDriverEstimate(card,fareRide);
   const b=document.createElement('button');b.type='button';b.textContent='Accept request';b.onclick=async()=>{b.disabled=true;b.textContent='Accepting…';const {error}=await db.rpc('driver_receive_ride',{p_ride_id:r.ride_id});if(error){status('dStatus','Could not accept request: '+error.message,true);b.disabled=false;b.textContent='Accept request';return;}status('dStatus','Request accepted. Follow the OSRM road route to the passenger pickup.');await loadDriver();focusDriverNavigation();};card.append(b);queue.append(card);
  });
  if(refresh)refresh.disabled=false;
 }
 listen('refreshRequests','click',loadDriverRequests);

 let gpsWatchId=null,gpsRideId=null,gpsBuffer=[],gpsFlushTimer=null,gpsSampleTimer=null,gpsPositionRequestPending=false,gpsLastRecordedAt=0,gpsLastSampleNo=0,gpsFlushPromise=null;
 function flushRideGps(rideId){
  if(!rideId)return Promise.resolve(false);
  // Share one in-flight upload so completion waits for the actual request.
  if(gpsFlushPromise)return gpsFlushPromise;
  const task=(async()=>{
   try{
    while(gpsBuffer.length){
     const batch=gpsBuffer.slice(0,25);
     const {data,error}=await db.rpc('submit_ride_gps_samples',{p_ride_id:rideId,p_samples:batch});
     if(error){status('dStatus','GPS upload pending: '+error.message,true);return false;}
     if(Number(data||0)<batch.length){
      status('dStatus','GPS upload incomplete. Keeping points and retrying.',true);
      return false;
     }
     const sent=new Set(batch.map(s=>s.sample_no));
     gpsBuffer=gpsBuffer.filter(s=>!sent.has(s.sample_no));
    }
    return true;
   }catch(error){
    status('dStatus','GPS upload pending. Check your internet connection.',true);
    return false;
   }
  })();
  gpsFlushPromise=task.finally(()=>{gpsFlushPromise=null;});
  return gpsFlushPromise;
 }
 async function refreshDriverTravelledDistance(rideId,force){
  if(!rideId||(driverMatchedRideId===rideId&&Date.now()-driverLastMatchedAt<20000&&!force))return;
  driverMatchedRideId=rideId;driverLastMatchedAt=Date.now();
  try{
   const result=await db.rpc('get_ride_gps_samples_for_driver',{p_ride_id:rideId});
   if(result.error)throw result.error;
   const samples=(result.data||[]).filter(s=>Number(s.accuracy_m??999)<=50&&Number.isFinite(Number(s.latitude))&&Number.isFinite(Number(s.longitude)));
   if(samples.length<2){const metric=$('driverNavMetrics');if(metric)metric.textContent='Distance travelled since Start: collecting GPS samples…';return;}
   let totalMeters=0;
   for(let start=0;start<samples.length-1;){
    const chunk=samples.slice(start,start+100);if(chunk.length<2)break;
    const coordinates=chunk.map(s=>Number(s.longitude)+','+Number(s.latitude)).join(';');
    const timestamps=chunk.map(s=>Math.floor(new Date(s.recorded_at).getTime()/1000)).join(';');
    const radiuses=chunk.map(s=>Math.max(5,Math.min(50,Number(s.accuracy_m)||25))).join(';');
    const samplePoints=chunk.map(s=>({lat:Number(s.latitude),lng:Number(s.longitude)}));
    const selectedOsrm=selectR2RideOsrm(samplePoints);
    const response=await fetch(selectedOsrm.base+selectedOsrm.prefix+'/match/v1/driving/'+coordinates+'?geometries=geojson&overview=false&steps=false&timestamps='+timestamps+'&radiuses='+radiuses+'&gaps=split',{signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new Error('OSRM GPS matching HTTP '+response.status);
    const matched=await response.json();
    if(matched.code!=='Ok'||!Array.isArray(matched.matchings))throw new Error(matched.message||'OSRM could not match GPS samples');
    totalMeters+=matched.matchings.reduce((sum,m)=>sum+Number(m.distance||0),0);
    if(start+100>=samples.length)break;start+=99;
   }
   driverTravelledKm=totalMeters/1000;
   const metric=$('driverNavMetrics');
   if(metric)metric.textContent='Distance remaining: '+Number(metric.dataset.remainingKm||0).toFixed(2)+' km · Distance travelled since Start: '+driverTravelledKm.toFixed(2)+' km';
  }catch(error){const metric=$('driverNavMetrics');if(metric)metric.textContent='Distance travelled since Start: road matching pending — '+(error?.message||'will retry');}
 }
 function stopRideGpsWatch(){
  if(gpsWatchId!==null&&navigator.geolocation)navigator.geolocation.clearWatch(gpsWatchId);
  gpsWatchId=null;
  if(gpsFlushTimer){clearInterval(gpsFlushTimer);gpsFlushTimer=null;}
  if(gpsSampleTimer){clearInterval(gpsSampleTimer);gpsSampleTimer=null;}
  gpsPositionRequestPending=false;
 }
 function recordRideGpsPosition(position,rideId){
  const c=position?.coords,now=Date.now(),recordedAt=Number(position?.timestamp)||now;
  if(!c||now-gpsLastRecordedAt<5000)return;
  // Ignore stale browser-cached positions rather than storing old GPS time.
  if(Math.abs(now-recordedAt)>30000)return;
  if(!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||!Number.isFinite(c.accuracy)||c.accuracy<=0)return;
  if(c.accuracy>50){
   status('dStatus','GPS fix received, but accuracy is '+Math.round(c.accuracy)+' m. Ride recording needs 50 m or better; keep location enabled and wait for a better fix.',true);
   return;
  }
  // Keep sample numbers strictly increasing during this browser session.
  const sampleNo=Math.max(Math.floor(recordedAt/1000),gpsLastSampleNo+1);
  if(gpsBuffer.some(sample=>sample.sample_no===sampleNo))return;
  gpsLastSampleNo=sampleNo;
  gpsLastRecordedAt=now;
  gpsBuffer.push({
   sample_no:sampleNo,
   recorded_at:new Date(recordedAt).toISOString(),
   latitude:c.latitude,longitude:c.longitude,accuracy_m:c.accuracy,
   speed_mps:Number.isFinite(c.speed)&&c.speed>=0?c.speed:null,
   heading_deg:Number.isFinite(c.heading)&&c.heading>=0&&c.heading<360?c.heading:null
  });
  // Persist each valid sample promptly; the completion action also waits for
  // any active upload and retries every remaining buffered sample.
  flushRideGps(rideId);
 }
 function startRideGpsTracking(rideId){
  if(!rideId||!navigator.geolocation){status('dStatus','Allow location access on this device to record the ride meter.',true);return;}
  if(gpsRideId===rideId&&gpsWatchId!==null&&gpsSampleTimer!==null)return;
  const continuingSameRide=gpsRideId===rideId;
  stopRideGpsWatch();
  gpsRideId=rideId;
  if(!continuingSameRide){gpsLastRecordedAt=0;gpsLastSampleNo=0;gpsBuffer=[];}
  status('dStatus','Recording ride GPS every 5 seconds. Keep this page open and location enabled until the ride is completed.');
  const onPosition=position=>recordRideGpsPosition(position,rideId);
  const onError=error=>{
   const reason=error.code===1?'Location permission is denied. Allow location access in your browser.':error.code===2?'GPS location is unavailable. Move outdoors or enable device location.':'GPS timed out. Keep the ride open while location retries.';
   status('dStatus',reason,true);
  };
  gpsWatchId=navigator.geolocation.watchPosition(onPosition,onError,{enableHighAccuracy:true,maximumAge:0,timeout:20000});
  // watchPosition may not emit a fresh callback when the phone is stationary
  // or the browser batches location updates. Request a fresh position on a
  // fixed 5-second cadence as a second collection path.
  gpsSampleTimer=setInterval(()=>{
   if(gpsPositionRequestPending||!gpsRideId||gpsRideId!==rideId)return;
   gpsPositionRequestPending=true;
   navigator.geolocation.getCurrentPosition(
    position=>{gpsPositionRequestPending=false;onPosition(position);},
    error=>{gpsPositionRequestPending=false;onError(error);},
    {enableHighAccuracy:true,maximumAge:0,timeout:15000}
   );
  },5000);
  gpsFlushTimer=setInterval(()=>flushRideGps(rideId),5000);
 }
 async function advance(id,next,button,feedback){
  const originalLabel=button?.textContent||'';
  let requestSent=false;
  const report=(message,bad=false)=>{
   if(feedback){feedback.textContent=message;feedback.style.color=bad?'#ff9292':'#a9e6bd';}
   status('dStatus',message,bad);
  };
  if(button){button.disabled=true;button.textContent=next==='completed'?'Completing…':next==='in_progress'?'Starting…':'Updating…';}
  try{
   if(next==='in_progress'){
    report('Checking GPS before starting the ride meter…');
    if(!navigator.geolocation)throw new Error('This device does not provide GPS. Enable location before starting the ride.');
    await new Promise((resolve,reject)=>{
     navigator.geolocation.getCurrentPosition(position=>{
      const accuracy=Number(position?.coords?.accuracy);
      const age=Math.abs(Date.now()-(Number(position?.timestamp)||Date.now()));
      if(!Number.isFinite(accuracy)||accuracy<=0||accuracy>50)reject(new Error('GPS accuracy is too weak (over 50 m). Move outdoors and try Start again.'));
      else if(age>30000)reject(new Error('GPS returned an old location. Wait for a fresh location and try Start again.'));
      else resolve(position);
     },error=>reject(new Error(error.code===1?'Location permission is denied. Allow location access before starting.':error.code===2?'GPS location is unavailable. Enable device location and try again.':'GPS timed out. Wait for location and try Start again.')),{enableHighAccuracy:true,maximumAge:0,timeout:20000});
    });
   }
   if(next==='completed'){
    report('Stopping GPS and uploading the final samples…');
    // Stop collecting first, then wait for any existing upload and flush the
    // remaining buffer while the ride is still in_progress.
    stopRideGpsWatch();
    const uploaded=await flushRideGps(id);
    if(!uploaded||gpsBuffer.length){
     startRideGpsTracking(id);
     report('GPS samples could not be saved yet. The ride is still active; check your connection and try Complete again.',true);
     return;
    }
    // Never complete a ride with an empty or one-point meter. The fare worker
    // needs a real GPS trace; keep the ride active so recording can recover.
    const saved=await db.rpc('get_ride_gps_samples_for_driver',{p_ride_id:id});
    if(saved.error){
     startRideGpsTracking(id);
     report('Could not confirm saved GPS samples: '+saved.error.message+'. The ride is still active; retry Complete after the connection recovers.',true);
     return;
    }
    if(!Array.isArray(saved.data)||saved.data.length<2){
     startRideGpsTracking(id);
     report('Not enough GPS samples have reached the server yet. The ride is still active. Keep GPS enabled and moving, wait for more samples, then press Complete again.',true);
     return;
    }
   }
   report('Saving ride status…');
   requestSent=true;
   const rpc= db.rpc('driver_update_ride',{p_ride_id:id,p_next_status:next});
   const result=await Promise.race([rpc,new Promise((_,reject)=>setTimeout(()=>reject(new Error('The server did not respond within 15 seconds. Refresh My Rides before trying again; the server may still have processed the request.')),15000))]);
   if(result.error){
    if(next==='completed')startRideGpsTracking(id);
    report('Could not complete ride: '+result.error.message,true);
    return;
   }
   if(next==='in_progress'){
    await setDriverScreenWakeLock(true);
    startRideGpsTracking(id);
    // Ask for a fresh post-start fix immediately; the preflight fix above
    // only confirms GPS readiness and is deliberately not counted as travel.
    navigator.geolocation.getCurrentPosition(position=>recordRideGpsPosition(position,id),error=>{
     status('dStatus',error.code===1?'Ride started, but GPS permission was denied. Enable location immediately to record the fare meter.':'Ride started, but the first GPS fix is still pending. Keep the ride open and location enabled.',true);
    },{enableHighAccuracy:true,maximumAge:0,timeout:20000});
    driverMatchedRideId=null;driverLastMatchedAt=0;driverTravelledKm=0;refreshDriverTravelledDistance(id,true);
    if(!window.r2rideDriverDistancePoll)window.r2rideDriverDistancePoll=setInterval(()=>{if(gpsRideId)refreshDriverTravelledDistance(gpsRideId,false);},20000);
   }
   // The Start button is also used on My Rides, which has no map. Open the dashboard map after starting there.
   if(next==='in_progress'&&!$('driverMap')){location.replace('driver-dashboard.html');return;}
   if(next==='completed'){
    await setDriverScreenWakeLock(false);
    stopRideGpsWatch();gpsRideId=null;gpsBuffer=[];gpsLastRecordedAt=0;
    report('Ride completed. Your final fare is being calculated. Please wait. If verification cannot confirm the road distance, the ride will be sent for admin review; no distance or fare is guessed.');
   }else report('Ride updated: '+next);
   try{await loadDriver();}catch(refreshError){
    report(next==='completed'?'Ride completed. Refresh My Rides to see the updated status.':'Ride updated, but the list could not refresh: '+(refreshError?.message||'Please refresh.'),next!=='completed');
   }
  }catch(error){
   if(next==='completed'&&!requestSent)startRideGpsTracking(id);
   report((requestSent?'Completion request may still be processing. ':'Ride action failed: ')+(error?.message||'Unexpected error. Refresh My Rides and check the ride status before retrying.'),true);
  }finally{
   if(button&&button.isConnected){button.disabled=false;button.textContent=originalLabel||({completed:'Complete',in_progress:'Start',arrived:'Arrived'}[next]||'Update');}
  }
 }
 async function loadAdmin(){if(!await current())return;if(profile?.role!=='admin'){status('aStatus','Access denied. This account is not assigned the administrator role.',true);await db.auth.signOut();return;}$('adminLoginPanel').classList.add('hidden');$('adminArea').classList.remove('hidden');$('adminWelcome').textContent='Signed in as administrator: '+profile.email;
 const [drivers,rides,profiles]=await Promise.all([db.from('driver_details').select('user_id,vehicle_type,vehicle_make,vehicle_model,plate_number,license_number,license_document_path,vehicle_document_path,verification_status,created_at').order('created_at',{ascending:false}),db.from('rides').select('*').order('requested_at',{ascending:false}).limit(50),db.from('profiles').select('id,full_name,email,phone,role,created_at').order('created_at',{ascending:false}).limit(100)]);
 renderAdminList('adminDrivers',drivers.data||[],drivers.error,'driver');renderAdminList('adminRides',rides.data||[],rides.error,'ride');renderAdminList('adminProfiles',profiles.data||[],profiles.error,'profile');}
 function renderAdminList(id,rows,error,kind){const box=$(id);if(!box)return;box.replaceChildren();if(error){box.textContent=error.message;return;}rows.forEach(row=>{const el=document.createElement('article');const p=document.createElement('p');p.textContent=kind==='driver'?row.vehicle_type+' '+row.vehicle_make+' '+row.vehicle_model+' · '+row.plate_number+' · '+row.verification_status:kind==='ride'?'Ride '+row.id+' · '+row.status:row.full_name+' · '+row.email+' · '+(row.phone||'No phone')+' · '+row.role;el.append(p);if(kind==='ride'&&['requested','received','accepted','arrived'].includes(row.status)){const b=document.createElement('button');b.type='button';b.textContent='Cancel request';b.onclick=async()=>{if(!confirm('Cancel ride request '+row.id+'?'))return;b.disabled=true;b.textContent='Cancelling…';const {error}=await db.rpc('admin_cancel_ride',{p_ride_id:row.id});if(error){status('aStatus','Could not cancel ride: '+error.message,true);b.disabled=false;b.textContent='Cancel request';return;}status('aStatus','Ride '+row.id+' cancelled by administrator.');await loadAdmin();};el.append(b);}if(kind==='driver'&&row.verification_status==='pending'){for(const state of ['approved','rejected']){const b=document.createElement('button');b.textContent=state==='approved'?'Approve':'Reject';b.onclick=async()=>{const {error}=await db.from('driver_details').update({verification_status:state}).eq('user_id',row.user_id);status('aStatus',error?.message||'Driver '+state,!!error);loadAdmin();};el.append(b);}}if(kind==='driver'){for(const [label,path] of [['Licence',row.license_document_path],['Blue Book',row.vehicle_document_path]])if(path){const b=document.createElement('button');b.textContent='View '+label;b.onclick=async()=>{const {data,error}=await db.storage.from('driver-private').createSignedUrl(path,60);if(error)status('aStatus',error.message,true);else window.open(data.signedUrl,'_blank','noopener');};el.append(b);}}box.append(el);});}
 if(location.pathname.endsWith('passenger.html'))loadPassenger();else if(location.pathname.endsWith('book-ride.html'))loadBookPage();else if(location.pathname.endsWith('my-rides.html'))loadMyRidesPage();else if(location.pathname.endsWith('active-ride.html'))loadActiveRidePage();else if(location.pathname.endsWith('profile.html'))loadProfilePage();else if(location.pathname.endsWith('settings.html'))loadSettingsPage();else if(/^driver-(dashboard|rides|earnings|profile|settings|notifications|help|messages|ride-details|vehicle|history|wallet|reviews|support|documents)\.html$/.test(location.pathname.split('/').pop()))loadDriver();else if(location.pathname.endsWith('admin.html'))current().then(u=>{if(u)loadAdmin();});
})();