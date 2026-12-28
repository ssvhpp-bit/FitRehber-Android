'use strict';

const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const {TextEncoder} = require('node:util');
const fs = require('node:fs');
const vm = require('node:vm');

async function main() {
  const requests = [];
  const storage = new Map([['fitrehber_cloud_session', JSON.stringify({
    access_token: 'access', refresh_token: 'refresh', user: {id: 'user-id'}
  })]]);
  const window = {};
  window.crypto = webcrypto;
  const bridge = {
    config: () => JSON.stringify({url: 'https://example.test', publishableKey: 'key'}),
    request(id, method, path, token, body) {
      requests.push({method, path, token, body});
      let response = null;
      if (path.startsWith('/storage/v1/object/sign/')) {
        response = {signedURL: '/object/sign/community-media/user-id/photo.jpg?token=short'};
      } else if (path === '/rest/v1/rpc/social_follow') response = 'pending';
      else if (path.startsWith('/rest/v1/social_notifications')) response = [];
      queueMicrotask(() => window.fitRehberCloudResponse(id, JSON.stringify({
        status: 200, body: JSON.stringify(response)
      })));
    }
  };
  window.FitRehberApi = bridge;
  const context = {
    window, console, URL, URLSearchParams, TextEncoder, setTimeout, clearTimeout,
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key)
    }
  };
  vm.runInNewContext(fs.readFileSync('app/src/main/assets/supabase.js', 'utf8'), context);
  const cloud = window.FitRehberCloud;
  const original = 'https://example.test/storage/v1/object/public/community-media/user-id/photo.jpg';
  assert.equal(await cloud.imageUrl(original), 'https://example.test/storage/v1/object/sign/community-media/user-id/photo.jpg?token=short');
  await cloud.imageUrl(original);
  assert.equal(requests.filter(item => item.path.startsWith('/storage/v1/object/sign/')).length, 1);
  await assert.rejects(cloud.imageUrl('https://other.test/photo.jpg'), /geçersiz/);
  await assert.rejects(cloud.imageUrl('https://example.test/storage/v1/object/public/community-media/../photo.jpg'), /geçersiz/);
  assert.equal(await cloud.followUser('other-id'), 'pending');
  assert.deepEqual(JSON.parse(requests.at(-1).body), {p_target: 'other-id'});
  await cloud.posts(['author-id']);
  assert.match(requests.at(-1).path, /profiles!posts_author_id_fkey/);
  await cloud.requestMessage('other-id', 'Merhaba');
  assert.equal(requests.at(-1).path, '/rest/v1/rpc/request_social_message');
  assert.deepEqual(JSON.parse(requests.at(-1).body), {p_recipient: 'other-id', p_body: 'Merhaba'});
  await cloud.respondMessageRequest('request-id', true);
  assert.equal(requests.at(-1).path, '/rest/v1/rpc/respond_social_message');
  assert.deepEqual(JSON.parse(requests.at(-1).body), {p_id: 'request-id', p_accept: true});
  await cloud.messageRequests();
  assert.match(requests.at(-1).path, /social_message_requests\?select=.*sender_id.*recipient_id/);
  await cloud.notificationCount();
  assert.equal(requests.at(-1).path, '/rest/v1/rpc/social_notification_count');
  assert.equal(cloud.hasHiddenChatCode(), false);
  assert.throws(() => cloud.hideChat('other-id'), /Ayarlar/);
  await assert.rejects(cloud.setHiddenChatCode('ab'), /3 karakter/);
  await cloud.setHiddenChatCode('🔒42');
  assert.equal(cloud.hasHiddenChatCode(), true);
  assert.equal([...storage.values()].some(value => value === '🔒42'), false);
  assert.equal(await cloud.verifyHiddenChatCode('wrong-code'), false);
  assert.equal(await cloud.verifyHiddenChatCode(' 🔒42 '), true);
  await assert.rejects(cloud.setHiddenChatCode('new-code', 'wrong-code'), /Mevcut/);
  await cloud.setHiddenChatCode('new-code', '🔒42');
  assert.equal(await cloud.verifyHiddenChatCode('new-code'), true);
  cloud.hideChat('other-id');
  assert.equal(cloud.isChatHidden('other-id'), true);
  cloud.unhideChat('other-id');
  assert.equal(cloud.isChatHidden('other-id'), false);
  cloud.muteChat('other-id');
  assert.equal(cloud.isChatMuted('other-id'), true);
  cloud.unmuteChat('other-id');
  assert.equal(cloud.isChatMuted('other-id'), false);
  await cloud.notifications();
  assert.match(requests.at(-1).path, /select=id,actor_id,kind/);
  await cloud.updatePassword('new-password-123');
  assert.equal(requests.at(-1).method, 'PUT');
  assert.equal(requests.at(-1).path, '/auth/v1/user');
  assert.equal(requests.at(-1).token, 'access');
  assert.deepEqual(JSON.parse(requests.at(-1).body), {password: 'new-password-123'});
  await cloud.signOut();
  storage.set('fitrehber_cloud_session', JSON.stringify({access_token: 'new', refresh_token: 'new', user: {id: 'new-user'}}));
  await cloud.imageUrl(original);
  assert.equal(requests.filter(item => item.path.startsWith('/storage/v1/object/sign/')).length, 2);
  assert.equal(requests.at(-1).token, 'new');
}

main().then(() => console.log('Social cloud tests passed'), error => {
  console.error(error);
  process.exitCode = 1;
});
