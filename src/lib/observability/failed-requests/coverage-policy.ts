// Which answers are reported (400, 422 and every 5xx) and for which the full request is kept.

const BAD_REQUEST = 400;
const UNPROCESSABLE = 422;
export const SERVER_ERROR = 500;

export function isReported(status: number): boolean {
  return status >= SERVER_ERROR || status === BAD_REQUEST || status === UNPROCESSABLE;
}

export function keepsRequest(status: number): boolean {
  return status >= SERVER_ERROR || status === UNPROCESSABLE;
}
