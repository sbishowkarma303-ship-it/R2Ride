(() => {
 const cfg=window.R2RIDE_CONFIG;if(!cfg||!window.supabase)return;
 const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY);window.r2ride=db;
 const $=id=>document.getElementById(id),v=id=>$(id)?.value?.trim()||'';
 const status=(id,msg,bad=false)=>{const e=$(id);if(e){e.textContent=msg;e.style.color=bad?'#ff9292':'#a9e6bd';}};
 const listen=(id,ev,fn)=>$(id)?.addEventListener(ev,fn);
 let user=null,profile=null,activeRide=null,channel=null;
 async function current(){const {data}=await db.auth.getUser();user=data.user;if(user){const q=await db.from('profiles').select('id,full_name,phone,email,role').eq('id',user.id).maybeSingle();profile=q.data;}return user;}
 listen('pLogin','submit',async e=>{e.preventDefault();const {error}=await db.auth.signInWithPassword({email:v('pEmail'),password:$('pPassword').value});if(error)status('pStatus',error.message,true);else location.reload();});
 listen('pRegister','submit',async e=>{e.preventDefault();const {error}=await db.auth.signUp({email:v('pRegEmail'),password:$('pRegPassword').value,options:{data:{full_name:v('pName'),phone:v('pPhone'),role:'passenger'}}});status('pStatus',error?'Registration failed: '+error.message:'Account created. If email confirmation is enabled, confirm your email before signing in.',!!error);});
 listen('pForgot','click',async()=>{const email=v('pEmail')||v('pRegEmail');if(!email){status('pStatus','Enter your email first.',true);return;}const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});status('pStatus',error?.message||'If the account exists, a password reset email has been sent.',!!error);});
 listen('dLogin','submit',async e=>{e.preventDefault();const {error}=await db.auth.signInWithPassword({email:v('dEmail'),password:$('dPassword').value});if(error)status('dStatus',error.message,true);else location.reload();});
 listen('dRegister','submit',async e=>{e.preventDefault();if($('dRegPassword').value!==$('dConfirmPassword').value){status('dStatus','Passwords do not match.',true);return;}
 const {data,error}=await db.auth.signUp({email:v('dRegEmail'),password:$('dRegPassword').value,options:{data:{full_name:v('dName'),phone:v('dPhone'),role:'driver'}}});if(error){status('dStatus',error.message,true);return;}if(!data.user){status('dStatus','Account created. Confirm your email, then sign in and submit your application.');return;}if(!data.session){status('dStatus','Confirm your email first, then sign in to upload documents.');return;}
 const uid=data.user.id;const files=[['license',$('dLicenseFile').files[0]],['vehicle',$('dVehicleFile').files[0]],['profile',$('dPhotoFile').files[0]]];const paths={};
 for(const [kind,file] of files){if(!file)continue;const ext=(file.name.split('.').pop()||'bin').toLowerCase();const path=uid+'/'+kind+'-'+crypto.randomUUID()+'.'+ext;const up=await db.storage.from('driver-private').upload(path,file,{upsert:false});if(up.error){status('dStatus','Upload failed: '+up.error.message,true);return;}paths[kind]=path;}
 const ins=await db.from('driver_details').insert({user_id:uid,vehicle_type:v('dVehicleType'),vehicle_make:v('dMake'),vehicle_model:v('dModel'),plate_number:v('dPlate'),license_number:v('dLicense'),license_document_path:paths.license,vehicle_document_path:paths.vehicle,profile_photo_path:paths.profile});
 status('dStatus',ins.error?'Application save failed: '+ins.error.message:'Application submitted. Your documents are stored privately. Wait for admin approval before going online.',!!ins.error);
 });
 listen('adminLogin','submit',async e=>{e.preventDefault();const {error}=await db.auth.signInWithPassword({email:v('aEmail'),password:$('aPassword').value});if(error){status('aStatus',error.message,true);return;}await loadAdmin();});
 listen('adminDirectResetToggle','click',()=>{ $('adminDirectResetPanel')?.classList.toggle('hidden'); });
 listen('adminDirectResetForm','submit',async e=>{
  e.preventDefault();
  const token=$('adminDirectResetToken').value;
  const password=$('adminDirectNewPassword').value;
  const confirm=$('adminDirectConfirmPassword').value;
  if(!token){status('aStatus','Enter your one-time reset token.',true);return;}
  if(password.length<12||password.length>128){status('aStatus','Use a password between 12 and 128 characters.',true);return;}
  if(password!==confirm){status('aStatus','Passwords do not match.',true);return;}
  const submit=e.submitter;
  if(submit)submit.disabled=true;
  status('aStatus','Submitting one-time password reset…');
  const {data,error}=await db.functions.invoke('quick-function',{body:{token,password}});
  if(submit)submit.disabled=false;
  if(error){status('aStatus','Reset failed: '+error.message+'. Do not retry repeatedly; check the function logs first.',true);return;}
  if(!data?.success){status('aStatus',data?.error||'Password reset was not confirmed.',true);return;}
  $('adminDirectResetToken').value='';
  $('adminDirectNewPassword').value='';
  $('adminDirectConfirmPassword').value='';
  $('adminDirectResetPanel').classList.add('hidden');
  $('adminLoginPanel').classList.remove('hidden');
  $('aPassword').value='';
  status('aStatus','Admin password updated. Sign in using your new password.');
 });
 listen('adminForgot','click',async()=>{const email=v('aEmail');if(!email){status('aStatus','Enter your admin email first.',true);return;}const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});status('aStatus',error?.message||'Recovery email sent if the account exists. Open the newest email to set a new password.',!!error);});
 listen('adminResetForm','submit',async e=>{e.preventDefault();const password=$('adminNewPassword').value,confirm=$('adminConfirmPassword').value;if(password.length<8){status('aStatus','Use at least 8 characters.',true);return;}if(password!==confirm){status('aStatus','Passwords do not match.',true);return;}const {error}=await db.auth.updateUser({password});if(error){status('aStatus',error.message,true);return;}status('aStatus','Password updated. Sign in with your new password.');$('adminResetPanel').classList.add('hidden');$('adminLoginPanel').classList.remove('hidden');$('aPassword').value='';await db.auth.signOut();});
 db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){ $('adminLoginPanel')?.classList.add('hidden');$('adminArea')?.classList.add('hidden');$('adminResetPanel')?.classList.remove('hidden');status('aStatus','Choose a new password for the administrator account.');}});
 listen('logout','click',async()=>{await db.auth.signOut();location.reload();});
 listen('bookRide','submit',async e=>{e.preventDefault();if(!user){status('pStatus','Please sign in first.',true);return;}const {error}=await db.from('rides').insert({passenger_id:user.id,pickup_text:v('pickup'),destination_text:v('destination')||null});status('pStatus',error?.message||'Ride requested. Waiting for a driver.',!!error);if(!error)loadPassengerRides();});
 async function loadPassenger(){if(!await current())return;if(profile?.role!=='passenger')return;$('authPanel')?.classList.add('hidden');$('passengerArea')?.classList.remove('hidden');$('signedInAs').textContent='Signed in as '+profile.full_name;loadPassengerRides();}
 async function loadPassengerRides(){const q=await db.from('rides').select('*').eq('passenger_id',user.id).order('requested_at',{ascending:false}).limit(20);const box=$('rideList');if(!box)return;box.replaceChildren();(q.data||[]).forEach(r=>{const el=document.createElement('article');el.textContent=(r.pickup_text||'Pickup')+' → '+(r.destination_text||'No destination')+' · '+r.status;box.append(el);if(r.assigned_driver_id&&['received','accepted','arrived','in_progress'].includes(r.status)){activeRide=r;showContact(r.id,'contactArea','contactName','callContact','toggleChat','chatArea','messages','sendMessage','messageText','pStatus');}});}
 async function showContact(rideId,area,nameId,callId,toggleId,chatId,msgId,formId,inputId,statusId){const {data,error}=await db.rpc('get_ride_contact',{p_ride_id:rideId});if(error||!data?.length){status(statusId,error?.message||'Contact unavailable.',true);return;}const c=data[0];$(area)?.classList.remove('hidden');$(nameId).textContent=c.contact_name+' · '+c.contact_role;const phone=c.contact_phone||'';const call=$(callId);if(call){call.onclick=()=>{if(phone)location.href='tel:'+phone;else status(statusId,'No phone number saved.',true);};}$(toggleId).onclick=()=>$(chatId).classList.toggle('hidden');bindChat(rideId,msgId,formId,inputId,statusId);}
 function bindChat(rideId,listId,formId,inputId,statusId){const load=async()=>{const q=await db.from('ride_messages').select('sender_id,message,created_at').eq('ride_id',rideId).order('created_at');const box=$(listId);if(!box)return;box.replaceChildren();(q.data||[]).forEach(m=>{const p=document.createElement('p');p.textContent=(m.sender_id===user.id?'You: ':'Other: ')+m.message;box.append(p);});};load();listen(formId,'submit',async e=>{e.preventDefault();const message=v(inputId);if(!message)return;const {error}=await db.from('ride_messages').insert({ride_id:rideId,sender_id:user.id,message});if(error)status(statusId,error.message,true);else{$(inputId).value='';load();}});if(channel)db.removeChannel(channel);channel=db.channel('ride-chat-'+rideId).on('postgres_changes',{event:'*',schema:'public',table:'ride_messages',filter:'ride_id=eq.'+rideId},load).subscribe();}
 async function loadDriver(){
  if(!await current())return;
  if(profile?.role!=='driver')return;
  $('driverAuth')?.classList.add('hidden');$('driverArea')?.classList.remove('hidden');
  $('driverWelcome').textContent='Welcome, '+profile.full_name;
  const d=await db.from('driver_details').select('verification_status,is_online').eq('user_id',user.id).maybeSingle();
  const approved=d.data?.verification_status==='approved';
  $('verificationStatus').textContent='Verification: '+(d.data?.verification_status||'application not found')+'. '+(approved?'You can go online when ready.':'Only approved drivers can receive rides.');
  const online=$('onlineState'),toggle=$('toggleOnline');
  if(online)online.textContent='Status: '+(d.data?.is_online?'Online':'Offline');
  if(toggle){toggle.disabled=!approved;toggle.textContent=d.data?.is_online?'Go offline':'Go online';toggle.onclick=async()=>{const {error}=await db.rpc('driver_set_online',{p_is_online:!d.data?.is_online});status('dStatus',error?.message||'Availability updated.',!!error);loadDriver();};}
  const available=await db.rpc('driver_available_rides');
  const queue=$('availableRides');if(queue){queue.replaceChildren();(available.data||[]).forEach(r=>{const el=document.createElement('article');const p=document.createElement('p');p.textContent=r.pickup_text+' → '+(r.destination_text||'No destination');el.append(p);const b=document.createElement('button');b.textContent='Receive request';b.onclick=async()=>{const {error}=await db.rpc('driver_receive_ride',{p_ride_id:r.ride_id});status('dStatus',error?.message||'Request received. Call and Message are now available to you and this passenger.',!!error);loadDriver();};el.append(b);queue.append(el);});if(available.error)queue.textContent=available.error.message;}
  const q=await db.from('rides').select('*').eq('assigned_driver_id',user.id).in('status',['received','accepted','arrived','in_progress']).order('requested_at');
  const box=$('driverRides');if(!box)return;box.replaceChildren();
  (q.data||[]).forEach(r=>{const el=document.createElement('article');const p=document.createElement('p');p.textContent=r.pickup_text+' · '+r.status;el.append(p);
   if(r.status==='received'){const b=document.createElement('button');b.textContent='Accept';b.onclick=()=>advance(r.id,'accepted');el.append(b);}
   else if(['accepted','arrived','in_progress'].includes(r.status)){const next={accepted:'arrived',arrived:'in_progress',in_progress:'completed'}[r.status];const b=document.createElement('button');b.textContent={arrived:'Arrived',in_progress:'Start',completed:'Complete'}[next];b.onclick=()=>advance(r.id,next);el.append(b);}
   if(['received','accepted','arrived','in_progress'].includes(r.status))showContact(r.id,'driverContact','driverContactName','driverCall','driverToggleChat','driverChat','driverMessages','driverSendMessage','driverMessageText','dStatus');
   box.append(el);
  });
 }
 async function advance(id,next){const {error}=await db.rpc('driver_update_ride',{p_ride_id:id,p_next_status:next});status('dStatus',error?.message||'Ride updated: '+next,!!error);loadDriver();}
 async function loadAdmin(){if(!await current())return;if(profile?.role!=='admin'){status('aStatus','Access denied. This account is not assigned the administrator role.',true);await db.auth.signOut();return;}$('adminLoginPanel').classList.add('hidden');$('adminArea').classList.remove('hidden');$('adminWelcome').textContent='Signed in as administrator: '+profile.email;
 const [drivers,rides,profiles]=await Promise.all([db.from('driver_details').select('user_id,vehicle_type,vehicle_make,vehicle_model,plate_number,license_number,license_document_path,vehicle_document_path,verification_status,created_at').order('created_at',{ascending:false}),db.from('rides').select('*').order('requested_at',{ascending:false}).limit(50),db.from('profiles').select('id,full_name,email,phone,role,created_at').order('created_at',{ascending:false}).limit(100)]);
 renderAdminList('adminDrivers',drivers.data||[],drivers.error,'driver');renderAdminList('adminRides',rides.data||[],rides.error,'ride');renderAdminList('adminProfiles',profiles.data||[],profiles.error,'profile');}
 function renderAdminList(id,rows,error,kind){const box=$(id);if(!box)return;box.replaceChildren();if(error){box.textContent=error.message;return;}rows.forEach(row=>{const el=document.createElement('article');const p=document.createElement('p');p.textContent=kind==='driver'?row.vehicle_type+' '+row.vehicle_make+' '+row.vehicle_model+' · '+row.plate_number+' · '+row.verification_status:kind==='ride'?'Ride '+row.id+' · '+row.status:row.full_name+' · '+row.email+' · '+(row.phone||'No phone')+' · '+row.role;el.append(p);if(kind==='driver'&&row.verification_status==='pending'){for(const state of ['approved','rejected']){const b=document.createElement('button');b.textContent=state==='approved'?'Approve':'Reject';b.onclick=async()=>{const {error}=await db.from('driver_details').update({verification_status:state}).eq('user_id',row.user_id);status('aStatus',error?.message||'Driver '+state,!!error);loadAdmin();};el.append(b);}}if(kind==='driver'){for(const [label,path] of [['Licence',row.license_document_path],['Blue Book',row.vehicle_document_path]])if(path){const b=document.createElement('button');b.textContent='View '+label;b.onclick=async()=>{const {data,error}=await db.storage.from('driver-private').createSignedUrl(path,60);if(error)status('aStatus',error.message,true);else window.open(data.signedUrl,'_blank','noopener');};el.append(b);}}box.append(el);});}
 if(location.pathname.endsWith('passenger.html'))loadPassenger();else if(location.pathname.endsWith('driver.html'))loadDriver();else if(location.pathname.endsWith('admin.html'))current().then(u=>{if(u)loadAdmin();});
})();