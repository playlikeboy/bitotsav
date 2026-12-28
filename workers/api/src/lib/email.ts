import type { Env } from "../env.ts";
import { ApiError } from "./http.ts";

export async function sendOtp(env: Env, to: string, code: string, minutes: number) {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  try {
    await env.EMAIL.send({
      to,
      from: { email: env.EMAIL_FROM, name: "Bitotsav" },
      subject: `${spaced} is your Bitotsav code`,
      text: `Your Bitotsav sign-in code is ${code}.\n\nIt works for ${minutes} minutes. If you did not ask for it, ignore this email. Nobody from Bitotsav will ever ask you for this code.`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:420px;padding:24px;color:#2a0d1c">
<p style="margin:0 0 16px">Your Bitotsav sign-in code</p>
<p style="margin:0 0 16px;padding:16px 20px;background:#ffc61a;font-size:36px;font-weight:800;letter-spacing:4px">${spaced}</p>
<p style="margin:0;color:#5b4a55">It works for ${minutes} minutes. If you did not ask for it, ignore this email. Nobody from Bitotsav will ever ask you for this code.</p>
</div>`,
    });
  } catch (error) {
    console.error("otp_email_failed", (error as { code?: string }).code ?? (error as Error).message);
    throw new ApiError(503, "email_down", "We could not send the email. Try again in a minute.");
  }
}
