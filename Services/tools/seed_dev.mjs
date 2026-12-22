// Creates a few test accounts through the auth service code (so password hashes are real argon2id). Prints names only. Development use.
import { AuthService } from '../auth/service.mjs';
const a = new AuthService({ mailer: { send() {} } });
for (const n of ['PilotOne', 'PilotTwo', 'PilotThree']) a.register({ email: `${n.toLowerCase()}@example.test`, password: 'dev-only-passphrase', username: n, birthYear: 1990 });
console.log('seeded 3 in-memory accounts (PilotOne, PilotTwo, PilotThree); use the HTTP server to keep them');
