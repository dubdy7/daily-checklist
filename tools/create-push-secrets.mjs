// Run once after `npm --prefix push-server ci`. Never commit the generated file.
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
const require=createRequire(new URL('../push-server/package.json',import.meta.url));
const webpush=require('web-push');
const keys=webpush.generateVAPIDKeys();
const filename=process.argv[2]||'/tmp/checklist-push-secrets.json';
await writeFile(filename,JSON.stringify({VAPID_PUBLIC_KEY:keys.publicKey,VAPID_PRIVATE_KEY:keys.privateKey,ENROLLMENT_CODE:randomBytes(18).toString('base64url'),APP_ORIGIN:'https://dubdy7.github.io'},null,2),{mode:0o600,flag:'wx'});
console.log(JSON.stringify({file:filename,publicKey:keys.publicKey}));
