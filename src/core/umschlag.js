// Verschlüsselte Dateien im offenen Format age (age-encryption.org/v1), lesbar auch mit
// dem Programm age ab Version 1.3. Empfängerschlüssel sind hybrid: ML-KEM-768 und X25519.
import { Encrypter, Decrypter, generateHybridIdentity, identityToRecipient } from 'age-encryption'

const decode = (bytes) => new TextDecoder().decode(bytes)
const secretKey = /^AGE-SECRET-KEY-PQ-1[A-Z0-9]+$/m
const publicKey = /^age1pq1[a-z0-9]+(?=[ \t]*$)/gm

// Zum Vergleichen am Telefon, 128 Bit in acht Vierergruppen.
export async function fingerprint(recipient) {
  if (!crypto.subtle) throw new Error('Schlüssel brauchen eine sichere Adresse. Öffne die Seite über https, localhost oder als Datei.')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(recipient)))
  return [...hash.subarray(0, 16)]
    .map((b, i) => (i && i % 2 === 0 ? ' ' : '') + b.toString(16).padStart(2, '0'))
    .join('')
}
function add(box, recipient) {
  try {
    box.addRecipient(recipient)
  } catch {
    throw new Error('Der öffentliche Schlüssel ist unvollständig oder beschädigt.')
  }
}
export async function readPublic(text) {
  const [recipient, second] = text.match(publicKey) || []
  if (second)
    throw new Error('Die Datei enthält mehrere öffentliche Schlüssel. Nimm je Person eine eigene Datei.')
  if (!recipient) throw new Error('Das ist kein öffentlicher Schlüssel. Er beginnt mit „age1pq1“.')
  add(new Encrypter(), recipient)
  return { recipient, print: await fingerprint(recipient) }
}
// Der geheime Schlüssel verlässt die Funktion nur mit Kennwort verschlüsselt.
export async function keyPair(password) {
  const identity = await generateHybridIdentity(),
    recipient = await identityToRecipient(identity)
  return {
    recipient,
    print: await fingerprint(recipient),
    file: await encrypt(`# Öffentlicher Schlüssel: ${recipient}\n${identity}\n`, { password }),
  }
}
export async function encrypt(data, { password, recipients = [] }) {
  const box = new Encrypter()
  if (password) box.setPassphrase(password.normalize('NFC'))
  else for (const r of recipients) add(box, r)
  return box.encrypt(data)
}
// 'password', 'key' oder null, wenn es keine age-Datei ist.
export function lockKind(bytes) {
  const head = decode(bytes.subarray(0, 60))
  if (!head.startsWith('age-encryption.org/v1\n')) return null
  return head.startsWith('age-encryption.org/v1\n-> scrypt ') ? 'password' : 'key'
}
export async function decrypt(bytes, { password, keyFile, identity }) {
  const box = new Decrypter()
  if (identity) box.addIdentity(identity)
  else if (keyFile) {
    if (lockKind(keyFile) !== 'password') throw new Error('Das ist keine geheime Schlüsseldatei dieser App.')
    const identity = decode(await decrypt(keyFile, { password })).match(secretKey)?.[0]
    try {
      box.addIdentity(identity || '')
    } catch {
      throw new Error('Die Schlüsseldatei enthält keinen quantensicheren Schlüssel.')
    }
  } else for (const form of new Set([password.normalize('NFC'), password])) box.addPassphrase(form)
  try {
    return await box.decrypt(bytes)
  } catch (error) {
    throw new Error(
      /no identity|passphrase/i.test(error.message)
        ? keyFile || identity
          ? 'Diese Datei wurde für einen anderen Schlüssel verschlüsselt.'
          : 'Das Kennwort stimmt nicht.'
        : 'Die Datei ist beschädigt und lässt sich nicht öffnen.'
    )
  }
}
