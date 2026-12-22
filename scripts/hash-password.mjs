// Parol izini hisoblaydi (server/auth.ts bilan bir xil usul).
// Ishlatish: node scripts/hash-password.mjs PAROL
import { randomBytes, scrypt } from "node:crypto";

const password = process.argv[2];
if (!password) {
  console.error("Ishlatish: node scripts/hash-password.mjs PAROL");
  process.exit(1);
}
const salt = randomBytes(16);
scrypt(password, salt, 32, (err, hash) => {
  if (err) throw err;
  console.log(`scrypt$${salt.toString("base64url")}$${hash.toString("base64url")}`);
});
