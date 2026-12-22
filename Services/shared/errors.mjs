// Shared error type. Codes are stable strings the game client can switch on; messages never carry secrets or personal data.
export class ApiError extends Error {
  constructor(status, code, detail) { super(code); this.status = status; this.code = code; this.detail = detail; }
}
export const fail = (status, code, detail) => { throw new ApiError(status, code, detail); };
