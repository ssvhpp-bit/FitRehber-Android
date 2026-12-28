'use strict';

(function () {
  const cloud = window.FitRehberCloud;
  const socialContent = document.getElementById('socialContent');
  const coachContent = document.getElementById('coachContent');
  const sessionUser = () => cloud?.user;
  let socialView = 'feed';
  let socialRenderVersion = 0;
  let presenceTimer = 0;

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
  `;
  document.head.append(style);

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
    return profile?.display_name || (profile?.username ? `@${profile.username}` : 'FitRehber kullanıcısı');
  }
  function avatar(profile) {
    const image = node('img', 'cloud-avatar');
    image.alt = '';
    image.loading = 'lazy';
    image.alt = (nameOf(profile)[0] || 'F').toLocaleUpperCase('tr-TR');
    if (profile?.avatar_url) setPrivateImage(image, profile.avatar_url);
    image.onerror = () => { image.removeAttribute('src'); image.alt = (nameOf(profile)[0] || 'F').toLocaleUpperCase('tr-TR'); };
    return image;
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
    const card = node('div', 'cloud-card');
    const title = node('b', '', 'FitRehber hesabı');
    const note = node('p', 'cloud-info', 'Sosyal Alan ve Koçum için e-posta ile giriş yapın.');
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
    card.append(title, note, form);
    parent.append(card);
  }
  function paintUnavailable(parent) {
    parent.replaceChildren();
    parent.append(node('p', 'cloud-info', cloud?.available
      ? 'Çevrimiçi hizmet henüz bağlanamıyor. Biraz sonra tekrar deneyin.'
      : 'Supabase bağlantı ayarı bulunamadı.'));
  }
  function postCard(post, currentUser) {
    const card = node('article', 'cloud-card');
    const profile = post.profiles || {};
    const header = node('div', 'cloud-row');
    const identity = node('div', 'cloud-grow');
    identity.append(node('div', 'cloud-name', nameOf(profile)), node('div', 'cloud-small', new Date(post.created_at).toLocaleString('tr-TR')));
    const menu = node('details', 'cloud-menu');
    const menuSummary = node('summary', '', '⋯');
    menuSummary.setAttribute('aria-label', 'Gönderi seçenekleri');
    const menuItems = node('div', 'cloud-menu-items');
    menu.append(menuSummary, menuItems);
    header.append(avatar(profile), identity, menu);
    card.append(header);
    if (post.body) card.append(node('p', '', post.body));
    if (post.image_url) {
      const image = node('img', 'cloud-post-image');
      image.alt = 'Paylaşılan fotoğraf'; image.loading = 'lazy';
      setPrivateImage(image, post.image_url);
      card.append(image);
    }
    const actions = node('div', 'cloud-actions');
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
    card.append(actions, commentsSection);
    return card;
  }
  async function renderSocial() {
    const renderVersion = ++socialRenderVersion;
    socialContent.replaceChildren();
    if (!cloud?.available) { paintUnavailable(socialContent); return; }
    const user = sessionUser();
    if (!user) { paintAuth(socialContent); return; }
    const header = node('div', 'cloud-card');
    const top = node('div', 'cloud-row');
    const title = node('b', 'cloud-grow', 'Sosyal Alan');
    top.append(title, button('Çıkış', async () => {
      let presenceError = '';
      try {
        stopNearbyRefresh();
        if (presenceTimer) clearInterval(presenceTimer);
        presenceTimer = 0;
        try { await cloud.clearPresence(); }
        catch (error) { presenceError = errorText(error); }
        await cloud.signOut();
        await renderSocial();
        await renderCoach();
        if (presenceError) showMessage(socialContent, `Çevrimiçi durumu temizlenemedi: ${presenceError}`, true);
      }
      catch (error) { showMessage(header, errorText(error), true); }
    }));
    header.append(top);
    let profile;
    try { profile = await cloud.profile(); }
    catch (error) { socialContent.append(header); showMessage(header, `${errorText(error)} SQL kurulum dosyasını Supabase SQL Editor’da çalıştırın.` , true); return; }
    if (renderVersion !== socialRenderVersion) return;
    if (!profile) { socialContent.append(header); showMessage(header, 'Hesap profili bulunamadı. Migration kurulumunu kontrol edin.', true); return; }
    if (!profile.name_confirmed) {
      socialContent.append(header);
      renderNameCompletion(socialContent, profile);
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
      socialContent.append(header);
      await renderNotifications(socialContent);
      return;
    }
    if (socialView === 'friends' || socialView === 'messages') {
      socialContent.append(header);
      await renderConnections(socialContent, user, socialView === 'messages');
      return;
    }

    const profileCard = node('details', 'cloud-card');
    const profileSummary = node('summary', 'cloud-name', `Profilim · @${profile.username}`);
    const profileForm = node('form', 'cloud-form');
    profileCard.open = true;
    profileForm.append(avatar(profile), node('p', '', profile.bio || 'Henüz profil açıklaması eklemedin.'));
    profileForm.append(node('p', 'cloud-info', 'Profil fotoğrafın ve profil bilgilerin sosyal alanda görünür.'));
    const avatarPicker = node('input'); avatarPicker.type = 'file'; avatarPicker.accept = 'image/*'; avatarPicker.setAttribute('aria-label', 'Profil fotoğrafı seç');
    const firstName = node('input'); firstName.value = profile.first_name || ''; firstName.placeholder = 'Ad (zorunlu)'; firstName.maxLength = 48; firstName.required = true;
    const lastName = node('input'); lastName.value = profile.last_name || ''; lastName.placeholder = 'Soyad (isteğe bağlı)'; lastName.maxLength = 48;
    const username = node('input'); username.value = profile.username || ''; username.placeholder = 'Kullanıcı adı'; username.maxLength = 24;
    const bio = node('textarea'); bio.value = profile.bio || ''; bio.placeholder = 'Kısa profil açıklaması (en fazla 150 karakter)'; bio.maxLength = 150;
    if (bio.value.length > 150) profileForm.append(node('p', 'cloud-info', 'Mevcut açıklaman 150 karakterden uzun; kaydetmeden önce kısalt.'));
    const saveProfile = node('button', 'smallbtn', 'Profili kaydet'); saveProfile.type = 'submit';
    profileForm.append(avatarPicker, firstName, lastName, username, bio, saveProfile);
    profileForm.onsubmit = async event => {
      event.preventDefault(); saveProfile.disabled = true;
      try {
        if (bio.value.length > 150) throw new Error('Profil açıklaması en fazla 150 karakter olabilir.');
        let avatarUrl = profile.avatar_url;
        if (avatarPicker.files?.[0]) {
          const photo = await compressImage(avatarPicker.files[0]);
          avatarUrl = await cloud.uploadImage(photo, user.id);
        }
        await cloud.updateProfile({
          first_name: firstName.value.trim(),
          last_name: lastName.value.trim(),
          username: username.value.trim(),
          bio: bio.value.trim(),
          avatar_url: avatarUrl
        });
        await renderSocial();
        toast('Profil kaydedildi');
      } catch (error) { showMessage(profileForm, errorText(error), true); }
      finally { saveProfile.disabled = false; }
    };
    profileCard.append(profileSummary, profileForm);
    const privacyLabel = node('label', 'cloud-inline');
    const privacy = node('input'); privacy.type = 'checkbox'; privacy.checked = !!profile.is_private;
    privacyLabel.append(privacy, node('span', '', 'Gizli profil (onaylı takipçiler ve arkadaşlar görebilir)'));
    privacy.onchange = async () => {
      privacy.disabled = true;
      try { await cloud.setPrivate(privacy.checked); toast('Profil gizliliği güncellendi'); }
      catch (error) { privacy.checked = !privacy.checked; showMessage(profileCard, errorText(error), true); }
      finally { privacy.disabled = false; }
    };
    profileCard.append(privacyLabel);

    const nearbyCard = node('section', 'cloud-card');
    nearbyCard.append(node('b', '', 'Yakındakiler'));
    nearbyCard.append(node('p', 'cloud-info', 'Konum paylaşımı varsayılan olarak kapalıdır. Açarsan yaklaşık konumun, özelliği açan kişilere yalnızca mesafe olarak gösterilir; tam konum paylaşılmaz. Konum uygulama açıkken güncellenir, 1 saatten eski paylaşımlar listeden çıkar. İstediğin zaman kapatabilirsin.'));
    const nearbyToggle = node('input'); nearbyToggle.type = 'checkbox'; nearbyToggle.disabled = true;
    const nearbyLabel = node('label', 'cloud-inline');
    nearbyLabel.append(nearbyToggle, node('span', '', 'Yakınlarda görün'));
    const nearbyListButton = button('Yakınımdakileri göster', async () => {
      nearbyListButton.disabled = true;
      try {
        const location = await requestApproximateLocation();
        await cloud.updateNearbyLocation(location.latitude, location.longitude);
        const people = await cloud.nearbyPeople();
        nearbyResults.replaceChildren();
        if (!people.length) nearbyResults.append(node('p', 'cloud-info', 'Yakınında paylaşımını açmış kullanıcı bulunamadı.'));
        people.forEach(person => {
          const row = node('div', 'cloud-row cloud-card');
          const identity = node('div', 'cloud-grow');
          identity.append(node('div', 'cloud-name', nameOf(person)), node('div', 'cloud-small', `${Number(person.distance_km).toLocaleString('tr-TR', {maximumFractionDigits: 1})} km uzakta`));
          row.append(avatar(person), identity);
          nearbyResults.append(row);
        });
      } catch (error) { showMessage(nearbyCard, errorText(error), true); }
      finally { nearbyListButton.disabled = !nearbyToggle.checked; }
    });
    nearbyListButton.disabled = true;
    const nearbyResults = node('div');
    nearbyCard.append(nearbyLabel, nearbyListButton, nearbyResults);
    try {
      nearbyToggle.checked = await cloud.nearbyStatus();
      nearbyToggle.disabled = false;
      nearbyListButton.disabled = !nearbyToggle.checked;
      if (nearbyToggle.checked) startNearbyRefresh();
    } catch (error) { showMessage(nearbyCard, errorText(error), true); }
    nearbyToggle.onchange = async () => {
      nearbyToggle.disabled = true;
      try {
        if (nearbyToggle.checked) {
          const location = await requestApproximateLocation();
          await cloud.updateNearbyLocation(location.latitude, location.longitude);
          nearbyListButton.disabled = false;
          startNearbyRefresh(false);
          toast('Yakındakiler paylaşımı açıldı');
        } else {
          stopNearbyRefresh();
          await cloud.clearNearbyLocation();
          nearbyResults.replaceChildren();
          nearbyListButton.disabled = true;
          toast('Yakındakiler paylaşımı kapatıldı');
        }
      } catch (error) {
        nearbyToggle.checked = !nearbyToggle.checked;
        if (nearbyToggle.checked) startNearbyRefresh(false);
        showMessage(nearbyCard, errorText(error), true);
      } finally { nearbyToggle.disabled = false; }
    };

    const compose = node('form', 'cloud-card cloud-form');
    compose.append(node('b', '', 'Paylaşım oluştur'));
    compose.append(node('p', 'cloud-info', profile.is_private
      ? 'Gönderilerini onaylı takipçilerin ve arkadaşların görebilir. Hassas kişisel bilgi paylaşma.'
      : 'Gönderilerin sosyal alandaki kullanıcılara açıktır. Hassas kişisel bilgi paylaşma.'));
    const body = node('textarea'); body.placeholder = 'Ne paylaşmak istersin?'; body.maxLength = 2000;
    const photo = node('input'); photo.type = 'file'; photo.accept = 'image/*'; photo.setAttribute('aria-label', 'Gönderiye fotoğraf ekle');
    const publish = node('button', 'primary', 'Paylaş'); publish.type = 'submit';
    compose.append(body, photo, publish);
    compose.onsubmit = async event => {
      event.preventDefault();
      if (!body.value.trim() && !photo.files?.[0]) { showMessage(compose, 'Metin veya fotoğraf ekleyin.', true); return; }
      publish.disabled = true;
      try {
        let imageUrl = null;
        if (photo.files?.[0]) imageUrl = await cloud.uploadImage(await compressImage(photo.files[0]), user.id);
        await cloud.createPost({author_id: user.id, body: body.value.trim(), image_url: imageUrl});
        await renderSocial();
        toast('Paylaşım yayınlandı');
      } catch (error) { showMessage(compose, errorText(error), true); }
      finally { publish.disabled = false; }
    };
    const feed = node('div');
    feed.append(node('p', 'cloud-info', 'Paylaşımlar yükleniyor…'));
    const blocks = node('details', 'cloud-card');
    blocks.append(node('summary', 'cloud-name', 'Engellenen hesaplar'));
    const blocksList = node('div');
    blocks.append(blocksList);
    blocks.addEventListener('toggle', async () => {
      if (!blocks.open || blocks.dataset.loaded) return;
      blocks.dataset.loaded = '1';
      try {
        const values = await cloud.blockedUsers(user.id);
        blocksList.replaceChildren();
        if (!values.length) blocksList.append(node('p', 'cloud-info', 'Engellenen hesap yok.'));
        values.forEach(item => {
          const row = node('div', 'cloud-row');
          row.append(node('span', 'cloud-grow', nameOf(item.profiles)), button('Engeli kaldır', async () => {
            try { await cloud.unblockUser(item.blocked_id); blocks.dataset.loaded = ''; await renderSocial(); }
            catch (error) { showMessage(row, errorText(error), true); }
          }));
          blocksList.append(row);
        });
      } catch (error) { showMessage(blocksList, errorText(error), true); }
    });
    if (socialView === 'profile') {
      socialContent.append(header, profileCard, blocks);
      return;
    }
    socialContent.append(header, nearbyCard, compose, feed);
    try {
      const posts = await cloud.posts();
      feed.replaceChildren();
      posts.forEach(post => feed.append(postCard(post, user)));
      if (!posts.length) feed.append(node('p', 'cloud-info', 'Henüz paylaşım yok. İlk paylaşımı sen yap.'));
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
          const profiles = await cloud.searchProfiles(query);
          results.replaceChildren();
          profiles.filter(profile => profile.id !== user.id).forEach(profile => {
            const row = node('div', 'cloud-row cloud-comment');
            row.append(avatar(profile), node('span', 'cloud-grow', `${nameOf(profile)} · @${profile.username}${profile.is_private ? ' 🔒' : ''}`),
              button('Takip et', async () => {
                try {
                  const status = await cloud.followUser(profile.id);
                  toast(status === 'pending' ? 'Takip isteği gönderildi' : 'Takip ediliyor');
                } catch (error) { showMessage(row, errorText(error), true); }
              }),
              button('İstek gönder', async () => {
                try { await cloud.requestFriend(profile.id); toast('Arkadaşlık isteği gönderildi'); }
                catch (error) { showMessage(row, errorText(error), true); }
              }));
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
    section.append(list);
    try {
      const [friendships, presence] = await Promise.all([cloud.friendships(), cloud.presence()]);
      const visible = messagesOnly ? friendships.filter(item => item.status === 'accepted') : friendships;
      if (!visible.length) list.append(node('p', 'cloud-info', messagesOnly ? 'Mesajlaşmak için önce arkadaş ekle.' : 'Henüz arkadaş veya istek yok.'));
      visible.forEach(item => {
        const incoming = item.recipient_id === user.id;
        const profile = incoming ? item.requester : item.recipient;
        const otherId = incoming ? item.requester_id : item.recipient_id;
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
        } else {
          actions.append(button('Mesaj', () => renderConversation(parent, user, otherId, profile)));
        }
        if (!messagesOnly) actions.append(button(item.status === 'pending' ? 'İsteği kaldır' : 'Arkadaşlıktan çıkar', async () => {
          if (!confirm(item.status === 'pending' ? 'İstek kaldırılsın mı?' : 'Arkadaşlıktan çıkarılsın mı?')) return;
          try { await cloud.removeFriend(item.id); await renderSocial(); }
          catch (error) { showMessage(row, errorText(error), true); }
        }));
        row.append(actions);
        list.append(row);
      });
    } catch (error) { showMessage(list, errorText(error), true); }
  }

  async function renderNotifications(parent) {
    const section = node('section', 'cloud-card');
    section.append(node('b', '', 'Bildirimler'));
    parent.append(section);
    try {
      const values = await cloud.notifications();
      if (!values.length) section.append(node('p', 'cloud-info', 'Henüz bildirim yok.'));
      values.forEach(item => {
        const row = node('div', 'cloud-row cloud-comment');
        const label = item.kind === 'post' ? 'yeni bir gönderi paylaştı' :
          item.kind === 'message' ? 'sana mesaj gönderdi' :
          item.kind === 'follow_request' ? 'takip isteği gönderdi' : 'arkadaşlık isteği gönderdi';
        const text = node('span', 'cloud-grow', `${nameOf(item.profiles)} ${label}`);
        row.append(text, button('Sil', async () => {
          try { await cloud.deleteNotification(item.id); row.remove(); }
          catch (error) { showMessage(row, errorText(error), true); }
        }));
        section.append(row);
      });
    } catch (error) { showMessage(section, errorText(error), true); }
  }

  async function renderConversation(parent, user, otherId, profile) {
    const card = node('section', 'cloud-card');
    card.append(node('b', '', nameOf(profile)));
    const messages = node('div');
    const refresh = button('Mesajları yenile', load);
    const block = button('Engelle', async () => {
      if (!confirm(`${nameOf(profile)} engellensin mi?`)) return;
      try { await cloud.blockUser(otherId); await renderSocial(); }
      catch (error) { showMessage(card, errorText(error), true); }
    });
    const form = node('form', 'cloud-form');
    const input = node('textarea'); input.placeholder = 'Mesaj yaz'; input.maxLength = 2000; input.required = true;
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
        const rows = await cloud.messages(otherId);
        messages.replaceChildren();
        rows.reverse().forEach(message => {
          const row = node('div', 'cloud-comment');
          row.append(node('b', '', message.sender_id === user.id ? 'Sen' : nameOf(profile)),
            node('div', 'cloud-small', new Date(message.created_at).toLocaleString('tr-TR')),
            node('p', '', message.body));
          if (message.sender_id === user.id) row.append(button('Sil', async () => {
            if (!confirm('Mesaj herkes için silinsin mi?')) return;
            try { await cloud.deleteMessage(message.id); await load(); }
            catch (error) { showMessage(row, errorText(error), true); }
          }, 'smallbtn danger'));
          messages.append(row);
        });
        if (!rows.length) messages.append(node('p', 'cloud-info', 'Henüz mesaj yok.'));
      } catch (error) { showMessage(messages, errorText(error), true); }
      finally { refresh.disabled = false; }
    }
    card.append(refresh, block, messages, form);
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
    document.querySelectorAll('.tabs button,.view').forEach(element => element.classList.remove('active'));
    const socialTab = document.querySelector('[data-view="social"]');
    socialTab.classList.add('active');
    document.getElementById('social').classList.add('active');
    document.querySelector('.fixedtimer').hidden = true;
    document.getElementById('socialNav').hidden = false;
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
  document.querySelectorAll('[data-social-view]').forEach(item => {
    item.addEventListener('click', () => {
      socialView = item.dataset.socialView;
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
})();
