import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

(() => {
  if (!Capacitor.isNativePlatform()) return;

  const platform = Capacitor.getPlatform();
  const supabase = () => window.r2ride;
  let pushSetup = false;

  function currentUser() {
    return supabase()?.auth.getUser().then(({ data, error }) => {
      if (error) throw error;
      return data.user;
    });
  }

  async function saveToken(token) {
    const client = supabase();
    const user = await currentUser();
    if (!client || !user || !token) return;
    const { error } = await client.from('device_push_tokens').upsert({
      user_id: user.id,
      token,
      platform,
      enabled: true,
      updated_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString()
    }, { onConflict: 'token' });
    if (error) console.error('[R2Ride mobile] Could not save push token:', error.message);
  }

  async function setupPush() {
    if (pushSetup) return;
    pushSetup = true;

    PushNotifications.addListener('registration', ({ value }) => saveToken(value));
    PushNotifications.addListener('registrationError', error => {
      console.error('[R2Ride mobile] Push registration failed:', error);
    });
    PushNotifications.addListener('pushNotificationReceived', notification => {
      window.dispatchEvent(new CustomEvent('r2ride:push-received', { detail: notification }));
    });
    PushNotifications.addListener('pushNotificationActionPerformed', action => {
      const data = action.notification?.data || {};
      if (data.ride_id) {
        const target = platform === 'ios' || platform === 'android'
          ? 'driver-dashboard.html?ride=' + encodeURIComponent(data.ride_id)
          : 'index.html';
        window.location.href = target;
      } else if (data.url && typeof data.url === 'string' && /^\/(driver-|book-ride|active-ride)/.test(data.url)) {
        window.location.href = data.url.slice(1);
      }
    });

    let permission = await PushNotifications.checkPermissions();
    if (permission.receive === 'prompt') permission = await PushNotifications.requestPermissions();
    if (permission.receive !== 'granted') {
      window.dispatchEvent(new CustomEvent('r2ride:push-permission-denied'));
      return;
    }
    await PushNotifications.register();
  }

  async function enableDriverAlerts() {
    const client = supabase();
    if (!client) throw new Error('R2Ride is still loading. Try again.');
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error('Please log in first.');
    const { data: driver, error } = await client.from('driver_details')
      .select('verification_status,is_online,suspension_ends_at')
      .eq('user_id', userData.user.id).maybeSingle();
    if (error) throw error;
    if (driver?.verification_status !== 'approved') throw new Error('Only approved drivers can enable ride alerts.');
    if (driver?.suspension_ends_at && new Date(driver.suspension_ends_at) > new Date()) {
      throw new Error('Your driver account is currently suspended.');
    }
    await setupPush();
    return true;
  }

  function mountDriverAlertButton() {
    if (!location.pathname.endsWith('driver-dashboard.html')) return;
    const panel = document.querySelector('.driver-availability-panel');
    if (!panel || document.getElementById('r2rideEnableAlerts')) return;
    const button = document.createElement('button');
    button.id = 'r2rideEnableAlerts';
    button.type = 'button';
    button.className = 'driver-action driver-secondary';
    button.textContent = 'Enable ride notifications';
    button.style.marginTop = '12px';
    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = 'Enabling…';
      try {
        await enableDriverAlerts();
        button.textContent = 'Ride notifications enabled';
        button.setAttribute('aria-label', 'Ride notifications enabled');
      } catch (error) {
        button.textContent = 'Enable ride notifications';
        const status = document.getElementById('dStatus');
        if (status) {
          status.textContent = error?.message || 'Could not enable notifications.';
          status.style.color = '#ff9292';
        }
      } finally {
        button.disabled = false;
      }
    });
    panel.append(button);
  }

  function deactivateCurrentToken() {
    const client = supabase();
    if (!client) return;
    PushNotifications.removeAllListeners();
    // The server must also expire stale tokens. The device token is not exposed to the page.
  }

  window.r2rideMobile = {
    isNative: true,
    platform,
    enableDriverAlerts,
    deactivateCurrentToken
  };

  const mount = () => mountDriverAlertButton();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();

  const startAfterAuth = () => {
    if (location.pathname.endsWith('driver-dashboard.html')) mountDriverAlertButton();
  };
  window.addEventListener('r2ride:auth-ready', startAfterAuth);
})();
