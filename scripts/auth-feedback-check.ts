import { accountServiceMessage, signupProblems } from "../lib/auth-feedback";

const checks: Array<[string, string]> = [
  [accountServiceMessage({ message: "Failed to fetch" }, "fallback"), "The account service could not be reached. Check your connection and try again."],
  [accountServiceMessage({ message: "Load failed" }, "fallback"), "The account service could not be reached. Check your connection and try again."],
  [accountServiceMessage({ message: "The account service took too long to answer." }, "fallback"), "The account service took too long to answer. Try again."],
  [accountServiceMessage({ message: "User already registered" }, "fallback"), "User already registered"],
  [accountServiceMessage(null, "Account could not be created."), "Account could not be created."],
  [signupProblems({ name: "A", email: "a@b.co", password: "long-enough" }), "Enter a display name between 2 and 40 characters."],
  [signupProblems({ name: "Ada", email: "not-an-email", password: "long-enough" }), "Enter a valid email address."],
  [signupProblems({ name: "Ada", email: "ada@example.com", password: "short" }), "Use a password of at least 8 characters."],
  [signupProblems({ name: "Ada", email: "ada@example.com", password: "long-enough" }), ""]
];

for (const [actual, expected] of checks) {
  if (actual !== expected) {
    console.error(`Expected ${expected} but got ${actual}`);
    process.exit(1);
  }
}
console.log("auth-feedback-check passed");
