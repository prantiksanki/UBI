// permanent: retrying cannot help (broken file). transient: worth another attempt.
class PermanentError extends Error {
  constructor(message) {
    super(message);
    this.permanent = true;
  }
}

class TransientError extends Error {}

module.exports = { PermanentError, TransientError };
