/**
 * Configuração da suíte do frontend da WEBNETSHOP. O E2E sobe o Core real na
 * porta 55467 e o backend real na 55468, com bancos isolados de teste.
 * Credenciais determinísticas existem somente neste processo de teste — nunca
 * no navegador nem no código do aplicativo.
 */
process.env.APP_ENV = 'development';
process.env.DATABASE_URL = 'postgres://aplicom_app:dev@127.0.0.1:55432/aplicom';
process.env.DATABASE_ADMIN_URL =
  'postgres://aplicom_operator:dev@127.0.0.1:55432/aplicom';
process.env.SECRETS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.JWT_ISSUER = 'aplicom';
process.env.JWT_AUDIENCE = 'aplicom-core';

process.env.JWT_PRIVATE_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDCqxfe8W3W7IKO
01iJfC+3h8xe24ZaSYXsuDYTh4aaEA+/NqGpjGz0wkBtR0SO6zfRWZ6WS/r3LFwV
r0b7CKZY1Bzx14L2boCOeEQPaNQwHprus5kjIdEyyrYuH1T7K3mJej2Lm3UfXCZn
T8XolH+R7zIqDzzCzK/2Yiy3y1+yRzOBYRlmCN5D0ImXhdN6qOxLgMhVWbAN6Set
hnBUFtoWEupDQN9BMonl9ZUpiuPubcAOSFpyssoBgxKk3RNp2m1Ldvv107lgYwxQ
YTM4AGC0oYBJhzWk1BLm+Q/eTwaj4QDh2qbF/bEkHlYMlGikVv2ElGqvWK4fw8YX
2P7Ejn33AgMBAAECggEAK5P/iQIE87sIUw7O4CAz0mMNBiMghW+2ElL+kAqjwDNe
QxDoybrM3VHq+Eue9luDqFLmpICn0tNUXepZ+nJqQrJhNGZpQ99i2gHkQorWDVuc
lVkRLAMzAKrOc67B6GRIFdWOl4UaiAWp9zCtfi5YDIQ+d5nnoTgPIBnEJvTZHGBd
b8chnxbpRheFP7XlaR/KuMlEMAZoShcLNdL4NKe/RasleAVFTLJCQpOwF4mT4f/N
zSdYrbHB+cXsGjBEIv9Tuyu2dehx/fgZAa8Ttsmgv+TELhoOk3IgHvLitI8NlmF2
US7iNvXbc34aM5BXreB2QEkoeK7SVdYxdyyKG1b1oQKBgQD6zqnerLzgvRjXhWdQ
w7aFqanfMB3iqJ47TguHfmChAczwzFUH/B6w5ebPZzPmSx/yIaoaBTSt8yGWuhhe
eA4xrWPSIZvsQNrTYKBhs40D+VHmfEDpNmZeenIxX6QXH1h+qCb2unW2kOXv0Z0l
TkagiRYzbanjpJ8GdAU6EveIEQKBgQDGsuFc2dkdWpd16y/jWVhF7ARd6WOmuBoG
X/cu/OdqAAHd+pTZoEaXW8XJmBVJVzrkihipfWGjUIiAyJQfPdoBU+y2HHpAEpDO
1KKosCw/IN/1U4I1O3tFQKixK8UW9pTitZJVv0atDwyJcvOTtEnE/DOJZMS1Ab0p
6vNqqC7thwKBgC7iURjiG5C7aJhpRK3xV/5Wf/3LxdpoAOQ/K6KReki+yGu/Fqoe
dDJHV8UvmqETLA6cQmsIzBc0WvQNJ58JPEYHDqDqTXZ1jTJ0XqbE5Lh4c9ntIkk2
NR62LwCRy1/TKTzL/DSlGHofTgxtl72wiz1ZQwAsINUAIgYXzB5WC1WxAoGABt+L
MiYK/5vxn0+aYXfmuMx4PjNjkhHOPKg3KbXv31fOuLoBSiHkLzoqdlW/bsEItX0d
a0d+CCMyBZpqnUYLc35OsuH7TJoXzj/GvKUTcr+VX6wa1fKPyg55h19nOuserVTw
kezC6huaKGsEh/h1kM3Ujo0gzM4ZmAibkPXuYaMCgYEAkOLxZMuYTaA8bpXhhN+H
b2pk59OUIhS+sdG0Eapc6+psbZGmf+ft+8BuFbTGVQHCX+Z591rIX62PiShx+NGA
yVhaEeB/vzGyjr8rlmkvj3wssCmsm5H4NKX/xnW+dJEosuvzM1k7yBOzipeCCnmL
+Vwc1UM1TVk8kZcpmUCrzcA=
-----END PRIVATE KEY-----`;

process.env.JWT_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAwqsX3vFt1uyCjtNYiXwv
t4fMXtuGWkmF7Lg2E4eGmhAPvzahqYxs9MJAbUdEjus30Vmelkv69yxcFa9G+wim
WNQc8deC9m6AjnhED2jUMB6a7rOZIyHRMsq2Lh9U+yt5iXo9i5t1H1wmZ0/F6JR/
ke8yKg88wsyv9mIst8tfskczgWEZZgjeQ9CJl4XTeqjsS4DIVVmwDeknrYZwVBba
FhLqQ0DfQTKJ5fWVKYrj7m3ADkhacrLKAYMSpN0TadptS3b79dO5YGMMUGEzOABg
tKGASYc1pNQS5vkP3k8Go+EA4dqmxf2xJB5WDJRopFb9hJRqr1iuH8PGF9j+xI59
9wIDAQAB
-----END PUBLIC KEY-----`;

process.env.WEBNETSHOP_DATABASE_URL =
  'postgres://webnetshop_app:dev@127.0.0.1:55432/aplicom_webnetshop';
process.env.WEBNETSHOP_DATABASE_ADMIN_URL =
  'postgres://postgres@127.0.0.1:55432/aplicom_webnetshop';
process.env.WEBNETSHOP_BOOTSTRAP_URL =
  'postgres://postgres@127.0.0.1:55432/aplicom_webnetshop';
process.env.WEBNETSHOP_APP_PASSWORD = 'dev';
process.env.WEBNETSHOP_PORT = '55468';
process.env.APLICOM_CORE_URL = 'http://127.0.0.1:55467';
process.env.APLICOM_CLIENT_ID = 'webnetshop.empresa-a';
process.env.APLICOM_CLIENT_SECRET = 'segredo-teste';
