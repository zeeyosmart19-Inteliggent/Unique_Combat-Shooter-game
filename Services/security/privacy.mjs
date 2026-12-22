// Data export and deletion (GDPR and CCPA style) plus account-security helpers. Each store registers an exporter and an eraser; the privacy service runs all of them and a scan proves nothing is left.
import { fail } from '../shared/errors.mjs';
export class Privacy {
  constructor({ now = Date.now } = {}) { Object.assign(this, { now }); this.stores = new Map(); this.requests = []; }
  register(name, { exportData, erase, scan }) { this.stores.set(name, { exportData, erase, scan }); }
  /** Everything held about a player, by store. Secrets (password hashes, token hashes, TOTP seeds) are never exported. */
  export(account) { const out = { account, generatedAt: new Date(this.now()).toISOString(), data: {} }; for (const [n, s] of this.stores) out.data[n] = s.exportData(account); this.requests.push({ account, kind: 'export', at: this.now() }); return out; }
  erase(account) { for (const s of this.stores.values()) s.erase(account); this.requests.push({ account, kind: 'erase', at: this.now() }); const left = this.verify(account); if (left.length) fail(500, 'erase_incomplete', left); return { ok: true }; }
  /** Names of stores that still hold personal data for the account. Empty means the deletion is complete. */
  verify(account) { return [...this.stores].filter(([, s]) => s.scan(account) > 0).map(([n]) => n); }
}
/** Login signals: a new device sends an alert mail; a new country on a new device also asks for a second step. */
export class LoginWatch {
  constructor({ mail = () => {} } = {}) { this.mail = mail; this.known = new Map(); }
  check(account, { deviceId, country }) {
    const k = this.known.get(account) ?? { devices: new Set(), countries: new Set() }; this.known.set(account, k); const first = k.devices.size === 0, newDevice = !k.devices.has(deviceId), newCountry = !k.countries.has(country);
    k.devices.add(deviceId); k.countries.add(country); if (first) return { alert: false, stepUp: false };
    if (newDevice) this.mail({ kind: 'new_device_login', account, country }); return { alert: newDevice, stepUp: newDevice && newCountry };
  }
}
