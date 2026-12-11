(async function(){
 const $=id=>document.getElementById(id);
 function setupPasswordToggle(toggleId,inputId){const btn=$(toggleId),input=$(inputId);if(!btn||!input)return;btn.addEventListener('click',()=>{const show=input.type==='password';input.type=show?'text':'password';btn.textContent=show?'🙈 Hide':'👁 Show';btn.setAttribute('aria-label',show?'Hide password':'Show password');});}
 setupPasswordToggle('pLoginShowPassword','pPassword');
 setupPasswordToggle('pRegisterShowPassword','pRegPassword');
 const say=(msg,bad=false)=>{const e=$('pStatus');if(e){e.textContent=msg;e.style.color=bad?'#ff9292':'#a9e6bd';}};
 function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(new Error('Could not load '+src));document.head.appendChild(s);});}
 const goToDashboard=()=>window.location.assign(new URL('book-ride.html',window.location.href).href);
 try{
  if(!window.supabase){try{await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2');}catch(e){await loadScript('https://unpkg.com/@supabase/supabase-js@2');}}
  const cfg=window.R2RIDE_CONFIG;
  if(!cfg?.SUPABASE_URL||!cfg?.SUPABASE_PUBLISHABLE_KEY||!window.supabase)throw new Error('R2Ride could not load its secure sign-in service. Check your internet connection and refresh.');
  const db=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_PUBLISHABLE_KEY,{auth:{storageKey:'r2ride-passenger-auth',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  const login=$('pLogin');
  if(login)login.addEventListener('submit',async e=>{
   e.preventDefault();const btn=login.querySelector('button');if(btn)btn.disabled=true;
   say('Signing in…');
   try{
    const email=$('pEmail').value.trim(),password=$('pPassword').value;
    const {data,error}=await db.auth.signInWithPassword({email,password});
    if(error)throw error;
    const {data:prof,error:pe}=await db.from('profiles').select('role').eq('id',data.user.id).maybeSingle();
    if(pe)throw new Error('Signed in, but could not verify your passenger profile: '+pe.message);
    if(prof?.role!=='passenger'){await db.auth.signOut();throw new Error('This account is not registered as a passenger.');}
    say('Login successful. Opening ride booking…');window.location.assign(new URL('book-ride.html',window.location.href).href);
   }catch(err){say(err.message||'Login failed. Please try again.',true);if(btn)btn.disabled=false;}
  });
  const register=$('pRegister');
  if(register)register.addEventListener('submit',async e=>{
   e.preventDefault();const btn=register.querySelector('button');if(btn)btn.disabled=true;
   say('Creating your account…');
   try{
    const {data,error}=await db.auth.signUp({email:$('pRegEmail').value.trim(),password:$('pRegPassword').value,options:{data:{full_name:$('pName').value.trim(),phone:$('pPhone').value.trim()},emailRedirectTo:new URL('book-ride.html',window.location.href).href}});
    if(error)throw error;
    if(data.session&&data.user){
      let prof=null,lastError=null;
      for(let i=0;i<20;i++){
        const q=await db.from('profiles').select('role').eq('id',data.user.id).maybeSingle();
        if(q.error)lastError=q.error;
        if(q.data){prof=q.data;break;}
        await new Promise(r=>setTimeout(r,500));
      }
      if(prof?.role==='passenger'){
        say('Account created successfully. Opening ride booking…');
        goToDashboard();
        return;
      }
      throw new Error(lastError?.message||'Your account was created, but the passenger profile is not ready yet. Please try signing in shortly.');
    }
    say('Account created. Please confirm your email using the link we sent. After confirmation, R2Ride will open your ride booking page.');
    if(btn)btn.disabled=false;
   }catch(err){say(err.message||'Registration failed. Please try again.',true);if(btn)btn.disabled=false;}
  });
 }catch(err){say(err.message||'R2Ride sign-in could not start.',true);}
})();