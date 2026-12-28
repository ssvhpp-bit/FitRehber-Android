'use strict';

(function () {
  const cloud = window.FitRehberCloud;
  const socialContent = document.getElementById('socialContent');
  const coachContent = document.getElementById('coachContent');
  const sessionUser = () => cloud?.user;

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
    if (profile?.avatar_url) image.src = profile.avatar_url;
    else image.alt = (nameOf(profile)[0] || 'F').toLocaleUpperCase('tr-TR');
    image.onerror = () => { image.removeAttribute('src'); image.alt = (nameOf(profile)[0] || 'F').toLocaleUpperCase('tr-TR'); };
    return image;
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
    header.append(avatar(profile), identity);
    card.append(header);
    if (post.body) card.append(node('p', '', post.body));
    if (post.image_url) {
      const image = node('img', 'cloud-post-image');
      image.src = post.image_url; image.alt = 'Paylaşılan fotoğraf'; image.loading = 'lazy';
      card.append(image);
    }
    const actions = node('div', 'cloud-actions');
    const comments = node('div');
    let loaded = false;
    actions.append(button('Yorumları gör', async () => {
      if (loaded) { comments.hidden = !comments.hidden; return; }
      loaded = true;
      comments.hidden = false;
      comments.append(node('p', 'cloud-info', 'Yorumlar yükleniyor…'));
      try {
        const rows = await cloud.comments(post.id);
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
              try { await cloud.deleteComment(comment.id); loaded = false; comments.replaceChildren(); }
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
      } catch (error) { showMessage(comments, errorText(error), true); }
    }));
    if (post.author_id === currentUser.id) {
      actions.append(button('Gönderiyi sil', async () => {
        if (!confirm('Gönderi silinsin mi?')) return;
        try { await cloud.deletePost(post.id); await renderSocial(); }
        catch (error) { showMessage(card, errorText(error), true); }
      }, 'smallbtn danger'));
    } else {
      actions.append(button('Profili şikâyet et', async () => {
        const reason = prompt('Profil şikâyetinin nedenini yazın (en fazla 500 karakter):');
        if (!reason?.trim()) return;
        try { await cloud.report('profile', post.author_id, reason.trim().slice(0, 500)); toast('Şikâyet gönderildi'); }
        catch (error) { showMessage(card, errorText(error), true); }
      }));
      actions.append(button('Şikâyet', async () => {
        const reason = prompt('Şikâyet nedenini yazın (en fazla 500 karakter):');
        if (!reason?.trim()) return;
        try { await cloud.report('post', post.id, reason.trim().slice(0, 500)); toast('Şikâyet gönderildi'); }
        catch (error) { showMessage(card, errorText(error), true); }
      }));
      actions.append(button('Engelle', async () => {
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
        loaded = false;
        comments.replaceChildren();
      } catch (error) { showMessage(comments, errorText(error), true); }
      finally { send.disabled = false; }
    };
    card.append(actions, comments, commentForm);
    return card;
  }
  async function renderSocial() {
    socialContent.replaceChildren();
    if (!cloud?.available) { paintUnavailable(socialContent); return; }
    const user = sessionUser();
    if (!user) { paintAuth(socialContent); return; }
    const header = node('div', 'cloud-card');
    const top = node('div', 'cloud-row');
    const title = node('b', 'cloud-grow', 'Sosyal Alan');
    top.append(title, button('Çıkış', async () => {
      try { stopNearbyRefresh(); await cloud.signOut(); await renderSocial(); await renderCoach(); }
      catch (error) { showMessage(header, errorText(error), true); }
    }));
    header.append(top);
    let profile;
    try { profile = await cloud.profile(); }
    catch (error) { socialContent.append(header); showMessage(header, `${errorText(error)} SQL kurulum dosyasını Supabase SQL Editor’da çalıştırın.` , true); return; }
    if (!profile) { socialContent.append(header); showMessage(header, 'Hesap profili bulunamadı. Migration kurulumunu kontrol edin.', true); return; }
    if (!profile.name_confirmed) {
      socialContent.append(header);
      renderNameCompletion(socialContent, profile);
      return;
    }

    const profileCard = node('details', 'cloud-card');
    const profileSummary = node('summary', 'cloud-name', `Profilim · @${profile.username}`);
    const profileForm = node('form', 'cloud-form');
    profileForm.append(node('p', 'cloud-info', 'Profil fotoğrafın ve profil bilgilerin sosyal alanda görünür.'));
    const avatarPicker = node('input'); avatarPicker.type = 'file'; avatarPicker.accept = 'image/*'; avatarPicker.setAttribute('aria-label', 'Profil fotoğrafı seç');
    const firstName = node('input'); firstName.value = profile.first_name || ''; firstName.placeholder = 'Ad (zorunlu)'; firstName.maxLength = 48; firstName.required = true;
    const lastName = node('input'); lastName.value = profile.last_name || ''; lastName.placeholder = 'Soyad (isteğe bağlı)'; lastName.maxLength = 48;
    const username = node('input'); username.value = profile.username || ''; username.placeholder = 'Kullanıcı adı'; username.maxLength = 24;
    const bio = node('textarea'); bio.value = profile.bio || ''; bio.placeholder = 'Kısa profil açıklaması'; bio.maxLength = 240;
    const saveProfile = node('button', 'smallbtn', 'Profili kaydet'); saveProfile.type = 'submit';
    profileForm.append(avatarPicker, firstName, lastName, username, bio, saveProfile);
    profileForm.onsubmit = async event => {
      event.preventDefault(); saveProfile.disabled = true;
      try {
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
    compose.append(node('p', 'cloud-info', 'Paylaşımlar ve fotoğraflar sosyal alanda herkese açık olur. Hassas kişisel bilgi paylaşma.'));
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
    socialContent.append(header, profileCard, nearbyCard, compose, blocks, feed);
    try {
      const posts = await cloud.posts();
      feed.replaceChildren();
      posts.forEach(post => feed.append(postCard(post, user)));
      if (!posts.length) feed.append(node('p', 'cloud-info', 'Henüz paylaşım yok. İlk paylaşımı sen yap.'));
    } catch (error) { showMessage(feed, errorText(error), true); }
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
