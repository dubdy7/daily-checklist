import test from 'node:test';
import assert from 'node:assert/strict';
import webpush from 'web-push';
import {getStore} from '@netlify/blobs';
test('installed libraries create a standard Web Push request without network access',()=>{const app=webpush.generateVAPIDKeys(),receiver=webpush.generateVAPIDKeys();const details=webpush.generateRequestDetails({endpoint:'https://web.push.apple.com/test-only',keys:{p256dh:receiver.publicKey,auth:Buffer.alloc(16,1).toString('base64url')}},JSON.stringify({type:'test'}),{vapidDetails:{subject:'https://dubdy7.github.io/daily-checklist/',publicKey:app.publicKey,privateKey:app.privateKey},TTL:3600});assert.equal(details.method,'POST');assert.equal(details.headers['Content-Encoding'],'aes128gcm');assert.ok(details.headers.Authorization.startsWith('vapid '));assert.ok(details.body.length>0);assert.equal(typeof getStore,'function');});
