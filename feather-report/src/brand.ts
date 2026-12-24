/** Everything you'd change to run this under another name. The writers are in src/engine/writers.ts. */
export const BRAND = {
  name: "Feather Report",
  tagline: "Frank, a pigeon, reads your group chat and writes down what he thinks.",
  /** Where people can write to. Leave empty to hide it. */
  contact: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "",
};
