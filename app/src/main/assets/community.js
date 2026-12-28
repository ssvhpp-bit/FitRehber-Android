'use strict';

(function () {
  const cloud = window.FitRehberCloud;
  const socialContent = document.getElementById('socialContent');
  const coachContent = document.getElementById('coachContent');
  const sessionUser = () => cloud?.user;
  let socialView = 'feed';
  let socialRenderVersion = 0;
  let presenceTimer = 0;
  let notificationRefreshTimer = 0;
  let notificationFadeTimer = 0;
  let lastNotificationCount = null;
  let pendingNotificationBadge = false;
  let feedFilter = 'new';
  let feedSearchQuery = '';
  let lastPromptIndex = -1;
  let hiddenChatsUnlocked = false;

  const style = document.createElement('style');
  style.textContent = `
  .cloud-card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:13px;margin:10px 0}
  .cloud-row{display:flex;align-items:center;gap:9px}
  .cloud-row .cloud-grow{flex:1;min-width:0}
  .cloud-avatar{width:38px;height:38px;flex:0 0 38px;border-radius:50%;object-fit:cover;background:var(--surface2);display:grid;place-items:center;font-weight:800;color:var(--muted)}
  .cloud-name{font-weight:750;overflow-wrap:anywhere}
  .cloud-small{font-size:11px;color:var(--muted)}
  .cloud-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:8px}
  .cloud-form input,.cloud-form textarea{width:100%;background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:10px;margin:5px 0 9px;color:var(--text);font:inherit}
  .cloud-form textarea{min-height:72px;resize:vertical}
  .cloud-post-image{display:block;max-width:100%;max-height:420px;object-fit:contain;border-radius:10px;margin-top:8px}
  .cloud-comment{border-top:1px solid var(--border);padding:8px 0}
  .cloud-error{color:#ef4444;font-size:12px}
  .cloud-info{color:var(--muted);font-size:12px}
  .cloud-inline{display:flex;align-items:center;gap:8px}
  .cloud-inline input[type=checkbox]{width:auto;margin:0}
  .cloud-menu{position:relative}
  .cloud-menu summary{cursor:pointer;list-style:none;padding:4px 10px;font-size:22px}
  .cloud-menu summary::-webkit-details-marker{display:none}
  .cloud-menu-items{position:absolute;right:0;top:100%;z-index:2;min-width:170px;padding:6px;background:var(--surface);border:1px solid var(--border);border-radius:10px;box-shadow:0 6px 20px #0004}
  .cloud-menu-items button{display:block;width:100%;text-align:left;margin:2px 0}
  .cloud-icon{font-size:20px;line-height:1;background:none;border:0;padding:8px;color:var(--text)}
  .cloud-icon[aria-pressed=true]{color:#e11d48}
  #social .social-topbar{position:sticky;top:0;z-index:3;display:flex;align-items:center;justify-content:space-between;padding:13px 18px;background:#ffffffed;border-bottom:1px solid #f1f1f1}
  #social .social-brand{font-family:Georgia,'Times New Roman',serif;font-size:25px;font-weight:700;letter-spacing:-.7px;color:#151515}
  #social .social-page-title{font-size:18px;font-weight:700;color:#151515}
  #social .social-topbar .smallbtn{background:transparent;border:0;color:#333}
  #social .social-topbar>.cloud-row{width:100%}
  #social .social-topbar.social-messages-topbar{position:relative}
  #social .social-messages-topbar .social-page-title{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;pointer-events:none}
  #social .social-new-message{margin-left:auto;flex:none;width:38px;height:38px;font-size:23px}
  #social .social-notification-button{position:relative;flex:none;width:38px;height:38px;font-size:23px}
  #social .notification-badge{position:absolute;top:-2px;left:-2px;min-width:17px;height:17px;padding:0 4px;border-radius:10px;background:#d93025;color:#fff;font-size:10px;line-height:17px;text-align:center;opacity:1;transition:opacity .45s ease,transform .45s ease;transform:scale(1)}
  #social .notification-badge.is-fading{opacity:0;transform:scale(.75);pointer-events:none}
  #social .notification-badge[hidden]{display:none}
  #social .social-account-actions{display:flex;flex-direction:column;align-items:center;gap:0;flex:none}
  #social .social-account-actions .cloud-icon{padding:1px 8px}
  #social .social-account-actions .social-profile-settings{font-size:23px;padding:3px 9px}
  #social .social-body{padding:10px 15px 20px;max-width:560px;margin:0 auto}
  #social .cloud-card{background:#fff;border:1px solid #f0f0f0;border-radius:13px;padding:13px;margin:9px 0;color:#171717}
  #social .panel{background:#fff;border:1px solid #ece8de;border-radius:13px;padding:13px;margin:9px 0;color:#171717}
  #social .panel summary{color:#171717}
  #social .panel input,#social .panel select,#social .panel textarea{background:#f7f5ef;border:1px solid #e5dfd2;color:#2f2b24}
  #social .panel .muted,#social .panel .cloud-info{color:#777}
  #social .panel .smallbtn,#social .panel .danger{background:#f7f5ef;border:1px solid #e5dfd2;color:#39342c}
  #social .panel .danger{color:#a83232}
  #social .social-sports-return{width:46px;height:46px;flex:0 0 46px;padding:7px;font-size:28px}
  #social .social-auth-toolbar{display:flex;align-items:center;gap:10px;margin-bottom:8px}
  #social .social-auth-toolbar-title{font-size:18px;color:#171717}
  #social .cloud-small,#social .cloud-info{color:#777}
  #social .cloud-form input,#social .cloud-form textarea,#social .cloud-form select{background:#fafafa;border-color:#e8e8e8;color:#171717}
  #social .social-composer{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:9px 0 12px;border-bottom:1px solid #eee}
  #social .social-main-search{width:100%;margin:2px 0 12px;padding:11px 14px;background:#f7f5ef;border:1px solid #e5dfd2;border-radius:24px;color:#2f2b24;font-size:14px;outline:none}
  #social .social-main-search::placeholder{color:#81796c}
  #social .social-main-search:focus{border-color:#d8d0bf;background:#faf8f2}
  #social .social-chat-search{width:100%;margin:8px 0 10px;padding:11px 14px;background:#f7f5ef;border:1px solid #e5dfd2;border-radius:24px;color:#2f2b24;font-size:14px;outline:none}
  #social .social-chat-search::placeholder{color:#81796c}
  #social .social-chat-search:focus{border-color:#d8d0bf;background:#faf8f2}
  #social .social-composer .cloud-avatar{width:38px;height:38px;flex-basis:38px}
  #social .social-composer-input{flex:1;min-width:0;width:auto;margin:0!important;border-radius:24px!important;padding:10px 14px!important;background:#f5f5f5!important}
  #social .social-composer-options{width:100%;margin-top:8px}
  #social .social-composer select{width:auto;min-width:0;flex:1;margin:0 4px 0 0;padding:8px;font-size:12px}
  #social .social-composer-submit{border-radius:20px;padding:9px 15px;background:#171717;color:#fff}
  #social .social-composer>span.cloud-small{flex:1 0 100%;padding-left:48px}
  #social .social-feed-tabs{display:flex;gap:8px;padding:13px 0 5px}
  #social .social-feed-tabs button{border:1px solid #e8e8e8;border-radius:18px;padding:7px 13px;background:#fff;color:#666;font-size:12px}
  #social .social-feed-tabs button.active{background:#171717;border-color:#171717;color:#fff}
  #social .social-post{overflow:visible}
  #social .social-post-header{display:flex;align-items:center;gap:10px}
  #social .social-post-header .cloud-avatar{width:42px;height:42px;flex-basis:42px}
  #social .social-post-body{margin:12px 0;white-space:pre-wrap;overflow-wrap:anywhere}
  #social .social-post-label{display:inline-flex;margin:5px 0 0;padding:3px 8px;border-radius:12px;background:#f4f4f4;color:#555;font-size:10px}
  #social .social-post-actions{display:flex;align-items:center;gap:18px;border-top:1px solid #f2f2f2;margin-top:10px;padding-top:8px}
  #social .cloud-icon{color:#222;font-size:16px;padding:6px}
  #social .cloud-menu-items{background:#fff;color:#171717;border-color:#eaeaea}
  #social .cloud-menu-items button{color:#222}
  #social .profile-summary{display:flex;align-items:center;gap:18px;padding:10px 4px 16px}
  #social .profile-overview{display:flex;align-items:center;gap:18px;padding:18px 4px 12px}
  #social .profile-overview .cloud-avatar{width:82px;height:82px;flex:0 0 82px}
  #social .profile-overview .cloud-info{font-size:13px;color:#444}
  #social .profile-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;padding:8px 0 14px}
  #social .profile-stat{display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 2px;background:transparent;color:#171717}
  #social .profile-stat strong{font-size:15px}
  #social .profile-stat span{font-size:10px;color:#777}
  #social .profile-section-tabs{display:flex;gap:6px;overflow:auto;border-top:1px solid #eee;border-bottom:1px solid #eee}
  #social .profile-section-tabs button{flex:1;min-width:max-content;padding:10px 8px;background:transparent;color:#777;font-size:11px}
  #social .profile-section-tabs button.active{border-bottom:2px solid #171717;color:#171717;font-weight:700}
  #social .social-message-form{position:sticky;bottom:0;z-index:4;display:flex;align-items:flex-end;gap:8px;padding:8px 0 calc(8px + env(safe-area-inset-bottom,0px));background:#fffffff5;border-top:1px solid #eee}
  #social .social-message-form textarea{flex:1;min-width:0;width:auto;min-height:48px;max-height:120px;margin:0}
  #social .social-message-form button[type=submit]{flex:none;min-height:44px}
  #social .profile-photo-wrap{width:92px;height:92px;position:relative;flex:0 0 92px}
  #social .profile-photo-wrap .cloud-avatar{width:92px;height:92px}
  #social .profile-photo-pencil{position:absolute;right:0;bottom:0;width:31px;height:31px;border:2px solid #fff;border-radius:50%;background:#191919;color:#fff}
  #social .avatar-crop-editor{width:100%;margin:12px 0;padding:14px;border:1px solid #e8e1d5;border-radius:14px;background:#faf8f4}
  #social .avatar-crop-stage{width:min(68vw,220px);aspect-ratio:1;margin:0 auto 10px;overflow:hidden;border:3px solid #fff;border-radius:50%;background:#eee8dc;box-shadow:0 2px 12px #0002;touch-action:none;cursor:grab}
  #social .avatar-crop-stage:active{cursor:grabbing}
  #social .avatar-crop-stage img{position:absolute;left:50%;top:50%;display:block;max-width:none;object-fit:fill;pointer-events:none;user-select:none;will-change:transform}
  #social .avatar-crop-stage{position:relative}
  #social .avatar-crop-editor label{display:block;color:#575149;font-size:12px}
  #social .avatar-crop-editor input[type=range]{width:100%;accent-color:#927b57}
  #social .avatar-crop-hint{margin:2px 0 0;color:#777;font-size:11px;text-align:center}
  #social .nearby-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px 8px;padding:10px 2px}
  #social .nearby-person{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;text-align:center}
  #social .nearby-person .cloud-avatar{width:60px;height:60px;flex-basis:60px}
  #social .nearby-person-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:650}
  #social .nearby-person-distance{font-size:10px;color:#767676}
  #social .social-photo-viewer{position:fixed;inset:0;z-index:20;background:#000d;display:flex;align-items:center;justify-content:center;padding:24px}
  #social .social-photo-viewer[hidden]{display:none}
  #social .social-photo-viewer img{max-width:min(90vw,440px);max-height:75vh;object-fit:contain;border-radius:12px}
  #social .social-photo-viewer button{position:absolute;top:24px;right:20px;width:42px;height:42px;border-radius:50%;background:#ffffffdd;color:#111;font-size:24px}
  `;
  document.head.append(style);
  let keyboardWasVisible = false;
  const syncKeyboardLayout = () => {
    const active = document.activeElement;
    const inputFocused = active?.matches('input,textarea,select');
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const keyboardVisible = Boolean(inputFocused && window.screen.height - viewportHeight > 120);
    document.documentElement.classList.toggle('keyboard-open', keyboardVisible);
    if (keyboardVisible && !keyboardWasVisible) {
      requestAnimationFrame(() => {
        const submit = active?.closest('form')?.querySelector('button[type="submit"]');
        (submit || active)?.scrollIntoView({block: 'nearest', behavior: 'smooth'});
      });
    }
    keyboardWasVisible = keyboardVisible;
  };
  window.addEventListener('resize', syncKeyboardLayout);
  window.visualViewport?.addEventListener('resize', syncKeyboardLayout);
  document.addEventListener('focusin', () => setTimeout(syncKeyboardLayout, 250));
  document.addEventListener('focusout', () => setTimeout(syncKeyboardLayout, 100));
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  }
  function button(text, action, className = 'smallbtn') {
    const element = node('button', className, text);
    element.type = 'button';
    element.onclick = action;
    return element;
  }
  function errorText(error) {
    return error?.message || 'İşlem tamamlanamadı. Lütfen tekrar deneyin.';
  }
  function showMessage(parent, text, isError = false) {
    const old = parent.querySelector('.cloud-message');
    if (old) old.remove();
    const message = node('p', `cloud-message ${isError ? 'cloud-error' : 'cloud-info'}`, text);
    parent.prepend(message);
  }
  function nameOf(profile) {
    const fullName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim();
    if (fullName) return fullName;
    return profile?.display_name || (profile?.username ? `@${profile.username}` : 'FitCrew kullanıcısı');
  }
  function avatar(profile) {
    const image = node('img', 'cloud-avatar');
    image.alt = '';
    image.loading = 'lazy';
    image.alt = (nameOf(profile)[0] || 'F').toLocaleUpperCase('tr-TR');
    if (profile?.avatar_url) setPrivateImage(image, profile.avatar_url);
    image.onerror = () => { image.removeAttribute('src'); image.alt = (nameOf(profile)[0] || 'F').toLocaleUpperCase('tr-TR'); };
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-label', `${nameOf(profile)} profil fotoğrafını büyüt`);
    image.onclick = () => showAvatarPreview(profile);
    image.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); showAvatarPreview(profile); }
    };
    return image;
  }
  function showAvatarPreview(profile) {
    if (!profile?.avatar_url) return;
    let viewer = document.getElementById('socialPhotoViewer');
    if (!viewer) {
      viewer = node('div', 'social-photo-viewer');
      viewer.id = 'socialPhotoViewer';
      viewer.hidden = true;
      viewer.setAttribute('role', 'dialog');
      viewer.setAttribute('aria-modal', 'true');
      const close = button('×', () => closeAvatarPreview(viewer), 'social-photo-close');
      close.setAttribute('aria-label', 'Fotoğrafı kapat');
      const image = node('img');
      image.alt = 'Büyütülmüş profil fotoğrafı';
      viewer.append(close, image);
      viewer.addEventListener('click', event => { if (event.target === viewer) closeAvatarPreview(viewer); });
      document.getElementById('social').append(viewer);
    }
    const image = viewer.querySelector('img');
    image.removeAttribute('src');
    image.alt = `${nameOf(profile)} profil fotoğrafı`;
    viewer.hidden = false;
    window.FitRehberUi?.setPhotoViewerOpen(true);
    setPrivateImage(image, profile.avatar_url);
  }
  function closeAvatarPreview(viewer = document.getElementById('socialPhotoViewer')) {
    if (viewer) viewer.hidden = true;
    window.FitRehberUi?.setPhotoViewerOpen(false);
  }
  window.fitRehberClosePhotoViewer = () => closeAvatarPreview();
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !document.getElementById('socialPhotoViewer')?.hidden) {
      closeAvatarPreview();
    }
  });
  async function refreshNotificationBadge(forceShow = false) {
    try {
      const count = Number(await cloud.notificationCount());
      const badge = document.querySelector('#socialNotificationButton .notification-badge');
      const changed = count !== lastNotificationCount;
      lastNotificationCount = count;
      if (!badge) {
        if (count > 0 && changed) pendingNotificationBadge = true;
        if (!count) pendingNotificationBadge = false;
        return;
      }
      if (!count) {
        clearTimeout(notificationFadeTimer);
        pendingNotificationBadge = false;
        badge.hidden = true;
        badge.classList.remove('is-fading');
        return;
      }
      if (!changed && !forceShow && !pendingNotificationBadge) return;
      clearTimeout(notificationFadeTimer);
      pendingNotificationBadge = false;
      badge.textContent = count > 99 ? '99+' : String(count);
      badge.hidden = false;
      badge.classList.remove('is-fading');
      notificationFadeTimer = setTimeout(() => badge.classList.add('is-fading'), 1500);
    } catch (error) {
      if (socialContent.isConnected) showMessage(socialContent, `Bildirimler alınamadı: ${errorText(error)}`, true);
    }
  }
  function startNotificationRefresh(forceShow = false) {
    refreshNotificationBadge(forceShow);
    if (!notificationRefreshTimer) {
      notificationRefreshTimer = setInterval(refreshNotificationBadge, 30_000);
    }
  }
  async function cropAvatar(source, zoom, offsetX, offsetY, stage) {
    const side = Math.min(source.naturalWidth, source.naturalHeight) / zoom;
    const stageScale = stage.clientWidth / Math.min(source.naturalWidth, source.naturalHeight);
    const half = side / 2;
    const centerX = Math.max(half, Math.min(source.naturalWidth - half, source.naturalWidth / 2 - offsetX / (stageScale * zoom)));
    const centerY = Math.max(half, Math.min(source.naturalHeight - half, source.naturalHeight / 2 - offsetY / (stageScale * zoom)));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    canvas.getContext('2d').drawImage(source, centerX - half, centerY - half, side, side, 0, 0, 512, 512);
    return new Promise((resolve, reject) => canvas.toBlob(
      blob => blob ? resolve(blob) : reject(new Error('Profil fotoğrafı kırpılamadı')),
      'image/jpeg',
      0.88
    ));
  }
  async function setPrivateImage(image, url) {
    try { image.src = await cloud.imageUrl(url); }
    catch (error) {
      image.alt = `Fotoğraf yüklenemedi: ${errorText(error)}`;
      image.title = image.alt;
    }
  }
  async function compressImage(file) {
    if (!file || !file.type.startsWith('image/')) throw new Error('Bir fotoğraf seçin');
    if (file.size > 12_000_000) throw new Error('Fotoğraf en fazla 12 MB olabilir');
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Fotoğraf açılamadı'));
      });
      const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return await new Promise((resolve, reject) => canvas.toBlob(
        value => value ? resolve(value) : reject(new Error('Fotoğraf işlenemedi')),
        'image/jpeg',
        0.82
      ));
    } finally {
      URL.revokeObjectURL(source);
    }
  }
  function paintAuth(parent) {
    parent.replaceChildren();
    const header = node('div', 'social-auth-toolbar');
    const returnButton = button('←', () => document.querySelector('[data-view="program"]').click(), 'cloud-icon social-sports-return');
    returnButton.setAttribute('aria-label', 'Fitness alanına dön');
    returnButton.title = 'Fitness alanına dön';
    const title = node('b', 'social-auth-toolbar-title', 'FitCrew hesabı');
    header.append(returnButton, title);
    const card = node('div', 'cloud-card');
    const note = node('p', 'cloud-info', 'FitCrew ve Koçum için e-posta ile giriş yapın.');
    const form = node('form', 'cloud-form');
    const email = node('input'); email.type = 'email'; email.autocomplete = 'email'; email.placeholder = 'E-posta'; email.required = true;
    const password = node('input'); password.type = 'password'; password.autocomplete = 'current-password'; password.placeholder = 'Şifre (en az 8 karakter)'; password.minLength = 8; password.required = true;
    const firstName = node('input'); firstName.autocomplete = 'given-name'; firstName.placeholder = 'Ad (zorunlu)'; firstName.maxLength = 48; firstName.hidden = true;
    const lastName = node('input'); lastName.autocomplete = 'family-name'; lastName.placeholder = 'Soyad (isteğe bağlı)'; lastName.maxLength = 48; lastName.hidden = true;
    const submit = node('button', 'primary', 'Giriş yap'); submit.type = 'submit';
    let signingUp = false;
    const switchMode = button('Hesap oluştur', () => {
      signingUp = !signingUp;
      submit.textContent = signingUp ? 'Hesap oluştur' : 'Giriş yap';
      switchMode.textContent = signingUp ? 'Giriş yap' : 'Hesap oluştur';
      password.autocomplete = signingUp ? 'new-password' : 'current-password';
      firstName.hidden = lastName.hidden = !signingUp;
      firstName.required = signingUp;
    });
    const message = node('p', 'cloud-message cloud-info');
    form.append(email, password, firstName, lastName, submit, switchMode, message);
    form.onsubmit = async event => {
      event.preventDefault();
      submit.disabled = true;
      try {
        if (signingUp) {
          const result = await cloud.signUp(email.value.trim(), password.value, firstName.value.trim(), lastName.value.trim());
          if (result?.access_token) {
            localStorage.setItem('fitrehber_cloud_session', JSON.stringify(result));
            await renderSocial();
            await renderCoach();
          } else {
            showMessage(form, 'Hesap oluşturuldu. E-postanı doğruladıktan sonra giriş yap.', false);
          }
        } else {
          await cloud.signIn(email.value.trim(), password.value);
          await renderSocial();
          await renderCoach();
        }
      } catch (error) {
        showMessage(form, errorText(error), true);
      } finally {
        submit.disabled = false;
      }
    };
    card.append(note, form);
    parent.append(header, card);
  }
  function paintUnavailable(parent) {
    parent.replaceChildren();
    parent.append(node('p', 'cloud-info', cloud?.available
      ? 'Çevrimiçi hizmet henüz bağlanamıyor. Biraz sonra tekrar deneyin.'
      : 'Supabase bağlantı ayarı bulunamadı.'));
  }
  function postCard(post, currentUser) {
    const card = node('article', 'cloud-card social-post');
    const profile = post.profiles || {};
    const header = node('div', 'cloud-row');
    header.className = 'social-post-header';
    const identity = node('div', 'cloud-grow');
    identity.append(node('div', 'cloud-name', nameOf(profile)), node('div', 'cloud-small', new Date(post.created_at).toLocaleString('tr-TR')));
    const menu = node('details', 'cloud-menu');
    const menuSummary = node('summary', '', '⋯');
    menuSummary.setAttribute('aria-label', 'Gönderi seçenekleri');
    const menuItems = node('div', 'cloud-menu-items');
    menu.append(menuSummary, menuItems);
    header.append(avatar(profile), identity, menu);
    card.append(header);
    if (post.tag && post.tag !== 'Genel') card.append(node('span', 'social-post-label', post.tag));
    if (post.body) card.append(node('p', 'social-post-body', post.body));
    if (post.image_url) {
      const image = node('img', 'cloud-post-image');
      image.alt = 'Paylaşılan fotoğraf'; image.loading = 'lazy';
      setPrivateImage(image, post.image_url);
      card.append(image);
    }
    const actions = node('div', 'social-post-actions');
    const commentsSection = node('div');
    commentsSection.hidden = true;
    const comments = node('div');
    let loaded = false;
    const likes = post.post_likes || [];
    let liked = likes.some(like => like.user_id === currentUser.id);
    let likeCount = likes.length;
    const likeButton = button('', async () => {
      likeButton.disabled = true;
      try {
        if (liked) await cloud.unlikePost(post.id);
        else await cloud.likePost(post.id);
        likeCount += liked ? -1 : 1;
        liked = !liked;
        paintLike();
      } catch (error) { showMessage(card, errorText(error), true); }
      finally { likeButton.disabled = false; }
    }, 'cloud-icon');
    function paintLike() {
      likeButton.textContent = `${liked ? '♥' : '♡'} ${likeCount}`;
      likeButton.setAttribute('aria-label', liked ? 'Beğeniyi kaldır' : 'Beğen');
      likeButton.setAttribute('aria-pressed', String(liked));
    }
    paintLike();
    const commentButton = button('💬', async () => {
      commentsSection.hidden = !commentsSection.hidden;
      commentButton.setAttribute('aria-expanded', String(!commentsSection.hidden));
      if (!commentsSection.hidden && !loaded) await loadComments();
    }, 'cloud-icon');
    commentButton.setAttribute('aria-label', 'Yorumlar');
    commentButton.setAttribute('aria-expanded', 'false');
    if (!post.comments_enabled) {
      commentButton.disabled = true;
      commentButton.title = 'Bu gönderide yorumlar kapalı';
      commentButton.textContent = 'Yorumlar kapalı';
      commentButton.className = 'cloud-icon';
    } else {
      commentButton.textContent = 'Yorum';
    }
    actions.append(likeButton, commentButton);
    async function loadComments() {
      comments.replaceChildren(node('p', 'cloud-info', 'Yorumlar yükleniyor…'));
      try {
        const rows = await cloud.comments(post.id);
        loaded = true;
        comments.replaceChildren();
        rows.forEach(comment => {
          const item = node('div', 'cloud-comment');
          const top = node('div', 'cloud-row');
          const who = node('div', 'cloud-grow');
          who.append(node('b', '', nameOf(comment.profiles)), node('div', 'cloud-small', new Date(comment.created_at).toLocaleString('tr-TR')));
          top.append(avatar(comment.profiles), who);
          item.append(top, node('p', '', comment.body));
          if (comment.author_id === currentUser.id) {
            item.append(button('Yorumu sil', async () => {
              if (!confirm('Yorum silinsin mi?')) return;
              try { await cloud.deleteComment(comment.id); await loadComments(); }
              catch (error) { showMessage(item, errorText(error), true); }
            }, 'smallbtn danger'));
          } else {
            item.append(button('Yorumu şikâyet et', async () => {
              const reason = prompt('Şikâyet nedenini yazın (en fazla 500 karakter):');
              if (!reason?.trim()) return;
              try { await cloud.report('comment', comment.id, reason.trim().slice(0, 500)); toast('Şikâyet gönderildi'); }
              catch (error) { showMessage(item, errorText(error), true); }
            }));
          }
          comments.append(item);
        });
        if (!rows.length) comments.append(node('p', 'cloud-info', 'Henüz yorum yok.'));
      } catch (error) {
        loaded = false;
        comments.replaceChildren();
        showMessage(comments, errorText(error), true);
      }
    }
    if (post.author_id === currentUser.id) {
      menuItems.append(button(post.is_pinned ? 'Sabitlemeyi kaldır' : 'Gönderiyi sabitle', async () => {
        try {
          await cloud.updatePostOptions(post.id, {...post, is_pinned: !post.is_pinned});
          await renderSocial();
        } catch (error) { showMessage(card, errorText(error), true); }
      }));
      menuItems.append(button(post.comments_enabled ? 'Yorumları kapat' : 'Yorumları aç', async () => {
        try {
          await cloud.updatePostOptions(post.id, {...post, comments_enabled: !post.comments_enabled});
          await renderSocial();
        } catch (error) { showMessage(card, errorText(error), true); }
      }));
      const visibility = node('select');
      [
        ['public', 'Herkes'],
        ['friends', 'Arkadaşlar'],
        ['followers', 'Takipçiler']
      ].forEach(([value, label]) => visibility.add(new Option(label, value)));
      visibility.value = post.visibility || 'public';
      visibility.setAttribute('aria-label', 'Gönderi görünürlüğü');
      visibility.onchange = async () => {
        try {
          await cloud.updatePostOptions(post.id, {...post, visibility: visibility.value});
          await renderSocial();
        } catch (error) { showMessage(card, errorText(error), true); }
      };
      menuItems.append(visibility);
      menuItems.append(button('Düzenle', async () => {
        menu.open = false;
        const value = prompt('Gönderiyi düzenle:', post.body || '');
        if (value === null) return;
        if (value.trim().length > 2000 || (!value.trim() && !post.image_url)) {
          showMessage(card, 'Gönderi en fazla 2000 karakter olmalı ve metin veya fotoğraf içermeli.', true);
          return;
        }
        try { await cloud.editPost(post.id, value.trim()); await renderSocial(); }
        catch (error) { showMessage(card, errorText(error), true); }
      }));
      menuItems.append(button('Sil', async () => {
        if (!confirm('Gönderi silinsin mi?')) return;
        try { await cloud.deletePost(post.id); await renderSocial(); }
        catch (error) { showMessage(card, errorText(error), true); }
      }, 'smallbtn danger'));
    } else {
      menuItems.append(button('Arkadaşlık isteği gönder', async () => {
        menu.open = false;
        try { await cloud.requestFriend(post.author_id); toast('Arkadaşlık isteği gönderildi'); }
        catch (error) { showMessage(card, errorText(error), true); }
      }));
      menuItems.append(button('Profili şikâyet et', async () => {
        const reason = prompt('Profil şikâyetinin nedenini yazın (en fazla 500 karakter):');
        if (!reason?.trim()) return;
        try { await cloud.report('profile', post.author_id, reason.trim().slice(0, 500)); toast('Şikâyet gönderildi'); }
        catch (error) { showMessage(card, errorText(error), true); }
      }));
      menuItems.append(button('Şikâyet', async () => {
        const reason = prompt('Şikâyet nedenini yazın (en fazla 500 karakter):');
        if (!reason?.trim()) return;
        try { await cloud.report('post', post.id, reason.trim().slice(0, 500)); toast('Şikâyet gönderildi'); }
        catch (error) { showMessage(card, errorText(error), true); }
      }));
      menuItems.append(button('Engelle', async () => {
        if (!confirm(`${nameOf(profile)} engellensin mi?`)) return;
        try { await cloud.blockUser(post.author_id); await renderSocial(); }
        catch (error) { showMessage(card, errorText(error), true); }
      }));
    }
    if (post.comments_enabled) {
      const commentForm = node('form', 'cloud-form');
      const input = node('input'); input.type = 'text'; input.placeholder = 'Yorum yaz'; input.maxLength = 1000; input.required = true;
      const send = node('button', 'smallbtn', 'Gönder'); send.type = 'submit';
      commentForm.append(input, send);
      commentForm.onsubmit = async event => {
        event.preventDefault();
        send.disabled = true;
        try {
          await cloud.createComment({post_id: post.id, author_id: currentUser.id, body: input.value.trim()});
          input.value = '';
          await loadComments();
        } catch (error) { showMessage(comments, errorText(error), true); }
        finally { send.disabled = false; }
      };
      commentsSection.append(comments, commentForm);
    }
    card.append(actions, commentsSection);
    return card;
  }
  async function renderSocial() {
    const renderVersion = ++socialRenderVersion;
    socialContent.replaceChildren();
    if (!cloud?.available) { paintUnavailable(socialContent); return; }
    const user = sessionUser();
    if (!user) {
      if (notificationRefreshTimer) clearInterval(notificationRefreshTimer);
      notificationRefreshTimer = 0;
      lastNotificationCount = null;
      pendingNotificationBadge = false;
      paintAuth(socialContent);
      return;
    }
    const header = node('div', 'social-topbar');
    const top = node('div', 'cloud-row');
    if (socialView === 'messages') header.classList.add('social-messages-topbar');
    const titles = {feed: 'FitCrew', nearby: 'Çevre', friends: 'Arkadaşlar', messages: 'Mesajlar', notifications: 'Bildirimler', profile: 'Profilim', settings: 'Ayarlar'};
    const title = node('b', socialView === 'feed' ? 'social-brand cloud-grow' : 'social-page-title cloud-grow', titles[socialView] || 'FitCrew');
    const viewContent = node('main', 'social-body');
    const sportsReturn = button('←', () => document.querySelector('[data-view="program"]').click(), 'cloud-icon social-sports-return');
    sportsReturn.setAttribute('aria-label', 'Spor uygulamasına dön');
    sportsReturn.title = 'Spor uygulamasına dön';
    top.append(sportsReturn);
    top.append(title);
    if (socialView === 'feed') {
      const notificationButton = button('🔔', () => {
        socialView = 'notifications';
        renderSocial();
      }, 'cloud-icon social-notification-button');
      notificationButton.id = 'socialNotificationButton';
      notificationButton.setAttribute('aria-label', 'Bildirimleri aç');
      const notificationBadge = node('span', 'notification-badge');
      notificationBadge.hidden = true;
      notificationBadge.setAttribute('aria-hidden', 'true');
      notificationButton.append(notificationBadge);
      top.append(notificationButton);
    }
    if (socialView === 'profile') {
      const accountActions = node('div', 'social-account-actions');
      const settings = button('⚙', () => {
        socialView = 'settings';
        renderSocial();
      }, 'cloud-icon social-profile-settings');
      settings.setAttribute('aria-label', 'Uygulama ayarlarını aç');
      accountActions.append(settings);
      top.append(accountActions);
    }
    if (socialView === 'messages') {
      const newMessage = button('➤', () => {
        socialView = 'friends';
        document.querySelectorAll('[data-social-view]').forEach(item => item.classList.remove('active'));
        renderSocial();
      }, 'cloud-icon social-new-message');
      newMessage.setAttribute('aria-label', 'Kişi bul veya yeni sohbet başlat');
      newMessage.title = 'Yeni sohbet';
      top.append(newMessage);
    }
    header.append(top);
    socialContent.append(header, viewContent);
    startNotificationRefresh(socialView === 'feed' && pendingNotificationBadge);
    let profile;
    try { profile = await cloud.profile(); }
    catch (error) { showMessage(viewContent, `${errorText(error)} SQL kurulum dosyasını Supabase SQL Editor’da çalıştırın.` , true); return; }
    if (renderVersion !== socialRenderVersion) return;
    if (!profile) { showMessage(viewContent, 'Hesap profili bulunamadı. Migration kurulumunu kontrol edin.', true); return; }
    if (!profile.name_confirmed) {
      renderNameCompletion(viewContent, profile);
      return;
    }
    if (!presenceTimer) {
      const heartbeat = async () => {
        if (!sessionUser() || document.visibilityState !== 'visible' ||
            !document.getElementById('social').classList.contains('active')) return;
        try { await cloud.heartbeat(); }
        catch (error) { if (socialContent.isConnected) showMessage(socialContent, `Çevrimiçi durumu güncellenemedi: ${errorText(error)}`, true); }
      };
      heartbeat();
      presenceTimer = setInterval(heartbeat, 60_000);
    }
    if (socialView === 'notifications') {
      await renderNotifications(viewContent);
      return;
    }
    if (socialView === 'friends' || socialView === 'messages') {
      await renderConnections(viewContent, user, socialView === 'messages');
      return;
    }
    if (socialView === 'nearby') {
      await renderNearby(viewContent);
      return;
    }
    if (socialView === 'settings') {
      if (typeof window.fitRehberRenderAccountSettings === 'function') {
        await window.fitRehberRenderAccountSettings(viewContent);
      } else {
        showMessage(viewContent, 'Sosyal hesap ayarları yüklenemedi.', true);
      }
      return;
    }

    const profileCard = node('details', 'cloud-card');
    const profileSummary = node('summary', 'cloud-name', 'Profili düzenle');
    const profileForm = node('form', 'cloud-form');
    profileCard.open = false;
    const photoWrap = node('div', 'profile-photo-wrap');
    const profilePhoto = avatar(profile);
    profileForm.append(node('p', 'cloud-info', 'Profil fotoğrafın ve profil bilgilerin sosyal alanda görünür.'));
    const avatarPicker = node('input'); avatarPicker.type = 'file'; avatarPicker.accept = 'image/*'; avatarPicker.setAttribute('aria-label', 'Profil fotoğrafı seç'); avatarPicker.hidden = true;
    const editPhoto = button('✎', () => avatarPicker.click(), 'profile-photo-pencil');
    editPhoto.setAttribute('aria-label', 'Profil fotoğrafını değiştir');
    photoWrap.append(profilePhoto, editPhoto);
    const cropEditor = node('div', 'avatar-crop-editor');
    cropEditor.hidden = true;
    const cropStage = node('div', 'avatar-crop-stage');
    const cropPreview = node('img');
    cropPreview.alt = 'Profil fotoğrafı kırpma önizlemesi';
    cropStage.append(cropPreview);
    const cropLabel = node('label', '', 'Yakınlaştır');
    const cropZoom = node('input');
    cropZoom.type = 'range';
    cropZoom.min = '1';
    cropZoom.max = '3';
    cropZoom.step = '0.05';
    cropZoom.value = '1';
    cropZoom.setAttribute('aria-label', 'Profil fotoğrafını yakınlaştır');
    cropLabel.append(cropZoom);
    cropEditor.append(cropStage, cropLabel,
      node('p', 'avatar-crop-hint', 'Yüzünü ortalamak için fotoğrafı sürükle, yakınlaştırmayı ayarla.'));
    let avatarCrop = null;
    const updateCropPreview = () => {
      if (!avatarCrop) return;
      avatarCrop.zoom = Number(cropZoom.value);
      const coverScale = cropStage.clientWidth / Math.min(avatarCrop.image.naturalWidth, avatarCrop.image.naturalHeight);
      cropPreview.style.width = `${avatarCrop.image.naturalWidth * coverScale}px`;
      cropPreview.style.height = `${avatarCrop.image.naturalHeight * coverScale}px`;
      cropPreview.style.transform = `translate(-50%,-50%) translate(${avatarCrop.offsetX}px,${avatarCrop.offsetY}px) scale(${avatarCrop.zoom})`;
    };
    cropZoom.oninput = updateCropPreview;
    let cropDrag = null;
    cropStage.onpointerdown = event => {
      if (!avatarCrop) return;
      cropDrag = {pointerId: event.pointerId, x: event.clientX, y: event.clientY,
        offsetX: avatarCrop.offsetX, offsetY: avatarCrop.offsetY};
      cropStage.setPointerCapture(event.pointerId);
      event.preventDefault();
    };
    cropStage.onpointermove = event => {
      if (!cropDrag || cropDrag.pointerId !== event.pointerId || !avatarCrop) return;
      const zoom = Number(cropZoom.value);
      const coverScale = cropStage.clientWidth / Math.min(avatarCrop.image.naturalWidth, avatarCrop.image.naturalHeight) * zoom;
      const maxX = Math.max(0, (avatarCrop.image.naturalWidth * coverScale - cropStage.clientWidth) / 2);
      const maxY = Math.max(0, (avatarCrop.image.naturalHeight * coverScale - cropStage.clientHeight) / 2);
      avatarCrop.offsetX = Math.max(-maxX, Math.min(maxX, cropDrag.offsetX + event.clientX - cropDrag.x));
      avatarCrop.offsetY = Math.max(-maxY, Math.min(maxY, cropDrag.offsetY + event.clientY - cropDrag.y));
      updateCropPreview();
    };
    cropStage.onpointerup = cropStage.onpointercancel = () => { cropDrag = null; };
    avatarPicker.onchange = () => {
      const file = avatarPicker.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/') || file.size > 12_000_000) {
        avatarPicker.value = '';
        showMessage(profileForm, '12 MB’tan küçük bir fotoğraf seç.');
        return;
      }
      saveProfile.disabled = true;
      if (avatarCrop?.objectUrl) URL.revokeObjectURL(avatarCrop.objectUrl);
      avatarCrop = null;
      const objectUrl = URL.createObjectURL(file);
      const sourceImage = new Image();
      sourceImage.onload = () => {
        avatarCrop = {image: sourceImage, objectUrl, offsetX: 0, offsetY: 0, zoom: 1};
        cropPreview.src = objectUrl;
        cropZoom.value = '1';
        cropEditor.hidden = false;
        updateCropPreview();
        saveProfile.disabled = false;
      };
      sourceImage.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        avatarPicker.value = '';
        showMessage(profileForm, 'Fotoğraf açılamadı.', true);
        saveProfile.disabled = false;
      };
      sourceImage.src = objectUrl;
    };
    const profileSummaryBlock = node('div', 'profile-summary');
    profileSummaryBlock.append(photoWrap, node('p', '', profile.bio || 'Henüz profil açıklaması eklemedin.'));
    profileForm.append(profileSummaryBlock);
    const firstName = node('input'); firstName.value = profile.first_name || ''; firstName.placeholder = 'Ad (zorunlu)'; firstName.maxLength = 48; firstName.required = true;
    const lastName = node('input'); lastName.value = profile.last_name || ''; lastName.placeholder = 'Soyad (isteğe bağlı)'; lastName.maxLength = 48;
    const username = node('input'); username.value = profile.username || ''; username.placeholder = 'Kullanıcı adı'; username.maxLength = 24;
    const bio = node('textarea'); bio.value = profile.bio || ''; bio.placeholder = 'Kısa profil açıklaması (en fazla 150 karakter)'; bio.maxLength = 150;
    if (bio.value.length > 150) profileForm.append(node('p', 'cloud-info', 'Mevcut açıklaman 150 karakterden uzun; kaydetmeden önce kısalt.'));
    const saveProfile = node('button', 'smallbtn', 'Profili kaydet'); saveProfile.type = 'submit';
    profileForm.append(avatarPicker, cropEditor, firstName, lastName, username, bio, saveProfile);
    profileForm.onsubmit = async event => {
      event.preventDefault(); saveProfile.disabled = true;
      try {
        if (bio.value.length > 150) throw new Error('Profil açıklaması en fazla 150 karakter olabilir.');
        if (avatarPicker.files?.[0] && !avatarCrop) throw new Error('Profil fotoğrafının kırpma önizlemesi yükleniyor.');
        let avatarUrl = profile.avatar_url;
        if (avatarCrop) {
          const photo = await cropAvatar(avatarCrop.image, avatarCrop.zoom, avatarCrop.offsetX, avatarCrop.offsetY, cropStage);
          avatarUrl = await cloud.uploadImage(photo, user.id);
        }
        await cloud.updateProfile({
          first_name: firstName.value.trim(),
          last_name: lastName.value.trim(),
          username: username.value.trim(),
          bio: bio.value.trim(),
          avatar_url: avatarUrl
        });
        if (avatarCrop?.objectUrl) URL.revokeObjectURL(avatarCrop.objectUrl);
        avatarCrop = null;
        await renderSocial();
        toast('Profil kaydedildi');
      } catch (error) { showMessage(profileForm, errorText(error), true); }
      finally { saveProfile.disabled = false; }
    };
    profileCard.append(profileSummary, profileForm);
    const composer = node('form', 'social-composer cloud-form');
    const composerAvatar = avatar(profile);
    const prompts = [
      'Bugünkü antrenmanında seni en çok ne zorladı?',
      'Bugün kendinle ilgili neye sevindin?',
      'Sıradaki fitness hedefin ne?',
      'Antrenmanda öğrendiğin bir şeyi paylaşır mısın?',
      'Bugün enerjin nasıl?',
      'Topluluktan hangi konuda öneri istersin?'
    ];
    let promptIndex = Math.floor(Math.random() * prompts.length);
    if (promptIndex === lastPromptIndex) promptIndex = (promptIndex + 1) % prompts.length;
    lastPromptIndex = promptIndex;
    const composeText = node('input', 'social-composer-input');
    composeText.type = 'text'; composeText.placeholder = prompts[promptIndex]; composeText.maxLength = 2000;
    composeText.setAttribute('aria-label', 'Yeni paylaşım yaz');
    const photo = node('input'); photo.type = 'file'; photo.accept = 'image/*'; photo.hidden = true; photo.setAttribute('aria-label', 'Gönderiye fotoğraf ekle');
    const photoButton = button('＋', () => photo.click(), 'cloud-icon');
    photoButton.setAttribute('aria-label', 'Gönderiye fotoğraf ekle');
    const publish = node('button', 'social-composer-submit', 'Paylaş'); publish.type = 'submit';
    const options = node('div', 'social-composer-options cloud-row');
    const tag = node('select');
    [['Genel', 'Genel'], ['Antrenman', 'Antrenman'], ['Hedef', 'Hedef'], ['İlerleme', 'İlerleme']]
      .forEach(([value, label]) => tag.add(new Option(label, value)));
    tag.setAttribute('aria-label', 'Gönderi etiketi');
    const visibility = node('select');
    [
      ['public', 'Herkes'],
      ['friends', 'Arkadaşlar'],
      ['followers', 'Takipçiler']
    ].forEach(([value, label]) => visibility.add(new Option(label, value)));
    visibility.value = profile.is_private ? 'followers' : 'public';
    visibility.setAttribute('aria-label', 'Gönderi görünürlüğü');
    options.append(tag, visibility);
    composer.append(composerAvatar, composeText, photoButton, publish, photo, options);
    const photoLabel = node('span', 'cloud-small');
    photo.onchange = () => { photoLabel.textContent = photo.files?.[0]?.name || ''; };
    composer.append(photoLabel);
    composer.onsubmit = async event => {
      event.preventDefault();
      if (!composeText.value.trim() && !photo.files?.[0]) { showMessage(composer, 'Metin veya fotoğraf ekleyin.', true); return; }
      publish.disabled = true;
      try {
        let imageUrl = null;
        if (photo.files?.[0]) imageUrl = await cloud.uploadImage(await compressImage(photo.files[0]), user.id);
        await cloud.createPost({
          author_id: user.id,
          body: composeText.value.trim(),
          image_url: imageUrl,
          tag: tag.value,
          visibility: visibility.value,
          comments_enabled: true
        });
        await renderSocial();
        toast('Paylaşım yayınlandı');
      } catch (error) { showMessage(composer, errorText(error), true); }
      finally { publish.disabled = false; }
    };
    const feed = node('div');
    feed.append(node('p', 'cloud-info', 'Paylaşımlar yükleniyor…'));
    if (socialView === 'profile') {
      const overview = node('section', 'profile-overview');
      const identity = node('div', '');
      identity.append(node('b', 'cloud-name', nameOf(profile)),
        node('div', 'cloud-small', `@${profile.username}`),
        node('p', 'cloud-info', profile.bio || 'Profil açıklaması eklenmedi.'));
      overview.append(avatar(profile), identity);
      const stats = node('div', 'profile-stats');
      const profileSections = node('div', 'profile-section-tabs');
      const sectionContent = node('div');
      const counts = {posts: '—', friends: '—', followers: '—', following: '—'};
      const sectionNames = {posts: 'Gönderiler', friends: 'Arkadaşlar', followers: 'Takipçiler', following: 'Takip edilenler'};
      const statButtons = {};
      let selectedSection = 'posts';
      const renderProfileSection = section => {
        selectedSection = section;
        Object.entries(statButtons).forEach(([key, control]) => control.classList.toggle('active', key === section));
        Object.entries(sectionButtons).forEach(([key, control]) => control.classList.toggle('active', key === section));
        sectionContent.replaceChildren();
        if (section === 'posts') {
          if (!profilePosts.length) sectionContent.append(node('p', 'cloud-info', 'Henüz paylaşım yok.'));
          profilePosts.forEach(post => sectionContent.append(postCard(post, user)));
        } else if (section === 'friends') {
          const friends = profileFriendships.filter(item => item.status === 'accepted');
          if (!friends.length) sectionContent.append(node('p', 'cloud-info', 'Henüz arkadaş yok.'));
          friends.forEach(item => {
            const person = item.requester_id === user.id ? item.recipient : item.requester;
            const row = node('div', 'cloud-row cloud-comment');
            row.append(avatar(person), node('span', 'cloud-grow', `${nameOf(person)} · @${person?.username || ''}`));
            sectionContent.append(row);
          });
        } else {
          const following = section === 'following';
          const people = profileFollows.filter(item => (following ? item.follower_id === user.id : item.followed_id === user.id)
            && item.status === 'accepted');
          if (!people.length) sectionContent.append(node('p', 'cloud-info', following ? 'Henüz takip ettiğin kimse yok.' : 'Henüz takipçin yok.'));
          people.forEach(person => {
            const row = node('div', 'cloud-row cloud-comment');
            row.append(node('span', 'cloud-grow', `${nameOf(person)} · @${person.username || ''}`));
            sectionContent.append(row);
          });
        }
      };
      let profileFriendships = [];
      let profileFollows = [];
      let profilePosts = [];
      const sectionButtons = {};
      Object.keys(sectionNames).forEach(section => {
        const stat = button('', () => renderProfileSection(section), 'profile-stat');
        stat.append(node('strong', '', counts[section]), node('span', '', sectionNames[section]));
        statButtons[section] = stat;
        stats.append(stat);
        const tab = button(sectionNames[section], () => renderProfileSection(section));
        sectionButtons[section] = tab;
        profileSections.append(tab);
      });
      viewContent.append(overview, stats, profileSections, profileCard, sectionContent);
      try {
        [profileFriendships, profileFollows, profilePosts] = await Promise.all([
          cloud.friendships(), cloud.follows(), cloud.posts([user.id])
        ]);
        if (renderVersion !== socialRenderVersion) return;
        counts.posts = profilePosts.length === 50 ? '50+' : String(profilePosts.length);
        counts.friends = String(profileFriendships.filter(item => item.status === 'accepted').length);
        counts.followers = String(profileFollows.filter(item => item.followed_id === user.id && item.status === 'accepted').length);
        counts.following = String(profileFollows.filter(item => item.follower_id === user.id && item.status === 'accepted').length);
        Object.entries(statButtons).forEach(([key, control]) => { control.querySelector('strong').textContent = counts[key]; });
        renderProfileSection(selectedSection);
      } catch (error) { showMessage(sectionContent, errorText(error), true); }
      return;
    }
    const feedTabs = node('div', 'social-feed-tabs');
    const newTab = button('Yeni', () => { feedFilter = 'new'; renderSocial(); });
    const friendsTab = button('Arkadaşlarım', () => { feedFilter = 'friends'; renderSocial(); });
    newTab.classList.toggle('active', feedFilter === 'new');
    friendsTab.classList.toggle('active', feedFilter === 'friends');
    feedTabs.append(newTab, friendsTab);
    const mainSearch = node('input', 'social-main-search');
    mainSearch.type = 'search';
    mainSearch.placeholder = 'Paylaşım, kişi veya konu ara';
    mainSearch.setAttribute('aria-label', 'Ana menüde ara');
    mainSearch.value = feedSearchQuery;
    mainSearch.oninput = () => {
      feedSearchQuery = mainSearch.value;
      const query = feedSearchQuery.trim().toLocaleLowerCase('tr-TR');
      Array.from(feed.children).forEach(child => {
        if (child.classList?.contains('cloud-info')) return;
        const haystack = (child.textContent || '').toLocaleLowerCase('tr-TR');
        child.hidden = !!query && !haystack.includes(query);
      });
    };
    viewContent.append(mainSearch, composer, feedTabs, feed);
    try {
      let authors = null;
      if (feedFilter === 'friends') {
        const friendships = await cloud.friendships();
        authors = [user.id, ...friendships.filter(item => item.status === 'accepted')
          .map(item => item.requester_id === user.id ? item.recipient_id : item.requester_id)];
        authors = [...new Set(authors)];
      }
      const posts = await cloud.posts(authors);
      feed.replaceChildren();
      posts.forEach(post => feed.append(postCard(post, user)));
      if (!posts.length) feed.append(node('p', 'cloud-info', feedFilter === 'friends'
        ? 'Arkadaşlarının henüz paylaşımı yok.'
        : 'Henüz paylaşım yok. İlk paylaşımı sen yap.'));
      mainSearch.dispatchEvent(new Event('input'));
    } catch (error) { showMessage(feed, errorText(error), true); }
  }

  async function renderConnections(parent, user, messagesOnly) {
    const section = node('section', 'cloud-card');
    section.append(node('b', '', messagesOnly ? 'Mesajlar' : 'Arkadaşlar'));
    parent.append(section);
    if (!messagesOnly) {
      const search = node('form', 'cloud-form');
      const input = node('input'); input.placeholder = 'Kullanıcı adı ara'; input.required = true; input.maxLength = 24;
      const submit = node('button', 'smallbtn', 'Ara'); submit.type = 'submit';
      const results = node('div');
      search.append(input, submit, results);
      search.onsubmit = async event => {
        event.preventDefault();
        const query = input.value.trim();
        if (!/^[a-zA-Z0-9_]{2,24}$/.test(query)) { showMessage(search, 'En az 2 harf, rakam veya alt çizgi gir.', true); return; }
        submit.disabled = true;
        try {
          const [profiles, currentFriends, messageRequests] = await Promise.all([
            cloud.searchProfiles(query), cloud.friendships(), cloud.messageRequests()
          ]);
          results.replaceChildren();
          profiles.filter(profile => profile.id !== user.id).forEach(profile => {
            const row = node('div', 'cloud-row cloud-comment');
            const actions = node('div', 'cloud-actions');
            const friendship = currentFriends.find(item => item.status === 'accepted' &&
              (item.requester_id === profile.id || item.recipient_id === profile.id));
            const acceptedMessage = messageRequests.some(item => item.status === 'accepted' &&
              ((item.sender_id === user.id && item.recipient_id === profile.id)
                || (item.sender_id === profile.id && item.recipient_id === user.id)));
            const pendingMessage = messageRequests.some(item => item.status === 'pending' &&
              ((item.sender_id === user.id && item.recipient_id === profile.id)
                || (item.sender_id === profile.id && item.recipient_id === user.id)));
            row.append(avatar(profile), node('span', 'cloud-grow', `${nameOf(profile)} · @${profile.username}${profile.is_private ? ' 🔒' : ''}`));
            actions.append(button('Takip et', async () => {
                try {
                  const status = await cloud.followUser(profile.id);
                  toast(status === 'pending' ? 'Takip isteği gönderildi' : 'Takip ediliyor');
                } catch (error) { showMessage(row, errorText(error), true); }
              }), button('İstek gönder', async () => {
                try { await cloud.requestFriend(profile.id); toast('Arkadaşlık isteği gönderildi'); }
                catch (error) { showMessage(row, errorText(error), true); }
              }));
            if (friendship || acceptedMessage) {
              actions.append(button('Mesaj', () => renderConversation(section, user, profile.id, profile)));
            } else if (pendingMessage) {
              const sent = messageRequests.some(item => item.status === 'pending' &&
                item.sender_id === user.id && item.recipient_id === profile.id);
              const pending = button(sent ? 'İstek gönderildi' : 'İstek bekliyor');
              pending.disabled = true;
              actions.append(pending);
            } else {
              actions.append(button('Mesaj isteği', async () => {
                const body = window.prompt(`${nameOf(profile)} kişisine göndermek istediğin ilk mesaj`);
                if (body === null) return;
                if (!body.trim() || body.trim().length > 2000) {
                  showMessage(row, 'Mesaj 1–2000 karakter arasında olmalı.', true);
                  return;
                }
                try {
                  await cloud.requestMessage(profile.id, body.trim());
                  toast('Mesaj isteği gönderildi');
                } catch (error) { showMessage(row, errorText(error), true); }
              }));
            }
            row.append(actions);
            results.append(row);
          });
          if (!results.childNodes.length) results.append(node('p', 'cloud-info', 'Kullanıcı bulunamadı.'));
        } catch (error) { showMessage(results, errorText(error), true); }
        finally { submit.disabled = false; }
      };
      section.append(search);
      const follows = node('details', 'cloud-comment');
      follows.append(node('summary', 'cloud-name', 'Takipler ve takip istekleri'));
      const followList = node('div');
      follows.append(followList);
      follows.addEventListener('toggle', async () => {
        if (!follows.open) return;
        try {
          const rows = await cloud.follows();
          followList.replaceChildren();
          if (!rows.length) followList.append(node('p', 'cloud-info', 'Henüz takip veya istek yok.'));
          rows.forEach(item => {
            const incoming = item.followed_id === user.id;
            const row = node('div', 'cloud-row cloud-comment');
            const description = incoming ? (item.status === 'pending' ? 'takip isteği' : 'seni takip ediyor')
              : (item.status === 'pending' ? 'onay bekleniyor' : 'takip ediliyor');
            row.append(node('span', 'cloud-grow', `${nameOf(item)} · ${description}`));
            if (incoming && item.status === 'pending') row.append(button('Onayla', async () => {
              try { await cloud.approveFollow(item.follower_id); row.remove(); }
              catch (error) { showMessage(row, errorText(error), true); }
            }));
            row.append(button('Kaldır', async () => {
              try { await cloud.removeFollow(item.follower_id, item.followed_id); row.remove(); }
              catch (error) { showMessage(row, errorText(error), true); }
            }));
            followList.append(row);
          });
        } catch (error) { showMessage(followList, errorText(error), true); }
      });
      section.append(follows);
    }
    const list = node('div');
    const requestPanel = node('div');
    let messageSearch = null;
    let searchVersion = 0;
    if (messagesOnly) {
      messageSearch = node('input');
      messageSearch.className = 'social-chat-search';
      messageSearch.type = 'search';
      messageSearch.placeholder = cloud.hasHiddenChatCode()
        ? 'Sohbetlerde ara veya gizli sohbet kodunu gir'
        : 'Sohbetlerde ara';
      messageSearch.setAttribute('aria-label', 'Sohbetlerde ara veya gizli sohbet kodunu gir');
      section.append(messageSearch);
      section.append(node('p', 'cloud-info', cloud.hasHiddenChatCode()
        ? 'Gizli sohbetleri açmak için belirlediğin kodu yaz.'
        : 'Sohbet gizlemek için Ayarlar’da gizli sohbet kodu oluştur.'));
      section.append(requestPanel);
    }
    section.append(list);
    try {
      const [friendships, presence, messageRequests] = await Promise.all([
        cloud.friendships(), cloud.presence(), cloud.messageRequests()
      ]);
      const acceptedFriends = friendships.filter(item => item.status === 'accepted');
      const acceptedRequestContacts = messageRequests.filter(item => item.status === 'accepted').map(item => ({
        id: item.id,
        requester_id: item.sender_id,
        recipient_id: item.recipient_id,
        requester: item.sender,
        recipient: item.recipient,
        status: 'accepted'
      }));
      const friendIds = new Set(acceptedFriends.map(item =>
        [item.requester_id, item.recipient_id].sort().join(':')));
      const messageContacts = acceptedRequestContacts.filter(item =>
        !friendIds.has([item.requester_id, item.recipient_id].sort().join(':')));
      const visible = messagesOnly ? [...acceptedFriends, ...messageContacts] : friendships;
      const pendingRequests = messageRequests.filter(item => item.status === 'pending' && item.recipient_id === user.id);
      if (messagesOnly && pendingRequests.length) {
        requestPanel.append(node('b', 'cloud-info', `Mesaj istekleri · ${pendingRequests.length}`));
        pendingRequests.forEach(item => {
          const row = node('div', 'cloud-comment');
          const heading = node('div', 'cloud-row');
          heading.append(avatar(item.sender), node('span', 'cloud-grow', nameOf(item.sender)));
          row.append(heading, node('p', 'cloud-info', item.body));
          const actions = node('div', 'cloud-actions');
          actions.append(button('Kabul et', async () => {
              try {
                await cloud.respondMessageRequest(item.id, true);
                const notices = await cloud.notifications();
                await Promise.all(notices.filter(value => value.kind === 'message_request' && value.actor_id === item.sender_id)
                  .map(value => cloud.deleteNotification(value.id)));
                await openAcceptedMessage(user, item.sender_id, item.sender);
              } catch (error) { showMessage(row, errorText(error), true); }
            }), button('Sil', async () => {
              try {
                await cloud.respondMessageRequest(item.id, false);
                const notices = await cloud.notifications();
                await Promise.all(notices.filter(value => value.kind === 'message_request' && value.actor_id === item.sender_id)
                  .map(value => cloud.deleteNotification(value.id)));
                await renderSocial();
              } catch (error) { showMessage(row, errorText(error), true); }
            }));
          row.append(actions);
          requestPanel.append(row);
        });
      }
      const renderFriend = (item, isHidden = false) => {
        const incoming = item.recipient_id === user.id;
        const profile = incoming ? item.requester : item.recipient;
        const otherId = incoming ? item.requester_id : item.recipient_id;
        const chatHidden = isHidden || cloud.isChatHidden(otherId);
        const row = node('div', 'cloud-comment');
        const heading = node('div', 'cloud-row');
        heading.append(avatar(profile), node('span', 'cloud-grow', nameOf(profile)));
        const status = presence.find(entry => entry.user_id === otherId);
        if (item.status === 'accepted' && status && Date.now() - new Date(status.last_seen).getTime() < 5 * 60_000) {
          heading.append(node('span', 'cloud-small', 'Çevrimiçi'));
        }
        row.append(heading);
        const actions = node('div', 'cloud-actions');
        if (item.status === 'pending') {
          actions.append(node('span', 'cloud-info', incoming ? 'Arkadaşlık isteği' : 'İstek gönderildi'));
          if (incoming) actions.append(button('Kabul et', async () => {
            try { await cloud.acceptFriend(item.id); await renderSocial(); }
            catch (error) { showMessage(row, errorText(error), true); }
          }));
        } else if (chatHidden && !messagesOnly) {
          actions.append(button('Gizli sohbet', () => toast('Erişim için Mesajlar sekmesinde gizli sohbet kodunu gir.')));
        } else {
          actions.append(button('Mesaj', () => renderConversation(parent, user, otherId, profile)));
        }
        if (messagesOnly && cloud.hasHiddenChatCode()) {
          actions.append(button(isHidden ? 'Gizliliği kaldır' : 'Gizle', async () => {
            try {
              if (isHidden) await cloud.unhideChat(otherId);
              else await cloud.hideChat(otherId);
              renderMessageRows(messageSearch.value);
              toast(isHidden ? 'Sohbet ana listeye alındı' : 'Sohbet gizlendi');
            } catch (error) { showMessage(row, errorText(error), true); }
          }));
        }
        if (!messagesOnly) actions.append(button(item.status === 'pending' ? 'İsteği kaldır' : 'Arkadaşlıktan çıkar', async () => {
          if (!confirm(item.status === 'pending' ? 'İstek kaldırılsın mı?' : 'Arkadaşlıktan çıkarılsın mı?')) return;
          try { await cloud.removeFriend(item.id); await renderSocial(); }
          catch (error) { showMessage(row, errorText(error), true); }
        }));
        row.append(actions);
        list.append(row);
      };
      const matchesSearch = (item, query) => {
        if (!query) return true;
        const profile = item.requester_id === user.id ? item.recipient : item.requester;
        return `${nameOf(profile)} ${profile?.username || ''}`.toLocaleLowerCase('tr-TR')
          .includes(query.toLocaleLowerCase('tr-TR'));
      };
      function renderMessageRows(rawQuery = '') {
        const query = rawQuery.trim();
        list.replaceChildren();
        const hiddenIds = new Set(cloud.hiddenChats());
        const standard = visible.filter(item => !hiddenIds.has(item.requester_id === user.id ? item.recipient_id : item.requester_id));
        const standardMatches = standard.filter(item => matchesSearch(item, query));
        standardMatches.forEach(item => renderFriend(item));
        if (hiddenChatsUnlocked) {
          const hidden = visible.filter(item => hiddenIds.has(item.requester_id === user.id ? item.recipient_id : item.requester_id))
            .filter(item => matchesSearch(item, query));
          if (hidden.length) {
            list.append(node('b', 'cloud-info', 'Gizli sohbetler'));
            hidden.forEach(item => renderFriend(item, true));
          }
        }
        if (!list.childNodes.length) {
          const note = query ? 'Bu aramayla eşleşen sohbet yok.'
            : !visible.length ? (pendingRequests.length ? 'Mesaj isteğini yanıtlayabilir veya arkadaş ekleyebilirsin.' : 'Mesajlaşmak için önce arkadaş ekle.')
              : !hiddenChatsUnlocked && hiddenIds.size ? 'Gizli sohbetleri görmek için kodu gir.'
                : 'Henüz sohbet yok.';
          list.append(node('p', 'cloud-info', note));
        }
      }
      if (messagesOnly) {
        messageSearch.oninput = async () => {
          const query = messageSearch.value.trim();
          const version = ++searchVersion;
          if ([...query].length >= 3 && cloud.hasHiddenChatCode()) {
            try {
              if (await cloud.verifyHiddenChatCode(query)) {
                if (version !== searchVersion) return;
                hiddenChatsUnlocked = true;
                messageSearch.value = '';
                renderMessageRows();
                toast('Gizli sohbetler açıldı');
                return;
              }
            } catch (error) { showMessage(section, errorText(error), true); return; }
          }
          if (version === searchVersion) renderMessageRows(query);
        };
        renderMessageRows();
      } else {
        if (!visible.length) list.append(node('p', 'cloud-info', 'Henüz arkadaş veya istek yok.'));
        visible.forEach(item => renderFriend(item));
      }
    } catch (error) { showMessage(list, errorText(error), true); }
  }

  async function renderNearby(parent) {
    const card = node('section', 'cloud-card');
    card.append(node('p', 'cloud-info', 'Yakınlardaki kişiler yalnızca yaklaşık mesafeni görür; tam konumun paylaşılmaz.'));
    const toggle = node('input'); toggle.type = 'checkbox'; toggle.disabled = true;
    const label = node('label', 'cloud-inline');
    label.append(toggle, node('span', '', 'Yakınlarda görün'));
    const results = node('div', 'nearby-grid');
    const refresh = button('Yakındakileri göster', loadNearby);
    refresh.disabled = true;
    card.append(label, refresh, results);
    parent.append(card);
    async function loadNearby() {
      refresh.disabled = true;
      try {
        const location = await requestApproximateLocation();
        await cloud.updateNearbyLocation(location.latitude, location.longitude);
        const people = await cloud.nearbyPeople();
        results.replaceChildren();
        if (!people.length) results.append(node('p', 'cloud-info', 'Yakınında paylaşımını açmış kullanıcı bulunamadı.'));
        people.forEach(person => {
          const item = node('div', 'nearby-person');
          item.append(avatar(person), node('span', 'nearby-person-name', nameOf(person)),
            node('span', 'nearby-person-distance', `${Number(person.distance_km).toLocaleString('tr-TR', {maximumFractionDigits: 1})} km`));
          results.append(item);
        });
      } catch (error) { showMessage(card, errorText(error), true); }
      finally { refresh.disabled = !toggle.checked; }
    }
    try {
      toggle.checked = await cloud.nearbyStatus();
      toggle.disabled = false;
      refresh.disabled = !toggle.checked;
      if (toggle.checked) {
        startNearbyRefresh();
        await loadNearby();
      }
    } catch (error) { showMessage(card, errorText(error), true); }
    toggle.onchange = async () => {
      toggle.disabled = true;
      try {
        if (toggle.checked) {
          const location = await requestApproximateLocation();
          await cloud.updateNearbyLocation(location.latitude, location.longitude);
          startNearbyRefresh(false);
          refresh.disabled = false;
          await loadNearby();
          toast('Yakındakiler paylaşımı açıldı');
        } else {
          stopNearbyRefresh();
          await cloud.clearNearbyLocation();
          results.replaceChildren();
          refresh.disabled = true;
          toast('Yakındakiler paylaşımı kapatıldı');
        }
      } catch (error) {
        toggle.checked = !toggle.checked;
        if (toggle.checked) startNearbyRefresh(false);
        showMessage(card, errorText(error), true);
      } finally { toggle.disabled = false; }
    };
  }

  async function renderNotifications(parent) {
    const section = node('section', 'cloud-card');
    section.append(node('b', '', 'Bildirimler'));
    parent.append(section);
    try {
      const user = sessionUser();
      const [values, friendships, follows, requests] = await Promise.all([
        cloud.notifications(), cloud.friendships(), cloud.follows(), cloud.messageRequests()
      ]);
      const visible = values.filter(item => item.kind !== 'message' ||
        (!cloud.isChatMuted(item.actor_id) && !cloud.isChatHidden(item.actor_id)));
      if (!visible.length) section.append(node('p', 'cloud-info', 'Henüz bildirim yok.'));
      const requestItems = visible.filter(item => ['friend_request', 'follow_request', 'message_request'].includes(item.kind));
      const activityItems = visible.filter(item => !requestItems.includes(item));
      if (requestItems.length) section.append(node('b', 'cloud-info', 'İstekler'));
      const renderItem = item => {
        const row = node('div', 'cloud-row cloud-comment');
        const label = item.kind === 'post' ? 'yeni bir gönderi paylaştı' :
          item.kind === 'message' ? 'sana mesaj gönderdi' :
          item.kind === 'mention' ? 'bir paylaşımında senden bahsetti' :
          item.kind === 'message_request' ? 'sana mesaj isteği gönderdi' :
          item.kind === 'follow_request' ? 'takip isteği gönderdi' : 'arkadaşlık isteği gönderdi';
        const text = node('span', 'cloud-grow', `${nameOf(item.profiles)} ${label}`);
        row.append(avatar(item.profiles), text);
        const request = item.kind === 'message_request'
          ? requests.find(value => value.status === 'pending' && value.sender_id === item.actor_id && value.recipient_id === user.id)
          : null;
        const followRequest = item.kind === 'follow_request'
          ? follows.find(value => value.status === 'pending' && value.follower_id === item.actor_id && value.followed_id === user.id)
          : null;
        const friendRequest = item.kind === 'friend_request'
          ? friendships.find(value => value.status === 'pending' && value.requester_id === item.actor_id && value.recipient_id === user.id)
          : null;
        if (request) row.append(node('p', 'cloud-info', request.body));
        if (followRequest) {
          row.append(button('Onayla', async () => {
            try {
              await cloud.approveFollow(item.actor_id);
              await cloud.deleteNotification(item.id);
              await renderSocial();
              toast('Takip isteği onaylandı');
            } catch (error) { showMessage(row, errorText(error), true); }
          }));
        } else if (friendRequest) {
          row.append(button('Kabul et', async () => {
            try {
              await cloud.acceptFriend(friendRequest.id);
              await cloud.deleteNotification(item.id);
              await renderSocial();
              toast('Arkadaşlık isteği kabul edildi');
            } catch (error) { showMessage(row, errorText(error), true); }
          }));
        } else if (request) {
          row.append(button('Kabul et', async () => {
            try {
              await cloud.respondMessageRequest(request.id, true);
              await cloud.deleteNotification(item.id);
              await openAcceptedMessage(user, request.sender_id, request.sender);
              toast('Mesaj isteği kabul edildi');
            } catch (error) { showMessage(row, errorText(error), true); }
          }), button('Sil', async () => {
            try {
              await cloud.respondMessageRequest(request.id, false);
              await cloud.deleteNotification(item.id);
              await renderSocial();
            } catch (error) { showMessage(row, errorText(error), true); }
          }));
        }
        row.append(button('Sil', async () => {
          try {
            if (request) await cloud.respondMessageRequest(request.id, false);
            else if (followRequest) await cloud.removeFollow(followRequest.follower_id, followRequest.followed_id);
            else if (friendRequest) await cloud.removeFriend(friendRequest.id);
            await cloud.deleteNotification(item.id);
            row.remove();
            refreshNotificationBadge();
          }
          catch (error) { showMessage(row, errorText(error), true); }
        }));
        section.append(row);
      };
      requestItems.forEach(renderItem);
      if (activityItems.length) section.append(node('b', 'cloud-info', 'Diğer bildirimler'));
      activityItems.forEach(renderItem);
    } catch (error) { showMessage(section, errorText(error), true); }
  }

  async function openAcceptedMessage(user, otherId, profile) {
    socialView = 'messages';
    document.querySelectorAll('[data-social-view]').forEach(button =>
      button.classList.toggle('active', button.dataset.socialView === 'messages'));
    await renderSocial();
    const body = socialContent.querySelector('.social-body');
    if (body) await renderConversation(body, user, otherId, profile);
  }

  async function renderConversation(parent, user, otherId, profile) {
    const card = node('section', 'cloud-card');
    const header = node('div', 'cloud-row');
    header.append(node('b', 'cloud-grow', nameOf(profile)));
    const options = node('details', 'cloud-menu');
    const optionsButton = node('summary', '', '⋯');
    optionsButton.setAttribute('aria-label', 'Sohbet seçenekleri');
    const menuItems = node('div', 'cloud-menu-items');
    const closeMenu = () => { options.open = false; };
    const muted = cloud.isChatMuted(otherId);
    menuItems.append(button(muted ? 'Sesi aç' : 'Sessize al', async () => {
      try {
        if (muted) await cloud.unmuteChat(otherId);
        else await cloud.muteChat(otherId);
        closeMenu();
        toast(muted ? 'Sohbet bildirimlerinin sesi açıldı' : 'Bu cihazdaki sohbet bildirimleri sessize alındı');
      } catch (error) { showMessage(card, errorText(error), true); }
    }));
    const hidden = cloud.isChatHidden(otherId);
    if (hidden) {
      menuItems.append(button('Sohbeti ana listeye çıkar', async () => {
        try {
          await cloud.unhideChat(otherId);
          hiddenChatsUnlocked = false;
          closeMenu();
          await renderSocial();
          toast('Sohbet ana listeye alındı');
        } catch (error) { showMessage(card, errorText(error), true); }
      }));
    } else if (cloud.hasHiddenChatCode()) {
      menuItems.append(button('Sohbeti gizle', async () => {
        try {
          await cloud.hideChat(otherId);
          hiddenChatsUnlocked = false;
          socialView = 'messages';
          await renderSocial();
          toast('Sohbet gizlendi');
        } catch (error) { showMessage(card, errorText(error), true); }
      }));
    } else {
      menuItems.append(button('Gizli sohbet kodunu ayarla', () => {
        closeMenu();
        document.getElementById('settingsButton').click();
      }));
    }
    menuItems.append(button('Kişiyi engelle', async () => {
      if (!confirm(`${nameOf(profile)} engellensin mi?`)) return;
      try {
        await cloud.blockUser(otherId);
        hiddenChatsUnlocked = false;
        await renderSocial();
      } catch (error) { showMessage(card, errorText(error), true); }
    }));
    menuItems.append(button('Kişiyi bildir', async () => {
      const reason = prompt(`${nameOf(profile)} için bildirim nedeni:`, '');
      if (reason == null || !reason.trim()) return;
      if (reason.trim().length > 500) { showMessage(card, 'Bildirim nedeni en fazla 500 karakter olabilir.', true); return; }
      try {
        await cloud.report('profile', otherId, reason.trim());
        closeMenu();
        toast('Bildirimin alındı');
      } catch (error) { showMessage(card, errorText(error), true); }
    }));
    options.append(optionsButton, menuItems);
    header.append(options);
    const messages = node('div');
    const refresh = button('Mesajları yenile', load);
    const form = node('form', 'cloud-form social-message-form');
    const input = node('textarea'); input.placeholder = 'Mesaj yaz'; input.maxLength = 2000; input.required = true;
    input.setAttribute('enterkeyhint', 'send');
    const send = node('button', 'smallbtn', 'Gönder'); send.type = 'submit';
    form.append(input, send);
    form.onsubmit = async event => {
      event.preventDefault();
      if (!input.value.trim()) { showMessage(form, 'Bir mesaj yaz.', true); return; }
      send.disabled = true;
      try { await cloud.sendMessage(otherId, input.value.trim()); input.value = ''; await load(); }
      catch (error) { showMessage(form, errorText(error), true); }
      finally { send.disabled = false; }
    };
    async function load() {
      refresh.disabled = true;
      try {
        const [rows, requests] = await Promise.all([cloud.messages(otherId), cloud.messageRequests()]);
        const requestMessage = requests.find(item => item.status === 'accepted' &&
          ((item.sender_id === user.id && item.recipient_id === otherId)
            || (item.sender_id === otherId && item.recipient_id === user.id)));
        const conversationRows = rows.slice();
        if (requestMessage) conversationRows.push({
          id: requestMessage.id,
          sender_id: requestMessage.sender_id,
          body: requestMessage.body,
          created_at: requestMessage.created_at,
          is_request: true
        });
        conversationRows.sort((left, right) => new Date(left.created_at) - new Date(right.created_at));
        messages.replaceChildren();
        conversationRows.forEach(message => {
          const row = node('div', 'cloud-comment');
          row.append(node('b', '', message.is_request ? 'İlk mesaj isteği' : message.sender_id === user.id ? 'Sen' : nameOf(profile)),
            node('div', 'cloud-small', new Date(message.created_at).toLocaleString('tr-TR')),
            node('p', '', message.body));
          if (message.sender_id === user.id && !message.is_request) row.append(button('Sil', async () => {
            if (!confirm('Mesaj herkes için silinsin mi?')) return;
            try { await cloud.deleteMessage(message.id); await load(); }
            catch (error) { showMessage(row, errorText(error), true); }
          }, 'smallbtn danger'));
          messages.append(row);
        });
        if (!conversationRows.length) messages.append(node('p', 'cloud-info', 'Henüz mesaj yok.'));
      } catch (error) { showMessage(messages, errorText(error), true); }
      finally { refresh.disabled = false; }
    }
    card.append(header, refresh, messages, form);
    parent.replaceChildren(card);
    card.prepend(button('‹ Geri', renderSocial));
    await load();
  }

  function renderNameCompletion(parent, profile) {
    const card = node('div', 'cloud-card');
    card.append(node('b', '', 'Profilini tamamla'));
    card.append(node('p', 'cloud-info', 'Sosyal Alan ve Koçum’u kullanmak için adını ekle. Soyad isteğe bağlıdır.'));
    const form = node('form', 'cloud-form');
    const firstName = node('input'); firstName.value = profile.first_name || ''; firstName.placeholder = 'Ad (zorunlu)'; firstName.maxLength = 48; firstName.required = true;
    const lastName = node('input'); lastName.value = profile.last_name || ''; lastName.placeholder = 'Soyad (isteğe bağlı)'; lastName.maxLength = 48;
    const saveName = node('button', 'primary', 'Kaydet'); saveName.type = 'submit';
    form.append(firstName, lastName, saveName);
    form.onsubmit = async event => {
      event.preventDefault(); saveName.disabled = true;
      try {
        await cloud.updateProfile({
          first_name: firstName.value.trim(),
          last_name: lastName.value.trim(),
          username: profile.username,
          bio: profile.bio || '',
          avatar_url: profile.avatar_url
        });
        await renderSocial();
        await renderCoach();
      } catch (error) { showMessage(form, errorText(error), true); }
      finally { saveName.disabled = false; }
    };
    card.append(form);
    parent.append(card);
  }

  let nearbyRefreshTimer = 0;
  let nearbyRefreshInFlight = false;
  let locationRequestId = 0;
  const pendingLocationRequests = new Map();
  window.fitRehberLocationResponse = (id, result) => {
    const pending = pendingLocationRequests.get(id);
    if (!pending) return;
    pendingLocationRequests.delete(id);
    clearTimeout(pending.timeout);
    if (result?.error) pending.reject(new Error(result.error));
    else pending.resolve(result);
  };
  function requestApproximateLocation() {
    if (!window.FitRehberLocation?.requestApproximateLocation) {
      return Promise.reject(new Error('Bu cihazda konum hizmeti kullanılamıyor.'));
    }
    const id = ++locationRequestId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pendingLocationRequests.delete(id);
        window.FitRehberLocation.cancelApproximateLocation?.(id);
        reject(new Error('Konum alınamadı. Konum iznini ve cihaz ayarlarını kontrol edin.'));
      }, 45_000);
      pendingLocationRequests.set(id, {resolve, reject, timeout});
      window.FitRehberLocation.requestApproximateLocation(id);
    });
  }
  function stopNearbyRefresh() {
    if (nearbyRefreshTimer) clearInterval(nearbyRefreshTimer);
    nearbyRefreshTimer = 0;
  }
  function startNearbyRefresh(updateNow = true) {
    stopNearbyRefresh();
    const refresh = async () => {
      if (nearbyRefreshInFlight || document.visibilityState !== 'visible' || !navigator.onLine) return;
      nearbyRefreshInFlight = true;
      try {
        const location = await requestApproximateLocation();
        await cloud.updateNearbyLocation(location.latitude, location.longitude);
      } catch (error) {
        toast(`Yakındakiler konumu güncellenemedi: ${errorText(error)}`);
      } finally { nearbyRefreshInFlight = false; }
    };
    if (updateNow) refresh();
    nearbyRefreshTimer = setInterval(refresh, 15 * 60 * 1000);
  }

  function shareToggle(parent, label, checked, onChange) {
    const row = node('label', 'cloud-inline');
    const input = node('input'); input.type = 'checkbox'; input.checked = !!checked;
    input.onchange = () => onChange(input);
    row.append(input, node('span', '', label)); parent.append(row);
  }
  function validProgram(value) {
    return value && typeof value.name === 'string' && Array.isArray(value.days) &&
      value.days.length <= 30 && value.days.every(day => day && typeof day.name === 'string' &&
        Array.isArray(day.exercises) && day.exercises.length <= 100 &&
        day.exercises.every(exercise => typeof exercise === 'string'));
  }
  function acceptProgram(program, proposalId) {
    if (!validProgram(program)) throw new Error('Koçun gönderdiği program biçimi geçersiz');
    const clone = JSON.parse(JSON.stringify(program));
    clone.id = `coach-program-${Date.now()}`;
    clone.coachProposalId = proposalId;
    clone.days.forEach((day, index) => {
      day.id = `coach-day-${Date.now()}-${index}`;
      if (day.initialExercises) day.initialExercises = day.exercises.slice();
    });
    const before = JSON.stringify(state.programs);
    state.programs.push(clone);
    if (!save()) {
      state.programs = JSON.parse(before);
      throw new Error('Program cihazınıza kaydedilemedi');
    }
    activeProgramId = clone.id;
    active = clone.days[0]?.id || '';
    renderProgram();
  }
  async function renderCoach() {
    coachContent.replaceChildren();
    if (!cloud?.available) { paintUnavailable(coachContent); return; }
    const user = sessionUser();
    if (!user) {
      coachContent.append(node('b', '', 'Koçum'));
      coachContent.append(node('p', 'cloud-info', 'Koç özellikleri için önce Sosyal Alan sekmesinden giriş yapın.'));
      return;
    }
    coachContent.append(node('p', 'cloud-info', 'Koç bağlantıları yükleniyor…'));
    let profile;
    try { profile = await cloud.profile(); }
    catch (error) { showMessage(coachContent, `${errorText(error)} SQL migration kurulumunu kontrol edin.`, true); return; }
    coachContent.replaceChildren(node('b', '', 'Koçum'));
    if (!profile) { showMessage(coachContent, 'Kullanıcı profili bulunamadı.', true); return; }
    if (!profile.name_confirmed) {
      coachContent.append(node('p', 'cloud-info', 'Koçum’u kullanmadan önce Sosyal Alan bölümünde adını tamamla.'));
      return;
    }

    if (profile.is_coach) {
      const inviteCard = node('div', 'cloud-card');
      inviteCard.append(node('p', 'cloud-info', 'Danışanlarınla paylaşmak için 7 gün geçerli bir davet kodu oluştur.'));
      inviteCard.append(button('Davet kodu oluştur', async () => {
        try {
          const code = await cloud.createInvite();
          const output = node('b', '', code);
          inviteCard.append(output);
        } catch (error) { showMessage(inviteCard, errorText(error), true); }
      }, 'primary'));
      coachContent.append(inviteCard);
      try {
        const links = await cloud.coachLinks(user.id, true);
        links.forEach(link => {
          const clientCard = node('details', 'cloud-card');
          clientCard.append(node('summary', '', nameOf(link.profiles)));
          const programSelect = node('select');
          state.programs.forEach(program => programSelect.add(new Option(program.name, program.id)));
          const note = node('textarea'); note.placeholder = 'Koç notu (isteğe bağlı)'; note.maxLength = 1000;
          clientCard.append(programSelect, note, button('Programı öner', async () => {
            const program = state.programs.find(item => item.id === programSelect.value);
            if (!program) return;
            try {
              await cloud.createProposal({
                coach_id: user.id,
                client_id: link.client_id,
                program,
                note: note.value.trim()
              });
              toast('Program onaya gönderildi');
            } catch (error) { showMessage(clientCard, errorText(error), true); }
          }));
          clientCard.append(button('Paylaşılan gelişimi gör', async event => {
            const target = event.currentTarget;
            if (!link.share_measurements && !link.share_workouts) {
              showMessage(clientCard, 'Danışan gelişim paylaşımına izin vermemiş.', false); return;
            }
            try {
              const sections = [];
              if (link.share_measurements) sections.push(['Ölçü kayıtları', await cloud.sharedData(link.client_id, 'shared_measurements')]);
              if (link.share_workouts) sections.push(['Antrenman kayıtları', await cloud.sharedData(link.client_id, 'shared_workouts')]);
              const output = node('pre', 'cloud-info', JSON.stringify(sections, null, 2));
              output.style.whiteSpace = 'pre-wrap'; target.after(output);
            } catch (error) { showMessage(clientCard, errorText(error), true); }
          }));
          coachContent.append(clientCard);
        });
        if (!links.length) coachContent.append(node('p', 'cloud-info', 'Henüz bağlı danışan yok.'));
      } catch (error) { showMessage(coachContent, errorText(error), true); }
      await renderProposals(coachContent, user, true);
      return;
    }

    const linkForm = node('form', 'cloud-card cloud-form');
    linkForm.append(node('b', '', 'Antrenörüne bağlan'));
    const code = node('input'); code.placeholder = 'Davet kodu'; code.maxLength = 12; code.autocapitalize = 'characters'; code.required = true;
    const connect = node('button', 'smallbtn', 'Kodu kullan'); connect.type = 'submit';
    linkForm.append(code, connect);
    linkForm.onsubmit = async event => {
      event.preventDefault(); connect.disabled = true;
      try { await cloud.redeemInvite(code.value.trim()); await renderCoach(); toast('Koç bağlantısı kuruldu'); }
      catch (error) { showMessage(linkForm, errorText(error), true); }
      finally { connect.disabled = false; }
    };
    coachContent.append(linkForm);
    try {
      const links = await cloud.coachLinks(user.id, false);
      links.forEach(link => {
        const card = node('div', 'cloud-card');
        card.append(node('b', '', `Antrenör: ${nameOf(link.profiles)}`));
        shareToggle(card, 'Ölçülerimi bu koçla paylaş', link.share_measurements, async input => {
          if (input.checked && !confirm('Vücut ölçülerin bu antrenöre açılacak. Devam edilsin mi?')) { input.checked = false; return; }
          input.disabled = true;
          try {
            if (input.checked) {
              await cloud.updateSharing(link.coach_id, {share_measurements: true});
              await cloud.shareMeasurements(state.measurements);
            } else {
              await cloud.shareMeasurements([]);
              await cloud.updateSharing(link.coach_id, {share_measurements: false});
            }
            link.share_measurements = input.checked;
            toast(input.checked ? 'Ölçüler koçla paylaşılıyor' : 'Ölçü paylaşımı kapatıldı');
          } catch (error) {
            if (input.checked) {
              try { await cloud.updateSharing(link.coach_id, {share_measurements: false}); } catch (rollbackError) { showMessage(card, errorText(rollbackError), true); }
            }
            input.checked = !input.checked; showMessage(card, errorText(error), true);
          }
          finally { input.disabled = false; }
        });
        shareToggle(card, 'Antrenman geçmişimi bu koçla paylaş', link.share_workouts, async input => {
          if (input.checked && !confirm('Antrenman geçmişin bu antrenöre açılacak. Devam edilsin mi?')) { input.checked = false; return; }
          input.disabled = true;
          try {
            if (input.checked) {
              await cloud.updateSharing(link.coach_id, {share_workouts: true});
              await cloud.shareWorkouts(state.history);
            } else {
              await cloud.shareWorkouts([]);
              await cloud.updateSharing(link.coach_id, {share_workouts: false});
            }
            link.share_workouts = input.checked;
            toast(input.checked ? 'Antrenmanlar koçla paylaşılıyor' : 'Antrenman paylaşımı kapatıldı');
          } catch (error) {
            if (input.checked) {
              try { await cloud.updateSharing(link.coach_id, {share_workouts: false}); } catch (rollbackError) { showMessage(card, errorText(rollbackError), true); }
            }
            input.checked = !input.checked; showMessage(card, errorText(error), true);
          }
          finally { input.disabled = false; }
        });
        coachContent.append(card);
      });
      await renderProposals(coachContent, user, false);
    } catch (error) { showMessage(coachContent, errorText(error), true); }
  }
  async function renderProposals(parent, user, isCoach) {
    const section = node('div');
    section.append(node('b', '', isCoach ? 'Gönderilen programlar' : 'Koç önerileri'));
    parent.append(section);
    try {
      const proposals = await cloud.proposals(user.id, isCoach);
      if (!proposals.length) { section.append(node('p', 'cloud-info', 'Bekleyen öneri yok.')); return; }
      proposals.forEach(proposal => {
        const card = node('div', 'cloud-card');
        card.append(node('b', '', `${proposal.program?.name || 'Program'} · ${proposal.status === 'pending' ? 'Onay bekliyor' : proposal.status === 'accepted' ? 'Onaylandı' : 'Reddedildi'}`));
        if (proposal.note) card.append(node('p', '', proposal.note));
        if (validProgram(proposal.program)) {
          const details = node('details');
          details.append(node('summary', 'cloud-name', 'Programı incele'));
          proposal.program.days.forEach(day => {
            const dayCard = node('div', 'cloud-comment');
            dayCard.append(node('b', '', day.name));
            dayCard.append(node('p', 'cloud-info', day.exercises.join(' · ') || 'Henüz hareket eklenmemiş.'));
            details.append(dayCard);
          });
          card.append(details);
        }
        const alreadyAdded = state.programs.some(program => program.coachProposalId === proposal.id);
        if (!isCoach && proposal.status === 'pending') {
          card.append(button('Programı onayla ve ekle', async event => {
            const target = event.currentTarget;
            target.disabled = true;
            try {
              await cloud.decideProposal(proposal.id, 'accepted');
              acceptProgram(proposal.program, proposal.id);
              await renderCoach();
              toast('Programım’a eklendi');
            } catch (error) { target.disabled = false; showMessage(card, errorText(error), true); }
          }, 'primary'));
          card.append(button('Reddet', async () => {
            try { await cloud.decideProposal(proposal.id, 'declined'); await renderCoach(); }
            catch (error) { showMessage(card, errorText(error), true); }
          }));
        } else if (!isCoach && proposal.status === 'accepted' && !alreadyAdded) {
          card.append(button('Onaylı programı Programım’a ekle', async event => {
            const target = event.currentTarget;
            target.disabled = true;
            try { acceptProgram(proposal.program, proposal.id); await renderCoach(); }
            catch (error) { target.disabled = false; showMessage(card, errorText(error), true); }
          }, 'primary'));
        }
        section.append(card);
      });
    } catch (error) { showMessage(section, errorText(error), true); }
  }

  window.fitRehberHandleAuthLink = async function (callbackUrl) {
    hiddenChatsUnlocked = false;
    document.querySelectorAll('.tabs button,.view').forEach(element => element.classList.remove('active'));
    const socialTab = document.querySelector('[data-view="social"]');
    socialTab.classList.add('active');
    document.getElementById('social').classList.add('active');
    document.getElementById('restTimer').hidden = true;
    document.getElementById('socialNav').hidden = false;
    document.getElementById('socialNav').querySelectorAll('[data-social-view]').forEach(button => {
      button.classList.toggle('active', button.dataset.socialView === 'feed');
    });
    document.querySelector('.header').hidden = true;
    document.querySelector('.shell').classList.add('social-mode');
    try {
      await cloud.handleAuthCallback(callbackUrl);
      await renderSocial();
      await renderCoach();
      toast('E-posta doğrulandı, hesabına giriş yapıldı');
    } catch (error) {
      socialContent.replaceChildren();
      showMessage(socialContent, errorText(error), true);
    }
  };

  document.querySelector('[data-view="social"]').addEventListener('click', renderSocial);
  document.querySelectorAll('.tabs button').forEach(item => {
    item.addEventListener('click', () => {
      if (item.dataset.view !== 'social') hiddenChatsUnlocked = false;
    });
  });
  document.querySelectorAll('[data-social-view]').forEach(item => {
    item.addEventListener('click', () => {
      if (item.dataset.socialView !== 'messages') hiddenChatsUnlocked = false;
      socialView = item.dataset.socialView;
      document.querySelectorAll('[data-social-view]').forEach(button => button.classList.toggle('active', button === item));
      renderSocial();
    });
  });
  document.getElementById('coachTab').addEventListener('click', renderCoach);
  window.fitRehberRefreshSharedData = async function () {
    if (!sessionUser()) return;
    const links = await cloud.coachLinks(sessionUser().id, false);
    for (const link of links) {
      if (link.share_measurements) await cloud.shareMeasurements(state.measurements);
      if (link.share_workouts) await cloud.shareWorkouts(state.history);
    }
  };
  window.fitRehberSignOut = async function () {
    stopNearbyRefresh();
    if (presenceTimer) clearInterval(presenceTimer);
    presenceTimer = 0;
    let presenceError = '';
    try { await cloud.clearPresence(); }
    catch (error) { presenceError = errorText(error); }
    hiddenChatsUnlocked = false;
    await cloud.signOut();
    await renderSocial();
    await renderCoach();
    return presenceError;
  };
})();
