import { accountServiceMessage, signupProblems } from "../lib/auth-feedback";
import { recoveryCopy, recoveryFailure, recoveryLink } from "../lib/auth-recovery";

const checks: Array<[string, string]> = [
  [accountServiceMessage({ message: "Failed to fetch" }, "fallback"), "The account service could not be reached. Check your connection and try again."],
  [accountServiceMessage({ message: "Load failed" }, "fallback"), "The account service could not be reached. Check your connection and try again."],
  [accountServiceMessage({ message: "The account service took too long to answer." }, "fallback"), "The account service took too long to answer. Try again."],
  [accountServiceMessage({ message: "User already registered" }, "fallback"), "User already registered"],
  [accountServiceMessage(null, "Account could not be created."), "Account could not be created."],
  [signupProblems({ name: "A", email: "a@b.co", password: "long-enough" }), "Enter a display name between 2 and 40 characters."],
  [signupProblems({ name: "Ada", email: "not-an-email", password: "long-enough" }), "Enter a valid email address."],
  [signupProblems({ name: "Ada", email: "ada@example.com", password: "short" }), "Use a password of at least 8 characters."],
  [signupProblems({ name: "Ada", email: "ada@example.com", password: "long-enough" }), ""],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password?token_hash=0123456789abcdef0123456789abcdef&type=recovery").kind, "confirm"],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password?token_hash=0123456789abcdef0123456789abcdef&type=signup").kind, "invalid"],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password?token_hash=short&type=recovery").kind, "invalid"],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password#error_code=otp_expired&error_description=expired").kind, "expired"],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password#error=access_denied&error_code=otp_expired").kind, "expired"],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password#error=access_denied&error_description=invalid").kind, "invalid"],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password#access_token=one&refresh_token=two&type=recovery").kind, "implicit"],
  [recoveryLink("https://grandmastertcg.co.uk/reset-password").kind, "missing"],
  [recoveryLink("not a url").kind, "invalid"],
  [recoveryFailure({ code: "otp_expired", message: "token" }), "expired"],
  [recoveryFailure({ message: "Email link is invalid or has expired" }), "expired"],
  [recoveryFailure({ message: "Token is invalid" }), "invalid"],
  [recoveryCopy.expired === recoveryCopy.invalid ? "same" : "different", "different"]
];

for (const [actual, expected] of checks) {
  if (actual !== expected) {
    console.error(`Expected ${expected} but got ${actual}`);
    process.exit(1);
  }
}
console.log("auth-feedback-check passed");
