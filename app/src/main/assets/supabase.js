'use strict';

(function () {
  const bridge = window.FitRehberApi;
  let config = {};
  try {
    if (bridge) config = JSON.parse(bridge.config());
  } catch (error) {
    console.error('Supabase yapılandırması okunamadı');
  }

  const sessionKey = 'fitrehber_cloud_session';
  let nextId = 0;
  const pending = new Map();
  const signedImages = new Map();

  window.fitRehberCloudResponse = (id, response) => {
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    try {
      request.resolve(JSON.parse(response));
    } catch (error) {
      request.reject(new Error('Sunucu yanıtı okunamadı'));
    }
  };

  function session() {
    try {
      return JSON.parse(localStorage.getItem(sessionKey) || 'null');
    } catch (error) {
      return null;
    }
  }

  function saveSession(value) {
    if (!value || !value.access_token || !value.refresh_token) {
      localStorage.removeItem(sessionKey);
      return;
    }
    localStorage.setItem(sessionKey, JSON.stringify(value));
  }

  function bridgeRequest(path, options) {
    if (!bridge) return Promise.reject(new Error('Supabase bağlantısı yalnızca Android uygulamasında kullanılabilir'));
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error('Supabase isteği zaman aşımına uğradı'));
      }, 25000);
      pending.set(id, {
        resolve: value => {
          clearTimeout(timeout);
          resolve(value);
        },
        reject: error => {
          clearTimeout(timeout);
          reject(error);
        }
      });
      bridge.request(
        id,
        options.method || 'GET',
        path,
        options.accessToken || '',
        options.body == null ? '' : options.body,
        options.contentType || 'application/json',
        !!options.base64Body,
        !!options.upsert,
        options.prefer || ''
      );
    });
  }

  async function rawRequest(path, options) {
    const result = await bridgeRequest(path, options);
    if (result.status < 200 || result.status >= 300) {
      let message = `Supabase isteği başarısız (${result.status || 'ağ'})`;
      try {
        const detail = JSON.parse(result.body);
        message = detail.msg || detail.message || detail.error_description || detail.error || message;
      } catch (error) {
        if (result.body) message = result.body.slice(0, 240);
      }
      const failure = new Error(message);
      failure.status = result.status;
      throw failure;
    }
    if (!result.body) return null;
    try {
      return JSON.parse(result.body);
    } catch (error) {
      return result.body;
    }
  }

  async function request(path, options = {}, canRefresh = true) {
    const current = session();
    const accessToken = options.public ? '' : current?.access_token || '';
    try {
      return await rawRequest(path, {...options, accessToken});
    } catch (error) {
      if (error.status !== 401 || !canRefresh || !current?.refresh_token) throw error;
      const refreshed = await rawRequest('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({refresh_token: current.refresh_token}),
        public: true
      });
      saveSession(refreshed);
      return request(path, options, false);
    }
  }

  function json(method, value, prefer) {
    return {method, body: JSON.stringify(value), contentType: 'application/json', prefer};
  }

  function encode(value) {
    return encodeURIComponent(value);
  }

  function currentUserId() {
    const userId = session()?.user?.id;
    if (!userId) throw new Error('Önce giriş yapın');
    return userId;
  }

  function hiddenChatKey(kind) {
    return `fitrehber_${kind}_${encode(currentUserId())}`;
  }

  async function hiddenChatCodeHash(code, userId) {
    if (!window.crypto?.subtle || typeof TextEncoder === 'undefined') {
      throw new Error('Bu cihaz gizli sohbet kodunu güvenli biçimde saklayamıyor');
    }
    const input = new TextEncoder().encode(`fitrehber-hidden-chat-v1:${userId}:${code}`);
    const digest = await window.crypto.subtle.digest('SHA-256', input);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function readChatIds(kind) {
    const stored = localStorage.getItem(hiddenChatKey(kind));
    if (!stored) return [];
    try {
      const ids = JSON.parse(stored);
      if (!Array.isArray(ids) || !ids.every(id => typeof id === 'string')) throw new Error();
      return ids;
    } catch (error) {
      throw new Error('Sohbet tercihleri okunamadı');
    }
  }

  function readHiddenChats() {
    return readChatIds('hidden_chats');
  }

  window.FitRehberCloud = {
    get available() {
      return !!(bridge && config.url && config.publishableKey);
    },
    get user() {
      return session()?.user || null;
    },
    get accessToken() {
      return session()?.access_token || '';
    },
    get publicKey() {
      return config.publishableKey || '';
    },
    get url() {
      return config.url || '';
    },
    signUp(email, password, firstName, lastName) {
      return request('/auth/v1/signup?redirect_to=fitrehber%3A%2F%2Fauth%2Fcallback', {
        method: 'POST',
        body: JSON.stringify({email, password, data: {first_name: firstName, last_name: lastName}}),
        public: true
      });
    },
    async handleAuthCallback(callbackUrl) {
      const callback = new URL(callbackUrl);
      if (callback.protocol !== 'fitrehber:' || callback.hostname !== 'auth' || callback.pathname !== '/callback') {
        throw new Error('Doğrulama bağlantısı uygulamayla eşleşmiyor');
      }
      const params = new URLSearchParams(callback.hash.slice(1));
      const query = new URLSearchParams(callback.search);
      const error = params.get('error_description') || query.get('error_description') ||
        params.get('error') || query.get('error');
      if (error) throw new Error(error.replace(/\+/g, ' '));

      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      if (!accessToken || !refreshToken) {
        throw new Error('Doğrulama bağlantısı geçersiz veya süresi dolmuş. Yeni e-posta isteyin.');
      }
      const user = await rawRequest('/auth/v1/user', {method: 'GET', accessToken});
      const expiresIn = Number(params.get('expires_in')) || 3600;
      const value = {
        access_token: accessToken,
        refresh_token: refreshToken,
        token_type: params.get('token_type') || 'bearer',
        expires_in: expiresIn,
        expires_at: Math.floor(Date.now() / 1000) + expiresIn,
        user
      };
      signedImages.clear();
      saveSession(value);
      return value;
    },
    async signIn(email, password) {
      const value = await request('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({email, password}),
        public: true
      });
      signedImages.clear();
      saveSession(value);
      return value;
    },
    updatePassword(password) {
      return request('/auth/v1/user', {
        method: 'PUT',
        body: JSON.stringify({password})
      });
    },
    async signOut() {
      try {
        if (session()?.access_token) await request('/auth/v1/logout', {method: 'POST'});
      } finally {
        signedImages.clear();
        saveSession(null);
      }
    },
    async profile() {
      const user = session()?.user;
      if (!user) return null;
      const rows = await request(`/rest/v1/profiles?id=eq.${encode(user.id)}&select=*`);
      return rows?.[0] || null;
    },
    async updateProfile(values) {
      const user = session()?.user;
      if (!user) throw new Error('Önce giriş yapın');
      await request('/rest/v1/rpc/update_own_profile', {
        method: 'POST',
        body: JSON.stringify({
          p_first_name: values.first_name,
          p_last_name: values.last_name,
          p_username: values.username,
          p_bio: values.bio,
          p_avatar_url: values.avatar_url
        })
      });
      return this.profile();
    },
    nearbyStatus() {
      return request('/rest/v1/rpc/nearby_status', {method: 'POST', body: '{}'});
    },
    updateNearbyLocation(latitude, longitude) {
      return request('/rest/v1/rpc/set_nearby_location', {
        method: 'POST',
        body: JSON.stringify({p_latitude: latitude, p_longitude: longitude})
      });
    },
    clearNearbyLocation() {
      return request('/rest/v1/rpc/clear_nearby_location', {method: 'POST', body: '{}'});
    },
    nearbyPeople() {
      return request('/rest/v1/rpc/nearby_people', {method: 'POST', body: '{}'});
    },
    async uploadImage(file, userId) {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Fotoğraf okunamadı'));
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
        reader.readAsDataURL(file);
      });
      const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      await request(`/storage/v1/object/community-media/${path}`, {
        method: 'POST',
        body: base64,
        contentType: 'image/jpeg',
        base64Body: true,
        upsert: false
      });
      return `${config.url}/storage/v1/object/public/community-media/${path}`;
    },
    async imageUrl(storedUrl) {
      if (!storedUrl) return '';
      const prefix = `${config.url}/storage/v1/object/public/community-media/`;
      if (!storedUrl.startsWith(prefix)) throw new Error('Fotoğraf adresi geçersiz');
      const path = storedUrl.slice(prefix.length);
      if (!/^[a-zA-Z0-9/_-]+\.jpg$/.test(path) && !/^[a-zA-Z0-9/_-]+\.(png|webp)$/.test(path)) {
        throw new Error('Fotoğraf yolu geçersiz');
      }
      const cached = signedImages.get(storedUrl);
      if (cached && cached.expires > Date.now()) return cached.url;
      const result = await request(`/storage/v1/object/sign/community-media/${path}`, {
        method: 'POST', body: JSON.stringify({expiresIn: 60})
      });
      if (!result?.signedURL || !result.signedURL.startsWith('/object/sign/community-media/')) {
        throw new Error('Fotoğraf bağlantısı alınamadı');
      }
      const url = `${config.url}/storage/v1${result.signedURL}`;
      signedImages.set(storedUrl, {url, expires: Date.now() + 30_000});
      return url;
    },
    posts(authorIds = null) {
      const filter = authorIds ? `&author_id=in.(${authorIds.map(encode).join(',')})` : '';
      return request(`/rest/v1/posts?select=id,author_id,body,image_url,created_at,tag,visibility,comments_enabled,is_pinned,profiles!posts_author_id_fkey(username,first_name,last_name,display_name,avatar_url),post_likes(user_id)&order=is_pinned.desc,created_at.desc&limit=50${filter}`);
    },
    createPost(value) {
      return request('/rest/v1/posts', {
        ...json('POST', value, 'return=representation')
      });
    },
    deletePost(id) {
      return request(`/rest/v1/posts?id=eq.${encode(id)}`, {method: 'DELETE'});
    },
    editPost(id, body) {
      return request('/rest/v1/rpc/edit_own_post', {
        method: 'POST',
        body: JSON.stringify({p_post_id: id, p_body: body})
      });
    },
    updatePostOptions(id, options) {
      return request('/rest/v1/rpc/update_own_post_options', {
        method: 'POST',
        body: JSON.stringify({
          p_post_id: id,
          p_visibility: options.visibility,
          p_tag: options.tag,
          p_comments_enabled: options.comments_enabled,
          p_is_pinned: options.is_pinned
        })
      });
    },
    likePost(id) {
      return request('/rest/v1/post_likes', {
        ...json('POST', {post_id: id, user_id: session().user.id}, 'resolution=ignore-duplicates')
      });
    },
    unlikePost(id) {
      return request(`/rest/v1/post_likes?post_id=eq.${encode(id)}&user_id=eq.${encode(session().user.id)}`, {method: 'DELETE'});
    },
    comments(postId) {
      return request(`/rest/v1/comments?select=id,post_id,author_id,body,created_at,profiles(username,first_name,last_name,display_name,avatar_url)&post_id=eq.${encode(postId)}&order=created_at.asc&limit=50`);
    },
    createComment(value) {
      return request('/rest/v1/comments', {
        ...json('POST', value, 'return=representation')
      });
    },
    deleteComment(id) {
      return request(`/rest/v1/comments?id=eq.${encode(id)}`, {method: 'DELETE'});
    },
    friendships() {
      const id = encode(session().user.id);
      return request(`/rest/v1/friendships?select=id,requester_id,recipient_id,status,requester:profiles!friendships_requester_id_fkey(id,username,first_name,last_name,display_name,avatar_url),recipient:profiles!friendships_recipient_id_fkey(id,username,first_name,last_name,display_name,avatar_url)&or=(requester_id.eq.${id},recipient_id.eq.${id})&order=created_at.desc`);
    },
    searchProfiles(query) {
      return request('/rest/v1/rpc/social_search', {method: 'POST', body: JSON.stringify({p_query: query})});
    },
    followUser(id) {
      return request('/rest/v1/rpc/social_follow', {method: 'POST', body: JSON.stringify({p_target: id})});
    },
    follows() {
      return request('/rest/v1/rpc/social_follow_list', {method: 'POST', body: '{}'});
    },
    approveFollow(id) {
      return request('/rest/v1/rpc/social_approve_follow', {method: 'POST', body: JSON.stringify({p_follower: id})});
    },
    removeFollow(followerId, followedId) {
      return request(`/rest/v1/social_follows?follower_id=eq.${encode(followerId)}&followed_id=eq.${encode(followedId)}`, {method: 'DELETE'});
    },
    setPrivate(isPrivate) {
      return request('/rest/v1/rpc/social_set_private', {method: 'POST', body: JSON.stringify({p_private: isPrivate})});
    },
    requestFriend(userId) {
      return request('/rest/v1/friendships', json('POST', {
        requester_id: session().user.id, recipient_id: userId
      }));
    },
    acceptFriend(id) {
      return request('/rest/v1/rpc/accept_friend_request', {
        method: 'POST', body: JSON.stringify({p_id: id})
      });
    },
    removeFriend(id) {
      return request(`/rest/v1/friendships?id=eq.${encode(id)}`, {method: 'DELETE'});
    },
    messages(userId) {
      const me = encode(session().user.id);
      const other = encode(userId);
      return request(`/rest/v1/direct_messages?select=id,sender_id,recipient_id,body,created_at&or=(and(sender_id.eq.${me},recipient_id.eq.${other}),and(sender_id.eq.${other},recipient_id.eq.${me}))&order=created_at.desc&limit=100`);
    },
    sendMessage(userId, body) {
      return request('/rest/v1/direct_messages', json('POST', {
        sender_id: session().user.id, recipient_id: userId, body
      }));
    },
    messageRequests() {
      const id = encode(session().user.id);
      return request(`/rest/v1/social_message_requests?select=id,sender_id,recipient_id,body,status,created_at,sender:profiles!social_message_requests_sender_id_fkey(id,username,first_name,last_name,display_name,avatar_url),recipient:profiles!social_message_requests_recipient_id_fkey(id,username,first_name,last_name,display_name,avatar_url)&or=(sender_id.eq.${id},recipient_id.eq.${id})&order=created_at.desc&limit=50`);
    },
    requestMessage(userId, body) {
      return request('/rest/v1/rpc/request_social_message', {
        method: 'POST', body: JSON.stringify({p_recipient: userId, p_body: body})
      });
    },
    respondMessageRequest(id, accept) {
      return request('/rest/v1/rpc/respond_social_message', {
        method: 'POST', body: JSON.stringify({p_id: id, p_accept: accept})
      });
    },
    deleteMessage(id) {
      return request(`/rest/v1/direct_messages?id=eq.${encode(id)}`, {method: 'DELETE'});
    },
    hasHiddenChatCode() {
      return !!localStorage.getItem(hiddenChatKey('hidden_chat_code'));
    },
    async setHiddenChatCode(code, currentCode = '') {
      const userId = currentUserId();
      const value = String(code || '').trim();
      if ([...value].length < 3) throw new Error('Gizli sohbet kodu en az 3 karakter olmalı');
      const key = hiddenChatKey('hidden_chat_code');
      const existing = localStorage.getItem(key);
      if (existing && !(await this.verifyHiddenChatCode(currentCode))) {
        throw new Error('Mevcut gizli sohbet kodu doğru değil');
      }
      localStorage.setItem(key, await hiddenChatCodeHash(value, userId));
    },
    async verifyHiddenChatCode(code) {
      const userId = currentUserId();
      const value = String(code || '').trim();
      if ([...value].length < 3) return false;
      const stored = localStorage.getItem(hiddenChatKey('hidden_chat_code'));
      return !!stored && stored === await hiddenChatCodeHash(value, userId);
    },
    hiddenChats() {
      return readHiddenChats();
    },
    isChatHidden(userId) {
      return readHiddenChats().includes(userId);
    },
    hideChat(userId) {
      const currentId = currentUserId();
      if (!this.hasHiddenChatCode()) throw new Error('Önce Ayarlar’dan gizli sohbet kodu oluşturun');
      if (!userId || userId === currentId) throw new Error('Sohbet seçimi geçersiz');
      const ids = readHiddenChats();
      if (!ids.includes(userId)) ids.push(userId);
      localStorage.setItem(hiddenChatKey('hidden_chats'), JSON.stringify(ids));
    },
    unhideChat(userId) {
      const ids = readHiddenChats().filter(id => id !== userId);
      localStorage.setItem(hiddenChatKey('hidden_chats'), JSON.stringify(ids));
    },
    isChatMuted(userId) {
      return readChatIds('muted_chats').includes(userId);
    },
    muteChat(userId) {
      const ids = readChatIds('muted_chats');
      if (!ids.includes(userId)) ids.push(userId);
      localStorage.setItem(hiddenChatKey('muted_chats'), JSON.stringify(ids));
    },
    unmuteChat(userId) {
      const ids = readChatIds('muted_chats').filter(id => id !== userId);
      localStorage.setItem(hiddenChatKey('muted_chats'), JSON.stringify(ids));
    },
    heartbeat() {
      return request('/rest/v1/rpc/social_heartbeat', {method: 'POST', body: '{}'});
    },
    presence() {
      return request('/rest/v1/social_presence?select=user_id,last_seen');
    },
    clearPresence() {
      return request(`/rest/v1/social_presence?user_id=eq.${encode(session().user.id)}`, {method: 'DELETE'});
    },
    notifications() {
      return request('/rest/v1/social_notifications?select=id,actor_id,kind,created_at,profiles!social_notifications_actor_id_fkey(username,first_name,last_name,display_name,avatar_url)&order=created_at.desc&limit=50');
    },
    notificationCount() {
      return request('/rest/v1/rpc/social_notification_count', {method: 'POST', body: '{}'});
    },
    deleteNotification(id) {
      return request(`/rest/v1/social_notifications?id=eq.${encode(id)}`, {method: 'DELETE'});
    },
    blockUser(userId) {
      return request('/rest/v1/user_blocks', {
        ...json('POST', {blocker_id: session().user.id, blocked_id: userId}, 'resolution=ignore-duplicates')
      });
    },
    blockedUsers(userId) {
      return request(`/rest/v1/user_blocks?select=blocked_id,profiles!user_blocks_blocked_id_fkey(username,first_name,last_name,display_name)&blocker_id=eq.${encode(userId)}&order=created_at.desc`);
    },
    unblockUser(userId) {
      return request(`/rest/v1/user_blocks?blocker_id=eq.${encode(session().user.id)}&blocked_id=eq.${encode(userId)}`, {method: 'DELETE'});
    },
    report(targetType, targetId, reason) {
      return request('/rest/v1/content_reports', {
        ...json('POST', {reporter_id: session().user.id, target_type: targetType, target_id: targetId, reason})
      });
    },
    createInvite() {
      return request('/rest/v1/rpc/create_coach_invite', {method: 'POST', body: '{}'});
    },
    redeemInvite(code) {
      return request('/rest/v1/rpc/redeem_coach_invite', {method: 'POST', body: JSON.stringify({invite_code: code})});
    },
    coachLinks(userId, coach) {
      const field = coach ? 'coach_id' : 'client_id';
      return request(`/rest/v1/coach_links?select=coach_id,client_id,share_measurements,share_workouts,profiles!${coach ? 'coach_links_client_id_fkey' : 'coach_links_coach_id_fkey'}(username,first_name,last_name,display_name)&${field}=eq.${encode(userId)}`);
    },
    proposals(userId, coach) {
      const field = coach ? 'coach_id' : 'client_id';
      return request(`/rest/v1/program_proposals?select=id,coach_id,client_id,program,note,status,created_at&${field}=eq.${encode(userId)}&order=created_at.desc&limit=30`);
    },
    createProposal(value) {
      return request('/rest/v1/program_proposals', {
        ...json('POST', value, 'return=representation')
      });
    },
    decideProposal(id, status) {
      return request('/rest/v1/rpc/decide_program_proposal', {
        method: 'POST',
        body: JSON.stringify({proposal_id: id, decision: status})
      });
    },
    updateSharing(coachId, values) {
      return request('/rest/v1/rpc/set_coach_sharing', {
        method: 'POST',
        body: JSON.stringify({
          coach_user_id: coachId,
          measurements: values.share_measurements,
          workouts: values.share_workouts
        })
      });
    },
    async shareMeasurements(values) {
      const userId = session().user.id;
      await request(`/rest/v1/shared_measurements?client_id=eq.${encode(userId)}`, {method: 'DELETE'});
      if (!values.length) return;
      return request('/rest/v1/shared_measurements', {
        ...json('POST', values.map(value => ({
          client_id: userId,
          measurement_date: value.date,
          measurement_values: value.values
        })), 'resolution=merge-duplicates,return=minimal')
      });
    },
    async shareWorkouts(values) {
      const userId = session().user.id;
      await request(`/rest/v1/shared_workouts?client_id=eq.${encode(userId)}`, {method: 'DELETE'});
      if (!values.length) return;
      return request('/rest/v1/shared_workouts', {
        ...json('POST', values.map(workout => ({
          client_id: userId,
          workout_date: workout.date,
          workout
        })), 'resolution=merge-duplicates,return=minimal')
      });
    },
    sharedData(clientId, table) {
      if (table !== 'shared_measurements' && table !== 'shared_workouts') throw new Error('Geçersiz veri türü');
      return request(`/rest/v1/${table}?select=*&client_id=eq.${encode(clientId)}&order=${table === 'shared_measurements' ? 'measurement_date' : 'workout_date'}.desc&limit=100`);
    }
  };
})();
