/** Sign-ups are closed unless the operator opens them. */
export const signUpsOpen = () => process.env.ALLOW_SIGNUPS === "true";
