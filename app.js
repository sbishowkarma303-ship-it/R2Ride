(() => {
  const cfg = window.R2RIDE_CONFIG;
  if (!cfg || !window.supabase) return;
  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY);
  window.r2ride = db;
  const $ = id => document.getElementById(id);
  const show = (id, message, error=false) => {
    const el=$(id); if(el){el.textContent=message;el.style.color=error?'#ff8b8b':'#a9e6bd';}
  };
  const val = id => $(id)?.value?.trim() || '';
  const on = (id,event,fn) => $(id)?.addEventListener(event,fn);

  on('passengerLogin','submit',async e=>{
    e.preventDefault();
    const {error}=await db.auth.signInWithPassword({email:val('pEmail'),password:$('pPassword').value});
    show('pStatus',error?.message || 'Signed in successfully. Reloading…',!!error);
    if(!error)setTimeout(()=>location.reload(),700);
  });
  on('passengerRegister','submit',async e=>{
    e.preventDefault();
    const {error}=await db.auth.signUp({email:val('pRegEmail'),password:$('pRegPassword').value,options:{data:{full_name:val('pName'),phone:val('pPhone'),role:'passenger'}}});
    show('pStatus',error?.message || 'Account created. Check your email if confirmation is enabled.',!!error);
  });
  on('bookRide','submit',async e=>{
    e.preventDefault();
    const {data:{user}}=await db.auth.getUser();
    if(!user){show('pStatus','Please sign in first.',true);return;}
    const {error}=await db.from('rides').insert({passenger_id:user.id,pickup_text:val('pickup'),destination_text:val('destination')||null});
    show('pStatus',error?.message || 'Ride request created. Waiting for a driver.',!!error);
  });
  on('driverLogin','submit',async e=>{
    e.preventDefault();
    const {error}=await db.auth.signInWithPassword({email:val('dEmail'),password:$('dPassword').value});
    show('dStatus',error?.message || 'Signed in successfully. Reloading…',!!error);
    if(!error)setTimeout(()=>location.reload(),700);
  });
  on('driverRegister','submit',async e=>{
    e.preventDefault();
    if($('dRegPassword').value!==$('dConfirmPassword').value){show('dStatus','Passwords do not match.',true);return;}
    const {data,error}=await db.auth.signUp({email:val('dRegEmail'),password:$('dRegPassword').value,options:{data:{full_name:val('dName'),phone:val('dPhone'),role:'driver'}}});
    if(error){show('dStatus',error.message,true);return;}
    if(data.user && data.session){
      const {error:profileError}=await db.from('driver_details').insert({
        user_id:data.user.id,vehicle_type:val('dVehicleType'),vehicle_make:val('dMake'),
        vehicle_model:val('dModel'),plate_number:val('dPlate'),license_number:val('dLicense')
      });
      show('dStatus',profileError?.message || 'Registration submitted. Your driver account is pending admin approval.',!!profileError);
    } else show('dStatus','Account created. Confirm your email, then sign in to complete driver registration.',false);
  });
  on('forgotPassword','click',async()=>{
    const email=val('pEmail')||val('dEmail');
    if(!email){show('pStatus','Enter your email address first.',true);return;}
    const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
    show('pStatus',error?.message||'Password reset email sent if the account exists.',!!error);
  });
  on('logout','click',async()=>{await db.auth.signOut();location.reload();});

  async function loadSession(){
    const {data:{user}}=await db.auth.getUser();
    if(!user)return;
    const {data:profile}=await db.from('profiles').select('full_name,role').eq('id',user.id).maybeSingle();
    const welcome=$('signedInAs');
    if(welcome)welcome.textContent='Signed in: '+(profile?.full_name||user.email);
    if($('bookingArea'))$('bookingArea').hidden=false;
  }
  loadSession();
})();