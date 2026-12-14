const NETWORK = /failed to fetch|fetch failed|networkerror|network request failed|load failed|authretryablefetcherror|failed to send a request/i;

export function accountServiceMessage(error: { message?: string } | null | undefined, fallback: string) {
  const message = error?.message?.trim() || "";
  if (!message) return fallback;
  if (NETWORK.test(message)) return "The account service could not be reached. Check your connection and try again.";
  if (/timeout|took too long/i.test(message)) return "The account service took too long to answer. Try again.";
  return message;
}

export function signupProblems(input: { name: string; email: string; password: string }) {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 40) return "Enter a display name between 2 and 40 characters.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return "Enter a valid email address.";
  if (input.password.length < 8) return "Use a password of at least 8 characters.";
  return "";
}

export function withTimeout<T>(work: Promise<T>, ms = 20000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The account service took too long to answer.")), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}
