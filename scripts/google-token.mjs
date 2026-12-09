// Jeton d'accès Google (Chrome Web Store) à partir de la clé JSON du compte de
// service, sans passer par l'API IAM Credentials (qui exige un rôle IAM en plus).
// Utilisé par .github/workflows/release.yml : clé dans la variable KEY, jeton
// écrit masqué dans GITHUB_OUTPUT (access_token).
import { createSign } from 'node:crypto';
import { appendFileSync } from 'node:fs';

const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';
const key = JSON.parse(process.env.KEY || '{}');
if (!key.client_email || !key.private_key) {
  console.error('::error::clé du compte de service invalide (client_email / private_key manquants)');
  process.exit(1);
}

const tokenUri = key.token_uri || 'https://oauth2.googleapis.com/token';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
  iss: key.client_email,
  scope: SCOPE,
  aud: tokenUri,
  iat: now,
  exp: now + 3600
})}`;
const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url');

const res = await fetch(tokenUri, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: `${unsigned}.${signature}`
  })
});
const data = await res.json();
if (!res.ok || !data.access_token) {
  console.error(`::error::jeton Google refusé (${res.status}) : ${data.error_description || data.error || ''}`);
  process.exit(1);
}

console.log(`::add-mask::${data.access_token}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `access_token=${data.access_token}\n`);
console.log(`✔ Jeton obtenu pour ${key.client_email}`);
