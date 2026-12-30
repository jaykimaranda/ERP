// The backend checks the same rules again. These only save a trip.
export const checkName = (name: string) => (name.trim() ? undefined : "Enter a name.");
export const checkUsername = (username: string) =>
  /^[a-z0-9._-]{3,30}$/i.test(username.trim()) ? undefined : "Use 3 to 30 letters, numbers, dots, dashes or underscores.";
export const checkPassword = (password: string) => (password.length >= 10 ? undefined : "Use at least 10 characters.");
