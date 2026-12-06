/** Thrown from routes/services; the error handler turns it into `{ success: false, error }`. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
