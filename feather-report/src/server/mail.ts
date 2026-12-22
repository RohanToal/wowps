import nodemailer, { type Transporter } from "nodemailer";
import { BRAND } from "../brand";
import { WRITERS, type WriterId } from "../engine/writers";
import { settings } from "./settings";
import { emailOf } from "./visitors";

let transport: Transporter | undefined;

async function send(to: string, subject: string, text: string): Promise<void> {
  const { smtpUrl, mailFrom } = settings();
  if (!smtpUrl || !mailFrom) throw new Error("Email isn't set up.");
  transport ??= nodemailer.createTransport(smtpUrl);
  await transport.sendMail({ from: mailFrom, to, subject, text });
}

export const sendCode = (to: string, code: string) =>
  send(
    to,
    `${code} is your ${BRAND.name} code`,
    `Your code is ${code}\n\nIt works for ten minutes. If you didn't ask for it, ignore this email and nothing happens.`,
  );

/** Tells the owner their report is ready, if they left an address and this app knows its own. Never fails the report. */
export async function tellOwner(owner: string, report: string, title: string, writer: WriterId): Promise<void> {
  const { smtpUrl, appUrl } = settings();
  if (!smtpUrl || !appUrl) return;
  try {
    const to = await emailOf(owner);
    if (!to) return;
    await send(
      to,
      `${WRITERS[writer].name} has finished your report`,
      `"${title}"\n\nRead it here:\n${appUrl}/r/${report}\n\nOnly you can open that link until you choose to share it.`,
    );
  } catch (e) {
    console.warn("Couldn't send the report email:", e instanceof Error ? e.message : e);
  }
}
