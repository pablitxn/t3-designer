// Usage reporting also runs in CLI processes that do not need the auth stack.
export class AccountError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
